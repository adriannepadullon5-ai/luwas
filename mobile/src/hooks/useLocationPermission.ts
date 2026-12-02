import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import {
  getLocationPermission,
  LocationPermissionInfo,
  requestLocationPermission,
} from '../lib/location';

/**
 * Checks location permission when the student reaches the app and refreshes it when the app
 * returns to the foreground (for example after changing permission in Settings).
 *
 * On native, an undecided permission prompts immediately. On web the prompt is left to the
 * permission card's button so the browser still sees a deliberate user action.
 */
let autoPromptedThisSession = false;

export function useLocationPermission(autoRequest = Platform.OS !== 'web') {
  const [permission, setPermission] = useState<LocationPermissionInfo | null>(null);
  const [requesting, setRequesting] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const check = useCallback(async () => {
    const next = await getLocationPermission();
    if (mounted.current) setPermission(next);
    return next;
  }, []);

  const request = useCallback(async () => {
    setRequesting(true);
    try {
      const next = await requestLocationPermission();
      if (mounted.current) setPermission(next);
      return next;
    } finally {
      if (mounted.current) setRequesting(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const current = await getLocationPermission();
      if (cancelled) return;
      setPermission(current);
      if (!autoRequest || current.status !== 'undetermined' || autoPromptedThisSession) return;

      autoPromptedThisSession = true;
      setRequesting(true);
      const requested = await requestLocationPermission();
      if (cancelled) return;
      setPermission(requested);
      setRequesting(false);
    })();

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check();
    });

    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [autoRequest, check]);

  return { permission, requesting, request, check };
}
