import { EmergencyType, SosAlert, ToastMessage } from '../types';

export const EMERGENCY_TYPE_SAVE_ERROR = 'Could not save the emergency type. Try again.';

/** Keep the generic copy, but show why this PATCH failed while debugging. */
export function emergencyTypeFailureMessage(error?: unknown): string {
  const detail = error as { status?: unknown; message?: unknown } | null;
  const status = typeof detail?.status === 'number' ? detail.status : 0;
  const reason =
    typeof detail?.message === 'string' && detail.message.trim()
      ? detail.message.trim()
      : 'No response from the server';
  return `${EMERGENCY_TYPE_SAVE_ERROR} Status ${status}: ${reason}`;
}

/** The PATCH body for a type change never carries a status. */
export function emergencyTypePatch(type: EmergencyType): { emergencyType: EmergencyType } {
  return { emergencyType: type };
}

/** Show the chip immediately, but marked as saving until the server answers. */
export function markTypePending(alerts: SosAlert[], id: string, type: EmergencyType): SosAlert[] {
  return alerts.map((alert) =>
    alert.id === id
      ? { ...alert, emergencyType: type, emergencyTypePending: true, updatedAt: new Date().toISOString() }
      : alert,
  );
}

/** The server accepted the choice: clear the pending marker. */
export function confirmTypeSaved(alerts: SosAlert[], id: string): SosAlert[] {
  return alerts.map((alert) =>
    alert.id === id ? { ...alert, emergencyTypePending: false } : alert,
  );
}

/** The save failed or was queued: put the chip back to its last saved value. */
export function rollbackType(
  alerts: SosAlert[],
  id: string,
  previousType: EmergencyType | undefined,
): SosAlert[] {
  return alerts.map((alert) =>
    alert.id === id
      ? { ...alert, emergencyType: previousType, emergencyTypePending: false }
      : alert,
  );
}

/** One place for the failure result so the hook and the tests agree on copy and tone. */
export function typeSaveFailure(
  alerts: SosAlert[],
  id: string,
  previousType: EmergencyType | undefined,
  error?: unknown,
): { alerts: SosAlert[]; message: string; tone: ToastMessage['tone'] } {
  return {
    alerts: rollbackType(alerts, id, previousType),
    message: emergencyTypeFailureMessage(error),
    tone: 'warning',
  };
}
