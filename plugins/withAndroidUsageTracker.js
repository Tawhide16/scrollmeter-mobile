const { withAndroidManifest, withDangerousMod, withMainApplication } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const ACCESSIBILITY_CONFIG_XML = `<?xml version="1.0" encoding="utf-8"?>
<accessibility-service xmlns:android="http://schemas.android.com/apk/res/android"
    android:accessibilityEventTypes="typeWindowStateChanged|typeWindowsChanged|typeViewScrolled|typeViewSelected"
    android:accessibilityFeedbackType="feedbackGeneric"
    android:accessibilityFlags="flagDefault|flagReportViewIds|flagRetrieveInteractiveWindows"
    android:canRetrieveWindowContent="true"
    android:description="@string/accessibility_service_description"
    android:notificationTimeout="80" />
`;

const KOTLIN_ACCESSIBILITY_SERVICE = `package com.scrollmeter.mobile

import android.accessibilityservice.AccessibilityService
import android.app.KeyguardManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Rect
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import android.widget.LinearLayout
import android.widget.TextView
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.abs

/**
 * Per-app short-video detection rules kept in one place.
 * Signals were verified against live device UI dumps (YouTube, Instagram, Facebook).
 * Only structural IDs/descriptions/classes are inspected; no user content is stored or sent.
 */
data class AppDetectionRule(
  val platform: String,
  val requiredViewIds: List<String> = emptyList(),
  val blockedViewIds: List<String> = emptyList(),
  val requiredContentDescs: List<String> = emptyList(),
  val blockedContentDescs: List<String> = emptyList(),
  val pagerViewId: String? = null,
  val requireFullScreenPager: Boolean = false
)

object ShortVideoDetectorRegistry {
  val packagePlatformMap: Map<String, String> = mapOf(
    "com.google.android.youtube" to "youtube",
    "com.instagram.android" to "instagram",
    "com.zhiliaoapp.musically" to "tiktok",
    "com.ss.android.ugc.trill" to "tiktok",
    "com.facebook.katana" to "facebook",
    "com.facebook.lite" to "facebook"
  )

  val rules: Map<String, AppDetectionRule> = mapOf(
    // Verified on device: yt_shorts.xml -> reel_recycler / reel_watch_fragment_root
    "youtube" to AppDetectionRule(
      platform = "youtube",
      requiredViewIds = listOf(
        "com.google.android.youtube:id/reel_recycler",
        "com.google.android.youtube:id/reel_watch_fragment_root"
      ),
      blockedViewIds = listOf(
        "com.google.android.youtube:id/engagement_panel_wrapper",
        "com.google.android.youtube:id/comment_composer"
      ),
      blockedContentDescs = listOf("Write a comment", "Add a comment"),
      pagerViewId = "com.google.android.youtube:id/reel_recycler"
    ),
    // Verified on device: dumpsys com.instagram.android -> clips_viewer_view_pager / clips_viewer_container
    "instagram" to AppDetectionRule(
      platform = "instagram",
      requiredViewIds = listOf(
        "com.instagram.android:id/clips_viewer_view_pager",
        "com.instagram.android:id/clips_viewer_container"
      ),
      blockedViewIds = listOf(
        "com.instagram.android:id/bottom_sheet_container",
        "com.instagram.android:id/comment_composer_parent",
        "com.instagram.android:id/direct_inbox_container",
        "com.instagram.android:id/reel_viewer_root"
      ),
      blockedContentDescs = listOf("Write a comment", "Add a comment"),
      pagerViewId = "com.instagram.android:id/clips_viewer_view_pager"
    ),
    // Verified on device: fb_feed.xml -> "Reel. Swipe up to see more." or "Reels" header + full-screen ViewPager/RecyclerView
    "facebook" to AppDetectionRule(
      platform = "facebook",
      requiredContentDescs = listOf(
        "Reel. Swipe up to see more.",
        "Reels",
        "Like button. Double tap and hold to react."
      ),
      blockedContentDescs = listOf("Write a comment"),
      requireFullScreenPager = true
    ),
    // TikTok (not installed on test device; structural pager rule)
    "tiktok" to AppDetectionRule(
      platform = "tiktok",
      blockedContentDescs = listOf("Add comment", "Send message"),
      requireFullScreenPager = true
    )
  )
}

class ScrollMeterAccessibilityService : AccessibilityService() {

  companion object {
    const val PREFS_NAME = "scrollmeter_native_prefs"
    const val ACTION_OVERLAY_PREF_CHANGED = "com.scrollmeter.mobile.ACTION_OVERLAY_PREF_CHANGED"
  }

  private var windowManager: WindowManager? = null
  private var overlayView: LinearLayout? = null
  private var overlayParams: WindowManager.LayoutParams? = null
  private var badgeTextView: TextView? = null

  private var activePlatform: String? = null
  private var inShortVideoPlayer = false
  private var lastCountedIndex = -1
  private var lastCountedAtMs = 0L
  private var lastScrollY = -1
  private var accumulatedScrollDelta = 0
  private var sessionStartMs = 0L
  private var sessionPlatform: String? = null

  private val handler = Handler(Looper.getMainLooper())
  private val hideCheckRunnable = Runnable { verifyForegroundAndHideIfNeeded() }

  private val screenAndPrefReceiver = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
      when (intent?.action) {
        Intent.ACTION_SCREEN_OFF -> {
          resetSessionAndHide()
        }
        Intent.ACTION_USER_PRESENT, ACTION_OVERLAY_PREF_CHANGED -> {
          if (!isOverlayEnabledPref()) {
            resetSessionAndHide()
          } else {
            verifyForegroundAndHideIfNeeded()
          }
        }
      }
    }
  }

  override fun onServiceConnected() {
    super.onServiceConnected()
    windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
    val filter = IntentFilter().apply {
      addAction(Intent.ACTION_SCREEN_OFF)
      addAction(Intent.ACTION_USER_PRESENT)
      addAction(ACTION_OVERLAY_PREF_CHANGED)
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      registerReceiver(screenAndPrefReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
    } else {
      registerReceiver(screenAndPrefReceiver, filter)
    }
  }

  private fun isOverlayEnabledPref(): Boolean {
    val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    return prefs.getBoolean("overlay_enabled", true)
  }

  private fun isScreenLocked(): Boolean {
    val km = getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
    return km?.isKeyguardLocked == true
  }

  private fun isIgnoredImeOrTransientSystemEvent(event: AccessibilityEvent, pkg: String): Boolean {
    if (pkg.contains("inputmethod", ignoreCase = true) ||
      pkg.contains("honeyboard", ignoreCase = true) ||
      pkg.contains("gboard", ignoreCase = true) ||
      pkg.contains("swiftkey", ignoreCase = true) ||
      pkg.contains("keyboard", ignoreCase = true)
    ) {
      return true
    }

    // Check window type if available (API 21+)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
      try {
        val win = windows?.firstOrNull { it.id == event.windowId }
        if (win?.type == AccessibilityWindowInfo.TYPE_INPUT_METHOD) {
          return true
        }
      } catch (_: Exception) {}
    }

    if (pkg == "com.android.systemui") {
      val cls = event.className?.toString() ?: ""
      val isLockOrRecentsOrShade =
        cls.contains("Recents", ignoreCase = true) ||
        cls.contains("Overview", ignoreCase = true) ||
        cls.contains("Keyguard", ignoreCase = true) ||
        cls.contains("LockScreen", ignoreCase = true) ||
        cls.contains("NotificationShade", ignoreCase = true) ||
        isScreenLocked()
      // Ignore transient SystemUI (volume slider, status bar updates, heads-up) to prevent flicker
      if (!isLockOrRecentsOrShade) {
        return true
      }
    }
    return false
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    if (event == null) return

    if (!isOverlayEnabledPref() || isScreenLocked()) {
      resetSessionAndHide()
      return
    }

    val pkg = event.packageName?.toString() ?: return
    if (pkg == packageName) {
      // Ignore events from ScrollMeter's own overlay window
      return
    }
    if (isIgnoredImeOrTransientSystemEvent(event, pkg)) {
      return
    }

    val platform = ShortVideoDetectorRegistry.packagePlatformMap[pkg]
    if (platform == null) {
      // User switched to Home, Recents, or another app -> hide immediately
      if (activePlatform != null || overlayView != null) {
        resetSessionAndHide()
      }
      return
    }

    if (activePlatform != platform) {
      activePlatform = platform
      inShortVideoPlayer = false
      lastCountedIndex = -1
      lastScrollY = -1
      accumulatedScrollDelta = 0
    }

    val eventType = event.eventType
    if (eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED ||
      eventType == AccessibilityEvent.TYPE_WINDOWS_CHANGED
    ) {
      val isPlayer = evaluateShortVideoPlayer(platform)
      inShortVideoPlayer = isPlayer
      if (!isPlayer) {
        flushSessionSeconds()
        handler.post { hideOverlay() }
      } else {
        startOrContinueSession(platform)
        val counts = getTodayCounts(platform)
        handler.post { showOrUpdateOverlay(platform, counts.first, counts.second) }
      }
      scheduleForegroundVerify()
      return
    }

    if (eventType == AccessibilityEvent.TYPE_VIEW_SCROLLED ||
      eventType == AccessibilityEvent.TYPE_VIEW_SELECTED
    ) {
      // Re-verify player state when scrolling if not yet confirmed
      if (!inShortVideoPlayer) {
        inShortVideoPlayer = evaluateShortVideoPlayer(platform)
      }
      if (!inShortVideoPlayer) {
        flushSessionSeconds()
        handler.post { hideOverlay() }
        return
      }
      startOrContinueSession(platform)

      if (shouldCountScrollEvent(event, platform)) {
        flushSessionSeconds()
        startOrContinueSession(platform)
        val counts = incrementReelCount(platform)
        handler.post { showOrUpdateOverlay(platform, counts.first, counts.second) }
      }
      scheduleForegroundVerify()
    }
  }

  private fun scheduleForegroundVerify() {
    handler.removeCallbacks(hideCheckRunnable)
    handler.postDelayed(hideCheckRunnable, 650L)
  }

  private fun getActiveAppRoot(expectedPlatform: String? = null): AccessibilityNodeInfo? {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
      try {
        val allWins = windows
        if (expectedPlatform != null && allWins != null) {
          val matchingWin = allWins.firstOrNull { win ->
            val pkg = win.root?.packageName?.toString()
            win.type == AccessibilityWindowInfo.TYPE_APPLICATION &&
              pkg != null &&
              ShortVideoDetectorRegistry.packagePlatformMap[pkg] == expectedPlatform
          }
          if (matchingWin?.root != null) {
            return matchingWin.root
          }
        }
        val appWin = allWins?.firstOrNull {
          it.type == AccessibilityWindowInfo.TYPE_APPLICATION && it.isActive && it.root != null
        } ?: allWins?.firstOrNull {
          it.type == AccessibilityWindowInfo.TYPE_APPLICATION && it.root != null
        }
        if (appWin?.root != null) {
          return appWin.root
        }
      } catch (_: Exception) {}
    }
    return rootInActiveWindow
  }

  private fun verifyForegroundAndHideIfNeeded() {
    if (!isOverlayEnabledPref() || isScreenLocked()) {
      resetSessionAndHide()
      return
    }
    val root = getActiveAppRoot()
    val rootPkg = root?.packageName?.toString()
    val platform = if (rootPkg != null) ShortVideoDetectorRegistry.packagePlatformMap[rootPkg] else null
    if (platform == null) {
      resetSessionAndHide()
      return
    }
    val isPlayer = evaluateShortVideoPlayer(platform)
    inShortVideoPlayer = isPlayer
    if (!isPlayer) {
      hideOverlay()
    }
  }

  private fun startOrContinueSession(platform: String) {
    if (sessionPlatform != platform || sessionStartMs == 0L) {
      flushSessionSeconds()
      sessionPlatform = platform
      sessionStartMs = System.currentTimeMillis()
    }
  }

  private fun flushSessionSeconds() {
    val plat = sessionPlatform
    val start = sessionStartMs
    sessionStartMs = 0L
    sessionPlatform = null
    if (plat == null || start <= 0L) return

    val elapsedSec = ((System.currentTimeMillis() - start) / 1000L).toInt().coerceIn(0, 3600)
    if (elapsedSec <= 0) return

    val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val day = todayKey()
    val editor = prefs.edit()
    if (prefs.getString("day_key", "") != day) {
      val ox = prefs.getInt("overlay_x", -1)
      val oy = prefs.getInt("overlay_y", -1)
      val enabled = prefs.getBoolean("overlay_enabled", true)
      editor.clear()
      editor.putString("day_key", day)
      if (ox >= 0) editor.putInt("overlay_x", ox)
      if (oy >= 0) editor.putInt("overlay_y", oy)
      editor.putBoolean("overlay_enabled", enabled)
    }
    val secKey = "seconds_" + plat
    val nextPlatSec = prefs.getInt(secKey, 0) + elapsedSec
    val nextTotalSec = prefs.getInt("seconds_total", 0) + elapsedSec
    editor.putInt(secKey, nextPlatSec)
    editor.putInt("seconds_total", nextTotalSec)
    editor.putLong("last_updated", System.currentTimeMillis())
    editor.apply()
  }

  private fun resetSessionAndHide() {
    handler.removeCallbacks(hideCheckRunnable)
    flushSessionSeconds()
    activePlatform = null
    inShortVideoPlayer = false
    lastCountedIndex = -1
    lastScrollY = -1
    accumulatedScrollDelta = 0
    handler.post { hideOverlay() }
  }

  /**
   * Evaluates whether the active window is currently showing the short-video player
   * (Reels / Shorts / TikTok feed) and NOT comments, chat, stories, or normal feed.
   */
  private fun evaluateShortVideoPlayer(platform: String): Boolean {
    val rule = ShortVideoDetectorRegistry.rules[platform] ?: return false
    val root = getActiveAppRoot(platform)
    if (root == null) {
      android.util.Log.d("ScrollMeterA11y", "eval $platform -> false (root=null)")
      return false
    }
    val rootPkg = root.packageName?.toString()
    if (rootPkg != null && ShortVideoDetectorRegistry.packagePlatformMap[rootPkg] != platform) {
      android.util.Log.d("ScrollMeterA11y", "eval $platform -> false (rootPkg=$rootPkg)")
      return false
    }

    var foundRequiredId = rule.requiredViewIds.isEmpty()
    var foundRequiredDesc = rule.requiredContentDescs.isEmpty()
    var foundBlockedSignal = false
    var foundFullScreenPager = !rule.requireFullScreenPager

    val dm = resources.displayMetrics
    val minPagerHeight = (dm.heightPixels * 0.55f).toInt()
    val minPagerWidth = (dm.widthPixels * 0.70f).toInt()
    val rect = Rect()

    fun traverse(node: AccessibilityNodeInfo?, depth: Int) {
      if (node == null || depth > 32 || foundBlockedSignal) return

      val viewId = node.viewIdResourceName ?: ""
      val cls = node.className?.toString() ?: ""
      val desc = node.contentDescription?.toString() ?: ""
      val visible = node.isVisibleToUser

      // Blocked signals: visible comment composer, EditText, bottom sheets
      if (visible && (node.isEditable || cls.contains("EditText"))) {
        foundBlockedSignal = true
        return
      }
      if (visible && viewId.isNotEmpty() && rule.blockedViewIds.any { viewId == it }) {
        foundBlockedSignal = true
        return
      }
      if (visible && desc.isNotEmpty() && rule.blockedContentDescs.any { desc.contains(it, ignoreCase = true) }) {
        foundBlockedSignal = true
        return
      }

      if (visible && !foundRequiredId && viewId.isNotEmpty() && rule.requiredViewIds.any { viewId == it }) {
        node.getBoundsInScreen(rect)
        if (rect.width() >= minPagerWidth && rect.height() >= minPagerHeight) {
          foundRequiredId = true
        }
      }
      if (visible && !foundRequiredDesc && desc.isNotEmpty()) {
        if (desc.contains("Swipe up to see more", ignoreCase = true) ||
          desc.equals("Like button. Double tap and hold to react.", ignoreCase = true) ||
          (node.isSelected && desc.contains("Reels", ignoreCase = true)) ||
          (desc.equals("Reels", ignoreCase = true) &&
            run { node.getBoundsInScreen(rect); rect.top < 250 })
        ) {
          foundRequiredDesc = true
        }
      }
      if (!foundFullScreenPager && (cls.contains("ViewPager") || cls.contains("RecyclerView"))) {
        node.getBoundsInScreen(rect)
        if (rect.height() >= minPagerHeight && rect.width() >= minPagerWidth) {
          foundFullScreenPager = true
        }
      }

      val count = node.childCount
      for (i in 0 until count) {
        traverse(node.getChild(i), depth + 1)
        if (foundBlockedSignal) break
      }
    }

    traverse(root, 0)
    val result = !foundBlockedSignal && foundRequiredId && foundRequiredDesc && foundFullScreenPager
    android.util.Log.d("ScrollMeterA11y", "eval $platform -> $result (reqId=$foundRequiredId reqDesc=$foundRequiredDesc pager=$foundFullScreenPager blocked=$foundBlockedSignal)")
    return result
  }

  /**
   * Counts once per actual reel change (including fast swipes),
   * ignoring small scrolls and duplicate events for the same reel.
   */
  private fun shouldCountScrollEvent(event: AccessibilityEvent, platform: String): Boolean {
    val cls = event.className?.toString() ?: ""
    val isPagerClass = cls.contains("RecyclerView") || cls.contains("ViewPager")
    if (!isPagerClass) {
      return false
    }

    // Re-check that comments/EditText didn't just open
    if (!evaluateShortVideoPlayer(platform)) {
      inShortVideoPlayer = false
      handler.post { hideOverlay() }
      return false
    }

    val now = System.currentTimeMillis()
    val fromIdx = event.fromIndex
    val toIdx = event.toIndex

    // Case 1: Pager/RecyclerView reports item index transitions
    if (fromIdx >= 0 && toIdx >= 0) {
      // Ignore horizontal sub-carousels (e.g. itemCount > 0 where delta is 0)
      if (fromIdx != lastCountedIndex) {
        // Require at least 250ms between distinct index counts to avoid double-firing during settle
        if (now - lastCountedAtMs >= 250L) {
          lastCountedIndex = fromIdx
          lastCountedAtMs = now
          lastScrollY = event.scrollY
          accumulatedScrollDelta = 0
          return true
        }
        return false
      }
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P || event.scrollDeltaY == 0) {
        return false
      }
    }

    // Case 2: Fallback when fromIndex is -1 or unchanged — measure scrollDeltaY (API 28+) or scrollY delta
    val minSwipePx = (resources.displayMetrics.heightPixels * 0.20f).toInt()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && event.scrollDeltaY != 0) {
      accumulatedScrollDelta += abs(event.scrollDeltaY)
      if (accumulatedScrollDelta >= minSwipePx && now - lastCountedAtMs >= 350L) {
        accumulatedScrollDelta = 0
        lastCountedAtMs = now
        return true
      }
      return false
    }

    val sy = event.scrollY
    if (sy >= 0) {
      if (lastScrollY < 0) {
        lastScrollY = sy
        return false
      }
      val dy = abs(sy - lastScrollY)
      lastScrollY = sy
      accumulatedScrollDelta += dy
      if (accumulatedScrollDelta >= minSwipePx && now - lastCountedAtMs >= 400L) {
        accumulatedScrollDelta = 0
        lastCountedAtMs = now
        return true
      }
    }
    return false
  }

  private fun todayKey(): String {
    return SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
  }

  private fun incrementReelCount(platform: String): Pair<Int, Int> {
    val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val day = todayKey()
    val savedDay = prefs.getString("day_key", "")
    val editor = prefs.edit()
    if (savedDay != day) {
      // Preserve overlay position & enabled preference across day rollover
      val ox = prefs.getInt("overlay_x", -1)
      val oy = prefs.getInt("overlay_y", -1)
      val enabled = prefs.getBoolean("overlay_enabled", true)
      editor.clear()
      editor.putString("day_key", day)
      if (ox >= 0) editor.putInt("overlay_x", ox)
      if (oy >= 0) editor.putInt("overlay_y", oy)
      editor.putBoolean("overlay_enabled", enabled)
    }
    val platKey = "count_" + platform
    val nextPlat = prefs.getInt(platKey, 0) + 1
    val nextTotal = prefs.getInt("count_total", 0) + 1
    editor.putInt(platKey, nextPlat)
    editor.putInt("count_total", nextTotal)
    editor.putLong("last_updated", System.currentTimeMillis())
    editor.apply()
    return Pair(nextPlat, nextTotal)
  }

  private fun getTodayCounts(platform: String): Pair<Int, Int> {
    val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val day = todayKey()
    if (prefs.getString("day_key", "") != day) return Pair(0, 0)
    return Pair(prefs.getInt("count_" + platform, 0), prefs.getInt("count_total", 0))
  }

  private fun getSafeTopOffsetPx(): Int {
    var statusBarHeight = 0
    val resId = resources.getIdentifier("status_bar_height", "dimen", "android")
    if (resId > 0) {
      statusBarHeight = resources.getDimensionPixelSize(resId)
    }
    var cutoutTop = 0
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
      try {
        val metrics = windowManager?.currentWindowMetrics
        val insets = metrics?.windowInsets
        cutoutTop = insets?.displayCutout?.safeInsetTop ?: 0
      } catch (_: Exception) {}
    }
    return maxOf(statusBarHeight, cutoutTop, 72) + 16
  }

  private fun showOrUpdateOverlay(platform: String, platCount: Int, totalCount: Int) {
    if (!isOverlayEnabledPref() || isScreenLocked()) {
      hideOverlay()
      return
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(this)) {
      return
    }
    val wm = windowManager ?: return

    if (overlayView == null) {
      val container = LinearLayout(this).apply {
        orientation = LinearLayout.HORIZONTAL
        gravity = Gravity.CENTER_VERTICAL
        setPadding(28, 14, 28, 14)
        background = GradientDrawable().apply {
          setColor(Color.parseColor("#E6101511"))
          cornerRadius = 99f
          setStroke(2, Color.parseColor("#72f534"))
        }
      }

      val tv = TextView(this).apply {
        setTextColor(Color.WHITE)
        textSize = 12f
      }
      container.addView(tv)

      val layoutType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
      } else {
        @Suppress("DEPRECATION")
        WindowManager.LayoutParams.TYPE_PHONE
      }

      val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      val dm = resources.displayMetrics
      val safeTop = getSafeTopOffsetPx()
      val savedX = prefs.getInt("overlay_x", -1)
      val savedY = prefs.getInt("overlay_y", -1)

      val params = WindowManager.LayoutParams(
        WindowManager.LayoutParams.WRAP_CONTENT,
        WindowManager.LayoutParams.WRAP_CONTENT,
        layoutType,
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
        PixelFormat.TRANSLUCENT
      ).apply {
        gravity = Gravity.TOP or Gravity.START
        x = if (savedX >= 0) savedX.coerceIn(12, (dm.widthPixels - 220).coerceAtLeast(12)) else (dm.widthPixels / 4)
        y = if (savedY >= safeTop) savedY.coerceIn(safeTop, (dm.heightPixels - 180).coerceAtLeast(safeTop)) else safeTop
      }

      // Make overlay draggable and persist position
      var initialX = 0
      var initialY = 0
      var initialTouchX = 0f
      var initialTouchY = 0f
      container.setOnTouchListener { v, ev ->
        val p = overlayParams ?: return@setOnTouchListener false
        when (ev.action) {
          MotionEvent.ACTION_DOWN -> {
            initialX = p.x
            initialY = p.y
            initialTouchX = ev.rawX
            initialTouchY = ev.rawY
            true
          }
          MotionEvent.ACTION_MOVE -> {
            val minTop = getSafeTopOffsetPx()
            val maxW = (dm.widthPixels - v.width - 12).coerceAtLeast(12)
            val maxH = (dm.heightPixels - v.height - 80).coerceAtLeast(minTop)
            p.x = (initialX + (ev.rawX - initialTouchX).toInt()).coerceIn(12, maxW)
            p.y = (initialY + (ev.rawY - initialTouchY).toInt()).coerceIn(minTop, maxH)
            try {
              wm.updateViewLayout(v, p)
            } catch (_: Exception) {}
            true
          }
          MotionEvent.ACTION_UP -> {
            prefs.edit()
              .putInt("overlay_x", p.x)
              .putInt("overlay_y", p.y)
              .apply()
            true
          }
          else -> false
        }
      }

      try {
        wm.addView(container, params)
        overlayView = container
        overlayParams = params
        badgeTextView = tv
      } catch (_: Exception) {}
    }

    val label = when (platform) {
      "youtube" -> "YouTube Shorts"
      "instagram" -> "Instagram Reels"
      "facebook" -> "Facebook Reels"
      else -> "TikTok"
    }
    badgeTextView?.text = "$platCount $label · $totalCount total"
  }

  private fun hideOverlay() {
    val view = overlayView ?: return
    try {
      windowManager?.removeView(view)
    } catch (_: Exception) {}
    overlayView = null
    overlayParams = null
    badgeTextView = null
  }

  override fun onInterrupt() {
    resetSessionAndHide()
  }

  override fun onDestroy() {
    try {
      unregisterReceiver(screenAndPrefReceiver)
    } catch (_: Exception) {}
    resetSessionAndHide()
    super.onDestroy()
  }
}
`;

