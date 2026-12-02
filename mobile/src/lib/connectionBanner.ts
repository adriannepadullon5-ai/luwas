import { ConnectionStatus } from '../types';

export interface ConnectionBannerInput {
  liveSync: boolean;
  connection: ConnectionStatus;
  pendingSosCount: number;
}

export interface ConnectionBanner {
  kind: 'offline' | 'demo';
  /** Visible copy. Kept short so it stays readable at 1.36× text scale. */
  text: string;
}

/**
 * One persistent strip for the signed-in shell. Live mode must never look healthy while the
 * server is unreachable, and the retry count tells a student their SOS is still on the phone.
 */
export function connectionBanner({
  liveSync,
  connection,
  pendingSosCount,
}: ConnectionBannerInput): ConnectionBanner | null {
  if (!liveSync) {
    return { kind: 'demo', text: 'Demo mode — data stays on this phone' };
  }
  if (connection === 'online') return null;

  const pending = Math.max(0, pendingSosCount);
  const suffix = pending > 0 ? ` ${pending} SOS waiting to retry.` : '';
  return { kind: 'offline', text: `Offline — SOS will keep retrying.${suffix}` };
}
