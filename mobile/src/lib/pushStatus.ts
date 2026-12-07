export type PushRegistrationResult = {
  token: string | null;
  permissionDenied?: boolean;
  setupMissing?: boolean;
  /** The real error thrown by getExpoPushTokenAsync or token registration. */
  error?: unknown;
};

export type PushStatusLabel = 'On' | 'Off: blocked' | 'Not available' | 'Could not turn on';

function errorText(error: unknown): string {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : '';
  return [code, message].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}

export function shortPushReason(error: unknown): string {
  return errorText(error).slice(0, 80) || 'unknown error';
}

export function isMissingPushSetup(error: unknown): boolean {
  return /google[- ]?services|firebase|fcm|no experience id|experience id|project ?id|ERR_NOTIFICATIONS_NO_EXPERIENCE_ID/i.test(
    errorText(error),
  );
}

/** The only labels Profile is allowed to show for push registration. */
export function pushStatusText(result: PushRegistrationResult): PushStatusLabel {
  if (result.token) return 'On';
  if (result.permissionDenied) return 'Off: blocked';
  if (result.setupMissing || (result.error && isMissingPushSetup(result.error))) return 'Not available';
  if (result.error) return 'Could not turn on';
  return 'Not available';
}

/** Technical registration detail, for the dev/admin "Details" row. */
export function pushStatusDetail(result: PushRegistrationResult): string {
  if (result.token) return '';
  if (result.permissionDenied) return 'Notifications blocked.';
  if (result.setupMissing || (result.error && isMissingPushSetup(result.error))) {
    return errorText(result.error) || 'Firebase configuration missing.';
  }
  if (result.error) return errorText(result.error) || shortPushReason(result.error);
  return 'Push registration has not completed.';
}

/** The test-notification action is only offered when push is actually on and Live sync is on. */
export function shouldShowTestPush(status: PushStatusLabel | string, liveSync: boolean): boolean {
  return status === 'On' && liveSync;
}
