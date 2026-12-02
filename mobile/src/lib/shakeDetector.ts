/**
 * Pure shake detection, kept free of React and sensor APIs so it can be unit-tested.
 *
 * A "spike" is a sample whose magnitude differs from resting gravity (1 g) by more than
 * `spikeThreshold`. Three spikes inside `windowMs` count as a deliberate shake, and a
 * cooldown stops one shake from sending several alerts.
 */
export interface ShakeOptions {
  spikeThreshold: number;
  spikesRequired: number;
  windowMs: number;
  cooldownMs: number;
}

export const DEFAULT_SHAKE_OPTIONS: ShakeOptions = {
  spikeThreshold: 1.15,
  spikesRequired: 3,
  windowMs: 850,
  cooldownMs: 5_000,
};

export interface AccelSample {
  x: number;
  y: number;
  z: number;
}

export function createShakeDetector(options: ShakeOptions = DEFAULT_SHAKE_OPTIONS) {
  let spikes = 0;
  let windowStart = Number.NEGATIVE_INFINITY;
  let lastTriggered = Number.NEGATIVE_INFINITY;

  /** Feed one accelerometer sample. Returns true when a shake should trigger an SOS. */
  return function feed({ x, y, z }: AccelSample, now: number): boolean {
    const excess = Math.abs(Math.sqrt(x * x + y * y + z * z) - 1);
    if (now - windowStart > options.windowMs) {
      spikes = 0;
      windowStart = now;
    }
    if (excess > options.spikeThreshold) spikes += 1;
    if (spikes >= options.spikesRequired && now - lastTriggered > options.cooldownMs) {
      lastTriggered = now;
      spikes = 0;
      return true;
    }
    return false;
  };
}
