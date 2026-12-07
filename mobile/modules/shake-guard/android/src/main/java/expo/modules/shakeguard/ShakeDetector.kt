package expo.modules.shakeguard

/**
 * Port of the JS `createShakeDetector` in mobile/src/lib/shakeDetector.ts, kept free of
 * Android APIs so it can be unit tested with plain Kotlin samples.
 *
 * A "spike" is a sample whose magnitude differs from resting gravity (1 g) by more than
 * `spikeThreshold`. Three spikes inside `windowMs` count as a deliberate shake, and a
 * cooldown stops one shake from sending several alerts.
 */
data class AccelSample(val x: Double, val y: Double, val z: Double)

class ShakeDetector(
  private val spikeThreshold: Double = 1.15,
  private val spikesRequired: Int = 3,
  private val windowMs: Long = 850L,
  private val cooldownMs: Long = 5_000L,
) {
  private var spikes = 0
  private var windowStart = Long.MIN_VALUE
  private var lastTriggered = Long.MIN_VALUE

  fun feed(sample: AccelSample, nowMs: Long): Boolean {
    val magnitude = Math.sqrt(sample.x * sample.x + sample.y * sample.y + sample.z * sample.z)
    val excess = Math.abs(magnitude - 1.0)
    if (nowMs - windowStart > windowMs) {
      spikes = 0
      windowStart = nowMs
    }
    if (excess > spikeThreshold) spikes += 1
    if (spikes >= spikesRequired && nowMs - lastTriggered > cooldownMs) {
      lastTriggered = nowMs
      spikes = 0
      return true
    }
    return false
  }
}
