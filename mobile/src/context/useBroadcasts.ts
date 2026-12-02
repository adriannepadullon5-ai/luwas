import { Dispatch, SetStateAction, useCallback, useEffect, useMemo, useRef } from 'react';
import { findProgram } from '../data/programs';
import {
  announceEvent,
  announceToScreenReader,
  speakEmergency,
  stopSpeaking,
} from '../lib/accessibility';
import { READ_ALOUD_INTERVAL_MS, READ_ALOUD_MAX_REPEATS } from '../lib/emergencyAlerts';
import { ApiError, createBroadcastOnServer, updateBroadcastOnServer } from '../lib/api';
import { warningFeedback } from '../lib/haptics';
import {
  AppUser,
  Broadcast,
  BroadcastScope,
  ConnectionStatus,
  Preferences,
  ToastMessage,
} from '../types';
import { BroadcastInput } from './contextTypes';
import { emergencyMatches, makeId } from './helpers';

interface BroadcastOptions {
  user: AppUser | null;
  prefs: Preferences;
  connection: ConnectionStatus;
  broadcasts: Broadcast[];
  setBroadcasts: Dispatch<SetStateAction<Broadcast[]>>;
  setPrefs: Dispatch<SetStateAction<Preferences>>;
  setConnection: (status: ConnectionStatus) => void;
  notify: (text: string, tone?: ToastMessage['tone']) => void;
}

/** Announcements, and the full-screen emergency that must be acknowledged. */
export function useBroadcasts({
  user,
  prefs,
  connection,
  broadcasts,
  setBroadcasts,
  setPrefs,
  setConnection,
  notify,
}: BroadcastOptions) {
  const spokenEmergency = useRef<{ id: string; count: number } | null>(null);

  const sendBroadcast = useCallback(
    (input: BroadcastInput): Broadcast | null => {
      if (!user || user.role !== 'admin') return null;
      const scope: BroadcastScope =
        user.adminLevel === 'campus' ? input.scope : 'program';
      const programCode =
        scope === 'program' ? user.adminProgram ?? user.programCode : undefined;
      const programName = programCode ? findProgram(programCode)?.name : undefined;
      const broadcast: Broadcast = {
        id: makeId('broadcast'),
        title: input.title.trim(),
        message: input.message.trim(),
        severity: input.severity,
        scope,
        programCode,
        programName,
        createdAt: new Date().toISOString(),
        createdBy: user.name,
        active: true,
      };

      setBroadcasts((current) => [broadcast, ...current]);
      if (broadcast.severity === 'emergency') {
        warningFeedback();
        notify(
          scope === 'campus'
            ? 'Campus-wide emergency sent. All devices will vibrate until acknowledged.'
            : `${programName ?? 'Program'} emergency sent to students.`,
          'danger',
        );
      } else {
        notify(
          scope === 'campus' ? 'Campus announcement sent.' : 'Program announcement sent.',
          'success',
        );
      }

      if (prefs.liveSync && connection === 'online') {
        createBroadcastOnServer(prefs.serverUrl, broadcast).catch((error) => {
          if (error instanceof ApiError && error.status === 401) return;
          if (error instanceof ApiError && error.status > 0) {
            notify(error.message, 'warning');
            return;
          }
          setConnection('offline');
          notify('Announcement saved locally, but live sync failed.', 'warning');
        });
      }
      return broadcast;
    },
    [user, prefs.liveSync, prefs.serverUrl, connection, notify, setBroadcasts, setConnection],
  );

  const endBroadcast = useCallback(
    (id: string) => {
      const endedAt = new Date().toISOString();
      setBroadcasts((current) =>
        current.map((broadcast) =>
          broadcast.id === id ? { ...broadcast, active: false, endedAt } : broadcast,
        ),
      );
      notify('Announcement ended.', 'info');
      if (prefs.liveSync && connection === 'online') {
        updateBroadcastOnServer(prefs.serverUrl, id, { active: false, endedAt }).catch(() => {
          setConnection('offline');
        });
      }
    },
    [notify, setBroadcasts, setConnection, prefs.liveSync, prefs.serverUrl, connection],
  );

  const acknowledgeEmergency = useCallback(
    (id: string) => {
      setPrefs((current) => ({
        ...current,
        acknowledgedBroadcastIds: Array.from(
          new Set([...current.acknowledgedBroadcastIds, id]),
        ),
      }));
      notify('Emergency acknowledged. Keep following campus instructions.', 'warning');
      announceEvent(
        'Emergency acknowledged. Keep following campus instructions.',
        prefs.voiceAnnouncements,
      );
    },
    [notify, setPrefs, prefs.voiceAnnouncements],
  );


  const activeEmergency = useMemo(() => {
    if (!user) return null;
    const matches = broadcasts
      .filter((broadcast) => emergencyMatches(broadcast, user))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return matches[0] ?? null;
  }, [broadcasts, user]);

  useEffect(() => {
    if (!activeEmergency || !user || !prefs.voiceAnnouncements) {
      spokenEmergency.current = null;
      stopSpeaking();
      return;
    }
    if (prefs.acknowledgedBroadcastIds.includes(activeEmergency.id)) {
      spokenEmergency.current = null;
      stopSpeaking();
      return;
    }
    if (spokenEmergency.current?.id === activeEmergency.id) return;

    const scope =
      activeEmergency.scope === 'campus' ? 'Campus-wide emergency' : 'Program emergency';
    const text = `${scope}. ${activeEmergency.title}. ${activeEmergency.message}`;
    spokenEmergency.current = { id: activeEmergency.id, count: 1 };
    announceToScreenReader(text);
    speakEmergency(text);

    const timer = setInterval(() => {
      const spoken = spokenEmergency.current;
      if (!spoken || spoken.id !== activeEmergency.id || spoken.count >= READ_ALOUD_MAX_REPEATS) {
        clearInterval(timer);
        return;
      }
      spoken.count += 1;
      speakEmergency(text);
    }, READ_ALOUD_INTERVAL_MS);

    return () => {
      clearInterval(timer);
      stopSpeaking();
    };
  }, [activeEmergency, user, prefs.voiceAnnouncements, prefs.acknowledgedBroadcastIds]);


  return { sendBroadcast, endBroadcast, acknowledgeEmergency, activeEmergency };
}
