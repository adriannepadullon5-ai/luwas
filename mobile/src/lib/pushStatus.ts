export type PushRegistrationResult = {
  token: string | null;
  permissionDenied?: boolean;
  setupMissing?: boolean;
  /** The real error thrown by getExpoPushTokenAsync or token registration. */
  error?: unknown;
};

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
export function pushStatusText(result: PushRegistrationResult): string {
  if (result.token) return 'On';
  if (result.permissionDenied) return 'Notifications blocked: open settings';
  if (result.setupMissing || (result.error && isMissingPushSetup(result.error))) {
    return 'Not set up: Firebase file missing in this build';
  }
  if (result.error) return `Could not register: ${shortPushReason(result.error)}`;
  return 'Not set up: Firebase file missing in this build';
}
