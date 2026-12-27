const {
  withAndroidManifest,
  withDangerousMod,
  withMainApplication,
} = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const KOTLIN_AUDIO_PLAYER = `package com.scrollmeter.mobile

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.Ringtone
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import java.io.File
import java.util.Locale

object GoalCallAudioPlayer {
  private var ringtone: Ringtone? = null
  private var vibrator: Vibrator? = null
  private var mediaPlayer: MediaPlayer? = null
  private var tts: TextToSpeech? = null
  @Volatile var isRinging: Boolean = false
  @Volatile var isPlayingVoice: Boolean = false

  fun startRinging(context: Context) {
    stopAll(context)
    isRinging = true
    try {
      val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
        ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
      val rt = RingtoneManager.getRingtone(context.applicationContext, uri)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        rt?.isLooping = true
      }
      rt?.play()
      ringtone = rt
    } catch (_: Exception) {}

    try {
      val vib = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val vm = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
        vm.defaultVibrator
      } else {
        @Suppress("DEPRECATION")
        context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
      }
      val pattern = longArrayOf(0, 700, 600)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        vib.vibrate(VibrationEffect.createWaveform(pattern, 0))
      } else {
        @Suppress("DEPRECATION")
        vib.vibrate(pattern, 0)
      }
      vibrator = vib
    } catch (_: Exception) {}
  }

  fun stopRinging() {
    isRinging = false
    try {
      ringtone?.stop()
    } catch (_: Exception) {}
    ringtone = null
    try {
      vibrator?.cancel()
    } catch (_: Exception) {}
    vibrator = null
  }

  fun playVoiceOrDefault(
    context: Context,
    voiceUri: String?,
    taskTitle: String,
    onComplete: (() -> Unit)? = null
  ) {
    stopRinging()
    isPlayingVoice = true

    val cleanPath = voiceUri?.removePrefix("file://") ?: ""
    if (cleanPath.isNotEmpty() && File(cleanPath).exists()) {
      try {
        val mp = MediaPlayer().apply {
          setAudioAttributes(
            AudioAttributes.Builder()
              .setUsage(AudioAttributes.USAGE_MEDIA)
              .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
              .build()
          )
          setDataSource(context.applicationContext, Uri.fromFile(File(cleanPath)))
          setOnCompletionListener {
            isPlayingVoice = false
            onComplete?.invoke()
          }
          setOnErrorListener { _, _, _ ->
            isPlayingVoice = false
            speakDefaultTts(context, taskTitle, onComplete)
            true
          }
          prepare()
          start()
        }
        mediaPlayer = mp
        return
      } catch (_: Exception) {}
    }

    speakDefaultTts(context, taskTitle, onComplete)
  }

  private fun speakDefaultTts(
    context: Context,
    taskTitle: String,
    onComplete: (() -> Unit)?
  ) {
    try {
      tts?.shutdown()
      var engine: TextToSpeech? = null
      engine = TextToSpeech(context.applicationContext) { status ->
        if (status == TextToSpeech.SUCCESS) {
          engine?.language = Locale.US
          engine?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(utteranceId: String?) {}
            override fun onDone(utteranceId: String?) {
              isPlayingVoice = false
              onComplete?.invoke()
            }
            @Deprecated("Deprecated in Java")
            override fun onError(utteranceId: String?) {
              isPlayingVoice = false
              onComplete?.invoke()
            }
          })
          val msg = "Important goal reminder. It is time for: $taskTitle"
          engine?.speak(msg, TextToSpeech.QUEUE_FLUSH, null, "goal_tts")
        } else {
          isPlayingVoice = false
          onComplete?.invoke()
        }
      }
      tts = engine
    } catch (_: Exception) {
      isPlayingVoice = false
      onComplete?.invoke()
    }
  }

  fun stopAll(context: Context? = null) {
    stopRinging()
    isPlayingVoice = false
    try {
      mediaPlayer?.stop()
      mediaPlayer?.release()
    } catch (_: Exception) {}
    mediaPlayer = null
    try {
      tts?.stop()
      tts?.shutdown()
    } catch (_: Exception) {}
    tts = null
  }
}
`;