const KOTLIN_MODULE = `package com.scrollmeter.mobile

import android.app.AppOpsManager
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Process
import android.provider.Settings
import com.facebook.react.bridge.*
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

class ScrollMeterUsageModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "ScrollMeterUsage"

  @ReactMethod
  fun hasUsagePermission(promise: Promise) {
    try {
      val appOps = reactContext.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
      val mode = appOps.unsafeCheckOpNoThrow(
        AppOpsManager.OPSTR_GET_USAGE_STATS,
        Process.myUid(),
        reactContext.packageName
      )
      promise.resolve(mode == AppOpsManager.MODE_ALLOWED)
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun openUsageAccessSettings() {
    val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    reactContext.startActivity(intent)
  }

  @ReactMethod
  fun hasOverlayPermission(promise: Promise) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      promise.resolve(Settings.canDrawOverlays(reactContext))
    } else {
      promise.resolve(true)
    }
  }

  @ReactMethod
  fun openOverlaySettings() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      val intent = Intent(
        Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
        Uri.parse("package:" + reactContext.packageName)
      )
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      reactContext.startActivity(intent)
    }
  }

  @ReactMethod
  fun isAccessibilityEnabled(promise: Promise) {
    try {
      val enabled = Settings.Secure.getString(
        reactContext.contentResolver,
        Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
      ) ?: ""
      promise.resolve(enabled.contains(reactContext.packageName))
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun openAccessibilitySettings() {
    val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    reactContext.startActivity(intent)
  }

  @ReactMethod
  fun isOverlayEnabled(promise: Promise) {
    try {
      val prefs = reactContext.getSharedPreferences("scrollmeter_native_prefs", Context.MODE_PRIVATE)
      promise.resolve(prefs.getBoolean("overlay_enabled", true))
    } catch (e: Exception) {
      promise.resolve(true)
    }
  }

  @ReactMethod
  fun setOverlayEnabled(enabled: Boolean, promise: Promise) {
    try {
      val prefs = reactContext.getSharedPreferences("scrollmeter_native_prefs", Context.MODE_PRIVATE)
      prefs.edit().putBoolean("overlay_enabled", enabled).apply()
      val intent = Intent(ScrollMeterAccessibilityService.ACTION_OVERLAY_PREF_CHANGED).apply {
        setPackage(reactContext.packageName)
      }
      reactContext.sendBroadcast(intent)
      promise.resolve(enabled)
    } catch (e: Exception) {
      promise.reject("OVERLAY_PREF_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun getLiveAccessibilityCounts(promise: Promise) {
    try {
      val prefs = reactContext.getSharedPreferences("scrollmeter_native_prefs", Context.MODE_PRIVATE)
      val day = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
      val map = Arguments.createMap()
      if (prefs.getString("day_key", "") == day) {
        map.putInt("youtube", prefs.getInt("count_youtube", 0))
        map.putInt("instagram", prefs.getInt("count_instagram", 0))
        map.putInt("tiktok", prefs.getInt("count_tiktok", 0))
        map.putInt("facebook", prefs.getInt("count_facebook", 0))
        map.putInt("total", prefs.getInt("count_total", 0))
        map.putInt("youtubeSeconds", prefs.getInt("seconds_youtube", 0))
        map.putInt("instagramSeconds", prefs.getInt("seconds_instagram", 0))
        map.putInt("tiktokSeconds", prefs.getInt("seconds_tiktok", 0))
        map.putInt("facebookSeconds", prefs.getInt("seconds_facebook", 0))
        map.putInt("totalSeconds", prefs.getInt("seconds_total", 0))
      } else {
        map.putInt("youtube", 0)
        map.putInt("instagram", 0)
        map.putInt("tiktok", 0)
        map.putInt("facebook", 0)
        map.putInt("total", 0)
        map.putInt("youtubeSeconds", 0)
        map.putInt("instagramSeconds", 0)
        map.putInt("tiktokSeconds", 0)
        map.putInt("facebookSeconds", 0)
        map.putInt("totalSeconds", 0)
      }
      promise.resolve(map)
    } catch (e: Exception) {
      promise.reject("LIVE_COUNT_ERROR", e.message, e)
    }
  }

  @ReactMethod
  fun getDailyShortFormUsage(promise: Promise) {
    try {
      val usageStatsManager =
        reactContext.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
      val cal = Calendar.getInstance()
      cal.set(Calendar.HOUR_OF_DAY, 0)
      cal.set(Calendar.MINUTE, 0)
      cal.set(Calendar.SECOND, 0)
      cal.set(Calendar.MILLISECOND, 0)
      val startTime = cal.timeInMillis
      val endTime = System.currentTimeMillis()

      val stats = usageStatsManager.queryUsageStats(
        UsageStatsManager.INTERVAL_DAILY,
        startTime,
        endTime
      )

      val packagePlatformMap = mapOf(
        "com.google.android.youtube" to "youtube",
        "com.instagram.android" to "instagram",
        "com.zhiliaoapp.musically" to "tiktok",
        "com.ss.android.ugc.trill" to "tiktok",
        "com.facebook.katana" to "facebook"
      )

      val result = Arguments.createArray()
      if (stats != null) {
        for (usage in stats) {
          val platform = packagePlatformMap[usage.packageName] ?: continue
          val totalSec = (usage.totalTimeInForeground / 1000L).toInt()
          if (totalSec > 0) {
            val map = Arguments.createMap()
            map.putString("platform", platform)
            map.putString("packageName", usage.packageName)
            map.putInt("totalForegroundSeconds", totalSec)
            map.putDouble("lastTimeUsed", usage.lastTimeUsed.toDouble())
            result.pushMap(map)
          }
        }
      }
      promise.resolve(result)
    } catch (e: Exception) {
      promise.reject("USAGE_STATS_ERROR", e.message, e)
    }
  }
}
`;

