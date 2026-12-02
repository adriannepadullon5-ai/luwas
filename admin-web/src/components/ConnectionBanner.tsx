import type { ConnectionStatus } from '../types';

const LABELS: Record<ConnectionStatus, string> = {
  online: 'Online',
  reconnecting: 'Reconnecting…',
  offline: 'Offline',
};

export function ConnectionBanner({ status }: { status: ConnectionStatus }) {
  return (
    <div className={`banner banner-${status}`} role="status" aria-live="polite">
      Connection: {LABELS[status]}
    </div>
  );
}
