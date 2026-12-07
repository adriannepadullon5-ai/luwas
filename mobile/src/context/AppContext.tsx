import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { DEMO_ENABLED } from '../lib/config';
import { savedOrConfiguredServerUrl } from '../lib/serverDefaults';
import { useShakeSos } from '../hooks/useShakeSos';
import { openVoiceSettings, useVoiceSos } from '../hooks/useVoiceSos';
import { buildDemoAlerts, buildDemoBroadcasts } from '../data/seed';
import {
  defaultServerUrl,
  fetchSyncState,
  getAuthToken,
  normalizeServerUrl,
  registerPushToken,
  requestLoginCode,
  serverUrlProblem,
  setAuthToken,
  setUnauthorizedHandler,
  testEmergencyPush,
  testPush,
  unregisterPushToken,
  verifyLoginCode,
} from '../lib/api';
import {
  configureNotificationHandler,
  isPushPermissionDenied,
  isPushSupported,
  openPushSystemSettings,
  registerForPush,
} from '../lib/push';
import { pushStatusDetail, pushStatusText } from '../lib/pushStatus';
import { startShakeGuard, stopShakeGuard } from '../lib/shakeGuard';
import { decideLoginMode, describeConnectionFailure } from '../lib/connectionMessages';
import { checkServerDetailed } from '../lib/serverCheck';
import { DEFAULT_PREFERENCES, storage } from '../lib/storage';
import {
  AppUser,
  Broadcast,
  ConnectionStatus,
  EmergencyType,
  Preferences,
  SosAlert,
  SyncState,
} from '../types';
import {
  AppContextValue,
  BeginLoginResult,
  LoginResult,
} from './contextTypes';
import {
  buildAppUser,
  friendlyError,
  toAppUser,
} from './helpers';
import { useAlertActions } from './useAlertActions';
import { useBroadcasts } from './useBroadcasts';
import { useLiveSync } from './useLiveSync';
import { useToast } from './useToast';

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<AppUser | null>(null);
  const [alerts, setAlerts] = useState<SosAlert[]>([]);
  const [broadcasts, setBroadcasts] = useState<Broadcast[]>([]);
  const [prefs, setPrefs] = useState<Preferences>({
    ...DEFAULT_PREFERENCES,
    serverUrl: defaultServerUrl(),
  });
  const [connection, setConnection] = useState<ConnectionStatus>('demo');
  const [pendingSosCount, setPendingSosCount] = useState(0);
  const [pushAvailable, setPushAvailable] = useState(() => isPushSupported());
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushPermissionDenied, setPushPermissionDenied] = useState(false);
  const [pushStatus, setPushStatus] = useState(() => pushStatusText({ token: null }));
  const [pushDetail, setPushDetail] = useState('');
  const { toast, notify } = useToast();
  const hydrated = useRef(false);
  const autoConnectTried = useRef(false);
  /** SOS alerts that have not reached the server yet. They are retried until delivered. */
  const pendingAlerts = useRef<Map<string, SosAlert>>(new Map());
  /** Emergency types chosen offline; retried alongside pending SOS alerts. */
  const pendingTypes = useRef<Map<string, EmergencyType>>(new Map());
  /** The map is a ref for the retry loops; this mirrors its size for the UI banner. */
  const syncPendingCount = useCallback(() => {
    setPendingSosCount(pendingAlerts.current.size);
  }, []);
  const logoutRef = useRef<() => void>(() => undefined);
  const pushTokenRef = useRef<string | null>(null);
  const pushAttemptKey = useRef('');
  const voiceDeniedNotified = useRef(false);

  useEffect(() => {
    configureNotificationHandler();
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const [session, storedPrefs, storedState] = await Promise.all([
        storage.loadSession(),
        storage.loadPreferences(),
        storage.loadState(),
      ]);
      if (!mounted) return;

      const allowLoopback = Platform.OS === 'web';
      const nextPrefs: Preferences = {
        ...DEFAULT_PREFERENCES,
        ...(storedPrefs ?? {}),
        serverUrl: savedOrConfiguredServerUrl(storedPrefs?.serverUrl, defaultServerUrl(), { allowLoopback }),
        acknowledgedBroadcastIds: storedPrefs?.acknowledgedBroadcastIds ?? [],
        // A signed-in server session always means live sync; a demo session never does.
        liveSync: Boolean(session?.token),
      };
      // Live sessions load their data from the server, never from a cached copy.
      const nextState =
        session?.token
          ? { alerts: [] as SosAlert[], broadcasts: [] as Broadcast[] }
          : (storedState ?? {
              alerts: buildDemoAlerts(),
              broadcasts: buildDemoBroadcasts(),
            });

      const restoredUser = session?.user ?? null;
      if (restoredUser?.role === 'admin') {
        setAuthToken(null);
        await storage.saveSession(null);
        setUser(null);
        setPrefs({ ...nextPrefs, liveSync: false });
        setAlerts(buildDemoAlerts());
        setBroadcasts(buildDemoBroadcasts());
        setConnection('demo');
        hydrated.current = true;
        setReady(true);
        return;
      }

      setAuthToken(session?.token ?? null);
      setUser(restoredUser);
      setPrefs(nextPrefs);
      setAlerts(nextState.alerts);
      setBroadcasts(nextState.broadcasts);
      setConnection(nextPrefs.liveSync ? 'connecting' : 'demo');
      hydrated.current = true;
      setReady(true);
      if (!storedState && !session?.token) await storage.saveState(nextState);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated.current) return;
    storage.savePreferences(prefs);
  }, [prefs]);

  useEffect(() => {
    if (!hydrated.current) return;
    // In live mode the data belongs to the server (and includes other people's details),
    // so it is not copied into local storage.
    if (prefs.liveSync) return;
    storage.saveState({ alerts, broadcasts });
  }, [alerts, broadcasts, prefs.liveSync]);

  const beginLogin = useCallback(
    async (idNumber: string, forceDemo = false, serverUrlOverride?: string): Promise<BeginLoginResult> => {
      const serverUrl = normalizeServerUrl(serverUrlOverride ?? prefs.serverUrl ?? defaultServerUrl());

      if (!forceDemo) {
        const check = await checkServerDetailed(serverUrl);
        const decision = decideLoginMode({
          savedServerUrl: serverUrl,
          reachable: check.reachable,
          demoEnabled: DEMO_ENABLED,
        });
        if (decision.mode !== 'demo') {
          if (decision.mode === 'code') {
            try {
              await requestLoginCode(serverUrl, idNumber);
              return { ok: true, mode: 'code', detail: decision.detail };
            } catch (error) {
              return {
                ok: false,
                mode: 'error',
                detail: describeConnectionFailure(error),
                error: friendlyError(error, 'Could not request a login code. Try again.'),
              };
            }
          }
          return { ok: false, mode: decision.mode, detail: decision.detail, error: decision.detail };
        }
      }

      if (DEMO_ENABLED) {
        const demoUser = toAppUser(idNumber);
        if (!demoUser) {
          return {
            ok: false,
            mode: 'error',
            detail: 'ID number not found in the demo directory. Check the number and try again.',
            error: 'ID number not found in the demo directory. Check the number and try again.',
          };
        }
        if (demoUser.role === 'admin') {
          setAuthToken(null);
          storage.saveSession(null);
          const dashboardUrl = `${normalizeServerUrl(serverUrl || defaultServerUrl())}/admin`;
          return {
            ok: false,
            mode: 'error',
            detail: `Administrators use the web dashboard: ${dashboardUrl}`,
            error: `Administrators use the web dashboard: ${dashboardUrl}`,
          };
        }
        setAuthToken(null);
        setUser(demoUser);
        storage.saveSession({ user: demoUser, token: null });
        return { ok: true, mode: 'demo' };
      }

      return {
        ok: false,
        mode: 'error',
        detail: 'This build only supports server sign-in.',
        error: 'This build only supports server sign-in.',
      };
    },
    [prefs.serverUrl],
  );

  const completeLogin = useCallback(
    async (idNumber: string, code: string, serverUrlOverride?: string): Promise<LoginResult> => {
      const serverUrl = normalizeServerUrl(serverUrlOverride ?? (prefs.serverUrl || defaultServerUrl()));
      try {
        const result = await verifyLoginCode(serverUrl, idNumber, code.trim());
        if (result.user.role === 'admin') {
          setAuthToken(null);
          storage.saveSession(null);
          const dashboardUrl = `${normalizeServerUrl(serverUrl)}/admin`;
          return {
            ok: false,
            error: `Administrators use the web dashboard: ${dashboardUrl}`,
          };
        }
        const nextUser = buildAppUser(result.user);
        setAuthToken(result.token);
        autoConnectTried.current = false;
        pendingAlerts.current.clear();
        pendingTypes.current.clear();
        syncPendingCount();
        setAlerts([]);
        setBroadcasts([]);
        setPrefs((current) => ({ ...current, serverUrl, liveSync: true }));
        setConnection('connecting');
        setUser(nextUser);
        storage.saveSession({ user: nextUser, token: result.token, expiresAt: result.expiresAt });
        return { ok: true };
      } catch (error) {
        return {
          ok: false,
          error: friendlyError(error, 'Could not verify the code. Check your connection.'),
        };
      }
    },
    [prefs.serverUrl, syncPendingCount],
  );

  const logout = useCallback(() => {
    const wasLive = prefs.liveSync;
    const token = pushTokenRef.current;
    const url = normalizeServerUrl(prefs.serverUrl);
    if (token && url && getAuthToken()) {
      void unregisterPushToken(url, token).catch(() => undefined);
    }
    pushTokenRef.current = null;
    pushAttemptKey.current = '';
    setPushEnabled(false);
    setPushPermissionDenied(false);
    setAuthToken(null);
    pendingAlerts.current.clear();
    pendingTypes.current.clear();
    syncPendingCount();
    setUser(null);
    setConnection('demo');
    storage.saveSession(null);
    if (wasLive) {
      // Drop the server's data from this device and go back to the local demo data.
      setPrefs((current) => ({ ...current, liveSync: false }));
      setAlerts(buildDemoAlerts());
      setBroadcasts(buildDemoBroadcasts());
      storage.clearState();
    }
  }, [prefs.liveSync, prefs.serverUrl, syncPendingCount]);

  useEffect(() => {
    logoutRef.current = logout;
  }, [logout]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      notify('Your session expired. Please sign in again.', 'warning');
      logoutRef.current();
    });
    return () => setUnauthorizedHandler(null);
  }, [notify]);

  const applyServerState = useCallback((state: SyncState) => {
    // Keep alerts that have not reached the server yet so a refresh never makes them vanish.
    const serverIds = new Set(state.alerts.map((alert) => alert.id));
    for (const id of Array.from(pendingAlerts.current.keys())) {
      if (serverIds.has(id)) pendingAlerts.current.delete(id);
    }
    syncPendingCount();
    setAlerts([...pendingAlerts.current.values(), ...state.alerts]);
    setBroadcasts(state.broadcasts);
  }, [syncPendingCount]);

  const updatePreferences = useCallback((patch: Partial<Preferences>) => {
    setPrefs((current) => ({ ...current, ...patch }));
  }, []);

  const registerPush = useCallback(
    async (baseUrl?: string) => {
      const supported = isPushSupported();
      setPushAvailable(supported);
      if (!supported) {
        setPushEnabled(false);
        setPushPermissionDenied(false);
        setPushStatus(pushStatusText({ token: null }));
        setPushDetail('');
        return;
      }
      try {
        const result = await registerForPush(prefs.sirenEnabled);
        setPushEnabled(Boolean(result.token));
        setPushPermissionDenied(result.permissionDenied || (await isPushPermissionDenied()));
        setPushStatus(pushStatusText(result));
        setPushDetail(pushStatusDetail(result));
        if (!result.token || !getAuthToken()) return;
        pushTokenRef.current = result.token;
        try {
          await registerPushToken(
            normalizeServerUrl((baseUrl ?? prefs.serverUrl) || defaultServerUrl()),
            result.token,
          );
        } catch (error) {
          setPushEnabled(false);
          setPushStatus(pushStatusText({ token: null, error }));
          setPushDetail(pushStatusDetail({ token: null, error }));
        }
      } catch (error) {
        setPushEnabled(false);
        setPushStatus(pushStatusText({ token: null, error }));
        setPushDetail(pushStatusDetail({ token: null, error }));
      }
    },
    [prefs.serverUrl, prefs.sirenEnabled],
  );

  useEffect(() => {
    if (!ready || !user || !prefs.liveSync) return;
    if (user.role !== 'student') return;
    const token = getAuthToken();
    if (!token) return;
    const url = normalizeServerUrl(prefs.serverUrl || defaultServerUrl());
    const key = `${user.idNumber}:${url}:${token.slice(-8)}`;
    if (pushAttemptKey.current === key) return;
    pushAttemptKey.current = key;
    void registerPush(url);
  }, [ready, user, prefs.liveSync, prefs.serverUrl, registerPush]);

  const openPushSettings = useCallback(() => {
    void openPushSystemSettings();
  }, []);

  const sendTestNotification = useCallback(async () => {
    try {
      await testPush(normalizeServerUrl(prefs.serverUrl || defaultServerUrl()));
      notify('Test notification sent to this device.', 'success');
    } catch (error) {
      notify(friendlyError(error, 'Could not send test notification.'), 'danger');
    }
  }, [notify, prefs.serverUrl]);

  const sendEmergencyTestNotification = useCallback(async () => {
    try {
      await testEmergencyPush(normalizeServerUrl(prefs.serverUrl || defaultServerUrl()));
      notify('Emergency test sent. It should vibrate even in silent/DND only if DND access is granted.', 'success');
    } catch (error) {
      notify(friendlyError(error, 'Could not send emergency test notification.'), 'danger');
    }
  }, [notify, prefs.serverUrl]);

  const refreshFromServer = useCallback(async () => {
    try {
      const state = await fetchSyncState(prefs.serverUrl);
      applyServerState(state);
      if (connection !== 'online') setConnection('online');
    } catch {
      if (connection === 'online') setConnection('offline');
      throw new Error('Could not refresh');
    }
  }, [prefs.serverUrl, connection, applyServerState]);

  const connectLive = useCallback(
    async (url?: string): Promise<{ ok: boolean; detail: string }> => {
      const normalized = normalizeServerUrl(url ?? prefs.serverUrl ?? '');
      const problem = serverUrlProblem(normalized);
      if (problem) {
        notify(problem, 'warning');
        return { ok: false, detail: problem };
      }
      if (!getAuthToken()) {
        const detail =
          'Sign out and sign in again while the server is reachable to turn on live sync.';
        notify(detail, 'warning');
        return { ok: false, detail };
      }
      setConnection('connecting');
      const check = await checkServerDetailed(normalized);
      if (!check.reachable) {
        setConnection('offline');
        setPrefs((current) => ({ ...current, serverUrl: normalized }));
        notify(check.detail, 'danger');
        return { ok: false, detail: check.detail };
      }
      try {
        const state = await fetchSyncState(normalized);
        applyServerState(state);
        setPrefs((current) => ({ ...current, serverUrl: normalized, liveSync: true }));
        setConnection('online');
        notify('Live sync connected. Alerts now travel between devices.', 'success');
        return { ok: true, detail: check.detail };
      } catch (error) {
        const detail = describeConnectionFailure(error);
        setConnection('offline');
        setPrefs((current) => ({ ...current, serverUrl: normalized }));
        notify(detail, 'danger');
        return { ok: false, detail };
      }
    },
    [notify, prefs.serverUrl, applyServerState],
  );

  const disconnectLive = useCallback(() => {
    setPrefs((current) => ({ ...current, liveSync: false }));
    setConnection('demo');
    // Do not leave the server's data (other people's alerts) on this device.
    pendingAlerts.current.clear();
    pendingTypes.current.clear();
    syncPendingCount();
    setAlerts(buildDemoAlerts());
    setBroadcasts(buildDemoBroadcasts());
    notify('Live sync off. This device is using demo data.', 'info');
  }, [notify, syncPendingCount]);

  useEffect(() => {
    if (!ready || !user || !prefs.liveSync || autoConnectTried.current) return;
    autoConnectTried.current = true;
    void connectLive(prefs.serverUrl);
  }, [ready, user, prefs.liveSync, prefs.serverUrl, connectLive]);

  useLiveSync({
    user,
    liveSync: prefs.liveSync,
    serverUrl: prefs.serverUrl,
    connection,
    setConnection,
    applyServerState,
    notify,
    pendingAlerts,
    pendingTypes,
    onPendingChange: syncPendingCount,
  });

  const { sendSos, cancelAlert, setEmergencyType, acknowledgeAlert, resolveAlert } = useAlertActions({
    user,
    alerts,
    prefs,
    connection,
    setAlerts,
    setConnection,
    notify,
    pendingAlerts,
    pendingTypes,
    onPendingChange: syncPendingCount,
  });


  const { sendBroadcast, endBroadcast, acknowledgeEmergency, activeEmergency } = useBroadcasts({
    user,
    prefs,
    connection,
    broadcasts,
    setBroadcasts,
    setPrefs,
    setConnection,
    notify,
  });


  const resetDemo = useCallback(async () => {
    const token = pushTokenRef.current;
    const url = normalizeServerUrl(prefs.serverUrl);
    if (token && url && getAuthToken()) {
      void unregisterPushToken(url, token).catch(() => undefined);
    }
    pushTokenRef.current = null;
    pushAttemptKey.current = '';
    pendingAlerts.current.clear();
    pendingTypes.current.clear();
    syncPendingCount();
    await storage.clearAll();
    const seededAlerts = buildDemoAlerts();
    const seededBroadcasts = buildDemoBroadcasts();
    setPushEnabled(false);
    setPushPermissionDenied(false);
    setUser(null);
    setAlerts(seededAlerts);
    setBroadcasts(seededBroadcasts);
    setPrefs({ ...DEFAULT_PREFERENCES, serverUrl: defaultServerUrl() });
    setConnection('demo');
    autoConnectTried.current = false;
    await storage.saveState({ alerts: seededAlerts, broadcasts: seededBroadcasts });
    notify('Demo data reset. Log in to start again.', 'info');
  }, [notify, prefs.serverUrl, syncPendingCount]);

  const handleShake = useCallback(() => {
    if (!user || user.role !== 'student') return;
    const hasActive = alerts.some(
      (alert) =>
        alert.studentIdNumber === user.idNumber && alert.status !== 'resolved',
    );
    if (hasActive) {
      notify('You already have an active SOS. Open it from the home screen.', 'warning');
      return;
    }
    void sendSos('silent');
  }, [alerts, notify, sendSos, user]);

  const { available: shakeAvailable } = useShakeSos(
    Boolean(user?.role === 'student' && prefs.silentSosEnabled),
    handleShake,
  );

  const handleVoicePermissionDenied = useCallback(() => {
    updatePreferences({ voiceSosEnabled: false });
    if (!voiceDeniedNotified.current) {
      notify('Voice SOS is off because microphone access was denied.', 'warning');
      voiceDeniedNotified.current = true;
    }
  }, [notify, updatePreferences]);

  const {
    available: voiceAvailable,
    listening: voiceListening,
    permissionDenied: voicePermissionDenied,
  } = useVoiceSos(
    Boolean(user?.role === 'student' && prefs.voiceSosEnabled),
    handleShake,
    handleVoicePermissionDenied,
  );

  useEffect(() => {
    if (!voicePermissionDenied) voiceDeniedNotified.current = false;
  }, [voicePermissionDenied]);

  // Background silent SOS: start the native shake guard while the screen-off feature is on.
  useEffect(() => {
    if (!prefs.backgroundShakeEnabled) return;
    if (!user || user.role !== 'student') {
      stopShakeGuard();
      return;
    }
    if (Platform.OS !== 'android') return;
    void startShakeGuard();
    return () => stopShakeGuard();
  }, [prefs.backgroundShakeEnabled, user]);

  const value = useMemo<AppContextValue>(
    () => ({
      ready,
      user,
      alerts,
      broadcasts,
      prefs,
      connection,
      pendingSosCount,
      toast,
      activeEmergency,
      shakeAvailable,
      pushAvailable,
      pushEnabled,
      pushPermissionDenied,
      pushStatus,
      pushDetail,
      openPushSettings,
      sendTestNotification,
      sendEmergencyTestNotification,
      voiceAvailable,
      voiceListening,
      voicePermissionDenied,
      openVoiceSettings,
      demoEnabled: DEMO_ENABLED,
      beginLogin,
      completeLogin,
      logout,
      sendSos,
      cancelAlert,
      setEmergencyType,
      acknowledgeAlert,
      resolveAlert,
      sendBroadcast,
      endBroadcast,
      acknowledgeEmergency,
      updatePreferences,
      connectLive,
      disconnectLive,
      refreshFromServer,
      resetDemo,
      notify,
    }),
    [
      ready,
      user,
      alerts,
      broadcasts,
      prefs,
      connection,
      pendingSosCount,
      toast,
      activeEmergency,
      shakeAvailable,
      pushAvailable,
      pushEnabled,
      pushPermissionDenied,
      pushStatus,
      pushDetail,
      openPushSettings,
      sendTestNotification,
      voiceAvailable,
      voiceListening,
      voicePermissionDenied,
      beginLogin,
      completeLogin,
      logout,
      sendSos,
      cancelAlert,
      setEmergencyType,
      acknowledgeAlert,
      resolveAlert,
      sendBroadcast,
      endBroadcast,
      acknowledgeEmergency,
      updatePreferences,
      connectLive,
      disconnectLive,
      refreshFromServer,
      resetDemo,
      notify,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside AppProvider');
  return context;
}
