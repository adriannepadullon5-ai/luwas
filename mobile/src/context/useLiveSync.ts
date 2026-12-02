import { MutableRefObject, useEffect } from 'react';
import {
  ApiError,
  checkServer,
  createAlertOnServer,
  fetchSyncState,
  updateAlertOnServer,
} from '../lib/api';
import { AppUser, ConnectionStatus, EmergencyType, SosAlert, SyncState, ToastMessage } from '../types';
import { isPermanentRejection } from './helpers';

interface LiveSyncOptions {
  user: AppUser | null;
  liveSync: boolean;
  serverUrl: string;
  connection: ConnectionStatus;
  setConnection: (status: ConnectionStatus) => void;
  applyServerState: (state: SyncState) => void;
  notify: (text: string, tone?: ToastMessage['tone']) => void;
  /** SOS alerts that have not reached the server yet. */
  pendingAlerts: MutableRefObject<Map<string, SosAlert>>;
  /** Emergency types chosen while offline. */
  pendingTypes: MutableRefObject<Map<string, EmergencyType>>;
  onPendingChange: () => void;
}

export const POLL_INTERVAL_MS = 4_000;
export const RECONNECT_INTERVAL_MS = 10_000;
export const SOS_RETRY_INTERVAL_MS = 5_000;

/**
 * The three background loops of live mode:
 *  1. poll the server while online,
 *  2. probe it while offline and resume when it answers,
 *  3. retry any SOS or emergency type that has not been delivered until the server accepts it.
 */
export function useLiveSync({
  user,
  liveSync,
  serverUrl,
  connection,
  setConnection,
  applyServerState,
  notify,
  pendingAlerts,
  pendingTypes,
  onPendingChange,
}: LiveSyncOptions) {
  useEffect(() => {
    if (!user || !liveSync || connection !== 'online') return;
    const timer = setInterval(async () => {
      try {
        applyServerState(await fetchSyncState(serverUrl));
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return; // handled by the 401 handler
        setConnection('offline');
        notify('Live sync paused — the server is unreachable.', 'warning');
      }
    }, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [user, liveSync, serverUrl, connection, notify, applyServerState, setConnection]);

  useEffect(() => {
    if (!user || !liveSync || connection !== 'offline') return;
    const timer = setInterval(async () => {
      if (await checkServer(serverUrl)) {
        try {
          applyServerState(await fetchSyncState(serverUrl));
          setConnection('online');
          notify('Reconnected to live sync.', 'success');
        } catch {
          // Keep retrying quietly.
        }
      }
    }, RECONNECT_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [user, liveSync, serverUrl, connection, notify, applyServerState, setConnection]);

  useEffect(() => {
    if (!user || !liveSync) return;
    const timer = setInterval(async () => {
      if (pendingAlerts.current.size === 0) return;
      for (const [id, pending] of Array.from(pendingAlerts.current.entries())) {
        try {
          await createAlertOnServer(serverUrl, pending);
          pendingAlerts.current.delete(id);
          onPendingChange();
          if (pending.emergencyType) {
            void updateAlertOnServer(serverUrl, id, {
              emergencyType: pending.emergencyType,
            }).catch(() => undefined);
          }
          setConnection('online');
          notify('Your SOS reached the responders.', 'success');
        } catch (error) {
          if (isPermanentRejection(error)) {
            pendingAlerts.current.delete(id);
            onPendingChange();
            notify(error.message, 'warning');
          }
        }
      }
    }, SOS_RETRY_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [user, liveSync, serverUrl, notify, pendingAlerts, onPendingChange, setConnection]);

  useEffect(() => {
    if (!user || !liveSync) return;
    const timer = setInterval(async () => {
      if (pendingTypes.current.size === 0) return;
      for (const [id, type] of Array.from(pendingTypes.current.entries())) {
        try {
          await updateAlertOnServer(serverUrl, id, { emergencyType: type });
          pendingTypes.current.delete(id);
          applyServerState(await fetchSyncState(serverUrl));
          setConnection('online');
        } catch (error) {
          if (isPermanentRejection(error)) {
            pendingTypes.current.delete(id);
            try {
              applyServerState(await fetchSyncState(serverUrl));
            } catch {
              // The next poll will restore the last saved value.
            }
          }
        }
      }
    }, SOS_RETRY_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [user, liveSync, serverUrl, applyServerState, pendingTypes, setConnection]);
}
