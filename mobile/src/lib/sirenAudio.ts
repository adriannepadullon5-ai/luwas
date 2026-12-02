import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { Platform } from 'react-native';

let siren: AudioPlayer | null = null;

export interface SirenOptions {
  /** Ignored here: only the Android native player can change the alarm stream. */
  raiseAlarmVolume?: boolean;
}

/** Web stays silent; iOS keeps the original expo-audio siren. */
export async function startSiren(options: SirenOptions = {}): Promise<void> {
  void options;
  if (Platform.OS === 'web') return;
  try {
    if (!siren) {
      siren = createAudioPlayer(require('../../assets/siren.wav'));
      siren.loop = true;
      siren.volume = 1;
    }
    await setAudioModeAsync({
      playsInSilentMode: true,
      interruptionMode: 'doNotMix',
      shouldPlayInBackground: false,
    });
    siren.play();
  } catch {
    // Audio is best-effort; the vibration and visual alert still run.
  }
}

/** Stop immediately on acknowledge, end, unmount, or background. */
export function stopSiren(): void {
  if (!siren) return;
  try {
    siren.pause();
    siren.seekTo(0).catch(() => undefined);
    setAudioModeAsync({ interruptionMode: 'mixWithOthers' }).catch(() => undefined);
  } catch {
    // Ignore playback teardown failures.
  }
}

/** Short preview from the Accessibility settings screen. */
export async function testSiren(raiseAlarmVolume = true): Promise<void> {
  void raiseAlarmVolume;
  await startSiren();
  setTimeout(stopSiren, 2_000);
}
