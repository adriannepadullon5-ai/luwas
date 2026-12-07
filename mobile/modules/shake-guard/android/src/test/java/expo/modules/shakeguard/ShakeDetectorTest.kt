package expo.modules.shakeguard

import org.junit.Assert.assertEquals
import org.junit.Test

class ShakeDetectorTest {

  private fun runCase(samples: List<List<Double>>, expectTrigger: Boolean): Boolean {
    val detector = ShakeDetector(spikeThreshold = 1.15, spikesRequired = 4, windowMs = 850L, cooldownMs = 5_000L)
    var now = 0L
    var triggered = false
    for (s in samples) {
      val x = s[0]
      val y = s[1]
      val z = s[2]
      val dt = s[3].toLong()
      now += dt
      if (detector.feed(AccelSample(x, y, z), now)) triggered = true
    }
    assertEquals(expectTrigger, triggered)
    return triggered
  }

  @Test
  fun deliberateShakesTrigger() {
    runCase(
      listOf(
        listOf(0.0,0.0,1.0,0.0), listOf(2.4,0.0,1.0,50.0), listOf(0.0,0.0,1.0,50.0),
        listOf(-2.5,0.0,1.0,50.0), listOf(0.0,0.0,1.0,50.0), listOf(2.6,0.0,1.0,50.0),
        listOf(0.0,0.0,1.0,50.0), listOf(-2.4,0.0,1.0,50.0), listOf(0.0,0.0,1.0,50.0),
      ),
      expectTrigger = true,
    )
  }

  @Test
  fun walkingDoesNotTrigger() {
    runCase(
      listOf(
        listOf(0.1,0.0,1.05,0.0), listOf(0.15,0.05,1.1,100.0), listOf(0.2,0.1,1.15,100.0),
        listOf(0.1,0.05,1.08,100.0), listOf(-0.1,-0.05,0.95,100.0), listOf(-0.15,-0.1,0.9,100.0),
        listOf(-0.1,-0.05,0.95,100.0), listOf(0.1,0.05,1.05,100.0), listOf(0.15,0.08,1.12,100.0),
        listOf(0.1,0.05,1.05,100.0), listOf(-0.1,-0.05,0.92,100.0), listOf(-0.12,-0.08,0.9,100.0),
        listOf(-0.05,-0.02,0.98,100.0), listOf(0.1,0.05,1.08,100.0), listOf(0.2,0.1,1.18,100.0),
        listOf(0.1,0.05,1.06,100.0), listOf(-0.1,-0.05,0.94,100.0), listOf(-0.15,-0.1,0.88,100.0),
        listOf(-0.05,-0.02,0.97,100.0), listOf(0.1,0.05,1.06,100.0),
      ),
      expectTrigger = false,
    )
  }

  @Test
  fun runningDoesNotTrigger() {
    runCase(
      listOf(
        listOf(0.3,0.2,1.4,0.0), listOf(0.5,0.3,1.6,80.0), listOf(-0.2,-0.1,0.5,80.0),
        listOf(0.1,0.1,0.8,80.0), listOf(0.4,0.2,1.5,80.0), listOf(0.6,0.3,1.7,80.0),
        listOf(-0.3,-0.2,0.4,80.0), listOf(0.1,0.1,0.9,80.0), listOf(0.3,0.2,1.4,80.0),
        listOf(0.5,0.3,1.6,80.0), listOf(-0.2,-0.1,0.5,80.0), listOf(0.1,0.1,0.8,80.0),
        listOf(0.4,0.2,1.5,80.0), listOf(0.5,0.3,1.7,80.0), listOf(-0.2,-0.2,0.45,80.0),
        listOf(0.1,0.1,0.85,80.0),
      ),
      expectTrigger = false,
    )
  }

  @Test
  fun phoneInBagDoesNotTrigger() {
    runCase(
      listOf(
        listOf(0.0,0.0,1.0,0.0), listOf(0.05,0.02,1.02,150.0), listOf(0.1,-0.05,0.98,150.0),
        listOf(-0.08,0.03,1.04,150.0), listOf(0.02,-0.02,0.99,150.0), listOf(0.12,0.04,1.03,150.0),
        listOf(-0.1,-0.06,0.96,150.0), listOf(0.04,0.01,1.01,150.0), listOf(0.07,-0.03,1.05,150.0),
        listOf(-0.05,0.02,0.97,150.0), listOf(0.03,0.0,1.0,150.0), listOf(0.15,0.05,1.08,150.0),
        listOf(-0.12,-0.04,0.94,150.0), listOf(0.06,0.02,1.02,150.0), listOf(-0.04,-0.01,0.99,150.0),
      ),
      expectTrigger = false,
    )
  }

  @Test
  fun dropDoesNotTrigger() {
    runCase(
      listOf(
        listOf(0.0,0.0,1.0,0.0), listOf(0.0,0.0,0.2,20.0), listOf(3.5,1.0,2.0,30.0),
        listOf(0.0,0.0,1.0,200.0), listOf(0.0,0.0,1.0,200.0), listOf(0.0,0.0,1.0,200.0),
        listOf(0.0,0.0,1.0,200.0),
      ),
      expectTrigger = false,
    )
  }
}
