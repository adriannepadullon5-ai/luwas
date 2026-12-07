package expo.modules.shakeguard

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.content.pm.ServiceInfo

class ShakeGuardService : Service() {

  companion object {
    const val NOTIFICATION_ID = 101
    const val COUNTDOWN_NOTIFICATION_ID = 102
    const val ACTION_STOP = "expo.modules.shakeguard.action.STOP"
    const val ACTION_CANCEL = "expo.modules.shakeguard.action.CANCEL"
    private const val CHANNEL_ID = "luwas_silent_sos_foreground"
    private const val CHANNEL_COUNTDOWN_ID = "luwas_silent_sos_countdown"
    private const val NOTIFICATION_TITLE = "Luwas Silent SOS is on"
    private const val NOTIFICATION_TEXT = "Shake to send a silent SOS"
    private const val COUNTDOWN_TITLE = "Silent SOS will be sent in 5 seconds"
    private const val COUNTDOWN_TEXT = "Keep your phone steady. Cancel if this was a false alarm."
    private const val COUNTDOWN_TASK_NAME = "luwasBackgroundSilentSos"
    private const val SENSOR_PERIOD_US = 100_000L
    private const val SENSOR_LATENCY_US = 250_000L
    private const val REQUEST_CODE_CONTENT = 104
    private const val REQUEST_CODE_STOP = 105
    private const val REQUEST_CODE_CANCEL = 106
    private const val COUNTDOWN_MS = 5_000L
  }

  private val detector =
    ShakeDetector(spikeThreshold = 1.15, spikesRequired = 4, windowMs = 850L, cooldownMs = 5_000L)
  private var sensorManager: SensorManager? = null
  private var sensor: Sensor? = null
  private var listener: SensorEventListener? = null
  private var countdownHandler: Handler? = null

