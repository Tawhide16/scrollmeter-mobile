const { withAndroidManifest, withDangerousMod, withMainApplication } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const ACCESSIBILITY_CONFIG_XML = `<?xml version="1.0" encoding="utf-8"?>
<accessibility-service xmlns:android="http://schemas.android.com/apk/res/android"
    android:accessibilityEventTypes="typeViewScrolled|typeWindowStateChanged"
    android:accessibilityFeedbackType="feedbackGeneric"
    android:accessibilityFlags="flagDefault"
    android:canRetrieveWindowContent="false"
    android:description="@string/accessibility_service_description"
    android:notificationTimeout="300"
    android:packageNames="com.google.android.youtube,com.instagram.android,com.zhiliaoapp.musically,com.ss.android.ugc.trill,com.facebook.katana,com.facebook.lite" />
`;

const KOTLIN_ACCESSIBILITY_SERVICE = `package com.scrollmeter.mobile

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.view.Gravity
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.widget.LinearLayout
import android.widget.TextView
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class ScrollMeterAccessibilityService : AccessibilityService() {

  private var windowManager: WindowManager? = null
  private var overlayView: LinearLayout? = null
  private var badgeTextView: TextView? = null
  private var lastScrollTime = 0L
  private var activePlatform: String? = null
  private val handler = Handler(Looper.getMainLooper())

  private val packagePlatformMap = mapOf(
    "com.google.android.youtube" to "youtube",
    "com.instagram.android" to "instagram",
    "com.zhiliaoapp.musically" to "tiktok",
    "com.ss.android.ugc.trill" to "tiktok",
    "com.facebook.katana" to "facebook",
    "com.facebook.lite" to "facebook"
  )

  override fun onServiceConnected() {
    super.onServiceConnected()
    windowManager = getSystemService(Context.WINDOW_SERVICE) as WindowManager
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    if (event == null) return
    val pkg = event.packageName?.toString() ?: return
    val platform = packagePlatformMap[pkg]

    if (platform == null) {
      if (activePlatform != null) {
        activePlatform = null
        handler.post { hideOverlay() }
      }
      return
    }

    activePlatform = platform
    val now = System.currentTimeMillis()

    if (event.eventType == AccessibilityEvent.TYPE_VIEW_SCROLLED && now - lastScrollTime > 2200L) {
      lastScrollTime = now
      val counts = incrementReelCount(platform)
      handler.post { showOrUpdateOverlay(platform, counts.first, counts.second) }
    } else if (event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
      val counts = getTodayCounts(platform)
      handler.post { showOrUpdateOverlay(platform, counts.first, counts.second) }
    }
  }

  private fun todayKey(): String {
    return SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
  }

  private fun incrementReelCount(platform: String): Pair<Int, Int> {
    val prefs = getSharedPreferences("scrollmeter_native_prefs", Context.MODE_PRIVATE)
    val day = todayKey()
    val savedDay = prefs.getString("day_key", "")
    val editor = prefs.edit()
    if (savedDay != day) {
      editor.clear()
      editor.putString("day_key", day)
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
    val prefs = getSharedPreferences("scrollmeter_native_prefs", Context.MODE_PRIVATE)
    val day = todayKey()
    if (prefs.getString("day_key", "") != day) return Pair(0, 0)
    return Pair(prefs.getInt("count_" + platform, 0), prefs.getInt("count_total", 0))
  }

  private fun showOrUpdateOverlay(platform: String, platCount: Int, totalCount: Int) {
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

      val params = WindowManager.LayoutParams(
        WindowManager.LayoutParams.WRAP_CONTENT,
        WindowManager.LayoutParams.WRAP_CONTENT,
        layoutType,
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
        PixelFormat.TRANSLUCENT
      ).apply {
        gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
        y = 95
      }

      try {
        wm.addView(container, params)
        overlayView = container
        badgeTextView = tv
      } catch (_: Exception) {}
    }

    val label = when (platform) {
      "youtube" -> "YouTube Shorts"
      "instagram" -> "Instagram Reels"
      "facebook" -> "Facebook Reels"
      else -> "TikTok"
    }
    badgeTextView?.text = "▶ $platCount $label · $totalCount total"
  }

  private fun hideOverlay() {
    val view = overlayView ?: return
    try {
      windowManager?.removeView(view)
    } catch (_: Exception) {}
    overlayView = null
    badgeTextView = null
  }

  override fun onInterrupt() {
    handler.post { hideOverlay() }
  }

  override fun onDestroy() {
    handler.post { hideOverlay() }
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
      } else {
        map.putInt("youtube", 0)
        map.putInt("instagram", 0)
        map.putInt("tiktok", 0)
        map.putInt("facebook", 0)
        map.putInt("total", 0)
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
