package expo.modules.shakeguard

import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.os.Bundle
import android.os.Parcelable
import expo.modules.interfaces.taskManager.TaskManagerInterface
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.UUID

class ShakeGuardModule : Module() {
  private var running = false

  override fun definition() = ModuleDefinition {
    Name("ShakeGuard")

    Events("onShake")

    AsyncFunction("start") { startService() }

    Function("stop") { stopService() }

    Function("isRunning") { isServiceRunning() }

    AsyncFunction("fireTask") { taskName: String -> fireTask(taskName) }
  }

  fun startService() {
    if (running) return
    running = true
    val context = appContext.reactContext ?: return
    context.getSharedPreferences(SHARED_PREFS, Context.MODE_PRIVATE)
      .edit()
      .putBoolean(KEY_ENABLED, true)
      .apply()
    ShakeGuardFiring.setModule(this)
    if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
      context.startForegroundService(Intent(context, ShakeGuardService::class.java))
    } else {
      context.startService(Intent(context, ShakeGuardService::class.java))
    }
  }

  fun stopService() {
    running = false
    val context = appContext.reactContext ?: return
    context.getSharedPreferences(SHARED_PREFS, Context.MODE_PRIVATE)
      .edit()
      .putBoolean(KEY_ENABLED, false)
      .apply()
    context.stopService(Intent(context, ShakeGuardService::class.java))
  }

  private fun isServiceRunning(): Boolean {
    val context = appContext.reactContext ?: return running
    val manager = context.getSystemService(Context.ACTIVITY_SERVICE) as? android.app.ActivityManager ?: return running
    @Suppress("DEPRECATION")
    val services = manager.getRunningServices(Int.MAX_VALUE) ?: return running
    return services.any { it.service.className == ShakeGuardService::class.java.name }
  }

  fun fireTask(taskName: String) {
    val taskManager = appContext.legacyModule<TaskManagerInterface>()
    val body =
      Bundle().apply {
        putBundle(
          "executionInfo",
          Bundle().apply {
            putString("eventId", UUID.randomUUID().toString())
            putString("taskName", taskName)
          },
        )
        putBundle("data", Bundle())
        putBundle("error", Bundle())
      }
    taskManager?.executeTaskWithBody(body)
  }

  companion object {
    private const val SHARED_PREFS = "luwas_shake_guard"
    private const val KEY_ENABLED = "background_silent_sos_enabled"
  }
}
