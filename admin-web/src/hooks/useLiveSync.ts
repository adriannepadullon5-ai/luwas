import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchState, getAuthToken } from '../lib/api';
import { parseSseBlock } from '../lib/sse';
import type { Broadcast, ConnectionStatus, SosAlert, SyncState } from '../types';

interface LiveSyncResult {
  alerts: SosAlert[];
  broadcasts: Broadcast[];
  connection: ConnectionStatus;
  lastUpdatedAt: number | null;
  loaded: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  clear: () => void;
}

export function useLiveSync(enabled: boolean): LiveSyncResult {
  const [alerts, setAlerts] = useState<SosAlert[]>([]);
  const [broadcasts, setBroadcasts] = useState<Broadcast[]>([]);
  const [connection, setConnection] = useState<ConnectionStatus>('offline');
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<number | null>(null);
  const disposedRef = useRef(false);
  const loadedRef = useRef(false);

  const clear = useCallback(() => {
    setAlerts([]);
    setBroadcasts([]);
    setLastUpdatedAt(null);
    setLoaded(false);
    loadedRef.current = false;
    setError(null);
  }, []);

  const applyState = useCallback((state: SyncState) => {
    setAlerts(Array.isArray(state.alerts) ? state.alerts : []);
    setBroadcasts(Array.isArray(state.broadcasts) ? state.broadcasts : []);
    setLastUpdatedAt(Date.now());
    setLoaded(true); loadedRef.current = true;
    setError(null);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const state = await fetchState();
      applyState(state);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load data. Check the server and try again.');
      throw err;
    }
  }, [applyState]);

  useEffect(() => {
    disposedRef.current = false;
    if (!enabled) {
      setConnection('offline');
      return;
    }

    const stop = () => {
      abortRef.current?.abort();
      abortRef.current = null;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    const scheduleReconnect = () => {
      if (disposedRef.current) return;
      setConnection('reconnecting');
      stop();
      timerRef.current = window.setTimeout(() => {
        void connect();
      }, 3000);
    };

    const connect = async () => {
      if (disposedRef.current) return;
      stop();
      const token = getAuthToken();
      if (!token) { setConnection('offline'); return; }
      setConnection((prev) => (prev === 'online' ? prev : 'reconnecting'));
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const res = await fetch('/api/stream', {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (res.status === 401) {
          setConnection('offline');
          // Trigger the global unauthorized handler through the normal API path.
          void fetchState().catch(() => {});
          return;
        }
        if (!res.ok || !res.body) throw new Error(`Stream failed (${res.status})`);

        setConnection('online');
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (!disposedRef.current) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let sep = buffer.indexOf('\n\n');
          while (sep !== -1) {
            const block = buffer.slice(0, sep);
            buffer = buffer.slice(sep + 2);
            const state = parseSseBlock(block);
            if (state) applyState(state);
            sep = buffer.indexOf('\n\n');
          }
        }
        if (!disposedRef.current) scheduleReconnect();
      } catch (err) {
        if (disposedRef.current || controller.signal.aborted) return;
        // Fallback: try polling once to distinguish auth errors from network errors.
        try {
          const state = await fetchState();
          if (disposedRef.current) return;
          applyState(state);
          setConnection('online');
          // Poll every 3 seconds as fallback when streaming is unavailable.
          const poll = async () => {
            if (disposedRef.current) return;
            try {
              const next = await fetchState();
              if (disposedRef.current) return;
              applyState(next);
              setConnection('online');
            } catch (pollErr) {
              if (!disposedRef.current) {
                setConnection('reconnecting');
                if (!loadedRef.current) setError(pollErr instanceof Error ? pollErr.message : 'Could not load data. Check the server and try again.');
              }
            }
            if (!disposedRef.current) timerRef.current = window.setTimeout(poll, 3000);
          };
          timerRef.current = window.setTimeout(poll, 3000);
          return;
        } catch (loadErr) {
          if (!disposedRef.current) setError(loadErr instanceof Error ? loadErr.message : 'Could not load data. Check the server and try again.');
        }
        scheduleReconnect();
      }
    };

    void connect();
    return () => {
      disposedRef.current = true;
      stop();
    };
  }, [enabled, applyState]);

  return { alerts, broadcasts, connection, lastUpdatedAt, loaded, error, refresh, clear };
}
