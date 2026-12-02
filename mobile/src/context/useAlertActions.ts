import { Dispatch, MutableRefObject, SetStateAction, useCallback } from 'react';
import { announceEvent } from '../lib/accessibility';
import { ApiError, createAlertOnServer, updateAlertOnServer } from '../lib/api';
import { canSetEmergencyType, emergencyTypeMeta } from '../lib/emergencyType';
import {
  confirmTypeSaved,
  emergencyTypeFailureMessage,
  emergencyTypePatch,
  markTypePending,
  typeSaveFailure,
} from '../lib/emergencyTypeSync';
import { silentSosFeedback, sosSentFeedback, warningFeedback } from '../lib/haptics';
import { getLocationSnapshot, LocationSnapshot } from '../lib/location';
import {
  AlertKind,
  AppUser,
  ConnectionStatus,
  EmergencyType,
  Preferences,
  SosAlert,
  ToastMessage,
} from '../types';
import { isPermanentRejection, makeId } from './helpers';

interface AlertActionsOptions {
  user: AppUser | null;
  alerts: SosAlert[];
  prefs: Preferences;
  connection: ConnectionStatus;
  setAlerts: Dispatch<SetStateAction<SosAlert[]>>;
  setConnection: (status: ConnectionStatus) => void;
  notify: (text: string, tone?: ToastMessage['tone']) => void;
  pendingAlerts: MutableRefObject<Map<string, SosAlert>>;
  /** Emergency types chosen while offline, retried by useLiveSync. */
  pendingTypes: MutableRefObject<Map<string, EmergencyType>>;
  onPendingChange: () => void;
}

