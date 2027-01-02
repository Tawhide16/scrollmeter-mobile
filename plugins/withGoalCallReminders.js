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
    stopAll()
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

  fun stopAll() {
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

const KOTLIN_FOREGROUND_SERVICE = `package com.scrollmeter.mobile

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import java.util.LinkedList

data class QueuedGoalCall(
  val taskId: String,
  val title: String,
  val note: String,
  val voiceUri: String,
  val dateStr: String = "",
  val timeStr: String = "",
  val dueTasksJson: String = "[]"
)

class GoalCallForegroundService : Service() {

  companion object {
    const val ACTION_START_CALL = "com.scrollmeter.mobile.ACTION_START_CALL"
    const val ACTION_ANSWER_CALL = "com.scrollmeter.mobile.ACTION_ANSWER_CALL"
    const val ACTION_END_CALL = "com.scrollmeter.mobile.ACTION_END_CALL"
    const val ACTION_FINISH_CALL_SCREEN = "com.scrollmeter.mobile.ACTION_FINISH_CALL_SCREEN"
    const val CALL_NOTIFICATION_ID = 9401
    const val CALL_CHANNEL_ID = "scrollmeter_goal_calls"
    const val MISSED_CHANNEL_ID = "scrollmeter_goal_missed"
    private const val RING_TIMEOUT_MS = 45_000L
  }

  private val handler = Handler(Looper.getMainLooper())
  private val callQueue = LinkedList<QueuedGoalCall>()
  private var currentCall: QueuedGoalCall? = null
  private var timeoutRunnable: Runnable? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_START_CALL -> {
        val call = QueuedGoalCall(
          taskId = intent.getStringExtra("taskId") ?: "call_\${System.currentTimeMillis()}",
          title = intent.getStringExtra("title") ?: "Important Goal",
          note = intent.getStringExtra("note") ?: "",
          voiceUri = intent.getStringExtra("voiceUri") ?: "",
          dateStr = intent.getStringExtra("dateStr") ?: "",
          timeStr = intent.getStringExtra("timeStr") ?: "",
          dueTasksJson = intent.getStringExtra("dueTasksJson") ?: "[]"
        )
        if (currentCall == null) {
          beginCall(call)
        } else {
          // Handle two calls at the same time: queue the second call and notify user
          if (currentCall?.taskId != call.taskId && callQueue.none { it.taskId == call.taskId }) {
            callQueue.add(call)
            postMissedOrQueuedNotification(
              call.taskId.hashCode() + 1000,
              "Goal Call Waiting: \${call.title}",
              "Will ring as soon as the current call ends."
            )
          }
        }
      }
      ACTION_ANSWER_CALL -> {
        cancelTimeout()
        GoalCallAudioPlayer.stopRinging()
      }
      ACTION_END_CALL -> {
        cancelTimeout()
        GoalCallAudioPlayer.stopAll()
        sendFinishCallScreenBroadcast()
        advanceQueueOrStop()
      }
    }
    return START_NOT_STICKY
  }

  private fun beginCall(call: QueuedGoalCall) {
    currentCall = call
    ensureChannels()

    val fullScreenIntent = Intent(this, GoalCallActivity::class.java).apply {
      action = "com.scrollmeter.mobile.ACTION_OPEN_CALL_SCREEN"
      data = android.net.Uri.parse("scrollmeter://goalcall/\${call.taskId}/ring")
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
      putExtra("taskId", call.taskId)
      putExtra("title", call.title)
      putExtra("note", call.note)
      putExtra("voiceUri", call.voiceUri)
      putExtra("dateStr", call.dateStr)
      putExtra("timeStr", call.timeStr)
      putExtra("dueTasksJson", call.dueTasksJson)
      putExtra("autoReceive", false)
    }
    val fullScreenPending = PendingIntent.getActivity(
      this,
      call.taskId.hashCode(),
      fullScreenIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    // Fix #1: Receive MUST be PendingIntent.getActivity directly to GoalCallActivity with autoReceive=true
    val receiveActivityIntent = Intent(this, GoalCallActivity::class.java).apply {
      action = "com.scrollmeter.mobile.ACTION_AUTO_RECEIVE_CALL"
      data = android.net.Uri.parse("scrollmeter://goalcall/\${call.taskId}/receive")
      flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
      putExtra("taskId", call.taskId)
      putExtra("title", call.title)
      putExtra("note", call.note)
      putExtra("voiceUri", call.voiceUri)
      putExtra("dateStr", call.dateStr)
      putExtra("timeStr", call.timeStr)
      putExtra("dueTasksJson", call.dueTasksJson)
      putExtra("autoReceive", true)
    }
    val receivePending = PendingIntent.getActivity(
      this,
      (call.taskId + "_rec_act").hashCode(),
      receiveActivityIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val snoozeIntent = Intent(this, GoalCallActionReceiver::class.java).apply {
      action = "ACTION_GOAL_SNOOZE"
      putExtra("taskId", call.taskId)
      putExtra("title", call.title)
      putExtra("note", call.note)
      putExtra("voiceUri", call.voiceUri)
      putExtra("dueTasksJson", call.dueTasksJson)
    }
    val snoozePending = PendingIntent.getBroadcast(
      this,
      (call.taskId + "_snooze").hashCode(),
      snoozeIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(this, CALL_CHANNEL_ID)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(this)
    }

    val notification = builder
      .setSmallIcon(android.R.drawable.sym_call_incoming)
      .setContentTitle("Incoming Goal Call: \${call.title}")
      .setContentText(if (call.note.isNotEmpty()) call.note else "Tap Accept to hear your reminder")
      .setCategory(Notification.CATEGORY_CALL)
      .setOngoing(true)
      .setAutoCancel(false)
      .setFullScreenIntent(fullScreenPending, true)
      .setContentIntent(fullScreenPending)
      .addAction(Notification.Action.Builder(null, "Snooze", snoozePending).build())
      .addAction(Notification.Action.Builder(null, "Accept", receivePending).build())
      .build()

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(
        CALL_NOTIFICATION_ID,
        notification,
        ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
      )
    } else {
      startForeground(CALL_NOTIFICATION_ID, notification)
    }

    GoalCallAudioPlayer.startRinging(this)

    // 45-second timeout -> stop ringing, close call screen, post missed reminder
    cancelTimeout()
    val runnable = Runnable {
      val missed = currentCall
      GoalCallAudioPlayer.stopAll()
      sendFinishCallScreenBroadcast()
      if (missed != null) {
        postMissedOrQueuedNotification(
          missed.taskId.hashCode(),
          "Missed Goal Reminder: \${missed.title}",
          if (missed.note.isNotEmpty()) missed.note else "You missed your scheduled reminder call."
        )
      }
      advanceQueueOrStop()
    }
    timeoutRunnable = runnable
    handler.postDelayed(runnable, RING_TIMEOUT_MS)
  }

  private fun advanceQueueOrStop() {
    val next = callQueue.poll()
    if (next != null) {
      val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      nm.cancel(next.taskId.hashCode() + 1000)
      beginCall(next)
    } else {
      currentCall = null
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        stopForeground(STOP_FOREGROUND_REMOVE)
      } else {
        @Suppress("DEPRECATION")
        stopForeground(true)
      }
      stopSelf()
    }
  }

  private fun cancelTimeout() {
    timeoutRunnable?.let { handler.removeCallbacks(it) }
    timeoutRunnable = null
  }

  private fun sendFinishCallScreenBroadcast() {
    val closeIntent = Intent(ACTION_FINISH_CALL_SCREEN).apply {
      setPackage(packageName)
    }
    sendBroadcast(closeIntent)
  }

  private fun ensureChannels() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      val callCh = NotificationChannel(CALL_CHANNEL_ID, "Goal Call Reminders", NotificationManager.IMPORTANCE_HIGH).apply {
        setSound(null, null)
        enableVibration(false)
        lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      }
      nm.createNotificationChannel(callCh)

      val missedCh = NotificationChannel(MISSED_CHANNEL_ID, "Missed Goal Reminders", NotificationManager.IMPORTANCE_HIGH)
      nm.createNotificationChannel(missedCh)
    }
  }

  private fun postMissedOrQueuedNotification(id: Int, title: String, body: String) {
    ensureChannels()
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(this, MISSED_CHANNEL_ID)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(this)
    }
    builder
      .setSmallIcon(android.R.drawable.stat_notify_missed_call)
      .setContentTitle(title)
      .setContentText(body)
      .setAutoCancel(true)
    nm.notify(id, builder.build())
  }

  override fun onDestroy() {
    cancelTimeout()
    GoalCallAudioPlayer.stopAll()
    super.onDestroy()
  }
}
`;

const KOTLIN_CALL_ACTIVITY = `package com.scrollmeter.mobile

import android.app.Activity
import android.app.KeyguardManager
import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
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
  private var titleView: TextView? = null
  private var timeView: TextView? = null
  private var noteView: TextView? = null
  private var dueListView: LinearLayout? = null
  private var acceptBtn: Button? = null
  private var snoozeBtn: Button? = null
  private var doneBtn: Button? = null
  private var taskId: String = ""
  private var taskTitle: String = "Important Goal"
  private var taskNote: String = ""
  private var voiceUri: String = ""
  private var taskDateStr: String = ""
  private var taskTimeStr: String = ""
  private var dueTasksJson: String = "[]"

  private val closeReceiver = object : BroadcastReceiver() {
    override fun onReceive(context: Context?, intent: Intent?) {
      if (intent?.action == GoalCallForegroundService.ACTION_FINISH_CALL_SCREEN) {
        finishAndRemoveTask()
      }
    }
  }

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

    val filter = IntentFilter(GoalCallForegroundService.ACTION_FINISH_CALL_SCREEN)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      registerReceiver(closeReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
    } else {
      registerReceiver(closeReceiver, filter)
    }

    buildCallUi()
    applyIntentData(intent)
  }

  override fun onNewIntent(intent: Intent?) {
    super.onNewIntent(intent)
    if (intent != null) {
      setIntent(intent)
      applyIntentData(intent)
    }
  }

  private fun applyIntentData(intent: Intent?) {
    taskId = intent?.getStringExtra("taskId") ?: ""
    taskTitle = intent?.getStringExtra("title") ?: "Important Goal"
    taskNote = intent?.getStringExtra("note") ?: ""
    voiceUri = intent?.getStringExtra("voiceUri") ?: ""
    taskDateStr = intent?.getStringExtra("dateStr") ?: ""
    taskTimeStr = intent?.getStringExtra("timeStr") ?: ""
    dueTasksJson = intent?.getStringExtra("dueTasksJson") ?: "[]"
    val autoReceive = (intent?.getBooleanExtra("autoReceive", false) == true) ||
      (intent?.action == "com.scrollmeter.mobile.ACTION_AUTO_RECEIVE_CALL")

    titleView?.text = taskTitle
    val scheduledLabel = when {
      taskDateStr.isNotEmpty() && taskTimeStr.isNotEmpty() -> "Scheduled: $taskDateStr at $taskTimeStr"
      taskTimeStr.isNotEmpty() -> "Scheduled at $taskTimeStr"
      taskDateStr.isNotEmpty() -> "Date: $taskDateStr"
      else -> "Scheduled: Now"
    }
    timeView?.text = scheduledLabel
    noteView?.text = if (taskNote.isNotEmpty()) taskNote else "No extra requirement/note entered."

    renderDueTasksList()

    if (autoReceive) {
      handleAccept()
    } else {
      statusView?.text = "Incoming Reminder Call..."
      acceptBtn?.apply {
        visibility = View.VISIBLE
        text = "Accept"
        setTextColor(Color.BLACK)
        background = GradientDrawable().apply {
          setColor(Color.parseColor("#72f534"))
          cornerRadius = 99f
        }
        setOnClickListener { handleAccept() }
      }
      snoozeBtn?.visibility = View.VISIBLE
      doneBtn?.visibility = View.VISIBLE
      if (!GoalCallAudioPlayer.isRinging && !GoalCallAudioPlayer.isPlayingVoice) {
        GoalCallAudioPlayer.startRinging(this)
      }
    }
  }

  private fun renderDueTasksList() {
    val container = dueListView ?: return
    container.removeAllViews()
    try {
      val arr = org.json.JSONArray(dueTasksJson)
      if (arr.length() <= 1) {
        container.visibility = View.GONE
        return
      }
      container.visibility = View.VISIBLE
      val hdr = TextView(this).apply {
        text = "Also due at this time (\${arr.length()} tasks):"
        setTextColor(Color.parseColor("#72f534"))
        textSize = 13f
        typeface = Typeface.DEFAULT_BOLD
        setPadding(0, 16, 0, 8)
      }
      container.addView(hdr)
      for (i in 0 until arr.length()) {
        val item = arr.optJSONObject(i) ?: continue
        val tTitle = item.optString("title", "Task")
        val tNote = item.optString("note", "")
        val tTime = item.optString("timeStr", "")
        val row = TextView(this).apply {
          text = "• $tTitle" + (if (tTime.isNotEmpty()) " ($tTime)" else "") +
            (if (tNote.isNotEmpty()) "\\n  $tNote" else "")
          setTextColor(Color.parseColor("#e2e8f0"))
          textSize = 13f
          setPadding(16, 8, 16, 8)
        }
        container.addView(row)
      }
    } catch (_: Exception) {
      container.visibility = View.GONE
    }
  }

  private fun buildCallUi() {
    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER_HORIZONTAL
      setBackgroundColor(Color.parseColor("#101511"))
      setPadding(52, 120, 52, 80)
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
      textSize = 14f
      gravity = Gravity.CENTER
      setPadding(0, 36, 0, 8)
    }
    statusView = st

    val titleTv = TextView(this).apply {
      text = taskTitle
      setTextColor(Color.WHITE)
      textSize = 26f
      typeface = Typeface.DEFAULT_BOLD
      gravity = Gravity.CENTER
      setPadding(0, 12, 0, 8)
    }
    titleView = titleTv

    val timeTv = TextView(this).apply {
      text = ""
      setTextColor(Color.parseColor("#72f534"))
      textSize = 13f
      typeface = Typeface.DEFAULT_BOLD
      gravity = Gravity.CENTER
      setPadding(0, 0, 0, 18)
    }
    timeView = timeTv

    val scroll = android.widget.ScrollView(this).apply {
      layoutParams = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        0,
        1f
      ).apply {
        topMargin = 8
        bottomMargin = 24
      }
      background = GradientDrawable().apply {
        setColor(Color.parseColor("#172219"))
        cornerRadius = 24f
        setStroke(2, Color.parseColor("#233125"))
      }
      setPadding(28, 24, 28, 24)
    }

    val scrollInner = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
    }

    val reqLabel = TextView(this).apply {
      text = "WHAT YOU WANTED TO DO"
      setTextColor(Color.parseColor("#94a3b8"))
      textSize = 11f
      typeface = Typeface.DEFAULT_BOLD
      setPadding(0, 0, 0, 8)
    }

    val noteTv = TextView(this).apply {
      text = taskNote
      setTextColor(Color.parseColor("#f1f5f9"))
      textSize = 16f
      setLineSpacing(6f, 1.1f)
    }
    noteView = noteTv

    val dueList = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      visibility = View.GONE
      setPadding(0, 16, 0, 0)
    }
    dueListView = dueList

    scrollInner.addView(reqLabel)
    scrollInner.addView(noteTv)
    scrollInner.addView(dueList)
    scroll.addView(scrollInner)

    val topBtnRow = LinearLayout(this).apply {
      orientation = LinearLayout.HORIZONTAL
      gravity = Gravity.CENTER
      layoutParams = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        LinearLayout.LayoutParams.WRAP_CONTENT
      ).apply {
        bottomMargin = 18
      }
    }

    val snooze = Button(this).apply {
      text = "Snooze"
      setTextColor(Color.BLACK)
      textSize = 15f
      typeface = Typeface.DEFAULT_BOLD
      background = GradientDrawable().apply {
        setColor(Color.parseColor("#f59e0b"))
        cornerRadius = 99f
      }
      layoutParams = LinearLayout.LayoutParams(0, 132, 1f).apply {
        marginEnd = 14
      }
      setOnClickListener { handleSnooze() }
    }
    snoozeBtn = snooze

    val accept = Button(this).apply {
      text = "Accept"
      setTextColor(Color.BLACK)
      textSize = 15f
      typeface = Typeface.DEFAULT_BOLD
      background = GradientDrawable().apply {
        setColor(Color.parseColor("#72f534"))
        cornerRadius = 99f
      }
      layoutParams = LinearLayout.LayoutParams(0, 132, 1f).apply {
        marginStart = 14
      }
      setOnClickListener { handleAccept() }
    }
    acceptBtn = accept

    topBtnRow.addView(snooze)
    topBtnRow.addView(accept)

    val done = Button(this).apply {
      text = "Mark as done"
      setTextColor(Color.WHITE)
      textSize = 15f
      typeface = Typeface.DEFAULT_BOLD
      background = GradientDrawable().apply {
        setColor(Color.parseColor("#1e293b"))
        cornerRadius = 99f
        setStroke(2, Color.parseColor("#72f534"))
      }
      layoutParams = LinearLayout.LayoutParams(
        LinearLayout.LayoutParams.MATCH_PARENT,
        128
      )
      setOnClickListener { handleMarkAsDone() }
    }
    doneBtn = done

    root.addView(badge)
    root.addView(st)
    root.addView(titleTv)
    root.addView(timeTv)
    root.addView(scroll)
    root.addView(topBtnRow)
    root.addView(done)
    setContentView(root)
  }

  private fun dismissNotification() {
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    nm.cancel(GoalCallForegroundService.CALL_NOTIFICATION_ID)
    if (taskId.isNotEmpty()) {
      nm.cancel(taskId.hashCode())
    }
  }

  private fun recordPendingTaskUpdate(actionType: String, snoozeUntilMs: Long = 0L) {
    GoalAlarmScheduler.recordPendingTaskUpdate(this, taskId, actionType, snoozeUntilMs)
  }

  private fun handleAccept() {
    dismissNotification()
    val ansIntent = Intent(this, GoalCallForegroundService::class.java).apply {
      action = GoalCallForegroundService.ACTION_ANSWER_CALL
    }
    startService(ansIntent)

    statusView?.text = "Playing Voice Reminder..."
    acceptBtn?.apply {
      visibility = View.VISIBLE
      text = "End Call"
      setTextColor(Color.WHITE)
      background = GradientDrawable().apply {
        setColor(Color.parseColor("#dc2626"))
        cornerRadius = 99f
      }
      setOnClickListener { handleEndCall() }
    }

    val spokenText = if (taskNote.isNotEmpty()) "$taskTitle. $taskNote" else taskTitle
    GoalCallAudioPlayer.playVoiceOrDefault(this, voiceUri, spokenText) {
      runOnUiThread {
        statusView?.text = "Reminder Complete"
      }
    }
  }

  private fun handleEndCall() {
    dismissNotification()
    val endIntent = Intent(this, GoalCallForegroundService::class.java).apply {
      action = GoalCallForegroundService.ACTION_END_CALL
    }
    startService(endIntent)
    GoalCallAudioPlayer.stopAll()
    finishAndRemoveTask()
  }

  private fun handleSnooze() {
    dismissNotification()
    if (taskId.isNotEmpty()) {
      GoalAlarmScheduler.snoozeDueTasksFiveMinutes(
        this,
        taskId,
        taskTitle,
        taskNote,
        voiceUri,
        dueTasksJson
      )
    }
    val endIntent = Intent(this, GoalCallForegroundService::class.java).apply {
      action = GoalCallForegroundService.ACTION_END_CALL
    }
    startService(endIntent)
    GoalCallAudioPlayer.stopAll()
    finishAndRemoveTask()
  }

  private fun handleMarkAsDone() {
    dismissNotification()
    if (taskId.isNotEmpty()) {
      GoalAlarmScheduler.markDueTasksDone(this, taskId, dueTasksJson)
    }
    val endIntent = Intent(this, GoalCallForegroundService::class.java).apply {
      action = GoalCallForegroundService.ACTION_END_CALL
    }
    startService(endIntent)
    GoalCallAudioPlayer.stopAll()
    finishAndRemoveTask()
  }

  override fun onDestroy() {
    try {
      unregisterReceiver(closeReceiver)
    } catch (_: Exception) {}
    super.onDestroy()
  }
}
`;

const KOTLIN_ALARM_SCHEDULER = `package com.scrollmeter.mobile

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import org.json.JSONObject
import java.util.Calendar

object GoalAlarmScheduler {
  private const val PREFS_NAME = "scrollmeter_goal_alarms"

  fun computeLocalTriggerMs(dateStr: String, timeStr: String): Long? {
    val dParts = dateStr.split("-")
    val tParts = timeStr.split(":")
    if (dParts.size != 3 || tParts.size != 2) return null
    return try {
      val cal = Calendar.getInstance().apply {
        set(Calendar.YEAR, dParts[0].toInt())
        set(Calendar.MONTH, dParts[1].toInt() - 1)
        set(Calendar.DAY_OF_MONTH, dParts[2].toInt())
        set(Calendar.HOUR_OF_DAY, tParts[0].toInt())
        set(Calendar.MINUTE, tParts[1].toInt())
        set(Calendar.SECOND, 0)
        set(Calendar.MILLISECOND, 0)
      }
      cal.timeInMillis
    } catch (_: Exception) {
      null
    }
  }

  fun schedule(
    context: Context,
    taskId: String,
    title: String,
    note: String,
    priority: String,
    dateStr: String,
    timeStr: String,
    triggerAtMs: Long,
    voiceUri: String
  ): Boolean {
    if (triggerAtMs <= System.currentTimeMillis()) return false

    saveAlarmRecord(context, taskId, title, note, priority, dateStr, timeStr, triggerAtMs, voiceUri)

    val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val intent = Intent(context, GoalAlarmReceiver::class.java).apply {
      putExtra("taskId", taskId)
      putExtra("title", title)
      putExtra("note", note)
      putExtra("priority", priority)
      putExtra("dateStr", dateStr)
      putExtra("timeStr", timeStr)
      putExtra("voiceUri", voiceUri)
    }

    val pending = PendingIntent.getBroadcast(
      context,
      taskId.hashCode(),
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    return try {
      if (priority == "important") {
        // Fix #4: Use AlarmManager.setAlarmClock for Important tasks
        val showIntent = Intent(context, GoalCallActivity::class.java).apply {
          putExtra("taskId", taskId)
          putExtra("title", title)
          putExtra("note", note)
          putExtra("dateStr", dateStr)
          putExtra("timeStr", timeStr)
          putExtra("voiceUri", voiceUri)
        }
        val showPending = PendingIntent.getActivity(
          context,
          (taskId + "_show").hashCode(),
          showIntent,
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val clockInfo = AlarmManager.AlarmClockInfo(triggerAtMs, showPending)
        alarmManager.setAlarmClock(clockInfo, pending)
      } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !alarmManager.canScheduleExactAlarms()) {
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

  fun recordPendingTaskUpdate(
    context: Context,
    taskId: String,
    actionType: String,
    snoozeUntilMs: Long = 0L
  ) {
    if (taskId.isEmpty() || taskId.startsWith("test_call_")) return
    try {
      val prefs = context.getSharedPreferences("scrollmeter_pending_task_updates", Context.MODE_PRIVATE)
      val obj = JSONObject().apply {
        put("taskId", taskId)
        put("action", actionType)
        if (snoozeUntilMs > 0L) {
          put("snoozeUntilMs", snoozeUntilMs)
        }
        put("updatedAt", System.currentTimeMillis())
      }
      prefs.edit().putString(taskId, obj.toString()).apply()
    } catch (_: Exception) {}
  }

  fun snoozeFiveMinutes(
    context: Context,
    taskId: String,
    title: String,
    note: String,
    voiceUri: String
  ): Long {
    val snoozeMs = System.currentTimeMillis() + 5 * 60 * 1000L
    val cal = Calendar.getInstance().apply { timeInMillis = snoozeMs }
    val dStr = String.format(
      java.util.Locale.US,
      "%04d-%02d-%02d",
      cal.get(Calendar.YEAR),
      cal.get(Calendar.MONTH) + 1,
      cal.get(Calendar.DAY_OF_MONTH)
    )
    val tStr = String.format(
      java.util.Locale.US,
      "%02d:%02d",
      cal.get(Calendar.HOUR_OF_DAY),
      cal.get(Calendar.MINUTE)
    )
    if (taskId.isNotEmpty()) {
      schedule(context, taskId, title, note, "important", dStr, tStr, snoozeMs, voiceUri)
      recordPendingTaskUpdate(context, taskId, "snooze", snoozeMs)
    }
    return snoozeMs
  }

  fun snoozeDueTasksFiveMinutes(
    context: Context,
    primaryTaskId: String,
    primaryTitle: String,
    primaryNote: String,
    primaryVoiceUri: String,
    dueTasksJson: String?
  ): Long {
    val snoozeMs = System.currentTimeMillis() + 5 * 60 * 1000L
    val cal = Calendar.getInstance().apply { timeInMillis = snoozeMs }
    val dStr = String.format(
      java.util.Locale.US,
      "%04d-%02d-%02d",
      cal.get(Calendar.YEAR),
      cal.get(Calendar.MONTH) + 1,
      cal.get(Calendar.DAY_OF_MONTH)
    )
    val tStr = String.format(
      java.util.Locale.US,
      "%02d:%02d",
      cal.get(Calendar.HOUR_OF_DAY),
      cal.get(Calendar.MINUTE)
    )

    val handled = mutableSetOf<String>()
    if (!dueTasksJson.isNullOrEmpty()) {
      try {
        val arr = org.json.JSONArray(dueTasksJson)
        for (i in 0 until arr.length()) {
          val obj = arr.optJSONObject(i) ?: continue
          val id = obj.optString("id", "")
          if (id.isEmpty() || !handled.add(id)) continue
          val t = obj.optString("title", primaryTitle)
          val n = obj.optString("note", "")
          val v = obj.optString("voiceUri", if (id == primaryTaskId) primaryVoiceUri else "")
          schedule(context, id, t, n, "important", dStr, tStr, snoozeMs, v)
          recordPendingTaskUpdate(context, id, "snooze", snoozeMs)
        }
      } catch (_: Exception) {}
    }

    if (primaryTaskId.isNotEmpty() && handled.add(primaryTaskId)) {
      schedule(context, primaryTaskId, primaryTitle, primaryNote, "important", dStr, tStr, snoozeMs, primaryVoiceUri)
      recordPendingTaskUpdate(context, primaryTaskId, "snooze", snoozeMs)
    }
    return snoozeMs
  }

  fun markDueTasksDone(
    context: Context,
    primaryTaskId: String,
    dueTasksJson: String?
  ) {
    val handled = mutableSetOf<String>()
    if (!dueTasksJson.isNullOrEmpty()) {
      try {
        val arr = org.json.JSONArray(dueTasksJson)
        for (i in 0 until arr.length()) {
          val obj = arr.optJSONObject(i) ?: continue
          val id = obj.optString("id", "")
          if (id.isEmpty() || !handled.add(id)) continue
          cancel(context, id)
          recordPendingTaskUpdate(context, id, "done")
        }
      } catch (_: Exception) {}
    }

    if (primaryTaskId.isNotEmpty() && handled.add(primaryTaskId)) {
      cancel(context, primaryTaskId)
      recordPendingTaskUpdate(context, primaryTaskId, "done")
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
    dateStr: String,
    timeStr: String,
    triggerAtMs: Long,
    voiceUri: String
  ) {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val obj = JSONObject().apply {
      put("taskId", taskId)
      put("title", title)
      put("note", note)
      put("priority", priority)
      put("dateStr", dateStr)
      put("timeStr", timeStr)
      put("triggerAtMs", triggerAtMs)
      put("voiceUri", voiceUri)
    }
    prefs.edit().putString(taskId, obj.toString()).apply()
  }

  fun removeAlarmRecord(context: Context, taskId: String) {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    prefs.edit().remove(taskId).apply()
  }

  fun rescheduleAll(context: Context, notifyMissed: Boolean) {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val now = System.currentTimeMillis()
    val all = prefs.all
    for ((taskId, raw) in all) {
      val jsonStr = raw as? String ?: continue
      try {
        val obj = JSONObject(jsonStr)
        val dateStr = obj.optString("dateStr", "")
        val timeStr = obj.optString("timeStr", "")
        val title = obj.optString("title", "Goal Reminder")
        val note = obj.optString("note", "")
        val priority = obj.optString("priority", "important")
        val voiceUri = obj.optString("voiceUri", "")

        val triggerAt = if (dateStr.isNotEmpty() && timeStr.isNotEmpty()) {
          computeLocalTriggerMs(dateStr, timeStr) ?: obj.getLong("triggerAtMs")
        } else {
          obj.getLong("triggerAtMs")
        }

        if (triggerAt > now) {
          schedule(context, taskId, title, note, priority, dateStr, timeStr, triggerAt, voiceUri)
        } else {
          removeAlarmRecord(context, taskId)
          if (notifyMissed) {
            postMissedBootNotification(context, taskId, title, timeStr)
          }
        }
      } catch (_: Exception) {}
    }
  }

  private fun postMissedBootNotification(
    context: Context,
    taskId: String,
    title: String,
    timeStr: String
  ) {
    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    val chId = GoalCallForegroundService.MISSED_CHANNEL_ID
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val ch = NotificationChannel(chId, "Missed Goal Reminders", NotificationManager.IMPORTANCE_HIGH)
      nm.createNotificationChannel(ch)
    }
    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      android.app.Notification.Builder(context, chId)
    } else {
      @Suppress("DEPRECATION")
      android.app.Notification.Builder(context)
    }
    val timeText = if (timeStr.isNotEmpty()) " (scheduled at $timeStr)" else ""
    builder
      .setSmallIcon(android.R.drawable.stat_notify_missed_call)
      .setContentTitle("Missed Goal Reminder: $title")
      .setContentText("Your reminder passed while the phone was off$timeText.")
      .setAutoCancel(true)
    nm.notify(taskId.hashCode(), builder.build())
  }
}
`;

const KOTLIN_ALARM_RECEIVER = `package com.scrollmeter.mobile

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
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
    val dateStr = intent.getStringExtra("dateStr") ?: ""
    val timeStr = intent.getStringExtra("timeStr") ?: ""

    // Collect all important tasks scheduled at the same dateStr & timeStr before removing record
    val dueArray = org.json.JSONArray()
    val seenIds = mutableSetOf<String>()
    val primaryObj = org.json.JSONObject().apply {
      put("id", taskId)
      put("title", title)
      put("note", note)
      put("dateStr", dateStr)
      put("timeStr", timeStr)
      put("voiceUri", voiceUri)
    }
    dueArray.put(primaryObj)
    seenIds.add(taskId)

    if (priority == "important" && dateStr.isNotEmpty() && timeStr.isNotEmpty()) {
      val prefs = context.getSharedPreferences("scrollmeter_goal_alarms", Context.MODE_PRIVATE)
      for ((_, raw) in prefs.all) {
        val str = raw as? String ?: continue
        try {
          val obj = org.json.JSONObject(str)
          val otherId = obj.optString("taskId", "")
          val otherPriority = obj.optString("priority", "important")
          val otherDate = obj.optString("dateStr", "")
          val otherTime = obj.optString("timeStr", "")
          if (
            otherId.isNotEmpty() &&
            !seenIds.contains(otherId) &&
            otherPriority == "important" &&
            otherDate == dateStr &&
            otherTime == timeStr
          ) {
            seenIds.add(otherId)
            dueArray.put(org.json.JSONObject().apply {
              put("id", otherId)
              put("title", obj.optString("title", "Important Goal"))
              put("note", obj.optString("note", ""))
              put("dateStr", otherDate)
              put("timeStr", otherTime)
              put("voiceUri", obj.optString("voiceUri", ""))
            })
          }
        } catch (_: Exception) {}
      }
    }

    GoalAlarmScheduler.removeAlarmRecord(context, taskId)

    if (priority == "medium") {
      val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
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

    // Important priority -> start Foreground Service for ringing + 45s timeout + call notification
    val svcIntent = Intent(context, GoalCallForegroundService::class.java).apply {
      action = GoalCallForegroundService.ACTION_START_CALL
      putExtra("taskId", taskId)
      putExtra("title", title)
      putExtra("note", note)
      putExtra("voiceUri", voiceUri)
      putExtra("dateStr", dateStr)
      putExtra("timeStr", timeStr)
      putExtra("dueTasksJson", dueArray.toString())
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      context.startForegroundService(svcIntent)
    } else {
      context.startService(svcIntent)
    }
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
    nm.cancel(GoalCallForegroundService.CALL_NOTIFICATION_ID)
    if (taskId.isNotEmpty()) {
      nm.cancel(taskId.hashCode())
    }

    if (intent.action == "ACTION_GOAL_SNOOZE") {
      val title = intent.getStringExtra("title") ?: "Important Goal"
      val note = intent.getStringExtra("note") ?: ""
      val voiceUri = intent.getStringExtra("voiceUri") ?: ""
      val dueTasksJson = intent.getStringExtra("dueTasksJson")
      if (taskId.isNotEmpty()) {
        GoalAlarmScheduler.snoozeDueTasksFiveMinutes(
          context,
          taskId,
          title,
          note,
          voiceUri,
          dueTasksJson
        )
      }
      val endIntent = Intent(context, GoalCallForegroundService::class.java).apply {
        action = GoalCallForegroundService.ACTION_END_CALL
      }
      context.startService(endIntent)
      GoalCallAudioPlayer.stopAll()
      val closeIntent = Intent(GoalCallForegroundService.ACTION_FINISH_CALL_SCREEN).apply {
        setPackage(context.packageName)
      }
      context.sendBroadcast(closeIntent)
      return
    }

    if (intent.action == "ACTION_GOAL_CUT") {
      // Fix #1: Stop foreground service, stop ringing, and close any open GoalCallActivity
      val endIntent = Intent(context, GoalCallForegroundService::class.java).apply {
        action = GoalCallForegroundService.ACTION_END_CALL
      }
      context.startService(endIntent)
      GoalCallAudioPlayer.stopAll()
      val closeIntent = Intent(GoalCallForegroundService.ACTION_FINISH_CALL_SCREEN).apply {
        setPackage(context.packageName)
      }
      context.sendBroadcast(closeIntent)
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
    val isBoot =
      action == Intent.ACTION_BOOT_COMPLETED ||
      action == Intent.ACTION_LOCKED_BOOT_COMPLETED ||
      action == Intent.ACTION_MY_PACKAGE_REPLACED
    val isTimeChange =
      action == Intent.ACTION_TIME_CHANGED ||
      action == Intent.ACTION_TIMEZONE_CHANGED

    if (isBoot || isTimeChange) {
      GoalAlarmScheduler.rescheduleAll(context, notifyMissed = isBoot)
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
    dateStr: String,
    timeStr: String,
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
      dateStr,
      timeStr,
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
      val now = java.util.Calendar.getInstance()
      val dateStr = String.format(
        java.util.Locale.US,
        "%04d-%02d-%02d",
        now.get(java.util.Calendar.YEAR),
        now.get(java.util.Calendar.MONTH) + 1,
        now.get(java.util.Calendar.DAY_OF_MONTH)
      )
      val timeStr = String.format(
        java.util.Locale.US,
        "%02d:%02d",
        now.get(java.util.Calendar.HOUR_OF_DAY),
        now.get(java.util.Calendar.MINUTE)
      )
      val testId = "test_call_\${System.currentTimeMillis()}"
      val dueArr = org.json.JSONArray().apply {
        put(org.json.JSONObject().apply {
          put("id", testId)
          put("title", title)
          put("note", note)
          put("dateStr", dateStr)
          put("timeStr", timeStr)
        })
      }
      val svcIntent = Intent(reactContext, GoalCallForegroundService::class.java).apply {
        action = GoalCallForegroundService.ACTION_START_CALL
        putExtra("taskId", testId)
        putExtra("title", title)
        putExtra("note", note)
        putExtra("voiceUri", voiceUri)
        putExtra("dateStr", dateStr)
        putExtra("timeStr", timeStr)
        putExtra("dueTasksJson", dueArr.toString())
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        reactContext.startForegroundService(svcIntent)
      } else {
        reactContext.startService(svcIntent)
      }
      promise.resolve(true)
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  @ReactMethod
  fun consumePendingTaskUpdates(promise: Promise) {
    try {
      val prefs = reactContext.getSharedPreferences(
        "scrollmeter_pending_task_updates",
        Context.MODE_PRIVATE
      )
      val arr = Arguments.createArray()
      for ((_, raw) in prefs.all) {
        val str = raw as? String ?: continue
        try {
          val obj = org.json.JSONObject(str)
          val item = Arguments.createMap()
          item.putString("taskId", obj.optString("taskId", ""))
          item.putString("action", obj.optString("action", ""))
          if (obj.has("snoozeUntilMs")) {
            item.putDouble("snoozeUntilMs", obj.optDouble("snoozeUntilMs", 0.0))
          }
          arr.pushMap(item)
        } catch (_: Exception) {}
      }
      if (prefs.all.isNotEmpty()) {
        prefs.edit().clear().apply()
      }
      promise.resolve(arr)
    } catch (_: Exception) {
      promise.resolve(Arguments.createArray())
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
      try {
        val directIntent = Intent(
          Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
          Uri.parse("package:" + reactContext.packageName)
        ).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
        reactContext.startActivity(directIntent)
      } catch (_: Exception) {
        val fallback = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        reactContext.startActivity(fallback)
      }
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
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
    ];
    for (const name of needed) {
      if (!permissions.some((p) => p.$['android:name'] === name)) {
        permissions.push({ $: { 'android:name': name } });
      }
    }
    manifest['uses-permission'] = permissions;

    const app = manifest.application?.[0];
    if (app) {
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

      app.service = app.service || [];
      if (!app.service.some((s) => s.$['android:name'] === '.GoalCallForegroundService')) {
        app.service.push({
          $: {
            'android:name': '.GoalCallForegroundService',
            'android:exported': 'false',
            'android:foregroundServiceType': 'mediaPlayback',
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
                { $: { 'android:name': 'android.intent.action.TIME_SET' } },
                { $: { 'android:name': 'android.intent.action.TIMEZONE_CHANGED' } },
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
      fs.writeFileSync(path.join(pkgDir, 'GoalCallForegroundService.kt'), KOTLIN_FOREGROUND_SERVICE, 'utf8');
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
