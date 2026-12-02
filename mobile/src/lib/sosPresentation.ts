import { alertStatusMeta } from './alertStatus';
import { emergencyTypeMeta } from './emergencyType';
import { EmergencyType, SosAlert } from '../types';

/** Demo alerts older than this are no longer treated as active. */
export const STALE_SOS_MS = 12 * 60 * 60 * 1000;

/** Newest active first, then newest resolved — used by every alert list. */
export function sortAlertsActiveFirst(alerts: SosAlert[]): SosAlert[] {
  const rank = (alert: SosAlert) => (alert.status === 'resolved' ? 1 : 0);
  return [...alerts].sort((a, b) => {
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

/** A chosen type collapses to one small pill; tapping it expands the chips again. */
export function emergencyTypeSummary(type?: EmergencyType): string | null {
  const label = emergencyTypeMeta(type)?.label;
  return label ? `${label} · Change` : null;
}

export function isStaleSos(alert: SosAlert, now = Date.now()): boolean {
  return (
    alert.status !== 'resolved' && now - new Date(alert.createdAt).getTime() >= STALE_SOS_MS
  );
}

/** Exactly two badges: status and the most useful detail. No colour-only meaning. */
export function alertBadgeLabels(alert: SosAlert): [string, string] {
  const type = emergencyTypeMeta(alert.emergencyType)?.label;
  return [alertStatusMeta(alert.status).label, type ?? (alert.kind === 'silent' ? 'Silent' : 'SOS')];
}
