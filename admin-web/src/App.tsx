import { useCallback, useEffect, useState } from 'react';
import { ConnectionBanner } from './components/ConnectionBanner';
import { fetchState, setAuthToken, setUnauthorizedHandler } from './lib/api';
import { clearSession, loadSession } from './lib/session';
import { DashboardScreen } from './screens/DashboardScreen';
import { LoginScreen } from './screens/LoginScreen';
import type { ConnectionStatus, DirectoryPerson } from './types';

export function App() {
  const [user, setUser] = useState<DirectoryPerson | null>(null);
  const [connection, setConnection] = useState<ConnectionStatus>('offline');
  const [notice, setNotice] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  const signOut = useCallback((message?: string) => {
    clearSession();
    setAuthToken(null);
    setUser(null);
    setConnection('offline');
    setNotice(message ?? null);
  }, []);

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

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setConnection('reconnecting');
    fetchState()
      .then(() => { if (!cancelled) setConnection('online'); })
      .catch((err) => {
        if (cancelled) return;
        // 401 is handled by the unauthorized handler.
        if (err && typeof err === 'object' && 'status' in err && err.status === 401) return;
        setConnection('offline');
      });
    return () => { cancelled = true; };
  }, [user]);

  if (!ready) return null;

  if (!user) {
    return <LoginScreen notice={notice} onSignedIn={(next) => { setNotice(null); setUser(next); }} />;
  }

  return (
    <div className="app-shell">
      <ConnectionBanner status={connection} />
      <DashboardScreen user={user} onSignOut={() => signOut()} />
    </div>
  );
}