const KOTLIN_PACKAGE = `package com.scrollmeter.mobile

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class ScrollMeterUsagePackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> {
    return listOf(ScrollMeterUsageModule(reactContext))
  }

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> {
    return emptyList()
  }
}
`;

function withAndroidUsageTracker(config) {
  config = withAndroidManifest(config, async (cfg) => {
    const manifest = cfg.modResults.manifest;
    if (!manifest.$['xmlns:tools']) {
      manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    }

    const permissions = manifest['uses-permission'] || [];
    const neededPerms = [
      { name: 'android.permission.PACKAGE_USAGE_STATS', ignore: 'ProtectedPermissions' },
      { name: 'android.permission.SYSTEM_ALERT_WINDOW' },
    ];

    for (const perm of neededPerms) {
      if (!permissions.some((p) => p.$['android:name'] === perm.name)) {
        const entry = { $: { 'android:name': perm.name } };
        if (perm.ignore) entry.$['tools:ignore'] = perm.ignore;
        permissions.push(entry);
      }
    }
    manifest['uses-permission'] = permissions;

    const app = manifest.application?.[0];
    if (app) {
      app.$['android:allowBackup'] = 'false';
      app.service = app.service || [];
      const hasSvc = app.service.some(
        (s) => s.$['android:name'] === '.ScrollMeterAccessibilityService'
      );
      if (!hasSvc) {
        app.service.push({
          $: {
            'android:name': '.ScrollMeterAccessibilityService',
            'android:permission': 'android.permission.BIND_ACCESSIBILITY_SERVICE',
            'android:exported': 'false',
          },
          'intent-filter': [
            {
              action: [{ $: { 'android:name': 'android.accessibilityservice.AccessibilityService' } }],
            },
          ],
          'meta-data': [
            {
              $: {
                'android:name': 'android.accessibilityservice',
                'android:resource': '@xml/scrollmeter_accessibility_config',
              },
            },
          ],
        });
      }
    }

    return cfg;
  });

  config = withDangerousMod(config, [
    'android',
    async (cfg) => {
      const root = cfg.modRequest.platformProjectRoot;
      const pkgDir = path.join(root, 'app', 'src', 'main', 'java', 'com', 'scrollmeter', 'mobile');
      fs.mkdirSync(pkgDir, { recursive: true });
      fs.writeFileSync(path.join(pkgDir, 'ScrollMeterUsageModule.kt'), KOTLIN_MODULE, 'utf8');
      fs.writeFileSync(path.join(pkgDir, 'ScrollMeterUsagePackage.kt'), KOTLIN_PACKAGE, 'utf8');
      fs.writeFileSync(
        path.join(pkgDir, 'ScrollMeterAccessibilityService.kt'),
        KOTLIN_ACCESSIBILITY_SERVICE,
        'utf8'
      );

      const xmlDir = path.join(root, 'app', 'src', 'main', 'res', 'xml');
      fs.mkdirSync(xmlDir, { recursive: true });
      fs.writeFileSync(
        path.join(xmlDir, 'scrollmeter_accessibility_config.xml'),
        ACCESSIBILITY_CONFIG_XML,
        'utf8'
      );

      const valuesDir = path.join(root, 'app', 'src', 'main', 'res', 'values');
      fs.mkdirSync(valuesDir, { recursive: true });
      const stringsPath = path.join(valuesDir, 'strings.xml');
      if (fs.existsSync(stringsPath)) {
        let stringsXml = fs.readFileSync(stringsPath, 'utf8');
        if (!stringsXml.includes('accessibility_service_description')) {
          stringsXml = stringsXml.replace(
            '</resources>',
            '  <string name="accessibility_service_description">Counts short-form reels/shorts scrolled in YouTube, Instagram, TikTok, and Facebook and displays the floating ScrollMeter counter.</string>\n</resources>'
          );
          fs.writeFileSync(stringsPath, stringsXml, 'utf8');
        }
      }

      return cfg;
    },
  ]);

  config = withMainApplication(config, async (cfg) => {
    let contents = cfg.modResults.contents;
    if (!contents.includes('ScrollMeterUsagePackage')) {
      // Kotlin MainApplication.kt (Expo SDK 50+)
      if (contents.includes('PackageList(this).packages.apply')) {
        contents = contents.replace(
          'PackageList(this).packages.apply {',
          'PackageList(this).packages.apply {\n              add(ScrollMeterUsagePackage())'
        );
      } else if (contents.includes('PackageList(this).packages')) {
        contents = contents.replace(
          'return PackageList(this).packages',
          'return PackageList(this).packages.apply {\n            add(ScrollMeterUsagePackage())\n          }'
        );
      }
    }
    cfg.modResults.contents = contents;
    return cfg;
  });

  return config;
}

module.exports = withAndroidUsageTracker;
