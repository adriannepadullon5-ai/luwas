import {
  ExpoSpeechRecognitionModule,
  RecognizerIntentExtraLanguageModel,
} from 'expo-speech-recognition';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import { matchedSosPhrase } from '../lib/voiceSos';

const REPEAT_WINDOW_MS = 5_000;
const CONTEXTUAL_STRINGS = ['help', 'help me', 'sos', 'emergency', 'tulong', 'saklolo', 'tabang'];

export interface VoiceSosState {
  /** False on web, without a speech service, or without microphone permission. */
  available: boolean;
  /** True only while the recogniser is running in the foreground. */
  listening: boolean;
  permissionDenied: boolean;
}

export async function openVoiceSettings(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Linking.openSettings();
  } catch {
    // Settings are not available in every environment.
  }
}

/**
 * Listens for a help phrase while the app is open. The same phrase must be said
 * twice within five seconds, then `onTrigger` is called. The caller passes the
 * same `handleShake` used by shake-to-SOS so cooldown, vibration and toast stay shared.
 */
export function useVoiceSos(
  enabled: boolean,
  onTrigger: () => void,
  onPermissionDenied?: () => void,
): VoiceSosState {
  const [available, setAvailable] = useState(false);
  const [listening, setListening] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const onTriggerRef = useRef(onTrigger);
  const onPermissionDeniedRef = useRef(onPermissionDenied);
  const startRef = useRef<() => void>(() => undefined);
  const restartTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastPhrase = useRef<{ phrase: string; at: number } | null>(null);

  useEffect(() => {
    onTriggerRef.current = onTrigger;
    onPermissionDeniedRef.current = onPermissionDenied;
  }, [onTrigger, onPermissionDenied]);

  const scheduleRestart = useCallback((delay: number, cancelled: () => boolean) => {
    if (restartTimer.current) clearTimeout(restartTimer.current);
    restartTimer.current = setTimeout(() => {
      restartTimer.current = null;
      if (!cancelled()) startRef.current();
    }, delay);
  }, []);

  useEffect(() => {
    // The returned state is derived from `enabled`, so disabling does not need
    // synchronous state writes here (the previous effect's cleanup stops listening).
    if (!enabled || Platform.OS === 'web') return;

    let cancelled = false;
    const subscriptions: { remove: () => void }[] = [];
    let starting = false;
    let locale = 'en-PH';
    let denialReported = false;

    const isCancelled = () => cancelled;

    const reportDenied = () => {
      setPermissionDenied(true);
      setAvailable(false);
      if (!denialReported) {
        denialReported = true;
        onPermissionDeniedRef.current?.();
      }
    };

    const stop = () => {
      try {
        ExpoSpeechRecognitionModule.abort();
      } catch {
        // The recogniser may already have ended.
      }
      setListening(false);
    };

    const start = () => {
      if (cancelled || starting || AppState.currentState !== 'active') return;
      starting = true;
      try {
        ExpoSpeechRecognitionModule.start({
          lang: locale,
          continuous: true,
          interimResults: true,
          contextualStrings: CONTEXTUAL_STRINGS,
          androidIntentOptions: {
            EXTRA_LANGUAGE_MODEL: RecognizerIntentExtraLanguageModel.LANGUAGE_MODEL_WEB_SEARCH,
          },
        });
        setListening(true);
      } catch {
        setListening(false);
        scheduleRestart(700, isCancelled);
      } finally {
        starting = false;
      }
    };
    startRef.current = start;

    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        stop();
        if (restartTimer.current) clearTimeout(restartTimer.current);
      } else if (!cancelled) {
        scheduleRestart(350, isCancelled);
      }
    });

    (async () => {
      try {
        if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
          if (!cancelled) setAvailable(false);
          return;
        }

        let permission = await ExpoSpeechRecognitionModule.getPermissionsAsync();
        if (!permission.granted) {
          permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
        }
        if (cancelled) return;
        if (!permission.granted) {
          reportDenied();
          return;
        }
        setPermissionDenied(false);

        try {
          const { locales } = await ExpoSpeechRecognitionModule.getSupportedLocales({});
          const normalized = locales.map((item) => item.toLowerCase().replace('_', '-'));
          if (normalized.some((item) => item === 'fil-ph' || item.startsWith('fil-'))) {
            locale = 'fil-PH';
          }
        } catch {
          // Fall back to en-PH when the device cannot list its locales.
        }
        if (cancelled) return;

        subscriptions.push(
          ExpoSpeechRecognitionModule.addListener('result', (event) => {
            // Only final results count: interim updates can repeat one utterance and
            // would otherwise look like the required second phrase.
            if (!event.isFinal) return;
            const transcript = event.results[0]?.transcript ?? '';
            const phrase = matchedSosPhrase(transcript);
            if (!phrase) return;
            const now = Date.now();
            const previous = lastPhrase.current;
            if (previous && previous.phrase === phrase && now - previous.at <= REPEAT_WINDOW_MS) {
              lastPhrase.current = null;
              onTriggerRef.current();
            } else {
              lastPhrase.current = { phrase, at: now };
            }
          }),
        );

        subscriptions.push(
          ExpoSpeechRecognitionModule.addListener('end', () => {
            if (cancelled) return;
            setListening(false);
            scheduleRestart(400, isCancelled);
          }),
        );

        subscriptions.push(
          ExpoSpeechRecognitionModule.addListener('error', (event) => {
            if (cancelled) return;
            setListening(false);
            if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
              reportDenied();
              return;
            }
            scheduleRestart(900, isCancelled);
          }),
        );

        setAvailable(true);
        start();
      } catch {
        if (!cancelled) {
          setAvailable(false);
          setListening(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      startRef.current = () => undefined;
      appStateSubscription.remove();
      for (const subscription of subscriptions) subscription.remove();
      if (restartTimer.current) clearTimeout(restartTimer.current);
      stop();
      lastPhrase.current = null;
    };
  }, [enabled, scheduleRestart]);

  const active = enabled && Platform.OS !== 'web';
  return {
    available: active && available,
    listening: active && listening,
    permissionDenied: active && permissionDenied,
  };
}
