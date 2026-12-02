/**
 * Optional build-time default for the Luwas sync server. Kept separate from config.ts so it
 * can be tested without React Native's __DEV__ global.
 */
export function configuredDefaultServerUrl(): string {
  return (process.env.EXPO_PUBLIC_DEFAULT_SERVER_URL ?? '').trim().replace(/\/+$/, '');
}

/** Loopback addresses point to the phone itself and are useless as a saved server on a physical device. */
export function isLoopbackServerUrl(value: string): boolean {
  try {
    const host = new URL(value).hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '::1';
  } catch {
    return false;
  }
}

/** Resolve a saved address, the build-time default, then the platform fallback, in that order. */
export function savedOrConfiguredServerUrl(
  saved?: string | null,
  fallback = '',
  options: { allowLoopback?: boolean } = {},
): string {
  const { allowLoopback = true } = options;
  const savedValue = (saved ?? '').trim();
  if (savedValue && (allowLoopback || !isLoopbackServerUrl(savedValue))) return savedValue;
  return configuredDefaultServerUrl() || fallback;
}
