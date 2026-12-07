package expo.modules.shakeguard

import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ShakeGuardModule : Module() {
  private var running = false

  override fun definition() = ModuleDefinition {
    Name("ShakeGuard")

    Events("onShake")

    AsyncFunction("start") { startService() }

    Function("stop") { stopService() }

    Function("isRunning") { running }
  }

  private fun startService() {
    if (running) return
    running = true
    val context = appContext.reactContext ?: return
    context.getSharedPreferences(SHARED_PREFS, Context.MODE_PRIVATE)
      .edit()
      .putBoolean(KEY_ENABLED, true)
      .apply()
    context.startService(Intent(context, ShakeGuardService::class.java))
  }

  private fun stopService() {
    running = false
    val context = appContext.reactContext ?: return
    context.getSharedPreferences(SHARED_PREFS, Context.MODE_PRIVATE)
      .edit()
      .putBoolean(KEY_ENABLED, false)
      .apply()
    context.stopService(Intent(context, ShakeGuardService::class.java))
  }

  companion object {
    private const val SHARED_PREFS = "luwas_shake_guard"
    private const val KEY_ENABLED = "background_silent_sos_enabled"
  }
}
