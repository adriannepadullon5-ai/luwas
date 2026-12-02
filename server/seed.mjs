// Demo seed data for the Luwas sync server.
import { CAMPUS_LANDMARKS } from './campus.mjs';

const minutesAgo = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString();

const landmarkCoords = (name, fallback) => {
  const found = CAMPUS_LANDMARKS.find((l) => l.name === name);
  return found ? { lat: found.lat, lng: found.lng } : fallback;
};

export function seedState() {
  const nursingBuilding = landmarkCoords('Nursing Building', { lat: 10.2989, lng: 123.8925 });
  const mainLibrary = landmarkCoords('Main Library', { lat: 10.2968, lng: 123.8946 });
  const campusMainGate = landmarkCoords('Campus Main Gate', { lat: 10.2974, lng: 123.8937 });
  const gymnasium = landmarkCoords('Gymnasium', { lat: 10.2996, lng: 123.8912 });
  return {
    updatedAt: new Date().toISOString(),
    alerts: [
      {
        id: 'demo-alert-1',
        studentIdNumber: '2021-09322',
        studentName: 'Ana Villamor',
        programCode: 'BSN',
        programName: 'BS Nursing',
        kind: 'silent',
        status: 'active',
        lat: nursingBuilding.lat,
        lng: nursingBuilding.lng,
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
        lat: mainLibrary.lat,
        lng: mainLibrary.lng,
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
        lat: gymnasium.lat,
        lng: gymnasium.lng,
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
        lat: campusMainGate.lat,
        lng: campusMainGate.lng,
        locationLabel: 'Campus Main Gate',
        createdAt: minutesAgo(1530),
        updatedAt: minutesAgo(1512),
        device: 'Android phone',
        acknowledgedBy: 'Rico Fernandez',
        acknowledgedAt: minutesAgo(1522),
        resolvedAt: minutesAgo(1512),
      },
    ],
    broadcasts: [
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
        createdAt: minutesAgo(4320),
        createdBy: 'Campus Emergency Office',
        active: false,
        endedAt: minutesAgo(4140),
      },
    ],
  };
}