const KOTLIN_CALL_ACTIVITY = `package com.scrollmeter.mobile

import android.app.Activity
import android.app.KeyguardManager
import android.app.NotificationManager
import android.content.Context
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

class GoalCallActivity : Activity() {

  private var statusView: TextView? = null
  private var receiveBtn: Button? = null
  private var cutBtn: Button? = null
  private var taskId: String = ""
  private var taskTitle: String = "Important Goal"
  private var taskNote: String = ""
  private var voiceUri: String = ""

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      setShowWhenLocked(true)
      setTurnScreenOn(true)
      val km = getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
      km.requestDismissKeyguard(this, null)
    } else {
      @Suppress("DEPRECATION")
      window.addFlags(
        WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
          WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON or
          WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
      )
    }

    taskId = intent.getStringExtra("taskId") ?: ""
    taskTitle = intent.getStringExtra("title") ?: "Important Goal"
    taskNote = intent.getStringExtra("note") ?: ""
    voiceUri = intent.getStringExtra("voiceUri") ?: ""
    val autoReceive = intent.getBooleanExtra("autoReceive", false)

    buildCallUi()

    if (autoReceive) {
      handleReceive()
    } else if (!GoalCallAudioPlayer.isRinging && !GoalCallAudioPlayer.isPlayingVoice) {
      GoalCallAudioPlayer.startRinging(this)
    }
  }

  private fun buildCallUi() {
    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
      setBackgroundColor(Color.parseColor("#101511"))
      setPadding(64, 160, 64, 120)
    }

    val badge = TextView(this).apply {
      text = "SCROLLMETER GOAL CALL"
      setTextColor(Color.parseColor("#72f534"))
      textSize = 12f
      typeface = Typeface.DEFAULT_BOLD
      setPadding(36, 16, 36, 16)
      background = GradientDrawable().apply {
        setColor(Color.parseColor("#18231a"))
        cornerRadius = 99f
        setStroke(2, Color.parseColor("#2d4630"))
      }
    }

    val st = TextView(this).apply {
      text = "Incoming Reminder Call..."
      setTextColor(Color.parseColor("#94a3b8"))
      textSize = 15f
      gravity = Gravity.CENTER
      setPadding(0, 60, 0, 16)
    }
    statusView = st

    val titleTv = TextView(this).apply {
      text = taskTitle
      setTextColor(Color.WHITE)
      textSize = 28f
      typeface = Typeface.DEFAULT_BOLD
      gravity = Gravity.CENTER
      setPadding(0, 20, 0, 16)
    }

    val noteTv = TextView(this).apply {
      text = taskNote
      setTextColor(Color.parseColor("#cbd5e1"))
      textSize = 15f
      gravity = Gravity.CENTER
      visibility = if (taskNote.isNotEmpty()) View.VISIBLE else View.GONE
      setPadding(0, 8, 0, 40)
    }

    val spacer = View(this).apply {
      layoutParams = LinearLayout.LayoutParams(1, 0, 1f)
    }

    val btnRow = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER
      layoutParams = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        LinearLayout.LayoutParams.WRAP_CONTENT
      )
    }

    val cut = Button(this).apply {
      text = "Cut"
      setTextColor(Color.WHITE)
      textSize = 16f
      typeface = Typeface.DEFAULT_BOLD
      background = GradientDrawable().apply {
        setColor(Color.parseColor("#ef4444"))
        cornerRadius = 99f
      }
      layoutParams = LinearLayout.LayoutParams(0, 148, 1f).apply {
        marginEnd = 24
      }
      setOnClickListener { handleCut() }
    }
    cutBtn = cut

    val receive = Button(this).apply {
      text = "Receive"
      setTextColor(Color.BLACK)
      textSize = 16f
      typeface = Typeface.DEFAULT_BOLD
      background = GradientDrawable().apply {
        setColor(Color.parseColor("#72f534"))
        cornerRadius = 99f
      }
      layoutParams = LinearLayout.LayoutParams(0, 148, 1f).apply {
        marginStart = 24
      }
      setOnClickListener { handleReceive() }
    }
    receiveBtn = receive

    btnRow.addView(cut)
    btnRow.addView(receive)

    root.addView(badge)
    root.addView(st)
    root.addView(titleTv)
    root.addView(noteTv)
    root.addView(spacer)
    root.addView(btnRow)
    setContentView(root)
  }

  private fun dismissNotification() {
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (taskId.isNotEmpty()) {
      nm.cancel(taskId.hashCode())
    }
  }

  private fun handleReceive() {
    dismissNotification()
    statusView?.text = "Playing Voice Reminder..."
    receiveBtn?.visibility = View.GONE
    cutBtn?.text = "End Call"

    GoalCallAudioPlayer.playVoiceOrDefault(this, voiceUri, taskTitle) {
      runOnUiThread {
        statusView?.text = "Reminder Complete"
      }
    }
  }

  private fun handleCut() {
    dismissNotification()
    GoalCallAudioPlayer.stopAll(this)
    finishAndRemoveTask()
  }

  override fun onDestroy() {
    GoalCallAudioPlayer.stopAll(this)
    super.onDestroy()
  }
}
`;

