import { DirectoryPerson, Program } from '../types';
import { findProgram } from './programs';

/**
 * Prototype stand-in for the university's student information system.
 *
 * In production this lookup is replaced by a request to the registrar's API:
 *   POST /students/verify  { idNumber }
 * The rest of the app only depends on the DirectoryPerson shape below.
 */
export const SCHOOL_DIRECTORY: DirectoryPerson[] = [
  {
    idNumber: '2023-10482',
    name: 'Maria Santos',
    role: 'student',
    programCode: 'BSIT',
    disability: 'Low vision',
    contact: '+63 917 000 1048',
  },
  {
    idNumber: '2022-18831',
    name: 'Jomar Dela Cruz',
    role: 'student',
    programCode: 'BSBA',
    disability: 'Mobility impairment',
    contact: '+63 917 000 1883',
  },
  {
    idNumber: '2021-09322',
    name: 'Ana Villamor',
    role: 'student',
    programCode: 'BSN',
    disability: 'Hearing impairment',
    contact: '+63 917 000 0932',
  },
  {
    idNumber: '2024-01120',
    name: 'Paolo Reyes',
    role: 'student',
    programCode: 'BSED',
    disability: 'Speech impairment',
    contact: '+63 917 000 0112',
  },
  {
    idNumber: '2023-07741',
    name: 'Grace Lim',
    role: 'student',
    programCode: 'BSCE',
    disability: 'Chronic illness',
    contact: '+63 917 000 0774',
  },
  {
    idNumber: '2022-06652',
    name: 'Carlo Mendoza',
    role: 'student',
    programCode: 'BSIT',
    disability: 'Deaf / hard of hearing',
    contact: '+63 917 000 0665',
  },
  {
    idNumber: 'ADM-BSIT',
    name: 'Rico Fernandez',
    role: 'admin',
    adminLevel: 'program',
    adminProgram: 'BSIT',
    title: 'BSIT Program Coordinator',
    contact: '+63 917 100 0001',
  },
  {
    idNumber: '2023-0642',
    name: 'Adrianne Zyron N. Padullon',
    role: 'student',
    programCode: 'BSIT',
    disability: '',
    contact: '+63 917 000 0642',
  },
  {
    idNumber: 'ADM-BSN',
    name: 'Lorna Aquino',
    role: 'admin',
    adminLevel: 'program',
    adminProgram: 'BSN',
    title: 'BSN Program Coordinator',
    contact: '+63 917 100 0002',
  },
  {
    idNumber: 'ADM-BSBA',
    name: 'Dennis Tan',
    role: 'admin',
    adminLevel: 'program',
    adminProgram: 'BSBA',
    title: 'BSBA Program Coordinator',
    contact: '+63 917 100 0003',
  },
  {
    idNumber: 'CAMPUS-0001',
    name: 'Engr. Liza Ramos',
    role: 'admin',
    adminLevel: 'campus',
    title: 'Campus Emergency Director',
    contact: '+63 917 100 0000',
  },
];

export function normalizeId(value: string): string {
  return value.replace(/[^a-z0-9]/gi, '').toUpperCase();
}

export function findPersonBySchoolId(value: string): DirectoryPerson | undefined {
  const key = normalizeId(value);
  if (!key) return undefined;
  return SCHOOL_DIRECTORY.find((person) => normalizeId(person.idNumber) === key);
}

export function getInitials(name: string): string {
  const parts = name
    .replace(/^(Engr\.|Dr\.|Atty\.|Mr\.|Ms\.)\s+/i, '')
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function programForPerson(person: DirectoryPerson): Program | undefined {
  if (person.role === 'student') return findProgram(person.programCode);
  if (person.adminProgram) return findProgram(person.adminProgram);
  return undefined;
}
