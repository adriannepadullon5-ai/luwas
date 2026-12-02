import test from 'node:test';
import assert from 'node:assert/strict';

function alertCounts(alerts, now = Date.now()) {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const todayStart = startOfToday.getTime();
  let active = 0;
  let acknowledged = 0;
  let resolvedToday = 0;
  for (const alert of alerts) {
    if (alert.status === 'active') active += 1;
    if (alert.status === 'acknowledged') acknowledged += 1;
    if (alert.status === 'resolved') {
      const resolvedAt = Date.parse(alert.resolvedAt ?? alert.updatedAt ?? alert.createdAt);
      if (!Number.isNaN(resolvedAt) && resolvedAt >= todayStart) resolvedToday += 1;
    }
  }
  return { active, acknowledged, resolvedToday };
}

function filterAlerts(alerts, filter, query) {
  const q = query.trim().toLowerCase();
  return alerts
    .filter((alert) => {
      if (filter === 'open') return alert.status === 'active';
      if (filter === 'acknowledged') return alert.status === 'acknowledged';
      return true;
    })
    .filter((alert) => {
      if (!q) return true;
      return alert.studentName.toLowerCase().includes(q) || alert.studentIdNumber.toLowerCase().includes(q);
    })
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

const base = { kind: 'sos', programCode: 'BSIT', lat: 1, lng: 2, locationLabel: 'Gate' };
const alerts = [
  { ...base, id: '1', studentName: 'Maria Santos', studentIdNumber: '2023-10482', status: 'active', createdAt: '2026-12-02T08:00:00Z', updatedAt: '2026-12-02T08:00:00Z' },
  { ...base, id: '2', studentName: 'Carlo Mendoza', studentIdNumber: '2022-06652', status: 'acknowledged', createdAt: '2026-12-02T07:00:00Z', updatedAt: '2026-12-02T07:05:00Z' },
  { ...base, id: '3', studentName: 'Ana Villamor', studentIdNumber: '2021-09322', status: 'resolved', createdAt: '2026-12-02T06:00:00Z', updatedAt: '2026-12-02T06:30:00Z', resolvedAt: '2026-12-02T06:30:00Z' },
  { ...base, id: '4', studentName: 'Old Case', studentIdNumber: '2020-00001', status: 'resolved', createdAt: '2026-12-01T06:00:00Z', updatedAt: '2026-12-01T06:30:00Z', resolvedAt: '2026-12-01T06:30:00Z' },
];

test('counts active, acknowledged, and resolved today', () => {
  const counts = alertCounts(alerts, Date.parse('2026-12-02T12:00:00Z'));
  assert.deepEqual(counts, { active: 1, acknowledged: 1, resolvedToday: 1 });
});

test('filters by status and searches by name or ID', () => {
  assert.deepEqual(filterAlerts(alerts, 'open', '').map((a) => a.id), ['1']);
  assert.deepEqual(filterAlerts(alerts, 'acknowledged', '').map((a) => a.id), ['2']);
  assert.deepEqual(filterAlerts(alerts, 'all', 'maria').map((a) => a.id), ['1']);
  assert.deepEqual(filterAlerts(alerts, 'all', '2022-06652').map((a) => a.id), ['2']);
});

test('sorts newest first', () => {
  const sorted = filterAlerts(alerts, 'all', '').map((a) => a.id);
  assert.deepEqual(sorted, ['1', '2', '3', '4']);
});

function hasUsableLocation(alert) {
  const source = alert.locationSource ?? 'gps';
  return source !== 'unavailable' && Number.isFinite(alert.lat) && Number.isFinite(alert.lng);
}

function locationWarning(source) {
  const s = source ?? 'gps';
  if (s === 'last-known') return 'This is the last known location. The student may have moved.';
  if (s === 'manual') return 'The exact spot is unconfirmed.';
  if (s === 'unavailable') return 'No location. Call the student before sending anyone.';
  return null;
}

test('location usability and warnings', () => {
  assert.equal(hasUsableLocation({ lat: 1, lng: 2, locationSource: 'gps' }), true);
  assert.equal(hasUsableLocation({ lat: 1, lng: 2, locationSource: 'unavailable' }), false);
  assert.equal(hasUsableLocation({ lat: 1, lng: 2 }), true);
  assert.match(locationWarning('last-known') ?? '', /last known/i);
  assert.match(locationWarning('manual') ?? '', /unconfirmed/i);
  assert.match(locationWarning('unavailable') ?? '', /No location/i);
  assert.equal(locationWarning('gps'), null);
});
