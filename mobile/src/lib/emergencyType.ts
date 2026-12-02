import { AppUser, EmergencyType, SosAlert } from '../types';

export const EMERGENCY_TYPES: readonly EmergencyType[] = [
  'medical',
  'fire',
  'mobility',
  'unsafe',
  'other',
];

export type EmergencyTypeIcon =
  | 'medical-outline'
  | 'flame-outline'
  | 'accessibility-outline'
  | 'person-outline'
  | 'help-circle-outline';

export type EmergencyTypeTone = 'red' | 'amber' | 'blue' | 'purple' | 'neutral';

export interface EmergencyTypeMeta {
  label: string;
  icon: EmergencyTypeIcon;
  tone: EmergencyTypeTone;
}

/** Labels and icons shared by the student chips and every read-only alert surface. */
export const EMERGENCY_TYPE_META: Record<EmergencyType, EmergencyTypeMeta> = {
  medical: { label: 'Medical', icon: 'medical-outline', tone: 'red' },
  fire: { label: 'Fire', icon: 'flame-outline', tone: 'amber' },
  mobility: { label: 'Mobility / Stuck', icon: 'accessibility-outline', tone: 'blue' },
  unsafe: { label: 'Unsafe person', icon: 'person-outline', tone: 'purple' },
  other: { label: 'Other', icon: 'help-circle-outline', tone: 'neutral' },
};

export function isEmergencyType(value: unknown): value is EmergencyType {
  return typeof value === 'string' && (EMERGENCY_TYPES as readonly string[]).includes(value);
}

export function emergencyTypeMeta(type?: EmergencyType): EmergencyTypeMeta | null {
  return type ? EMERGENCY_TYPE_META[type] : null;
}

/**
 * Only the student who sent the alert may add a type, and only while it is open.
 * The server enforces the same rule; this keeps the UI honest and avoids needless PATCHes.
 */
export function canSetEmergencyType(alert: SosAlert, user: AppUser | null): boolean {
  return Boolean(
    user &&
      user.role === 'student' &&
      alert.studentIdNumber === user.idNumber &&
      alert.status !== 'resolved',
  );
}
