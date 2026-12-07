/**
 * Server-side stand-in for the university's student information system (SIS).
 *
 * The directory lives on the server so the app never ships it. In production,
 * replace `findPersonBySchoolId` with a call to the registrar's API and keep
 * returning the same shape.
 */

export const PROGRAMS = {
  BSIT: 'BS Information Technology',
  BSN: 'BS Nursing',
  BSBA: 'BS Business Administration',
  BSED: 'Bachelor of Secondary Education',
  BSCE: 'BS Civil Engineering',
};

export const DIRECTORY = [
  { idNumber: '2023-10482', name: 'Maria Santos', role: 'student', programCode: 'BSIT', disability: 'Low vision', contact: '+63 917 000 1048' },
  { idNumber: '2022-18831', name: 'Jomar Dela Cruz', role: 'student', programCode: 'BSBA', disability: 'Mobility impairment', contact: '+63 917 000 1883' },
  { idNumber: '2021-09322', name: 'Ana Villamor', role: 'student', programCode: 'BSN', disability: 'Hearing impairment', contact: '+63 917 000 0932' },
  { idNumber: '2024-01120', name: 'Paolo Reyes', role: 'student', programCode: 'BSED', disability: 'Speech impairment', contact: '+63 917 000 0112' },
  { idNumber: '2023-07741', name: 'Grace Lim', role: 'student', programCode: 'BSCE', disability: 'Chronic illness', contact: '+63 917 000 0774' },
  { idNumber: '2022-06652', name: 'Carlo Mendoza', role: 'student', programCode: 'BSIT', disability: 'Deaf / hard of hearing', contact: '+63 917 000 0665' },
  { idNumber: 'ADM-BSIT', name: 'Rico Fernandez', role: 'admin', adminLevel: 'program', adminProgram: 'BSIT', title: 'BSIT Program Coordinator', contact: '+63 917 100 0001' },
  { idNumber: '2023-0642', name: 'Adrianne Zyron N. Padullon', role: 'student', programCode: 'BSIT', disability: '', contact: '+63 917 000 0642' },
  { idNumber: 'ADM-BSN', name: 'Lorna Aquino', role: 'admin', adminLevel: 'program', adminProgram: 'BSN', title: 'BSN Program Coordinator', contact: '+63 917 100 0002' },
  { idNumber: 'ADM-BSBA', name: 'Dennis Tan', role: 'admin', adminLevel: 'program', adminProgram: 'BSBA', title: 'BSBA Program Coordinator', contact: '+63 917 100 0003' },
  { idNumber: 'CAMPUS-0001', name: 'Engr. Liza Ramos', role: 'admin', adminLevel: 'campus', title: 'Campus Emergency Director', contact: '+63 917 100 0000' },
];

export function normalizeId(value) {
  return String(value ?? '').replace(/[^a-z0-9]/gi, '').toUpperCase();
}

export function findPersonBySchoolId(value) {
  const key = normalizeId(value);
  if (!key || key.length > 32) return undefined;
  return DIRECTORY.find((person) => normalizeId(person.idNumber) === key);
}

export function maskContact(contact = '') {
  const digits = contact.replace(/\D/g, '');
  return digits.length >= 4 ? `•••• ${digits.slice(-4)}` : '••••';
}