const KOTLIN_ALARM_SCHEDULER = `package com.scrollmeter.mobile

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import org.json.JSONObject

object GoalAlarmScheduler {
  private const val PREFS_NAME = "scrollmeter_goal_alarms"

  fun schedule(
    context: Context,
    taskId: String,
    title: String,
    note: String,
    priority: String,
    triggerAtMs: Long,
    voiceUri: String
  ): Boolean {
    if (triggerAtMs <= System.currentTimeMillis()) return false

    saveAlarmRecord(context, taskId, title, note, priority, triggerAtMs, voiceUri)

    val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val intent = Intent(context, GoalAlarmReceiver::class.java).apply {
      putExtra("taskId", taskId)
      putExtra("title", title)
      putExtra("note", note)
      putExtra("priority", priority)
      putExtra("voiceUri", voiceUri)
    }

    val pending = PendingIntent.getBroadcast(
      context,
      taskId.hashCode(),
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    return try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !alarmManager.canScheduleExactAlarms()) {
        alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pending)
      } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pending)
      } else {
        alarmManager.setExact(AlarmManager.RTC_WAKEUP, triggerAtMs, pending)
      }
      true
    } catch (_: Exception) {
      false
    }
  }

  fun cancel(context: Context, taskId: String) {
    removeAlarmRecord(context, taskId)
    val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val intent = Intent(context, GoalAlarmReceiver::class.java)
    val pending = PendingIntent.getBroadcast(
      context,
      taskId.hashCode(),
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    alarmManager.cancel(pending)
    pending.cancel()
  }

  private fun saveAlarmRecord(
    context: Context,
    taskId: String,
    title: String,
    note: String,
    priority: String,
    triggerAtMs: Long,
    voiceUri: String
  ) {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val obj = JSONObject().apply {
      put("taskId", taskId)
      put("title", title)
      put("note", note)
      put("priority", priority)
      put("triggerAtMs", triggerAtMs)
      put("voiceUri", voiceUri)
    }
    prefs.edit().putString(taskId, obj.toString()).apply()
  }

  fun removeAlarmRecord(context: Context, taskId: String) {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    prefs.edit().remove(taskId).apply()
  }

  fun rescheduleAll(context: Context) {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val now = System.currentTimeMillis()
    val all = prefs.all
    for ((taskId, raw) in all) {
      val jsonStr = raw as? String ?: continue
      try {
        val obj = JSONObject(jsonStr)
        val triggerAt = obj.getLong("triggerAtMs")
        if (triggerAt > now) {
          schedule(
            context,
            taskId,
            obj.optString("title", "Goal Reminder"),
            obj.optString("note", ""),
            obj.optString("priority", "important"),
            triggerAt,
            obj.optString("voiceUri", "")
          )
        } else {
          removeAlarmRecord(context, taskId)
        }
      } catch (_: Exception) {}
    }
  }
}
`;

