import { ApiError } from './apiError';

/** The result of one health check, with a message that can be shown as-is. */
export interface ServerCheck {
  reachable: boolean;
  detail: string;
  checkedAt: number;
}

/** Which sign-in path the app should take when the user enters an ID number. */
export type LoginMode = 'code' | 'demo' | 'ask' | 'error';

export interface LoginModeDecision {
  mode: LoginMode;
  detail: string;
}

/** Turn a failed request into plain words the user can act on. */
export function describeConnectionFailure(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 0) return error.message || 'Server address is not allowed.';
    return `Server returned HTTP ${error.status}. Check the address and try again.`;
  }
  const message = error instanceof Error ? error.message : '';
  if (
    (error as { name?: string } | null)?.name === 'AbortError' ||
    /abort|timeout|timed out/i.test(message)
  ) {
    return 'The server did not answer in time (timeout). Check that it is running and try again.';
  }
  return 'Connection refused or blocked. Check the address and Wi-Fi. If the address uses http://, this build may be blocking cleartext traffic.';
}

/**
 * A saved, reachable server always wins: never fall back to demo sign-in silently.
 * When that server is unreachable, let the user choose instead of guessing.
 */
export function decideLoginMode(input: {
  savedServerUrl: string;
  reachable: boolean;
  demoEnabled: boolean;
}): LoginModeDecision {
  const { savedServerUrl, reachable, demoEnabled } = input;
  if (reachable) {
    return { mode: 'code', detail: 'Connected to server. Sign in with the one-time code.' };
  }
  if (!demoEnabled) {
    return {
      mode: 'error',
      detail: 'Cannot reach the Luwas server. Check your connection and try again.',
    };
  }
  if (savedServerUrl.trim()) {
    return {
      mode: 'ask',
      detail:
        'The sync server is not reachable. Try again, or continue in Demo mode with local sample data.',
    };
  }
  return { mode: 'demo', detail: 'Demo mode: using local sample data on this device.' };
}

/** Short local time for the "last checked" line. */
export function formatCheckTime(checkedAt: number): string {
  return new Date(checkedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
