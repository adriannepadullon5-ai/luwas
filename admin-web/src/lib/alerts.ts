import type { AlertStatus, SosAlert } from '../types';

export type AlertFilter = 'open' | 'acknowledged' | 'all';

export const STALE_ALERT_MS = 12 * 60 * 60 * 1000;

export function isStaleAlert(alert: SosAlert, now = Date.now()): boolean {
  if (alert.status !== 'active') return false;
  const created = Date.parse(alert.createdAt);
  if (Number.isNaN(created)) return false;
  return now - created > STALE_ALERT_MS;
}

export function alertCounts(alerts: SosAlert[], now = Date.now()) {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const todayStart = startOfToday.getTime();
  let active = 0;
  let acknowledged = 0;
  let resolvedToday = 0;
  for (const alert of alerts) {
    if (alert.status === 'active') active += 1;
    if (alert.status === 'acknowledged') acknowledged += 1;
    if (alert.status === 'resolved') {
      const resolvedAt = Date.parse(alert.resolvedAt ?? alert.updatedAt ?? alert.createdAt);
      if (!Number.isNaN(resolvedAt) && resolvedAt >= todayStart) resolvedToday += 1;
    }
  }
  return { active, acknowledged, resolvedToday };
}

export function filterAlerts(alerts: SosAlert[], filter: AlertFilter, query: string): SosAlert[] {
  const q = query.trim().toLowerCase();
  return alerts
    .filter((alert) => {
      if (filter === 'open') return alert.status === 'active';
      if (filter === 'acknowledged') return alert.status === 'acknowledged';
      return true;
    })
    .filter((alert) => {
      if (!q) return true;
      return alert.studentName.toLowerCase().includes(q) || alert.studentIdNumber.toLowerCase().includes(q);
    })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export function statusLabel(status: AlertStatus): string {
  if (status === 'active') return 'Active';
  if (status === 'acknowledged') return 'Acknowledged';
  return 'Resolved';
}

export function emergencyTypeLabel(type: SosAlert['emergencyType']): string {
  const labels: Record<string, string> = {
    medical: 'Medical',
    fire: 'Fire',
    mobility: 'Mobility',
    unsafe: 'Unsafe',
    other: 'Other',
  };
  return type ? (labels[type] ?? 'Other') : 'Not specified';
}

export function locationSourceLabel(source: SosAlert['locationSource']): string {
  if (source === 'gps') return 'GPS';
  if (source === 'last-known') return 'Last known';
  if (source === 'manual') return 'Landmark';
  return 'Unavailable';
}

export function locationWarning(source: SosAlert['locationSource']): string | null {
  if (source === 'last-known') return 'This is the last known location. The student may have moved.';
  if (source === 'manual') return 'This is a landmark reported by the student, not a GPS fix.';
  if (source === 'unavailable' || !source) return 'No usable location is available for this alert.';
  return null;
}

export function hasUsableLocation(alert: SosAlert): boolean {
  return alert.locationSource !== 'unavailable' && Number.isFinite(alert.lat) && Number.isFinite(alert.lng);
}