const KOTLIN_ALARM_RECEIVER = `package com.scrollmeter.mobile

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build

class GoalAlarmReceiver : BroadcastReceiver() {

  override fun onReceive(context: Context, intent: Intent) {
    val taskId = intent.getStringExtra("taskId") ?: return
    val title = intent.getStringExtra("title") ?: "Important Goal"
    val note = intent.getStringExtra("note") ?: ""
    val priority = intent.getStringExtra("priority") ?: "important"
    val voiceUri = intent.getStringExtra("voiceUri") ?: ""

    GoalAlarmScheduler.removeAlarmRecord(context, taskId)

    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

    if (priority == "medium") {
      val chId = "scrollmeter_goal_medium"
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val ch = NotificationChannel(chId, "Goal Reminders", NotificationManager.IMPORTANCE_HIGH)
        nm.createNotificationChannel(ch)
      }
      val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        Notification.Builder(context, chId)
      } else {
        @Suppress("DEPRECATION")
        Notification.Builder(context)
      }
      builder
        .setSmallIcon(android.R.drawable.ic_popup_reminder)
        .setContentTitle("Goal Reminder: $title")
        .setContentText(if (note.isNotEmpty()) note else "Scheduled Medium priority task")
        .setAutoCancel(true)
      nm.notify(taskId.hashCode(), builder.build())
      return
    }

    // Important priority -> Incoming Call Notification + Full-Screen Intent
    val callChannelId = "scrollmeter_goal_calls"
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val ch = NotificationChannel(callChannelId, "Goal Call Reminders", NotificationManager.IMPORTANCE_HIGH).apply {
        setSound(null, null)
        enableVibration(false)
        lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      }
      nm.createNotificationChannel(ch)
    }

    GoalCallAudioPlayer.startRinging(context)

    val fullScreenIntent = Intent(context, GoalCallActivity::class.java).apply {
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
      putExtra("taskId", taskId)
      putExtra("title", title)
      putExtra("note", note)
      putExtra("voiceUri", voiceUri)
    }
    val fullScreenPending = PendingIntent.getActivity(
      context,
      taskId.hashCode(),
      fullScreenIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val receiveIntent = Intent(context, GoalCallActionReceiver::class.java).apply {
      action = "ACTION_GOAL_RECEIVE"
      putExtra("taskId", taskId)
      putExtra("title", title)
      putExtra("note", note)
      putExtra("voiceUri", voiceUri)
    }
    val receivePending = PendingIntent.getBroadcast(
      context,
      (taskId + "_rec").hashCode(),
      receiveIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val cutIntent = Intent(context, GoalCallActionReceiver::class.java).apply {
      action = "ACTION_GOAL_CUT"
      putExtra("taskId", taskId)
    }
    val cutPending = PendingIntent.getBroadcast(
      context,
      (taskId + "_cut").hashCode(),
      cutIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(context, callChannelId)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(context)
    }

    builder
      .setSmallIcon(android.R.drawable.sym_call_incoming)
      .setContentTitle("Incoming Goal Call: $title")
      .setContentText(if (note.isNotEmpty()) note else "Tap Receive to hear your reminder")
      .setCategory(Notification.CATEGORY_CALL)
      .setOngoing(true)
      .setAutoCancel(false)
      .setFullScreenIntent(fullScreenPending, true)
      .setContentIntent(fullScreenPending)
      .addAction(Notification.Action.Builder(null, "Cut", cutPending).build())
      .addAction(Notification.Action.Builder(null, "Receive", receivePending).build())

    nm.notify(taskId.hashCode(), builder.build())
  }
}
`;

const KOTLIN_ACTION_RECEIVER = `package com.scrollmeter.mobile

import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class GoalCallActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val taskId = intent.getStringExtra("taskId") ?: ""
    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (taskId.isNotEmpty()) {
      nm.cancel(taskId.hashCode())
    }

    if (intent.action == "ACTION_GOAL_CUT") {
      GoalCallAudioPlayer.stopAll(context)
    } else if (intent.action == "ACTION_GOAL_RECEIVE") {
      val title = intent.getStringExtra("title") ?: "Important Goal"
      val note = intent.getStringExtra("note") ?: ""
      val voiceUri = intent.getStringExtra("voiceUri") ?: ""

      val callIntent = Intent(context, GoalCallActivity::class.java).apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        putExtra("taskId", taskId)
        putExtra("title", title)
        putExtra("note", note)
        putExtra("voiceUri", voiceUri)
        putExtra("autoReceive", true)
      }
      context.startActivity(callIntent)
    }
  }
}
`;

