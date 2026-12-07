import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { Broadcast, DirectoryPerson, SosAlert, SyncState } from '../types';
import { ApiError } from './apiError';
import { DEMO_ENABLED } from './config';
import { configuredDefaultServerUrl } from './serverDefaults';

const TIMEOUT_MS = 4_500;

export { ApiError };

// ---------------------------------------------------------------------------
// Session token (held in memory; AppContext persists it in secure storage)
// ---------------------------------------------------------------------------

let authToken: string | null = null;
let onUnauthorized: (() => void) | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

/** Called when the server rejects the current token (expired or revoked). */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

// ---------------------------------------------------------------------------
// Server address helpers
// ---------------------------------------------------------------------------

export function defaultServerUrl(): string {
  const configured = configuredDefaultServerUrl();
  if (configured) return configured;
  if (Platform.OS === 'web') return 'http://localhost:8787';
  const hostUri =
    Constants.expoConfig?.hostUri ??
    (Constants.expoGoConfig as { debuggerHost?: string } | undefined)?.debuggerHost;
  const host = hostUri?.split(':')[0];
  if (host && host !== 'localhost' && host !== '127.0.0.1') {
    return `http://${host}:8787`;
  }
  return 'http://localhost:8787';
}

export function normalizeServerUrl(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `${__DEV__ || DEMO_ENABLED ? 'http' : 'https'}://${trimmed}`;
}

function allowCleartextTraffic(): boolean {
  return Constants.expoConfig?.extra?.allowCleartextTraffic === true;
}

/**
 * Single source of truth: app.config.ts sets the native Android cleartext flag and
 * exposes extra.allowCleartextTraffic, read here from expo-constants. Production/EAS
 * production builds keep https only; local preview/dev builds may use http.
 */
export function isAllowedServerUrl(value: string): boolean {
  if (!/^https?:\/\/[^\s/]+/i.test(value)) return false;
  if (/^https:\/\//i.test(value)) return true;
  if (__DEV__) return true;
  return allowCleartextTraffic();
}

export function serverUrlProblem(value: string): string | null {
  const normalized = normalizeServerUrl(value);
  if (!normalized) return 'Enter the address of the Luwas sync server.';
  if (!isAllowedServerUrl(normalized)) {
    return allowCleartextTraffic()
      ? 'Use an https:// address, or an http:// address on your local network.'
      : 'This build only connects to secure (https) servers.';
  }
  return null;
}

// ---------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------

export async function request<T>(
  baseUrl: string,
  path: string,
  init?: RequestInit,
  options: { timeout?: number; auth?: boolean } = {},
): Promise<T> {
  const { timeout = TIMEOUT_MS, auth = true } = options;
  const url = normalizeServerUrl(baseUrl);
  if (!isAllowedServerUrl(url)) throw new ApiError(0, 'Server address is not allowed');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(`${url}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(auth && authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...(init?.headers ?? {}),
      },
    });
    if (!response.ok) {
      let message = `Request failed (${response.status})`;
      try {
        const data = (await response.json()) as { error?: string };
        if (data?.error) message = data.error;
      } catch {
        // keep the generic message
      }
      if (response.status === 401 && auth && authToken) onUnauthorized?.();
      throw new ApiError(response.status, message);
    }
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function checkServer(baseUrl: string): Promise<boolean> {
  try {
    const result = await request<{ ok: boolean }>(
      baseUrl,
      '/api/health',
      { method: 'GET' },
      { timeout: 2_500, auth: false },
    );
    return result.ok === true;
  } catch {
    return false;
  }
}

export async function requestLoginCode(baseUrl: string, idNumber: string): Promise<void> {
  await request(
    baseUrl,
    '/api/auth/request',
    { method: 'POST', body: JSON.stringify({ idNumber }) },
    { auth: false },
  );
}

export interface VerifiedLogin {
  token: string;
  expiresAt: string;
  user: DirectoryPerson;
}

export async function verifyLoginCode(
  baseUrl: string,
  idNumber: string,
  code: string,
): Promise<VerifiedLogin> {
  return request<VerifiedLogin>(
    baseUrl,
    '/api/auth/verify',
    { method: 'POST', body: JSON.stringify({ idNumber, code }) },
    { auth: false },
  );
}

export async function fetchSyncState(baseUrl: string): Promise<SyncState> {
  return request<SyncState>(baseUrl, '/api/state', { method: 'GET' });
}

export async function createAlertOnServer(baseUrl: string, alert: SosAlert): Promise<void> {
  await request(baseUrl, '/api/alerts', {
    method: 'POST',
    body: JSON.stringify(alert),
  });
}

export async function updateAlertOnServer(
  baseUrl: string,
  id: string,
  patch: Partial<SosAlert>,
): Promise<void> {
  await request(baseUrl, `/api/alerts/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function createBroadcastOnServer(
  baseUrl: string,
  broadcast: Broadcast,
): Promise<void> {
  await request(baseUrl, '/api/broadcasts', {
    method: 'POST',
    body: JSON.stringify(broadcast),
  });
}

export async function updateBroadcastOnServer(
  baseUrl: string,
  id: string,
  patch: Partial<Broadcast>,
): Promise<void> {
  await request(baseUrl, `/api/broadcasts/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export async function resetServer(baseUrl: string): Promise<void> {
  await request(baseUrl, '/api/reset', { method: 'POST' });
}

/** Called after login so the server can reach this device when the app is closed. */
export async function registerPushToken(baseUrl: string, token: string): Promise<void> {
  await request(baseUrl, '/api/push-token', {
    method: 'POST',
    body: JSON.stringify({ token }),
  });
}

export async function unregisterPushToken(baseUrl: string, token: string): Promise<void> {
  await request(baseUrl, '/api/push-token', {
    method: 'DELETE',
    body: JSON.stringify({ token }),
  });
}

/** Sends one generic push to this account's registered devices. */
export async function testPush(baseUrl: string): Promise<void> {
  await request(baseUrl, '/api/push-test', { method: 'POST' });
}

/** Sends one emergency-channel push so vibration/DND can be tested on device. */
export async function testEmergencyPush(baseUrl: string): Promise<void> {
  await request(baseUrl, '/api/push-test-emergency', { method: 'POST' });
}
