package expo.modules.lightmonitor

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import androidx.core.app.NotificationCompat
import org.json.JSONObject
import java.util.Calendar

data class LightAlarm(
  val id: String,
  val label: String,
  val startMin: Int,
  val endMin: Int,
  val repeatDays: List<Int>,
  val soundUri: String?,
  val nfcUid: String?
)

class LightMonitorService : Service(), SensorEventListener {

  companion object {
    const val ACTION_START = "expo.modules.lightmonitor.START"
    const val ACTION_STOP = "expo.modules.lightmonitor.STOP"
    const val ACTION_WAKE_CHECK = "expo.modules.lightmonitor.WAKE_CHECK"
    const val EXTRA_CONFIG = "config"

    private const val CHANNEL_ID = "light-monitor"
    private const val ALARM_CHANNEL_ID = "light-monitor-alarm"
    private const val NOTIF_ID = 7731
    private const val WAKE_REQ_CODE = 7732
    private const val PREFS = "light_monitor_prefs"
    private const val KEY_CONFIG = "config_json"

    // Shared state read by LightAlarmActivity.
    @Volatile var latestLux: Float = -1f
    @Volatile var thresholdLux: Float = 15f
    @Volatile var ringing: Boolean = false
    @Volatile var ringingLabel: String = ""
    // NFC dismissal: when non-null the ringing alarm also needs this chip tapped.
    @Volatile var requiredNfcUid: String? = null
    @Volatile var nfcTapped: Boolean = false
    // Called by LightAlarmActivity when a tag is read; marks it tapped on match.
    fun reportNfcUid(uid: String) {
      val req = requiredNfcUid ?: return
      if (uid.equals(req, ignoreCase = true)) nfcTapped = true
    }
    // Activity registers this so it can auto-finish the moment the alarm stops.
    @Volatile var onAlarmStopped: (() -> Unit)? = null

    fun savedConfig(ctx: Context): String? =
      ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_CONFIG, null)
  }

  private var sensorManager: SensorManager? = null
  private var lightSensor: Sensor? = null
  private val handler = Handler(Looper.getMainLooper())
  private var cpuWakeLock: PowerManager.WakeLock? = null
  private var screenWakeLock: PowerManager.WakeLock? = null
  private var mediaPlayer: MediaPlayer? = null
  private var vibrator: Vibrator? = null
  private var audioManager: AudioManager? = null

  private var alarms: List<LightAlarm> = emptyList()
  private var wakeToSample: Boolean = false
  private var currentAlarmId: String? = null
  private var lastSampleWake: Long = 0L

  // Tilt + touch gate (Vincent's spec, 2026-11-01): while the phone is tilted
  // 45-90 degrees AND was interacted with in the last tiltIdleSec seconds, a
  // dark reading is the tilt, not the room - it cannot start the alarm.
  private var gravitySensor: Sensor? = null
  @Volatile private var latestTiltDeg: Float = -1f
  private var lastInteractMs: Long = 0L
  private var sampleWakeUntilMs: Long = 0L
  private var tiltGateEnabled: Boolean = true
  private var tiltIdleSec: Long = 20L

  private val loop = object : Runnable {
    override fun run() {
      try {
        evaluate()
      } catch (_: Throwable) {
      }
      handler.postDelayed(this, 2000)
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    sensorManager = getSystemService(Context.SENSOR_SERVICE) as? SensorManager
    lightSensor = sensorManager?.getDefaultSensor(Sensor.TYPE_LIGHT)
    gravitySensor = sensorManager?.getDefaultSensor(Sensor.TYPE_GRAVITY)
      ?: sensorManager?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
    audioManager = getSystemService(Context.AUDIO_SERVICE) as? AudioManager
    vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      (getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager)?.defaultVibrator
    } else {
      @Suppress("DEPRECATION")
      getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
    }
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_STOP -> {
        cancelExactWindowWake()
        stopAlarm()
        stopSelf()
        return START_NOT_STICKY
      }
      else -> {
        val cfg = intent?.getStringExtra(EXTRA_CONFIG) ?: savedConfig(this)
        if (cfg != null) {
          persist(cfg)
          parseConfig(cfg)
        }
        startForegroundSafely()
        acquireCpuLock()
        lightSensor?.let {
          sensorManager?.registerListener(this, it, SensorManager.SENSOR_DELAY_NORMAL)
        }
        gravitySensor?.let {
          sensorManager?.registerListener(this, it, SensorManager.SENSOR_DELAY_NORMAL)
        }
        scheduleNextWindowWake()
        handler.removeCallbacks(loop)
        handler.post(loop)
      }
    }
    return START_STICKY
  }

  private fun persist(cfg: String) {
    getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY_CONFIG, cfg).apply()
  }

  private fun parseConfig(cfg: String) {
    try {
      val root = JSONObject(cfg)
      thresholdLux = root.optDouble("thresholdLux", 15.0).toFloat()
      wakeToSample = root.optBoolean("wakeToSample", false)
      tiltGateEnabled = root.optBoolean("tiltGateEnabled", true)
      tiltIdleSec = root.optLong("tiltIdleSec", 20L)
      val arr = root.optJSONArray("alarms")
      val list = ArrayList<LightAlarm>()
      if (arr != null) {
        for (i in 0 until arr.length()) {
          val a = arr.getJSONObject(i)
          val days = ArrayList<Int>()
          a.optJSONArray("repeatDays")?.let { d ->
            for (j in 0 until d.length()) days.add(d.getInt(j))
          }
          list.add(
            LightAlarm(
              id = a.getString("id"),
              label = a.optString("label", ""),
              startMin = a.optInt("startHour") * 60 + a.optInt("startMinute"),
              endMin = a.optInt("endHour") * 60 + a.optInt("endMinute"),
              repeatDays = days,
              soundUri = if (a.isNull("soundUri")) null else a.optString("soundUri", null),
              nfcUid = if (a.isNull("nfcUid")) null else a.optString("nfcUid", null)
            )
          )
        }
      }
      alarms = list
    } catch (_: Throwable) {
    }
  }

  private fun scheduleNextWindowWake() {
    val am = getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
    val pi = wakePendingIntent()
    am.cancel(pi)

    val now = Calendar.getInstance()
    val nowMs = now.timeInMillis
    var earliestMs: Long? = null

    for (a in alarms) {
      if (a.endMin <= a.startMin) continue
      for (dayOffset in 0..7) {
        val cand = Calendar.getInstance().apply {
          timeInMillis = nowMs
          add(Calendar.DAY_OF_YEAR, dayOffset)
          set(Calendar.HOUR_OF_DAY, a.startMin / 60)
          set(Calendar.MINUTE, a.startMin % 60)
          set(Calendar.SECOND, 0)
          set(Calendar.MILLISECOND, 0)
        }
        val dow = cand.get(Calendar.DAY_OF_WEEK) - 1
        val dayOk = a.repeatDays.isEmpty() || a.repeatDays.contains(dow)
        if (dayOk && cand.timeInMillis > nowMs) {
          if (earliestMs == null || cand.timeInMillis < earliestMs) {
            earliestMs = cand.timeInMillis
          }
          break
        }
      }
    }

    val targetMs = earliestMs ?: return
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        if (am.canScheduleExactAlarms()) {
          am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, targetMs, pi)
        } else {
          am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, targetMs, pi)
        }
      } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, targetMs, pi)
      } else {
        am.setExact(AlarmManager.RTC_WAKEUP, targetMs, pi)
      }
    } catch (_: Throwable) {
    }
  }

  private fun cancelExactWindowWake() {
    try {
      val am = getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
      am.cancel(wakePendingIntent())
    } catch (_: Throwable) {
    }
  }

  private fun wakePendingIntent(): PendingIntent {
    val intent = Intent(this, LightMonitorService::class.java).apply {
      action = ACTION_WAKE_CHECK
    }
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      PendingIntent.getForegroundService(this, WAKE_REQ_CODE, intent, flags)
    } else {
      PendingIntent.getService(this, WAKE_REQ_CODE, intent, flags)
    }
  }

  private fun activeAlarm(now: Calendar): LightAlarm? {
    val dow = now.get(Calendar.DAY_OF_WEEK) - 1 // 0=Sun..6=Sat
    val cur = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE)
    for (a in alarms) {
      if (a.endMin <= a.startMin) continue
      val dayOk = a.repeatDays.isEmpty() || a.repeatDays.contains(dow)
      if (dayOk && cur >= a.startMin && cur < a.endMin) return a
    }
    return null
  }

  private fun evaluate() {
    val now = Calendar.getInstance()
    val active = activeAlarm(now)
    val nowMs = System.currentTimeMillis()
    // The screen being awake counts as the user interacting with the phone -
    // except while our own wake-to-sample pulse is the thing lighting it.
    if (isScreenOnInteractive(nowMs)) lastInteractMs = nowMs

    // Option B: periodically light the screen so the sensor reports while dark.
    if (wakeToSample && active != null && isScreenOff()) {
      val t = System.currentTimeMillis()
      if (lastSampleWake == 0L || t - lastSampleWake > 60_000L) {
        lastSampleWake = t
        acquireScreenWakeFor(5000)
      }
    }

    if (ringing) {
      // Keep the alarm stream pinned at max so the volume buttons can't turn it
      // down while the alarm is going off.
      maxAlarmVolume()
      val stillActive = active != null && active.id == currentAlarmId
      val lit = latestLux >= 0f && latestLux >= thresholdLux
      val nfcOk = requiredNfcUid == null || nfcTapped
      if (!stillActive || (lit && nfcOk)) stopAlarm()
      return
    }

    if (active != null && latestLux >= 0f && latestLux < thresholdLux) {
      if (!tiltGateBlocks(nowMs)) startAlarm(active)
    }
  }

  // The gate blocks only inside the 45-90 degree tilt zone and only while the
  // phone was interacted with less than tiltIdleSec ago. Everywhere else the
  // light reading is trusted exactly as before. The gate can only PREVENT a
  // start; it never stops an alarm that is already ringing.
  private fun tiltGateBlocks(nowMs: Long): Boolean {
    if (!tiltGateEnabled) return false
    val tilt = latestTiltDeg
    if (tilt < 45f || tilt > 90f) return false
    return nowMs - lastInteractMs < tiltIdleSec * 1000L
  }

  private fun isScreenOnInteractive(nowMs: Long): Boolean {
    if (nowMs < sampleWakeUntilMs) return false
    val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return false
    return pm.isInteractive
  }

  private fun startAlarm(a: LightAlarm) {
    currentAlarmId = a.id
    ringing = true
    ringingLabel = a.label
    requiredNfcUid = a.nfcUid
    nfcTapped = false
    maxAlarmVolume()
    playSound(a.soundUri)
    startVibration()
    val i = Intent(this, LightAlarmActivity::class.java).apply {
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    }
    try {
      startActivity(i)
    } catch (_: Throwable) {
    }
    updateNotification(true)
  }

  private fun stopAlarm() {
    ringing = false
    currentAlarmId = null
    requiredNfcUid = null
    nfcTapped = false
    stopSound()
    stopVibration()
    onAlarmStopped?.invoke()
    updateNotification(false)
  }

  private fun playSound(soundUri: String?) {
    stopSound()
    try {
      val uri: Uri = if (!soundUri.isNullOrEmpty()) Uri.parse(soundUri)
      else RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
        ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
      mediaPlayer = MediaPlayer().apply {
        setAudioAttributes(
          AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()
        )
        setDataSource(this@LightMonitorService, uri)
        isLooping = true
        prepare()
        start()
      }
    } catch (_: Throwable) {
    }
  }

  private fun stopSound() {
    try {
      mediaPlayer?.stop()
      mediaPlayer?.release()
    } catch (_: Throwable) {
    }
    mediaPlayer = null
  }

  private fun startVibration() {
    try {
      val pattern = longArrayOf(0, 600, 400, 600)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        vibrator?.vibrate(VibrationEffect.createWaveform(pattern, 0))
      } else {
        @Suppress("DEPRECATION")
        vibrator?.vibrate(pattern, 0)
      }
    } catch (_: Throwable) {
    }
  }

  private fun stopVibration() {
    try {
      vibrator?.cancel()
    } catch (_: Throwable) {
    }
  }

  private fun maxAlarmVolume() {
    try {
      audioManager?.let {
        val max = it.getStreamMaxVolume(AudioManager.STREAM_ALARM)
        if (it.getStreamVolume(AudioManager.STREAM_ALARM) < max) {
          it.setStreamVolume(AudioManager.STREAM_ALARM, max, 0)
        }
      }
    } catch (_: Throwable) {
    }
  }

  private fun isScreenOff(): Boolean {
    val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return false
    return !pm.isInteractive
  }

  @Suppress("DEPRECATION")
  private fun acquireScreenWakeFor(ms: Long) {
    try {
      val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return
      val wl = pm.newWakeLock(
        PowerManager.SCREEN_BRIGHT_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP,
        "lightmonitor:sample"
      )
      wl.acquire(ms)
      sampleWakeUntilMs = System.currentTimeMillis() + ms
      screenWakeLock = wl
      handler.postDelayed({
        try {
          if (wl.isHeld) wl.release()
        } catch (_: Throwable) {
        }
      }, ms)
    } catch (_: Throwable) {
    }
  }

  private fun acquireCpuLock() {
    if (cpuWakeLock?.isHeld == true) return
    try {
      val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return
      cpuWakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "lightmonitor:cpu").apply {
        setReferenceCounted(false)
        acquire()
      }
    } catch (_: Throwable) {
    }
  }

  private fun startForegroundSafely() {
    createChannel()
    val notif = buildNotification(false)
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
      } else {
        startForeground(NOTIF_ID, notif)
      }
    } catch (_: Throwable) {
      startForeground(NOTIF_ID, notif)
    }
  }

  private fun updateNotification(alarm: Boolean) {
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
    nm?.notify(NOTIF_ID, buildNotification(alarm))
  }

  private fun buildNotification(alarm: Boolean): Notification {
    val title = if (alarm) "LIGHTS OFF — ALARM ACTIVE" else "Morning light monitor active"
    val body = if (alarm) "Turn the lights on to stop the alarm"
    else "Watching the room light during your alarm windows"
    val builder = NotificationCompat.Builder(this, if (alarm) ALARM_CHANNEL_ID else CHANNEL_ID)
      .setContentTitle(title)
      .setContentText(body)
      .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
      .setOngoing(true)
      .setPriority(if (alarm) NotificationCompat.PRIORITY_MAX else NotificationCompat.PRIORITY_LOW)

    if (alarm) {
      val fullScreenIntent = Intent(this, LightAlarmActivity::class.java).apply {
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
      }
      val fullScreenPendingIntent = PendingIntent.getActivity(
        this,
        0,
        fullScreenIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
      )
      builder
        .setCategory(NotificationCompat.CATEGORY_ALARM)
        .setFullScreenIntent(fullScreenPendingIntent, true)
    }

    return builder.build()
  }

  private fun createChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    if (nm.getNotificationChannel(CHANNEL_ID) == null) {
      val ch = NotificationChannel(
        CHANNEL_ID,
        "Light Monitor",
        NotificationManager.IMPORTANCE_LOW
      )
      ch.setShowBadge(false)
      nm.createNotificationChannel(ch)
    }
    if (nm.getNotificationChannel(ALARM_CHANNEL_ID) == null) {
      val alarmCh = NotificationChannel(
        ALARM_CHANNEL_ID,
        "Light Monitor Alarm",
        NotificationManager.IMPORTANCE_HIGH
      )
      alarmCh.setBypassDnd(true)
      nm.createNotificationChannel(alarmCh)
    }
  }

  override fun onSensorChanged(event: SensorEvent?) {
    val e = event ?: return
    when (e.sensor?.type) {
      Sensor.TYPE_LIGHT -> {
        latestLux = e.values.firstOrNull() ?: latestLux
      }
      Sensor.TYPE_GRAVITY, Sensor.TYPE_ACCELEROMETER -> {
        val x = e.values.getOrNull(0) ?: return
        val y = e.values.getOrNull(1) ?: return
        val z = e.values.getOrNull(2) ?: return
        val mag = Math.sqrt((x * x + y * y + z * z).toDouble()).toFloat()
        if (mag > 0.5f) {
          // 0 deg = lying flat (face up or down), 90 deg = standing upright.
          val ratio = (Math.abs(z) / mag).coerceIn(0f, 1f)
          latestTiltDeg = Math.toDegrees(Math.acos(ratio.toDouble())).toFloat()
        }
      }
    }
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}

  override fun onDestroy() {
    super.onDestroy()
    handler.removeCallbacks(loop)
    cancelExactWindowWake()
    stopAlarm()
    try {
      sensorManager?.unregisterListener(this)
    } catch (_: Throwable) {
    }
    try {
      if (cpuWakeLock?.isHeld == true) cpuWakeLock?.release()
    } catch (_: Throwable) {
    }
    try {
      if (screenWakeLock?.isHeld == true) screenWakeLock?.release()
    } catch (_: Throwable) {
    }
  }
}