const KOTLIN_BOOT_RECEIVER = `package com.scrollmeter.mobile

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class GoalBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val action = intent.action ?: return
    if (
      action == Intent.ACTION_BOOT_COMPLETED ||
      action == Intent.ACTION_LOCKED_BOOT_COMPLETED ||
      action == Intent.ACTION_MY_PACKAGE_REPLACED
    ) {
      GoalAlarmScheduler.rescheduleAll(context)
    }
  }
}
`;

const KOTLIN_GOAL_MODULE = `package com.scrollmeter.mobile

import android.app.AlarmManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.*

class GoalAlarmModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "GoalAlarm"

  @ReactMethod
  fun scheduleTaskAlarm(
    taskId: String,
    title: String,
    note: String,
    priority: String,
    triggerAtMs: Double,
    voiceUri: String,
    promise: Promise
  ) {
    val ok = GoalAlarmScheduler.schedule(
      reactContext,
      taskId,
      title,
      note,
      priority,
      triggerAtMs.toLong(),
      voiceUri
    )
    promise.resolve(ok)
  }

  @ReactMethod
  fun cancelTaskAlarm(taskId: String, promise: Promise) {
    GoalAlarmScheduler.cancel(reactContext, taskId)
    promise.resolve(true)
  }

  @ReactMethod
  fun testIncomingCallNow(title: String, note: String, voiceUri: String, promise: Promise) {
    try {
      val intent = Intent(reactContext, GoalCallActivity::class.java).apply {
        flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        putExtra("taskId", "test_call")
        putExtra("title", title)
        putExtra("note", note)
        putExtra("voiceUri", voiceUri)
      }
      reactContext.startActivity(intent)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun checkPermissions(promise: Promise) {
    val map = Arguments.createMap()
    val nm = reactContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    val am = reactContext.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val pm = reactContext.getSystemService(Context.POWER_SERVICE) as PowerManager

    val notifOk = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      ContextCompat.checkSelfPermission(
        reactContext,
        android.Manifest.permission.POST_NOTIFICATIONS
      ) == PackageManager.PERMISSION_GRANTED
    } else {
      true
    }

    val exactOk = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      am.canScheduleExactAlarms()
    } else {
      true
    }

    val fullScreenOk = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      nm.canUseFullScreenIntent()
    } else {
      true
    }

    val batteryOk = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      pm.isIgnoringBatteryOptimizations(reactContext.packageName)
    } else {
      true
    }

    map.putBoolean("notificationsGranted", notifOk)
    map.putBoolean("exactAlarmGranted", exactOk)
    map.putBoolean("fullScreenIntentGranted", fullScreenOk)
    map.putBoolean("batteryOptimizationIgnored", batteryOk)
    promise.resolve(map)
  }

  @ReactMethod
  fun openExactAlarmSettings() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      val intent = Intent(
        Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
        Uri.parse("package:" + reactContext.packageName)
      ).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
      reactContext.startActivity(intent)
    }
  }

  @ReactMethod
  fun openFullScreenIntentSettings() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      val intent = Intent(
        Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
        Uri.parse("package:" + reactContext.packageName)
      ).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
      reactContext.startActivity(intent)
    }
  }

  @ReactMethod
  fun openNotificationSettings() {
    val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
      putExtra(Settings.EXTRA_APP_PACKAGE, reactContext.packageName)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    reactContext.startActivity(intent)
  }

  @ReactMethod
  fun openBatteryOptimizationSettings() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      val intent = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      reactContext.startActivity(intent)
    }
  }
}
`;

const KOTLIN_GOAL_PACKAGE = `package com.scrollmeter.mobile

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class GoalAlarmPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> {
    return listOf(GoalAlarmModule(reactContext))
  }

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> {
    return emptyList()
  }
}
`;

