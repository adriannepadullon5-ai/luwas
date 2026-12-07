import ShakeGuard from '../../modules/shake-guard';

/**
 * Background silent-SOS shake guard (Android only).
 *
 * Starts the native foreground service that listens for accelerometer spikes while the
 * screen is off / the app is not open. The in-app shake (useShakeSos) stays on its own
 * detector with the original thresholds; this guard only runs when the user opts in.
 */
export async function startShakeGuard(): Promise<void> {
  await ShakeGuard.start();
}

export function stopShakeGuard(): void {
  ShakeGuard.stop();
}

export function isShakeGuardRunning(): boolean {
  return ShakeGuard.isRunning();
}
