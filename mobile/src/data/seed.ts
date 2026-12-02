import { Broadcast, SosAlert } from '../types';

function minutesAgo(minutes: number): string {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

export const CAMPUS_CENTER = {
  lat: 10.2974,
  lng: 123.8937,
  name: 'Campus Main Gate',
};

export const CAMPUS_LANDMARKS = [
  { name: 'Campus Main Gate', lat: 10.2974, lng: 123.8937 },
  { name: 'Main Library', lat: 10.2968, lng: 123.8946 },
  { name: 'Administration Building', lat: 10.2983, lng: 123.8929 },
  { name: 'Nursing Building', lat: 10.2989, lng: 123.8925 },
  { name: 'Engineering Building', lat: 10.2977, lng: 123.8962 },
  { name: 'IT Building', lat: 10.2961, lng: 123.8931 },
  { name: 'Gymnasium', lat: 10.2996, lng: 123.8912 },
  { name: 'Student Center', lat: 10.2971, lng: 123.8954 },
  { name: 'Cafeteria', lat: 10.2986, lng: 123.8948 },
  { name: 'University Chapel', lat: 10.2958, lng: 123.8922 },
  { name: 'Sports Field', lat: 10.3002, lng: 123.8931 },
  { name: 'Parking Lot A', lat: 10.2964, lng: 123.8920 },
];

export function buildDemoAlerts(): SosAlert[] {
  return [
    {
      id: 'demo-alert-1',
      studentIdNumber: '2021-09322',
      studentName: 'Ana Villamor',
      programCode: 'BSN',
      programName: 'BS Nursing',
      kind: 'silent',
      status: 'active',
      lat: 10.2989,
      lng: 123.8925,
      locationLabel: 'Nursing Building — ground floor lobby',
      createdAt: minutesAgo(3),
      updatedAt: minutesAgo(3),
      device: 'Android phone',
    },
    {
      id: 'demo-alert-2',
      studentIdNumber: '2022-06652',
      studentName: 'Carlo Mendoza',
      programCode: 'BSIT',
      programName: 'BS Information Technology',
      kind: 'sos',
      status: 'active',
      lat: 10.2968,
      lng: 123.8946,
      locationLabel: 'Main Library — 2nd floor, east wing',
      createdAt: minutesAgo(7),
      updatedAt: minutesAgo(7),
      device: 'iPhone',
    },
    {
      id: 'demo-alert-3',
      studentIdNumber: '2022-18831',
      studentName: 'Jomar Dela Cruz',
      programCode: 'BSBA',
      programName: 'BS Business Administration',
      kind: 'sos',
      status: 'acknowledged',
      lat: 10.2996,
      lng: 123.8912,
      locationLabel: 'Gymnasium entrance',
      createdAt: minutesAgo(24),
      updatedAt: minutesAgo(19),
      device: 'Android phone',
      acknowledgedBy: 'Dennis Tan',
      acknowledgedAt: minutesAgo(19),
    },
    {
      id: 'demo-alert-4',
      studentIdNumber: '2023-10482',
      studentName: 'Maria Santos',
      programCode: 'BSIT',
      programName: 'BS Information Technology',
      kind: 'sos',
      status: 'resolved',
      lat: 10.2951,
      lng: 123.8951,
      locationLabel: 'Campus Main Gate',
      createdAt: minutesAgo(1_530),
      updatedAt: minutesAgo(1_512),
      device: 'Android phone',
      acknowledgedBy: 'Rico Fernandez',
      acknowledgedAt: minutesAgo(1_522),
      resolvedAt: minutesAgo(1_512),
    },
    {
      id: 'demo-alert-5',
      studentIdNumber: '2023-07741',
      studentName: 'Grace Lim',
      programCode: 'BSCE',
      programName: 'BS Civil Engineering',
      kind: 'silent',
      status: 'resolved',
      lat: 10.2977,
      lng: 123.8962,
      locationLabel: 'Engineering Building — room 204',
      createdAt: minutesAgo(2_880),
      updatedAt: minutesAgo(2_842),
      device: 'iPhone',
      acknowledgedBy: 'Engr. Liza Ramos',
      acknowledgedAt: minutesAgo(2_861),
      resolvedAt: minutesAgo(2_842),
    },
  ];
}

export function buildDemoBroadcasts(): Broadcast[] {
  return [
    {
      id: 'demo-broadcast-1',
      title: 'Scheduled campus fire drill',
      message:
        'A campus-wide fire drill is scheduled for Friday at 9:00 AM. When the alarm sounds, follow your building marshal and proceed calmly to the assembly area.',
      severity: 'info',
      scope: 'campus',
      createdAt: minutesAgo(126),
      createdBy: 'Campus Emergency Office',
      active: true,
    },
    {
      id: 'demo-broadcast-2',
      title: 'Heavy rain advisory',
      message:
        'Classes after 4:00 PM were suspended due to heavy rain. Students who are still on campus may proceed to the Student Center.',
      severity: 'warning',
      scope: 'campus',
      createdAt: minutesAgo(4_320),
      createdBy: 'Campus Emergency Office',
      active: false,
      endedAt: minutesAgo(4_140),
    },
  ];
}
