import type { Broadcast, SosAlert, SyncState, VerifiedLogin } from '../types';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let authToken: string | null = null;
let onUnauthorized: (() => void) | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler;
}

async function request<T>(path: string, init: RequestInit = {}, auth = true): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) headers.set('Content-Type', 'application/json');
  if (auth && authToken) headers.set('Authorization', `Bearer ${authToken}`);

  const res = await fetch(path, { ...init, headers });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data?.error) message = data.error;
    } catch {
      // ignore
    }
    if (res.status === 401 && auth && authToken) onUnauthorized?.();
    throw new ApiError(res.status, message);
  }
  return (await res.json()) as T;
}

export async function requestLoginCode(idNumber: string): Promise<void> {
  await request('/api/auth/request', {
    method: 'POST',
    body: JSON.stringify({ idNumber }),
  }, false);
}

export async function verifyLoginCode(idNumber: string, code: string): Promise<VerifiedLogin> {
  return request<VerifiedLogin>('/api/auth/verify', {
    method: 'POST',
    body: JSON.stringify({ idNumber, code }),
  }, false);
}

export async function fetchState(): Promise<SyncState> {
  return request<SyncState>('/api/state', { method: 'GET' });
}

export async function acknowledgeAlert(id: string): Promise<SosAlert> {
  const data = await request<{ alert: SosAlert }>(`/api/alerts/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'acknowledged' }),
  });
  return data.alert;
}

export async function resolveAlert(id: string): Promise<SosAlert> {
  const data = await request<{ alert: SosAlert }>(`/api/alerts/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'resolved' }),
  });
  return data.alert;
}

export interface CreateBroadcastInput {
  title: string;
  message: string;
  severity: Broadcast['severity'];
  scope: Broadcast['scope'];
  programCode?: string;
}

export async function createBroadcast(input: CreateBroadcastInput): Promise<Broadcast> {
  const data = await request<{ broadcast: Broadcast }>('/api/broadcasts', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.broadcast;
}

export async function endBroadcast(id: string): Promise<Broadcast> {
  const data = await request<{ broadcast: Broadcast }>(`/api/broadcasts/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ active: false }),
  });
  return data.broadcast;
}

export async function resetDemoData(): Promise<SyncState> {
  return request<SyncState>('/api/reset', { method: 'POST' });
}
