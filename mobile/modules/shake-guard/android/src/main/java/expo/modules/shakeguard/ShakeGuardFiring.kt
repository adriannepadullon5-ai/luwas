package expo.modules.shakeguard

import android.os.Bundle

/**
 * Bridge from the foreground service to the module. The module is the only component that
 * holds the Expo app context and the task-manager handle needed to start headless JS tasks.
 */
object ShakeGuardFiring {
  private var moduleRef: ShakeGuardModule? = null

  fun setModule(module: ShakeGuardModule) {
    moduleRef = module
  }

  fun fire(taskName: String, data: Bundle) {
    moduleRef?.fireTask(taskName, data)
  }
}
