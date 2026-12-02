import { Accelerometer } from 'expo-sensors';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { createShakeDetector } from '../lib/shakeDetector';

/**
 * Watches the accelerometer for three sharp movements inside a short window.
 * A cooldown prevents a single shake from sending multiple alerts.
 *
 * The accelerometer is not available in the web preview, so the hook reports
 * itself as unavailable there instead of subscribing.
 */
export function useShakeSos(enabled: boolean, onShake: () => void): { available: boolean } {
  const [available, setAvailable] = useState(() => Platform.OS !== 'web');
  const callbackRef = useRef(onShake);

  useEffect(() => {
    callbackRef.current = onShake;
  }, [onShake]);

  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;
    let cancelled = false;
    let subscription: { remove: () => void } | null = null;

    (async () => {
      const supported = await Accelerometer.isAvailableAsync().catch(() => false);
      if (cancelled) return;
      if (!supported) {
        setAvailable(false);
        return;
      }
      setAvailable(true);

      const feed = createShakeDetector();

      Accelerometer.setUpdateInterval(90);
      let nextSubscription: { remove: () => void };
      try {
        nextSubscription = Accelerometer.addListener((sample) => {
          if (feed(sample, Date.now())) callbackRef.current();
        });
      } catch {
        setAvailable(false);
        return;
      }

      if (cancelled) {
        nextSubscription.remove();
        return;
      }
      subscription = nextSubscription;
    })();

    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [enabled]);

  return { available };
}
