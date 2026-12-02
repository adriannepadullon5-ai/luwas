import type { DirectoryPerson } from '../types';

const TOKEN_KEY = 'luwas.admin.token';
const USER_KEY = 'luwas.admin.user';

export interface AdminSession {
  token: string;
  user: DirectoryPerson;
}

export function loadSession(): AdminSession | null {
  try {
    const token = sessionStorage.getItem(TOKEN_KEY);
    const rawUser = sessionStorage.getItem(USER_KEY);
    if (!token || !rawUser) return null;
    const user = JSON.parse(rawUser) as DirectoryPerson;
    if (!user || typeof user.idNumber !== 'string' || typeof user.role !== 'string') return null;
    return { token, user };
  } catch {
    return null;
  }
}

export function saveSession(session: AdminSession): void {
  sessionStorage.setItem(TOKEN_KEY, session.token);
  sessionStorage.setItem(USER_KEY, JSON.stringify(session.user));
}

export function clearSession(): void {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(USER_KEY);
}
