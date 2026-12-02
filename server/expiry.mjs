/** Time limits for demo data. Kept pure so the thresholds can be unit tested. */
export const STALE_SOS_MS = 12 * 60 * 60 * 1000;
export const BROADCAST_DURATION_MS = 4 * 60 * 60 * 1000;

export function isStaleSos(alert, now = Date.now()) {
  return (
    alert?.status !== 'resolved' &&
    now - new Date(alert?.createdAt ?? 0).getTime() >= STALE_SOS_MS
  );
}

export function isExpiredBroadcast(broadcast, now = Date.now()) {
  return (
    broadcast?.active === true &&
    now - new Date(broadcast?.createdAt ?? 0).getTime() >= BROADCAST_DURATION_MS
  );
}

export function staleSosReason() {
  return 'Auto-closed after 12 hours';
}
