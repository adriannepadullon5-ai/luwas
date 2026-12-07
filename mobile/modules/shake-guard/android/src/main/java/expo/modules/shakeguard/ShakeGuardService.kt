package expo.modules.shakeguard

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Build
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
    const val ACTION_STOP = "expo.modules.shakeguard.action.STOP"
    private const val CHANNEL_ID = "luwas_silent_sos_foreground"
    private const val NOTIFICATION_TITLE = "Luwas Silent SOS is on"
    private const val NOTIFICATION_TEXT = "Shake to send a silent SOS"
    private const val SENSOR_PERIOD_US = 100_000L
    private const val SENSOR_LATENCY_US = 250_000L
    private const val REQUEST_CODE_CONTENT = 104
    private const val REQUEST_CODE_STOP = 105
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
      ShakeGuardReceiver.ACTION_STOP -> cancelCountdown()
      ShakeGuardReceiver.ACTION_CANCEL -> cancelCountdown()
    }
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    cancelCountdown()
    listener?.let { sensorManager?.unregisterListener(it, sensor) }
    sensorManager = null
    sensor = null
    listener = null
    stopForeground(STOP_FOREGROUND_REMOVE)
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
            // Screen-off detection uses the stricter background threshold (4 spikes).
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
    manager?.cancel(102)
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

  private fun onShakeDetected() {
    // Step 2 wires the safety countdown notification and the headless task trigger here.
  }
}
