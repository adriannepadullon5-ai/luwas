import { useEffect } from 'react';
import { AppState } from 'react-native';
import { startSiren, stopSiren } from '../lib/sirenAudio';

/** Plays only while an unacknowledged emergency is actually on screen. */
export function useEmergencySiren(active: boolean, raiseAlarmVolume = true): void {
  useEffect(() => {
    if (!active) return;
    startSiren({ raiseAlarmVolume }).catch(() => undefined);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') stopSiren();
    });
    return () => {
      subscription.remove();
      stopSiren();
    };
  }, [active, raiseAlarmVolume]);
}