  override fun onCreate() {
    super.onCreate()
    if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q) {
      startForeground(
        NOTIFICATION_ID,
        buildForegroundNotification(),
        ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION,
      )
    } else {
      startForeground(NOTIFICATION_ID, buildForegroundNotification())
    }
    startListening()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_STOP -> {
        cancelCountdown()
        stopForeground(true)
        stopSelf()
        return START_NOT_STICKY
      }
      ACTION_CANCEL -> cancelCountdown()
    }
    return START_NOT_STICKY
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onDestroy() {
    cancelCountdown()
    val l = listener
    if (l != null) sensorManager?.unregisterListener(l)
    sensorManager = null
    sensor = null
    listener = null
    stopForeground(STOP_FOREGROUND_REMOVE)
  }

  private fun startListening() {
    val manager = getSystemService(Context.SENSOR_SERVICE) as? SensorManager ?: return
    // Prefer the wake-up accelerometer so the sensor can wake the CPU from idle.
    // Fall back to the normal accelerometer when unavailable.
    val wakeSensor = manager.getDefaultSensor(21 /* TYPE_ACCELEROMETER_WAKEUP */)
      ?: manager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
      ?: return
    sensor = wakeSensor
    val eventListener =
      object : SensorEventListener {
        override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}

        override fun onSensorChanged(event: SensorEvent) {
          val sample = AccelSample(
            event.values[0].toDouble(),
            event.values[1].toDouble(),
            event.values[2].toDouble(),
          )
          // SensorEvent.timestamp is nanoseconds; the detector compares against millisecond windows.
          val nowMs = event.timestamp / 1_000_000L
          if (detector.feed(sample, nowMs)) {
            onShakeDetected()
          }
        }
      }
    listener = eventListener
    sensorManager = manager
    // Batching (maxReportLatencyUs) lets the CPU sleep between batches.
    manager.registerListener(eventListener, wakeSensor, SENSOR_PERIOD_US.toInt(), SENSOR_LATENCY_US.toInt())
  }

  private fun cancelCountdown() {
    countdownHandler?.removeCallbacksAndMessages(null)
    countdownHandler = null
    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
    manager?.cancel(COUNTDOWN_NOTIFICATION_ID)
  }

  private fun buildForegroundNotification(): Notification {
    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    val channel =
      NotificationChannel(CHANNEL_ID, "Luwas Silent SOS", NotificationManager.IMPORTANCE_LOW).apply {
        description = "Luwas keeps a low-importance notification while background shake SOS is armed."
      }
    if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
      manager.createNotificationChannel(channel)
    }
    val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
    val contentIntent =
      if (launchIntent != null) {
        PendingIntent.getActivity(
          this,
          REQUEST_CODE_CONTENT,
          launchIntent,
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
      } else {
        PendingIntent.getBroadcast(
          this,
          REQUEST_CODE_CONTENT,
          Intent(ACTION_STOP).setPackage(packageName),
          PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
      }
    val turnOffIntent =
      PendingIntent.getBroadcast(
        this,
        REQUEST_CODE_STOP,
        Intent(ACTION_STOP).setPackage(packageName),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
    val builder = if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
      Notification.Builder(this, CHANNEL_ID)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(this)
    }
    return builder
      .setSmallIcon(R.drawable.ic_shake_guard)
      .setContentTitle("Luwas Silent SOS is on")
      .setContentText("Shake to send a silent SOS")
      .setContentIntent(contentIntent)
      .addAction(Notification.Action.Builder(R.drawable.ic_shake_guard, "Turn off", turnOffIntent).build())
      .setOngoing(true)
      .build()
  }

  private fun buildContentIntent(): PendingIntent {
    val launchIntent = packageManager.getLaunchIntentForPackage(packageName)
    return if (launchIntent != null) {
      PendingIntent.getActivity(
        this,
        REQUEST_CODE_CONTENT,
        launchIntent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
    } else {
      PendingIntent.getBroadcast(
        this,
        REQUEST_CODE_CONTENT,
        Intent(ACTION_STOP).setPackage(packageName),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
    }
  }

  private fun buildCountdownNotification(): Notification {
    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
      val channel =
        NotificationChannel(CHANNEL_COUNTDOWN_ID, "Luwas Silent SOS", NotificationManager.IMPORTANCE_HIGH).apply {
          description = "Luwas waits for the student to cancel a background shake SOS."
        }
      manager.createNotificationChannel(channel)
    }
    val cancelIntent =
      PendingIntent.getBroadcast(
        this,
        REQUEST_CODE_CANCEL,
        Intent(ACTION_CANCEL).setPackage(packageName),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
    val builder = if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
      Notification.Builder(this, CHANNEL_COUNTDOWN_ID)
    } else {
      @Suppress("DEPRECATION")
      Notification.Builder(this).setPriority(Notification.PRIORITY_HIGH)
    }
    return builder
      .setSmallIcon(R.drawable.ic_shake_guard)
      .setContentTitle(COUNTDOWN_TITLE)
      .setContentText(COUNTDOWN_TEXT)
      .setCategory(Notification.CATEGORY_ALARM)
      .setContentIntent(buildContentIntent())
      .addAction(Notification.Action.Builder(R.drawable.ic_shake_guard, "Cancel", cancelIntent).build())
      .setAutoCancel(false)
      .build()
  }

  private fun onShakeDetected() {
    cancelCountdown()
    vibrateWarning()
    val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    manager.notify(COUNTDOWN_NOTIFICATION_ID, buildCountdownNotification())

    val handler = Handler(Looper.getMainLooper())
    countdownHandler = handler
    handler.postDelayed(
      {
        if (countdownHandler == handler) {
          fireTask()
        }
      },
      COUNTDOWN_MS,
    )
  }

  private fun vibrateWarning() {
    val vibrator = if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.S) {
      val vm = getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
      vm.defaultVibrator
    } else {
      @Suppress("DEPRECATION")
      getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
    }
    val pattern = longArrayOf(0, 400, 200, 400, 200, 600)
    vibrator.vibrate(VibrationEffect.createWaveform(pattern, -1))
  }

  private fun fireTask() {
    ShakeGuardFiring.fire(COUNTDOWN_TASK_NAME)
  }
}
