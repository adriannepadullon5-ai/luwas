package expo.modules.alarmplayer

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.net.Uri
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlin.math.ceil

class AlarmPlayerModule : Module() {
  private var player: MediaPlayer? = null
  private var audioManager: AudioManager? = null
  private var focusRequest: AudioFocusRequest? = null
  private var previousAlarmVolume: Int? = null

  override fun definition() = ModuleDefinition {
    Name("AlarmPlayer")

    AsyncFunction("start") { raiseAlarmVolume: Boolean ->
      start(raiseAlarmVolume)
    }

    Function("stop") {
      stop()
    }

    OnDestroy {
      stop()
    }
  }

  private val legacyFocusListener = AudioManager.OnAudioFocusChangeListener { }

  private fun start(raiseAlarmVolume: Boolean) {
    // A second start must never leave two players or two volume raises behind.
    stop()

    val context = appContext.reactContext ?: return
    val manager = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
    audioManager = manager

    val attributes = AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_ALARM)
      .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
      .build()

    requestExclusiveFocus(manager, attributes)
    if (raiseAlarmVolume) raiseAlarmVolume(manager)

    val mediaPlayer = MediaPlayer()
    player = mediaPlayer
    try {
      mediaPlayer.setAudioAttributes(attributes)
      mediaPlayer.setVolume(1f, 1f)
      mediaPlayer.isLooping = true
      mediaPlayer.setDataSource(
        context,
        Uri.parse("android.resource://${context.packageName}/${R.raw.siren}"),
      )
      mediaPlayer.prepare()
      mediaPlayer.start()
    } catch (_: Exception) {
      stop()
    }
  }

  private fun requestExclusiveFocus(manager: AudioManager, attributes: AudioAttributes) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val request = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_EXCLUSIVE)
        .setAudioAttributes(attributes)
        .setAcceptsDelayedFocusGain(false)
        .build()
      focusRequest = request
      manager.requestAudioFocus(request)
    } else {
      @Suppress("DEPRECATION")
      manager.requestAudioFocus(
        legacyFocusListener,
        AudioManager.STREAM_ALARM,
        AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_EXCLUSIVE,
      )
    }
  }

  private fun raiseAlarmVolume(manager: AudioManager) {
    if (previousAlarmVolume != null) return
    val maximum = manager.getStreamMaxVolume(AudioManager.STREAM_ALARM)
    val current = manager.getStreamVolume(AudioManager.STREAM_ALARM)
    previousAlarmVolume = current
    val target = maxOf(current, ceil(maximum * 0.8f).toInt()).coerceIn(0, maximum)
    if (target != current) manager.setStreamVolume(AudioManager.STREAM_ALARM, target, 0)
  }

  private fun stop() {
    player?.let { mediaPlayer ->
      try {
        if (mediaPlayer.isPlaying) mediaPlayer.stop()
      } catch (_: Exception) {
        // Release still runs below even when stop() fails.
      }
      try {
        mediaPlayer.release()
      } catch (_: Exception) {
        // Nothing else to clean up on this player.
      }
    }
    player = null

    audioManager?.let { manager ->
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        focusRequest?.let { manager.abandonAudioFocusRequest(it) }
      } else {
        @Suppress("DEPRECATION")
        manager.abandonAudioFocus(legacyFocusListener)
      }
      previousAlarmVolume?.let { volume ->
        manager.setStreamVolume(AudioManager.STREAM_ALARM, volume, 0)
      }
    }
    audioManager = null
    focusRequest = null
    previousAlarmVolume = null
  }
}
