import AlarmPlayer from '../../modules/alarm-player';

export interface SirenOptions {
  /** Raise STREAM_ALARM to at least 80% while the emergency is unacknowledged. */
  raiseAlarmVolume?: boolean;
}

/** Loop the bundled siren on Android's alarm stream, even in silent or vibrate mode. */
export async function startSiren({ raiseAlarmVolume = true }: SirenOptions = {}): Promise<void> {
  try {
    await AlarmPlayer.start(raiseAlarmVolume);
  } catch {
    // Audio is best-effort; vibration and the visual alert still run.
  }
}

/** Native stop releases the player, abandons focus, and restores the alarm volume. */
export function stopSiren(): void {
  try {
    AlarmPlayer.stop();
  } catch {
    // Ignore playback teardown failures.
  }
}

/** Short preview from the Accessibility settings screen. */
export async function testSiren(raiseAlarmVolume = true): Promise<void> {
  await startSiren({ raiseAlarmVolume });
  setTimeout(stopSiren, 2_000);
}
