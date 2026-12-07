/**
 * Pure rules for the full-screen campus emergency. Kept separate from the native
 * audio / notification modules so the timing and eligibility can be unit tested.
 */

/** Long vibration for an unacknowledged emergency: 1000 ms on, 200 ms off. */
export const EMERGENCY_VIBRATION_PATTERN = [0, 800, 300, 800, 300, 800, 300, 1200] as const;

/** Read-aloud repeats at most three times, ten seconds apart. */
export const READ_ALOUD_INTERVAL_MS = 10_000;
export const READ_ALOUD_MAX_REPEATS = 3;

/** Exact accessibility copy for the siren switch. */
export const EMERGENCY_SIREN_NOTE =
  'A looping alarm plays at full volume during campus emergencies until you acknowledge them. Silent SOS never uses the siren.';

/** Exact accessibility copy for the Android alarm-volume switch. */
export const RAISE_ALARM_VOLUME_NOTE =
  'Raises the alarm volume during an emergency and restores it afterwards.';

/**
 * Android channel values (numeric so this module stays free of native imports).
 * 7 = AndroidImportance.MAX, 4 = ALARM usage / SONIFICATION content, 1 = PUBLIC.
 */
export const EMERGENCY_CHANNEL = {
  importance: 7,
  audioUsage: 4,
  contentType: 4,
  lockscreenVisibility: 1,
  vibrationPattern: [0, 800, 300, 800, 300, 800, 300, 1200] as const,
} as const;

export interface SirenState {
  /** Only broadcast emergencies have an id here; SOS alerts pass null. */
  broadcastId: string | null;
  enabled: boolean;
  acknowledged: boolean;
  backgrounded: boolean;
}

/** The siren is only for an active, unacknowledged campus/program emergency. */
export function sirenShouldPlay(state: SirenState): boolean {
  return Boolean(
    state.broadcastId &&
      state.enabled &&
      !state.acknowledged &&
      !state.backgrounded,
  );
}

/** Number of times the emergency should be read aloud (including the first). */
export function readAloudCount(elapsedMs: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs < READ_ALOUD_INTERVAL_MS) return 1;
  return Math.min(READ_ALOUD_MAX_REPEATS, 1 + Math.floor(elapsedMs / READ_ALOUD_INTERVAL_MS));
}

/**
 * Channel config for emergency pushes. bypassDnd is requested so the alert can
 * break through DND when the user has granted notification policy access.
 */
export function emergencyChannelConfig(_sirenEnabled: boolean) {
  return {
    ...EMERGENCY_CHANNEL,
    sound: 'default' as const,
    bypassDnd: true,
  };
}