function withGoalCallReminders(config) {
  config = withAndroidManifest(config, async (cfg) => {
    const manifest = cfg.modResults.manifest;
    if (!manifest.$['xmlns:tools']) {
      manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    }

    const permissions = manifest['uses-permission'] || [];
    const needed = [
      'android.permission.SCHEDULE_EXACT_ALARM',
      'android.permission.USE_EXACT_ALARM',
      'android.permission.USE_FULL_SCREEN_INTENT',
      'android.permission.WAKE_LOCK',
      'android.permission.VIBRATE',
      'android.permission.RECEIVE_BOOT_COMPLETED',
      'android.permission.RECORD_AUDIO',
      'android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
    ];
    for (const name of needed) {
      if (!permissions.some((p) => p.$['android:name'] === name)) {
        permissions.push({ $: { 'android:name': name } });
      }
    }
    manifest['uses-permission'] = permissions;

    const app = manifest.application?.[0];
    if (app) {
      // Strictly disable Google/Android cloud backup so tasks & voices stay private on device
      app.$['android:allowBackup'] = 'false';
      app.$['android:fullBackupContent'] = 'false';
      app.$['tools:replace'] = 'android:allowBackup';

      app.activity = app.activity || [];
      if (!app.activity.some((a) => a.$['android:name'] === '.GoalCallActivity')) {
        app.activity.push({
          $: {
            'android:name': '.GoalCallActivity',
            'android:exported': 'false',
            'android:launchMode': 'singleInstance',
            'android:showWhenLocked': 'true',
            'android:turnScreenOn': 'true',
            'android:excludeFromRecents': 'true',
            'android:theme': '@android:style/Theme.DeviceDefault.NoActionBar',
          },
        });
      }

      app.receiver = app.receiver || [];
      if (!app.receiver.some((r) => r.$['android:name'] === '.GoalAlarmReceiver')) {
        app.receiver.push({
          $: { 'android:name': '.GoalAlarmReceiver', 'android:exported': 'false' },
        });
      }
      if (!app.receiver.some((r) => r.$['android:name'] === '.GoalCallActionReceiver')) {
        app.receiver.push({
          $: { 'android:name': '.GoalCallActionReceiver', 'android:exported': 'false' },
        });
      }
      if (!app.receiver.some((r) => r.$['android:name'] === '.GoalBootReceiver')) {
        app.receiver.push({
          $: {
            'android:name': '.GoalBootReceiver',
            'android:enabled': 'true',
            'android:exported': 'true',
          },
          'intent-filter': [
            {
              action: [
                { $: { 'android:name': 'android.intent.action.BOOT_COMPLETED' } },
                { $: { 'android:name': 'android.intent.action.LOCKED_BOOT_COMPLETED' } },
                { $: { 'android:name': 'android.intent.action.MY_PACKAGE_REPLACED' } },
              ],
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
      fs.writeFileSync(path.join(pkgDir, 'GoalCallAudioPlayer.kt'), KOTLIN_AUDIO_PLAYER, 'utf8');
      fs.writeFileSync(path.join(pkgDir, 'GoalCallActivity.kt'), KOTLIN_CALL_ACTIVITY, 'utf8');
      fs.writeFileSync(path.join(pkgDir, 'GoalAlarmScheduler.kt'), KOTLIN_ALARM_SCHEDULER, 'utf8');
      fs.writeFileSync(path.join(pkgDir, 'GoalAlarmReceiver.kt'), KOTLIN_ALARM_RECEIVER, 'utf8');
      fs.writeFileSync(path.join(pkgDir, 'GoalCallActionReceiver.kt'), KOTLIN_ACTION_RECEIVER, 'utf8');
      fs.writeFileSync(path.join(pkgDir, 'GoalBootReceiver.kt'), KOTLIN_BOOT_RECEIVER, 'utf8');
      fs.writeFileSync(path.join(pkgDir, 'GoalAlarmModule.kt'), KOTLIN_GOAL_MODULE, 'utf8');
      fs.writeFileSync(path.join(pkgDir, 'GoalAlarmPackage.kt'), KOTLIN_GOAL_PACKAGE, 'utf8');
      return cfg;
    },
  ]);

  config = withMainApplication(config, async (cfg) => {
    let contents = cfg.modResults.contents;
    if (!contents.includes('GoalAlarmPackage')) {
      if (contents.includes('PackageList(this).packages.apply')) {
        contents = contents.replace(
          'PackageList(this).packages.apply {',
          'PackageList(this).packages.apply {\n              add(GoalAlarmPackage())'
        );
      } else if (contents.includes('PackageList(this).packages')) {
        contents = contents.replace(
          'return PackageList(this).packages',
          'return PackageList(this).packages.apply {\n            add(GoalAlarmPackage())\n          }'
        );
      }
    }
    cfg.modResults.contents = contents;
    return cfg;
  });

  return config;
}

module.exports = withGoalCallReminders;
