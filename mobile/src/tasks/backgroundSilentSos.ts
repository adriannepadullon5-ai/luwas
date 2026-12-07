import * as Notifications from 'expo-notifications';
import { defineTask } from 'expo-task-manager';
import { storage } from '../lib/storage';
import { getLocationSnapshot } from '../lib/location';
import { createAlertOnServer, fetchSyncState, setAuthToken } from '../lib/api';
import { isPermanentRejection, makeId } from '../context/helpers';
import type { SosAlert } from '../types';

/**
 * Headless JS task that turns a background shake into a silent SOS while the app is closed.
 *
 * It reads the stored session, reuses the same alert shape and pending-queue rules as the
 * in-app silent SOS, and sends with `kind: 'silent'`. Without a signed-in session it only
 * posts a sign-in notification and sends nothing.
 */
export const BACKGROUND_SILENT_SOS_TASK = 'luwasBackgroundSilentSos';

defineTask(BACKGROUND_SILENT_SOS_TASK, async () => {
  try {
    await sendBackgroundSilentSos();
  } catch {
    // The service already showed the countdown; avoid crashing the headless task.
  }
});

async function notify(title: string, body: string): Promise<void> {
  try {
    await Notifications.scheduleNotificationAsync({
      content: { title, body },
      trigger: null,
    });
  } catch {
    // Best-effort; the native guard keeps running.
  }
}

async function sendBackgroundSilentSos(): Promise<void> {
  const session = await storage.loadSession();
  const user = session?.user ?? null;
  if (!session?.token || !user || user.role !== 'student') {
    await notify('Luwas Silent SOS', 'Sign in to Luwas to use Silent SOS');
    return;
  }

  const prefs = await storage.loadPreferences();
  if (!prefs.liveSync || !prefs.serverUrl.trim()) {
    await notify('Luwas Silent SOS', 'Connect to the campus server to send a Silent SOS.');
    return;
  }

  setAuthToken(session.token);

  // Respect server rule: do not create a duplicate if this student already has an active SOS.
  try {
    const state = await fetchSyncState(prefs.serverUrl);
    const hasActive = state.alerts.some(
      (a) => a.studentIdNumber === user.idNumber && a.status !== 'resolved',
    );
    if (hasActive) return;
  } catch {
    // If we can't confirm, fall through and let the server enforce its own rules.
  }

  const snapshot = await getLocationSnapshot(prefs.manualLocation);
  const now = new Date().toISOString();
  const alert: SosAlert = {
    id: makeId('sos'),
    studentIdNumber: user.idNumber,
    studentName: user.name,
    programCode: user.programCode ?? 'UNASSIGNED',
    programName: user.programName,
    kind: 'silent',
    status: 'active',
    lat: snapshot.lat,
    lng: snapshot.lng,
    locationLabel: snapshot.label,
    locationSource: snapshot.source,
    locationAccuracy: snapshot.accuracy,
    createdAt: now,
    updatedAt: now,
    device: `${user.programCode ?? 'Campus'} device`,
    studentDisability: user.disability,
    caregiverName: prefs.caregiverName.trim() || undefined,
    caregiverPhone: prefs.caregiverPhone.trim() || undefined,
  };

  try {
    await createAlertOnServer(prefs.serverUrl, alert);
  } catch (error) {
    // Transient errors: the alert is not queued here (no persistent headless queue yet).
    // Permanent rejections (rate limit / duplicate / auth) are ignored on purpose.
    if (!isPermanentRejection(error)) {
      await notify('Luwas Silent SOS', 'Could not send the SOS. Open Luwas when you can.');
    }
  }
}
