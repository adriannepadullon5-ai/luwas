/**
 * Optional build-time default for the Luwas sync server. Kept separate from config.ts so it
 * can be tested without React Native's __DEV__ global.
 */
export function configuredDefaultServerUrl(): string {
  return (process.env.EXPO_PUBLIC_DEFAULT_SERVER_URL ?? '').trim().replace(/\/+$/, '');
}

/** Resolve a saved address, the build-time default, then the platform fallback, in that order. */
export function savedOrConfiguredServerUrl(saved?: string | null, fallback = ''): string {
  return (saved ?? '').trim() || configuredDefaultServerUrl() || fallback;
}
