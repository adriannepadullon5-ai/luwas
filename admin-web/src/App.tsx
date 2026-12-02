import { useCallback, useEffect, useState } from 'react';
import { AppShell, type NavTab } from './components/AppShell';
import { useLiveSync } from './hooks/useLiveSync';
import { useMonitoring } from './hooks/useMonitoring';
import { setAuthToken, setUnauthorizedHandler } from './lib/api';
import { clearSession, loadSession } from './lib/session';
import { DashboardScreen } from './screens/DashboardScreen';
import { LoginScreen } from './screens/LoginScreen';
import type { DirectoryPerson } from './types';

export function App() {
  const [user, setUser] = useState<DirectoryPerson | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<NavTab>('live');
  const { alerts, broadcasts, connection, lastUpdatedAt, loaded, error, refresh, clear } = useLiveSync(!!user);
  const monitoring = useMonitoring(alerts);

  const signOut = useCallback((message?: string) => {
    clearSession();
    setAuthToken(null);
    clear();
    setUser(null);
    setTab('live');
    setNotice(message ?? null);
  }, [clear]);

  useEffect(() => {
    setUnauthorizedHandler(() => signOut('Sign in again'));
    return () => setUnauthorizedHandler(null);
  }, [signOut]);

  useEffect(() => {
    const session = loadSession();
    if (session?.token && session.user?.role === 'admin') {
      setAuthToken(session.token);
      setUser(session.user);
    } else if (session) {
      clearSession();
    }
    setReady(true);
  }, []);

  if (!ready) return null;

  if (!user) {
    return <LoginScreen notice={notice} onSignedIn={(next) => { setNotice(null); setUser(next); }} />;
  }

  return (
    <AppShell
      user={user}
      connection={connection}
      lastUpdatedAt={lastUpdatedAt}
      monitoring={monitoring.monitoring}
      muted={monitoring.muted}
      onStartMonitoring={() => void monitoring.startMonitoring()}
      onStopMonitoring={monitoring.stopMonitoring}
      onToggleMute={monitoring.toggleMute}
      onSignOut={() => signOut()}
      tab={tab}
      onTabChange={setTab}
    >
      <DashboardScreen
        user={user}
        alerts={alerts}
        broadcasts={broadcasts}
        connection={connection}
        lastUpdatedAt={lastUpdatedAt}
        loaded={loaded}
        syncError={error}
        onRetry={() => void refresh().catch(() => {})}
        tab={tab}
        announcement={monitoring.announcement}
        notifyNote={monitoring.notifyNote}
      />
    </AppShell>
  );
}
