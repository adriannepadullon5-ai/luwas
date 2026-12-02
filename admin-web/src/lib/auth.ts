import type { DirectoryPerson } from '../types';

export function isAdminUser(user: DirectoryPerson | null | undefined): boolean {
  return user?.role === 'admin';
}

export function adminRoleLabel(user: DirectoryPerson): string {
  if (user.adminLevel === 'campus') return 'Campus admin';
  return 'Program admin';
}
