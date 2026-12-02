import { useCallback, useEffect, useState } from 'react';
import { ConnectionBanner } from './components/ConnectionBanner';
import { useLiveSync } from './hooks/useLiveSync';
import { setAuthToken, setUnauthorizedHandler } from './lib/api';
import { clearSession, loadSession } from './lib/session';
import { DashboardScreen } from './screens/DashboardScreen';
import { LoginScreen } from './screens/LoginScreen';
import type { DirectoryPerson } from './types';

export function App() {
  const [user, setUser] = useState<DirectoryPerson | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const { alerts, broadcasts, connection, clear } = useLiveSync(!!user);

  const signOut = useCallback((message?: string) => {
    clearSession();
    setAuthToken(null);
    clear();
    setUser(null);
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
    <div className="app-shell">
      <ConnectionBanner status={connection} />
      <DashboardScreen
        user={user}
        alerts={alerts}
        broadcasts={broadcasts}
        onSignOut={() => signOut()}
      />
    </div>
  );
}
