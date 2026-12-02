import { findPersonBySchoolId, getInitials, programForPerson } from '../data/directory';
import { findProgram } from '../data/programs';
import { ApiError } from '../lib/apiError';
import { AppUser, Broadcast, DirectoryPerson } from '../types';

export function makeId(prefix: string): string {
  const cryptoApi = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  const random = cryptoApi?.randomUUID
    ? cryptoApi.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${random}`;
}

export function buildAppUser(person: DirectoryPerson): AppUser {
  const program = programForPerson(person);
  const adminProgram = person.adminProgram ? findProgram(person.adminProgram) : undefined;
  return {
    ...person,
    initials: getInitials(person.name),
    programName:
      person.role === 'student'
        ? program?.name ?? 'Unassigned program'
        : person.adminLevel === 'campus'
          ? 'Campus-wide response'
          : adminProgram?.name ?? 'Program office',
  };
}

/** Demo-only: looks the person up in the directory bundled with the app. */
export function toAppUser(idNumber: string): AppUser | null {
  const person = findPersonBySchoolId(idNumber);
  return person ? buildAppUser(person) : null;
}

export function friendlyError(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.status > 0) return error.message;
  return fallback;
}

/**
 * A 4xx answer other than 401 (sign in again) or 429 (slow down) means the server understood
 * the request and refused it, so sending the same thing again will never work.
 */
export function isPermanentRejection(error: unknown): error is ApiError {
  return (
    error instanceof ApiError &&
    error.status >= 400 &&
    error.status < 500 &&
    error.status !== 401 &&
    error.status !== 429
  );
}

export function emergencyMatches(broadcast: Broadcast, user: AppUser): boolean {
  if (!broadcast.active || broadcast.severity !== 'emergency') return false;
  if (user.role === 'admin' && user.adminLevel === 'campus') return true;
  if (broadcast.scope === 'campus') return true;
  return broadcast.programCode === user.programCode || broadcast.programCode === user.adminProgram;
}
