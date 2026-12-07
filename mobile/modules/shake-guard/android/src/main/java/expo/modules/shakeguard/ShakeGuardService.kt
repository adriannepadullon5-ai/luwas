package expo.modules.shakeguard

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.ServiceInfo
import android.sensor.Sensor
import android.sensor.SensorEvent
import android.sensor.SensorEventListener
import android.sensor.SensorManager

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
    startForeground(
      NOTIFICATION_ID,
      buildForegroundNotification(),
      ServiceInfo.FOREGROUND_SERVICE_LOCATION,
    )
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

  override fun onDestroy() {
    cancelCountdown()
    listener?.let { sensorManager?.unregisterListener(it, sensor) }
    sensorManager = null
    sensor = null
    listener = null
    stopForeground(true)
  }

  private fun startListening() {
    val manager = getSystemService(Context.SENSOR_SERVICE) as? SensorManager ?: return
    val wakeSensor =
      manager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER_WAKEUP)
        ?: manager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
    sensor = wakeSensor
    val eventListener =
      object : SensorEventListener {
        override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}

        override fun onSensorChanged(event: SensorEvent) {
          val sample = AccelSample(event.values[0], event.values[1], event.values[2])
          if (detector.feed(sample, event.timestamp)) {
            onShakeDetected()
          }
        }
      }
    listener = eventListener
    sensorManager = manager
    manager.registerListener(eventListener, sensor, SENSOR_PERIOD_US, SENSOR_LATENCY_US)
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
    manager.createChannel(channel)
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
    return Notification.Builder(this, CHANNEL_ID)
      .setSmallIcon(R.drawable.ic_shake_guard)
      .setContentTitle("Luwas Silent SOS is on")
      .setContentText("Shake to send a silent SOS")
      .setContentIntent(contentIntent)
      .addAction(R.drawable.ic_shake_guard, "Turn off", turnOffIntent)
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
    val channel =
      NotificationChannel(CHANNEL_COUNTDOWN_ID, "Luwas Silent SOS", NotificationManager.IMPORTANCE_HIGH).apply {
        description = "Luwas waits for the student to cancel a background shake SOS."
      }
    manager.createChannel(channel)
    val cancelIntent =
      PendingIntent.getBroadcast(
        this,
        REQUEST_CODE_CANCEL,
        Intent(ACTION_CANCEL).setPackage(packageName),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
    return Notification.Builder(this, CHANNEL_COUNTDOWN_ID)
      .setSmallIcon(R.drawable.ic_shake_guard)
      .setContentTitle(COUNTDOWN_TITLE)
      .setContentText(COUNTDOWN_TEXT)
      .setPriority(Notification.PRIORITY_HIGH)
      .setCategory(Notification.CATEGORY_ALERT)
      .setContentIntent(
        buildContentIntent(),
      )
      .addAction(R.drawable.ic_shake_guard, "Cancel", cancelIntent)
      .setAutoCancel(false)
      .build()
  }

  private fun onShakeDetected() {
    cancelCountdown()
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

  private fun fireTask() {
    ShakeGuardFiring.fire(COUNTDOWN_TASK_NAME, Bundle())
  }
}
