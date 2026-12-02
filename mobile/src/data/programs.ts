import { Program } from '../types';

export const PROGRAMS: Program[] = [
  {
    code: 'BSIT',
    name: 'BS Information Technology',
    short: 'BSIT',
    color: '#1D4ED8',
    soft: '#E8EEFD',
  },
  {
    code: 'BSN',
    name: 'BS Nursing',
    short: 'BSN',
    color: '#0E7C5A',
    soft: '#E7F6F0',
  },
  {
    code: 'BSBA',
    name: 'BS Business Administration',
    short: 'BSBA',
    color: '#B45309',
    soft: '#FDF3E3',
  },
  {
    code: 'BSED',
    name: 'Bachelor of Secondary Education',
    short: 'BSED',
    color: '#6D28D9',
    soft: '#F0EAFD',
  },
  {
    code: 'BSCE',
    name: 'BS Civil Engineering',
    short: 'BSCE',
    color: '#0E7490',
    soft: '#E4F6F9',
  },
];

export function findProgram(code?: string): Program | undefined {
  return PROGRAMS.find((program) => program.code === code);
}
