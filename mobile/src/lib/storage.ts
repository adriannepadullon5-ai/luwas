import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { AuthSession, Broadcast, Preferences, SosAlert } from '../types';

const KEYS = {
  session: 'luwas.session.v2',
  legacySession: 'luwas.session.v1',
  prefs: 'luwas.prefs.v1',
  state: 'luwas.state.v1',
  seeded: 'luwas.seeded.v1',
};

export const DEFAULT_PREFERENCES: Preferences = {
  silentSosEnabled: true,
  liveSync: false,
  serverUrl: '',
  acknowledgedBroadcastIds: [],
  themeMode: 'system',
  textScale: 'standard',
  highContrastText: false,
  voiceAnnouncements: false,
  visualAlerts: true,
  sirenEnabled: true,
  raiseAlarmVolume: true,
  voiceSosEnabled: false,
  reduceMotion: false,
  backgroundShakeEnabled: false,
  caregiverName: '',
  caregiverPhone: '',
  manualLocation: null,
};

async function readJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

/** Old preference snapshots get new fields (such as Voice SOS) with safe defaults. */
function migratePreferences(stored: Partial<Preferences> | null): Preferences {
  return {
    ...DEFAULT_PREFERENCES,
    ...(stored ?? {}),
    acknowledgedBroadcastIds: Array.isArray(stored?.acknowledgedBroadcastIds)
      ? stored.acknowledgedBroadcastIds
      : [],
    voiceSosEnabled:
      typeof stored?.voiceSosEnabled === 'boolean'
        ? stored.voiceSosEnabled
        : DEFAULT_PREFERENCES.voiceSosEnabled,
    sirenEnabled:
      typeof stored?.sirenEnabled === 'boolean'
        ? stored.sirenEnabled
        : DEFAULT_PREFERENCES.sirenEnabled,
    raiseAlarmVolume:
      typeof stored?.raiseAlarmVolume === 'boolean'
        ? stored.raiseAlarmVolume
        : DEFAULT_PREFERENCES.raiseAlarmVolume,
    backgroundShakeEnabled:
      typeof stored?.backgroundShakeEnabled === 'boolean'
        ? stored.backgroundShakeEnabled
        : DEFAULT_PREFERENCES.backgroundShakeEnabled,
  };
}

async function writeJson(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can fail in private browsing / restricted environments.
  }
}

/**
 * The session holds the sign-in token and the person's profile (including disability and
 * contact details), so on phones it lives in the OS keychain / keystore via expo-secure-store.
 * The web preview has no secure storage and falls back to AsyncStorage (development only).
 */
const useSecureStore = Platform.OS !== 'web';

async function readSession(): Promise<AuthSession | null> {
  try {
    const raw = useSecureStore
      ? await SecureStore.getItemAsync(KEYS.session)
      : await AsyncStorage.getItem(KEYS.session);
    if (!raw) return null;
    const session = JSON.parse(raw) as AuthSession;
    if (session.expiresAt && new Date(session.expiresAt).getTime() < Date.now()) {
      await removeSession();
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

async function writeSession(session: AuthSession): Promise<void> {
  try {
    const raw = JSON.stringify(session);
    if (useSecureStore) await SecureStore.setItemAsync(KEYS.session, raw);
    else await AsyncStorage.setItem(KEYS.session, raw);
  } catch {
    // The person simply has to sign in again next time.
  }
}

async function removeSession(): Promise<void> {
  try {
    if (useSecureStore) await SecureStore.deleteItemAsync(KEYS.session);
    else await AsyncStorage.removeItem(KEYS.session);
    // The first prototype kept the full profile in plain AsyncStorage; remove any leftover.
    await AsyncStorage.removeItem(KEYS.legacySession);
  } catch {
    // ignore
  }
}

export const storage = {
  loadSession: readSession,
  saveSession: (session: AuthSession | null) =>
    session ? writeSession(session) : removeSession(),
  loadPreferences: async () => migratePreferences(await readJson<Partial<Preferences>>(KEYS.prefs)),
  savePreferences: (prefs: Preferences) => writeJson(KEYS.prefs, prefs),
  loadState: () => readJson<{ alerts: SosAlert[]; broadcasts: Broadcast[] }>(KEYS.state),
  saveState: (state: { alerts: SosAlert[]; broadcasts: Broadcast[] }) =>
    writeJson(KEYS.state, state),
  clearState: () => AsyncStorage.removeItem(KEYS.state),
  isSeeded: async () => (await AsyncStorage.getItem(KEYS.seeded)) === 'true',
  markSeeded: () => AsyncStorage.setItem(KEYS.seeded, 'true'),
  clearAll: async () => {
    await removeSession();
    await AsyncStorage.multiRemove([
      KEYS.prefs,
      KEYS.state,
      KEYS.seeded,
    ]);
  },
};