/** Sending an SOS (queued and retried until delivered) and changing an alert's status. */
export function useAlertActions({
  user,
  alerts,
  prefs,
  connection,
  setAlerts,
  setConnection,
  notify,
  pendingAlerts,
  pendingTypes,
  onPendingChange,
}: AlertActionsOptions) {
  const sendSos = useCallback(
    async (kind: AlertKind, snapshot?: LocationSnapshot): Promise<SosAlert | null> => {
      if (!user || user.role !== 'student') return null;
      const location = snapshot ?? (await getLocationSnapshot(prefs.manualLocation));
      const now = new Date().toISOString();
      const alert: SosAlert = {
        id: makeId('sos'),
        studentIdNumber: user.idNumber,
        studentName: user.name,
        programCode: user.programCode ?? 'UNASSIGNED',
        programName: user.programName,
        kind,
        status: 'active',
        lat: location.lat,
        lng: location.lng,
        locationLabel: location.label,
        locationSource: location.source,
        locationAccuracy: location.accuracy,
        createdAt: now,
        updatedAt: now,
        device: `${user.programCode ?? 'Campus'} device`,
        studentDisability: user.disability,
        caregiverName: prefs.caregiverName.trim() || undefined,
        caregiverPhone: prefs.caregiverPhone.trim() || undefined,
      };

      setAlerts((current) => [alert, ...current]);
      const hasFix = location.source !== 'unavailable';
      const message = hasFix
        ? `${kind === 'silent' ? 'Silent SOS sent.' : 'SOS sent.'} Your program responders have your location.`
        : `${kind === 'silent' ? 'Silent SOS sent.' : 'SOS sent.'} No GPS fix was available, so responders will call you. Stay where you are if it is safe.`;
      if (kind === 'silent') {
        silentSosFeedback();
        notify(message, hasFix ? 'success' : 'warning');
        announceEvent(message, prefs.voiceAnnouncements);
      } else {
        sosSentFeedback();
        notify(message, hasFix ? 'danger' : 'warning');
        announceEvent(message, prefs.voiceAnnouncements);
      }

      if (prefs.liveSync) {
        // Queue first so the alert survives a failed send and is retried automatically.
        pendingAlerts.current.set(alert.id, alert);
        onPendingChange();
        try {
          await createAlertOnServer(prefs.serverUrl, alert);
          // A type chosen during a retry is applied with PATCH, never hidden in the SOS POST.
          const delivered = pendingAlerts.current.get(alert.id);
          pendingAlerts.current.delete(alert.id);
          onPendingChange();
          if (delivered?.emergencyType) {
            void updateAlertOnServer(prefs.serverUrl, alert.id, {
              emergencyType: delivered.emergencyType,
            }).catch(() => {
              notify('SOS delivered, but its type was not saved. Choose it again.', 'warning');
            });
          }
        } catch (error) {
          if (isPermanentRejection(error)) {
            pendingAlerts.current.delete(alert.id);
            onPendingChange();
            notify(error.message, 'warning');
          } else {
            setConnection('offline');
            notify(
              'SOS not delivered yet. Retrying automatically. If this continues, call campus security.',
              'warning',
            );
          }
        }
      }
      return alert;
    },
    [
      user,
      setAlerts,
      setConnection,
      pendingAlerts,
      onPendingChange,
      prefs.liveSync,
      prefs.serverUrl,
      prefs.caregiverName,
      prefs.caregiverPhone,
      prefs.manualLocation,
      prefs.voiceAnnouncements,
      notify,
    ],
  );

  const patchAlert = useCallback(
    (
      id: string,
      patch: Partial<SosAlert>,
      message: string,
      tone: ToastMessage['tone'],
      keepPending = false,
    ) => {
      setAlerts((current) =>
        current.map((alert) =>
          alert.id === id ? { ...alert, ...patch, updatedAt: new Date().toISOString() } : alert,
        ),
      );
      notify(message, tone);
      if (pendingAlerts.current.has(id)) {
        const pending = pendingAlerts.current.get(id);
        if (keepPending && pending) {
          // Keep the type for the PATCH that follows delivery of the queued SOS.
          pendingAlerts.current.set(id, { ...pending, ...patch });
        } else {
          // Cancelled before it ever reached the server, so there is nothing to update there.
          pendingAlerts.current.delete(id);
          onPendingChange();
        }
        return;
      }
      if (prefs.liveSync && connection === 'online') {
        updateAlertOnServer(prefs.serverUrl, id, patch).catch((error) => {
          if (error instanceof ApiError && error.status === 401) return;
          if (error instanceof ApiError && error.status > 0) {
            notify(error.message, 'warning');
            return;
          }
          setConnection('offline');
        });
      }
    },
    [
      notify,
      setAlerts,
      setConnection,
      pendingAlerts,
      onPendingChange,
      prefs.liveSync,
      prefs.serverUrl,
      connection,
    ],
  );

  const cancelAlert = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      patchAlert(
        id,
        { status: 'resolved', resolvedAt: now, acknowledgedBy: 'Cancelled by student' },
        'Alert cancelled. Responders were told that you are safe.',
        'info',
      );
      warningFeedback();
    },
    [patchAlert],
  );

  const setEmergencyType = useCallback(
    (id: string, type: EmergencyType) => {
      const alert = alerts.find((item) => item.id === id);
      if (!alert || !canSetEmergencyType(alert, user)) return;
      const previousType = alert.emergencyType;
      const label = emergencyTypeMeta(type)?.label ?? 'emergency type';

      // A queued SOS will apply the type with the PATCH that follows delivery.
      if (pendingAlerts.current.has(id)) {
        const pending = pendingAlerts.current.get(id);
        if (pending) pendingAlerts.current.set(id, { ...pending, emergencyType: type });
        setAlerts((current) => markTypePending(current, id, type));
        notify(`${label} will be saved with your SOS.`, 'info');
        return;
      }

      // Offline: keep the choice and retry it from useLiveSync, like a pending SOS.
      if (!prefs.liveSync || connection !== 'online') {
        pendingTypes.current.set(id, type);
        setAlerts((current) => markTypePending(current, id, type));
        notify(`${label} saved on this phone — it will sync when the server is back.`, 'info');
        return;
      }

      setAlerts((current) => markTypePending(current, id, type));
      updateAlertOnServer(prefs.serverUrl, id, emergencyTypePatch(type))
        .then(() => {
          pendingTypes.current.delete(id);
          setAlerts((current) => confirmTypeSaved(current, id));
          const message = `Type added: ${label}. Responders can see it.`;
          notify(message, 'success');
          announceEvent(message, prefs.voiceAnnouncements);
        })
        .catch((error) => {
          setAlerts((current) => typeSaveFailure(current, id, previousType).alerts);
          notify(emergencyTypeFailureMessage(error), 'warning');
        });
    },
    [
      alerts,
      user,
      pendingAlerts,
      pendingTypes,
      setAlerts,
      notify,
      prefs.liveSync,
      prefs.serverUrl,
      prefs.voiceAnnouncements,
      connection,
    ],
  );

  const acknowledgeAlert = useCallback(
    (id: string) => {
      if (!user) return;
      patchAlert(
        id,
        { status: 'acknowledged', acknowledgedBy: user.name, acknowledgedAt: new Date().toISOString() },
        'Alert acknowledged. Responders are on the way.',
        'success',
      );
    },
    [patchAlert, user],
  );

  const resolveAlert = useCallback(
    (id: string) => {
      patchAlert(
        id,
        { status: 'resolved', resolvedAt: new Date().toISOString() },
        'Alert marked resolved. Student safety confirmed.',
        'success',
      );
    },
    [patchAlert],
  );


  return { sendSos, cancelAlert, setEmergencyType, acknowledgeAlert, resolveAlert };
}
