package expo.modules.shakeguard

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class ShakeGuardReceiver : BroadcastReceiver() {
  companion object {
    const val ACTION_BOOT_COMPLETED = "android.intent.action.BOOT_COMPLETED"
    const val ACTION_STOP = "expo.modules.shakeguard.action.STOP"
    const val ACTION_CANCEL = "expo.modules.shakeguard.action.CANCEL"
    private const val SHARED_PREFS = "luwas_shake_guard"
    private const val KEY_ENABLED = "background_silent_sos_enabled"
  }

  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      ACTION_BOOT_COMPLETED -> {
        val enabled =
          context.getSharedPreferences(SHARED_PREFS, Context.MODE_PRIVATE)
            .getBoolean(KEY_ENABLED, false)
        if (enabled) {
          context.startForegroundService(
            Intent(context, ShakeGuardService::class.java),
          )
        }
      }
      ACTION_STOP -> {
        context.getSharedPreferences(SHARED_PREFS, Context.MODE_PRIVATE)
          .edit()
          .putBoolean(KEY_ENABLED, false)
          .apply()
        context.stopService(Intent(context, ShakeGuardService::class.java))
      }
      ACTION_CANCEL -> {
        // Cancel only the countdown; keep the guard running.
        val cancelIntent = Intent(context, ShakeGuardService::class.java).setAction(ACTION_CANCEL)
        context.startService(cancelIntent)
      }
    }
  }
}
