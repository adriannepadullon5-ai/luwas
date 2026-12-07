import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApiError } from '../src/lib/apiError';
import { alertProgress, isCancelledAlert } from '../src/lib/alertProgress';
import {
  configuredDefaultServerUrl,
  savedOrConfiguredServerUrl,
} from '../src/lib/serverDefaults';
import { ALERT_STATUS_META } from '../src/lib/alertStatus';
import { connectionBanner } from '../src/lib/connectionBanner';
import {
  CAMPUS_HOTLINE_DISPLAY,
  CAMPUS_HOTLINE_TEL,
  hotlineAccessibilityLabel,
} from '../src/lib/emergencyHotline';
import { contrastRatio } from '../src/lib/contrast';
import { darkPalette, lightPalette } from '../src/lib/themeTokens';
import {
  canSetEmergencyType,
  EMERGENCY_TYPES,
  EMERGENCY_TYPE_META,
  emergencyTypeMeta,
  isEmergencyType,
} from '../src/lib/emergencyType';
import { buildAppUser, emergencyMatches, isPermanentRejection, makeId, toAppUser } from '../src/context/helpers';
import {
  confirmTypeSaved,
  EMERGENCY_TYPE_SAVE_ERROR,
  emergencyTypeFailureMessage,
  emergencyTypePatch,
  markTypePending,
  typeSaveFailure,
} from '../src/lib/emergencyTypeSync';
import { findPersonBySchoolId, getInitials, normalizeId } from '../src/data/directory';
import { distanceMeters, mapsUrl, nearestLandmark } from '../src/lib/geo';
import { locationStatusText, plural, timeAgo } from '../src/lib/format';
import { AppUser, Broadcast, SosAlert } from '../src/types';
import {
  EMERGENCY_CHANNEL,
  EMERGENCY_SIREN_NOTE,
  emergencyChannelConfig,
  EMERGENCY_VIBRATION_PATTERN,
  READ_ALOUD_INTERVAL_MS,
  READ_ALOUD_MAX_REPEATS,
  readAloudCount,
  sirenShouldPlay,
} from '../src/lib/emergencyAlerts';
import {
  alertBadgeLabels,
  emergencyTypeSummary,
  isStaleSos,
  sortAlertsActiveFirst,
  STALE_SOS_MS,
} from '../src/lib/sosPresentation';

const user = (id: string): AppUser => {
  const person = toAppUser(id);
  if (!person) throw new Error(`${id} should exist in the demo directory`);
  return person;
};

const broadcast = (patch: Partial<Broadcast>): Broadcast => ({
  id: 'b1',
  title: 'Test',
  message: 'Test',
  severity: 'emergency',
  scope: 'campus',
  createdAt: new Date().toISOString(),
  createdBy: 'Tester',
  active: true,
  ...patch,
});

// --- retry rules for a queued SOS ------------------------------------------------------------

test('SOS retry: client errors that can never succeed are dropped, transient ones are retried', () => {
  for (const status of [400, 403, 404, 409, 413]) {
    assert.equal(isPermanentRejection(new ApiError(status, 'x')), true, `${status} is permanent`);
  }
  for (const status of [0, 401, 429, 500, 502, 503]) {
    assert.equal(isPermanentRejection(new ApiError(status, 'x')), false, `${status} must be retried`);
  }
  assert.equal(isPermanentRejection(new Error('network down')), false);
  assert.equal(isPermanentRejection(undefined), false);
});

// --- SOS progress tracker --------------------------------------------------------------------

test('SOS progress maps each status to a labelled, accessible step', () => {
  const active = alertProgress({ status: 'active' });
  assert.equal(active.cancelled, false);
  assert.equal(active.currentIndex, 0);
  assert.deepEqual(
    active.steps.map((step) => step.label),
    ['Sent', 'Responder acknowledged', 'Resolved'],
  );
  assert.deepEqual(
    active.steps.map((step) => step.icon),
    ['paper-plane', 'shield-checkmark', 'checkmark-done'],
  );
  assert.equal(active.steps[0].current, true);
  assert.equal(active.steps[0].accessibilityLabel, 'Step 1 of 3: Sent');
  assert.equal(active.steps[1].accessibilityLabel, 'Step 2 of 3: Responder acknowledged');
  assert.equal(active.steps[2].accessibilityLabel, 'Step 3 of 3: Resolved');

  const acknowledged = alertProgress({ status: 'acknowledged', acknowledgedBy: 'Rico' });
  assert.equal(acknowledged.currentIndex, 1);
  assert.equal(acknowledged.steps[1].current, true);
  assert.equal(acknowledged.acknowledgedBy, 'Rico');

  const resolved = alertProgress({ status: 'resolved' });
  assert.equal(resolved.currentIndex, 2);
  assert.equal(resolved.steps[2].current, true);
  assert.equal(resolved.acknowledgedBy, null);
});

test('a cancelled SOS hides the tracker instead of showing three resolved steps', () => {
  const cancelled = { status: 'resolved' as const, acknowledgedBy: 'Cancelled by student' };
  assert.equal(isCancelledAlert(cancelled), true);
  const progress = alertProgress(cancelled);
  assert.equal(progress.cancelled, true);
  assert.deepEqual(progress.steps, []);
  assert.equal(progress.currentIndex, -1);
  assert.equal(alertProgress({ status: 'resolved', acknowledgedBy: 'Rico' }).cancelled, false);
});

// --- emergency overlay hotline is readable to screen readers ----------------------------------

test('the campus hotline button speaks and dials the same number', () => {
  const label = hotlineAccessibilityLabel();
  assert.ok(label.includes(CAMPUS_HOTLINE_DISPLAY));
  assert.equal(CAMPUS_HOTLINE_TEL, `tel:${CAMPUS_HOTLINE_DISPLAY.replace(/\s/g, '')}`);
});

// --- persistent connection banner ------------------------------------------------------------

test('the connection banner is persistent offline and names pending SOS alerts', () => {
  assert.deepEqual(
    connectionBanner({ liveSync: true, connection: 'online', pendingSosCount: 0 }),
    null,
  );
  assert.deepEqual(
    connectionBanner({ liveSync: true, connection: 'offline', pendingSosCount: 0 }),
    { kind: 'offline', text: 'Offline — SOS will keep retrying.' },
  );
  assert.deepEqual(
    connectionBanner({ liveSync: true, connection: 'offline', pendingSosCount: 2 }),
    { kind: 'offline', text: 'Offline — SOS will keep retrying. 2 SOS waiting to retry.' },
  );
  assert.equal(
    connectionBanner({ liveSync: true, connection: 'connecting', pendingSosCount: 1 })?.text,
    'Offline — SOS will keep retrying. 1 SOS waiting to retry.',
  );
  assert.deepEqual(
    connectionBanner({ liveSync: false, connection: 'demo', pendingSosCount: 3 }),
    { kind: 'demo', text: 'Demo mode — data stays on this phone' },
  );
});

// --- light and dark theme contrast -----------------------------------------------------------

test('theme text and icon tokens meet WCAG AA in light and dark mode', () => {
  for (const palette of [lightPalette, darkPalette]) {
    for (const background of [palette.bg, palette.surface, palette.bgDeep]) {
      for (const foreground of [
        palette.ink,
        palette.inkSoft,
        palette.muted,
        palette.brandText,
        palette.redText,
        palette.greenText,
        palette.amberText,
        palette.blueText,
        palette.purpleText,
      ]) {
        assert.ok(
          contrastRatio(foreground, background) >= 4.5,
          `${foreground} on ${background} must reach 4.5:1`,
        );
      }
    }
    for (const [foreground, background] of [
      [palette.white, palette.navy],
      [palette.white, palette.hero],
      [palette.white, palette.red],
      [palette.white, palette.redDark],
      [palette.white, palette.green],
      [palette.white, palette.amber],
      [palette.white, palette.blue],
      [palette.white, palette.purple],
      [palette.onFillSoft, palette.redDark],
      [palette.onFillMuted, palette.redDark],
      [palette.onFillFaint, palette.redDark],
      [palette.onFillDanger, palette.redDark],
      [palette.onFillWarning, palette.redDark],
    ]) {
      assert.ok(
        contrastRatio(foreground, background) >= 4.5,
        `${foreground} on ${background} must reach 4.5:1`,
      );
    }
  }
});

// --- status survives grayscale ---------------------------------------------------------------

test('every alert status has a unique text label, icon, and shape without using colour', () => {
  const statuses = Object.values(ALERT_STATUS_META);
  assert.equal(statuses.length, 3);
  assert.deepEqual(
    statuses.map((status) => status.label),
    ['Active', 'Acknowledged', 'Resolved'],
  );
  assert.equal(new Set(statuses.map((status) => status.label)).size, 3);
  assert.equal(new Set(statuses.map((status) => status.icon)).size, 3);
  assert.equal(new Set(statuses.map((status) => status.shape)).size, 3);
  assert.equal(ALERT_STATUS_META.active.icon, 'radio-button-on');
  assert.equal(ALERT_STATUS_META.acknowledged.icon, 'shield-half');
  assert.equal(ALERT_STATUS_META.resolved.icon, 'checkmark-circle');
});

// --- optional emergency type ------------------------------------------------------------------

test('emergency type chips use the whitelist, readable labels, and distinct icons', () => {
  assert.deepEqual(EMERGENCY_TYPES, ['medical', 'fire', 'mobility', 'unsafe', 'other']);
  for (const type of EMERGENCY_TYPES) {
    assert.equal(isEmergencyType(type), true, type);
    assert.ok(EMERGENCY_TYPE_META[type].label.length > 0, type);
    assert.ok(EMERGENCY_TYPE_META[type].icon.length > 0, type);
  }
  assert.equal(EMERGENCY_TYPE_META.mobility.label, 'Mobility / Stuck');
  assert.equal(EMERGENCY_TYPE_META.unsafe.label, 'Unsafe person');
  assert.equal(new Set(EMERGENCY_TYPES.map((type) => EMERGENCY_TYPE_META[type].icon)).size, 5);
  for (const bad of ['explosion', 'FIRE', '', null, 7]) {
    assert.equal(isEmergencyType(bad), false, String(bad));
  }
  assert.equal(emergencyTypeMeta(undefined), null, 'old alerts have no type badge');
});

test('only the owning student may add a type, and only while the alert is unresolved', () => {
  const mine: SosAlert = {
    id: 'sos-type-guard',
    studentIdNumber: '2023-10482',
    studentName: 'Maria Santos',
    programCode: 'BSIT',
    programName: 'BS Information Technology',
    kind: 'silent',
    status: 'active',
    lat: 14.6,
    lng: 120.98,
    locationLabel: 'Testing center',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  assert.equal(canSetEmergencyType(mine, user('2023-10482')), true, 'owning student');
  assert.equal(canSetEmergencyType(mine, user('2022-18831')), false, 'another student');
  assert.equal(
    canSetEmergencyType(mine, { ...user('2023-10482'), role: 'admin' }),
    false,
    'admin cannot set a type',
  );
  assert.equal(canSetEmergencyType(mine, null), false, 'signed-out user');
  assert.equal(
    canSetEmergencyType({ ...mine, status: 'acknowledged' }, user('2023-10482')),
    true,
    'acknowledged alert can still get a type',
  );
  assert.equal(
    canSetEmergencyType({ ...mine, status: 'resolved' }, user('2023-10482')),
    false,
    'resolved alert cannot be changed',
  );
});

test('saving a type sends only emergencyType, shows pending, and rolls back on failure', () => {
  const mine: SosAlert = {
    id: 'sos-type-sync',
    studentIdNumber: '2023-10482',
    studentName: 'Maria Santos',
    programCode: 'BSIT',
    programName: 'BS Information Technology',
    kind: 'sos',
    status: 'active',
    lat: 14.6,
    lng: 120.98,
    locationLabel: 'Testing center',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  assert.deepEqual(emergencyTypePatch('fire'), { emergencyType: 'fire' });
  assert.equal(Object.keys(emergencyTypePatch('fire')).length, 1, 'no status is sent');

  const pending = markTypePending([mine], mine.id, 'fire');
  assert.equal(pending[0].emergencyType, 'fire');
  assert.equal(pending[0].emergencyTypePending, true, 'chip shows a pending choice');
  assert.equal(confirmTypeSaved(pending, mine.id)[0].emergencyTypePending, false);

  const failed = typeSaveFailure(pending, mine.id, mine.emergencyType);
  assert.equal(
    failed.message,
    `${EMERGENCY_TYPE_SAVE_ERROR} Status 0: No response from the server`,
  );
  assert.equal(failed.tone, 'warning');
  assert.equal(failed.alerts[0].emergencyType, undefined, 'chip rolls back to the saved value');
  assert.equal(failed.alerts[0].emergencyTypePending, false);

  const detailed = typeSaveFailure(pending, mine.id, mine.emergencyType, new ApiError(400, 'Patch either status or emergencyType'));
  assert.equal(
    detailed.message,
    'Could not save the emergency type. Try again. Status 400: Patch either status or emergencyType',
  );
  assert.equal(
    emergencyTypeFailureMessage(new ApiError(0, 'Failed to fetch')),
    'Could not save the emergency type. Try again. Status 0: Failed to fetch',
  );
});

// --- who sees the full-screen emergency -------------------------------------------------------

test('campus emergency reaches every student and every admin', () => {
  const b = broadcast({ scope: 'campus' });
  for (const id of ['2023-10482', '2021-09322', 'ADM-BSIT', 'ADM-BSN', 'CAMPUS-0001']) {
    assert.equal(emergencyMatches(b, user(id)), true, id);
  }
});

test('program emergency reaches only that program', () => {
  const b = broadcast({ scope: 'program', programCode: 'BSIT' });
  assert.equal(emergencyMatches(b, user('2023-10482')), true, 'BSIT student');
  assert.equal(emergencyMatches(b, user('ADM-BSIT')), true, 'BSIT admin');
  assert.equal(emergencyMatches(b, user('2021-09322')), false, 'BSN student');
  assert.equal(emergencyMatches(b, user('ADM-BSN')), false, 'BSN admin');
  assert.equal(emergencyMatches(b, user('CAMPUS-0001')), true, 'campus director sees all');
});

test('ended announcements and non-emergencies never take over the screen', () => {
  const student = user('2023-10482');
  assert.equal(emergencyMatches(broadcast({ active: false }), student), false);
  assert.equal(emergencyMatches(broadcast({ severity: 'warning' }), student), false);
  assert.equal(emergencyMatches(broadcast({ severity: 'info' }), student), false);
});

// --- ids and users ---------------------------------------------------------------------------

test('makeId is prefixed and unique', () => {
  const ids = new Set(Array.from({ length: 500 }, () => makeId('sos')));
  assert.equal(ids.size, 500);
  for (const id of ids) assert.match(id, /^sos-.+/);
});

test('buildAppUser labels students, program admins and the campus director', () => {
  assert.equal(user('2023-10482').programName, 'BS Information Technology');
  assert.equal(user('CAMPUS-0001').programName, 'Campus-wide response');
  assert.match(user('ADM-BSN').programName, /Nursing/);
  assert.equal(buildAppUser(findPersonBySchoolId('2023-10482')!).initials, 'MS');
});

test('school ID lookup ignores spaces, dashes and case', () => {
  assert.equal(normalizeId(' 2023-10482 '), '202310482');
  for (const typed of ['2023-10482', '202310482', '2023 10482', 'adm-bsit', 'ADM BSIT', 'campus0001']) {
    assert.ok(findPersonBySchoolId(typed), typed);
  }
  assert.equal(findPersonBySchoolId('9999-00000'), undefined);
  assert.equal(findPersonBySchoolId(''), undefined);
  assert.equal(findPersonBySchoolId('---'), undefined);
});

test('getInitials skips honorifics', () => {
  assert.equal(getInitials('Engr. Liza Ramos'), 'LR');
  assert.equal(getInitials('Maria Santos'), 'MS');
  assert.equal(getInitials(''), '?');
});

// --- location helpers -----------------------------------------------------------------------

test('distanceMeters is zero for the same point and roughly right for 0.001° of latitude', () => {
  const a = { lat: 10.2974, lng: 123.8937 };
  assert.equal(distanceMeters(a, a), 0);
  const d = distanceMeters(a, { lat: a.lat + 0.001, lng: a.lng });
  assert.ok(d > 105 && d < 117, `expected ~111 m, got ${d}`);
});

test('nearestLandmark names a place on campus and admits when it is off campus', () => {
  assert.equal(nearestLandmark(10.2974, 123.8937), 'Campus Main Gate');
  assert.match(nearestLandmark(10.2975, 123.8945), /^Near /);
  assert.equal(nearestLandmark(14.5995, 120.9842), 'Off-campus location');
});

test('mapsUrl encodes the label', () => {
  const url = mapsUrl(10.2974, 123.8937, 'Main Gate & Library');
  assert.ok(url.startsWith('https://www.google.com/maps/search/?api=1&query='));
  assert.ok(!/[ ()&]/.test(url.split('query=')[1]), 'no raw space, parenthesis or ampersand in the query');
  const decoded = decodeURIComponent(url.split('query=')[1]);
  assert.equal(decoded, '10.2974,123.8937 (Main Gate & Library)');
  assert.equal(decodeURIComponent(mapsUrl(1, 2).split('query=')[1]), '1,2');
});

// --- formatting -----------------------------------------------------------------------------

test('timeAgo and plural read naturally', () => {
  assert.match(timeAgo(new Date(Date.now() - 5_000).toISOString()), /just now|sec|now/i);
  assert.match(timeAgo(new Date(Date.now() - 5 * 60_000).toISOString()), /5/);
  assert.equal(plural(1, 'alert'), 'alert');
  assert.equal(plural(3, 'alert'), 'alerts');
  assert.equal(plural(2, 'person', 'people'), 'people');
});

test('the compact home location status names the active source in one line', () => {
  assert.equal(
    locationStatusText({ permissionLabel: 'Location on', fixSource: 'gps', fixChecked: true }),
    'Location: Location on',
  );
  assert.equal(
    locationStatusText({ permissionLabel: 'Location on', fixSource: 'last-known', fixChecked: true }),
    'Location: Location on',
  );
  assert.equal(
    locationStatusText({ permissionLabel: 'Location on', fixChecked: true, fixSource: 'unavailable' }),
    'Location: No GPS fix — choose a landmark',
  );
  assert.equal(
    locationStatusText({
      permissionLabel: 'Location on',
      fixSource: 'manual',
      manualName: 'Main Library',
    }),
    'Location: Main Library (selected)',
  );
  assert.equal(locationStatusText({}), 'Location: checking…');
});

// --- build-time server default is only a first-run fallback --------------------------------------

test('a saved server address wins over the build-time default', () => {
  const key = 'EXPO_PUBLIC_DEFAULT_SERVER_URL';
  const original = process.env[key];
  try {
    process.env[key] = 'https://luwas.example.edu/server/';
    assert.equal(configuredDefaultServerUrl(), 'https://luwas.example.edu/server');
    assert.equal(savedOrConfiguredServerUrl('http://192.168.1.10:8787'), 'http://192.168.1.10:8787');
    assert.equal(savedOrConfiguredServerUrl('  http://192.168.1.10:8787  '), 'http://192.168.1.10:8787');
    assert.equal(savedOrConfiguredServerUrl('', 'http://localhost:8787'), 'https://luwas.example.edu/server');
    assert.equal(savedOrConfiguredServerUrl(undefined, 'http://localhost:8787'), 'https://luwas.example.edu/server');
    process.env[key] = '  ';
    assert.equal(configuredDefaultServerUrl(), '');
    assert.equal(savedOrConfiguredServerUrl(null, 'http://localhost:8787'), 'http://localhost:8787');
  } finally {
    if (original === undefined) delete process.env[key];
    else process.env[key] = original;
  }
});

// --- demo builds may use plain http only on a private network ------------------------------------

import { isPrivateNetworkHost } from '../src/lib/network';

test('isPrivateNetworkHost accepts home/campus addresses and rejects the public internet', () => {
  for (const url of [
    'http://localhost:8787',
    'http://127.0.0.1:8787',
    'http://192.168.1.10:8787',
    'http://10.0.0.5:8787',
    'http://172.16.0.9:8787',
    'http://172.31.255.1:8787',
    'http://luwas-laptop.local:8787',
    'http://[::1]:8787',
  ]) {
    assert.equal(isPrivateNetworkHost(url), true, url);
  }
  for (const url of [
    'http://8.8.8.8:8787',
    'http://172.32.0.1:8787',
    'http://172.15.0.1:8787',
    'http://192.169.1.1:8787',
    'http://example.com',
    'http://192.168.1.10.evil.com',
    'http://192.168.1.999',
    'http://user@evil.com',
    'http://192.168.1.10@evil.com',
    'not a url',
    '',
  ]) {
    assert.equal(isPrivateNetworkHost(url), false, url);
  }
});

// --- emergency siren, vibration, and read-aloud -------------------------------------------------

test('emergency vibration is a long strong repeating pattern', () => {
  assert.deepEqual([...EMERGENCY_VIBRATION_PATTERN], [0, 800, 300, 800, 300, 800, 300, 1200]);
  assert.equal(EMERGENCY_VIBRATION_PATTERN[0], 0);
  assert.equal(EMERGENCY_VIBRATION_PATTERN[7], 1200);
});

test('siren plays only for an unacknowledged emergency and stops on acknowledge or background', () => {
  const base = {
    broadcastId: 'broadcast-001',
    enabled: true,
    acknowledged: false,
    backgrounded: false,
  };
  assert.equal(sirenShouldPlay(base), true);
  assert.equal(sirenShouldPlay({ ...base, acknowledged: true }), false, 'acknowledge stops it');
  assert.equal(sirenShouldPlay({ ...base, backgrounded: true }), false, 'background stops it');
  assert.equal(sirenShouldPlay({ ...base, enabled: false }), false, 'setting can turn it off');
  // A student SOS (including a silent SOS) has no broadcast id, so it never starts the siren.
  assert.equal(sirenShouldPlay({ ...base, broadcastId: null }), false, 'own SOS has no siren');
  assert.equal(sirenShouldPlay({ ...base, broadcastId: undefined as unknown as null }), false);
});

test('read-aloud is capped at three repeats ten seconds apart', () => {
  assert.equal(READ_ALOUD_INTERVAL_MS, 10_000);
  assert.equal(READ_ALOUD_MAX_REPEATS, 3);
  assert.equal(readAloudCount(0), 1);
  assert.equal(readAloudCount(9_999), 1);
  assert.equal(readAloudCount(10_000), 2);
  assert.equal(readAloudCount(20_000), 3);
  assert.equal(readAloudCount(60_000), 3, 'never more than three');
});

test('emergency channel uses MAX, ALARM, public lock screen, strong vibration and DND bypass', () => {
  assert.equal(EMERGENCY_CHANNEL.importance, 7);
  assert.equal(EMERGENCY_CHANNEL.audioUsage, 4);
  assert.equal(EMERGENCY_CHANNEL.contentType, 4);
  assert.equal(EMERGENCY_CHANNEL.lockscreenVisibility, 1);
  assert.deepEqual([...EMERGENCY_CHANNEL.vibrationPattern], [0, 800, 300, 800, 300, 800, 300, 1200]);
  assert.equal(emergencyChannelConfig(true).bypassDnd, true);
  assert.equal(emergencyChannelConfig(false).bypassDnd, true);
  assert.equal(EMERGENCY_SIREN_NOTE.includes('Silent SOS never uses the siren.'), true);
});

// --- list presentation -------------------------------------------------------------------------

const alertFixture = (id: string, status: SosAlert['status'], minutesAgo: number): SosAlert => ({
  id,
  studentIdNumber: '2023-10482',
  studentName: 'Maria Santos',
  programCode: 'BSIT',
  programName: 'BS Information Technology',
  kind: 'sos',
  status,
  lat: 14.6,
  lng: 120.98,
  locationLabel: 'Testing center',
  createdAt: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
  updatedAt: new Date().toISOString(),
});

test('alert lists put active alerts first and label a chosen type for collapsing', () => {
  const sorted = sortAlertsActiveFirst([
    alertFixture('old-resolved', 'resolved', 60),
    alertFixture('old-active', 'acknowledged', 50),
    alertFixture('new-resolved', 'resolved', 5),
    alertFixture('new-active', 'active', 10),
  ]);
  assert.deepEqual(sorted.map((alert) => alert.id), [
    'new-active',
    'old-active',
    'new-resolved',
    'old-resolved',
  ]);
  assert.equal(emergencyTypeSummary('medical'), 'Medical · Change');
  assert.equal(emergencyTypeSummary(undefined), null);
});

test('stale SOS is twelve hours and cards show only two text badges', () => {
  assert.equal(STALE_SOS_MS, 43_200_000);
  const fresh = alertFixture('fresh', 'active', 60);
  const stale = alertFixture('stale', 'active', 13 * 60);
  assert.equal(isStaleSos(fresh), false);
  assert.equal(isStaleSos(stale), true);
  assert.equal(isStaleSos({ ...stale, status: 'resolved' }), false);
  assert.deepEqual(alertBadgeLabels(fresh), ['Active', 'SOS']);
  assert.deepEqual(alertBadgeLabels({ ...fresh, emergencyType: 'medical' }), ['Active', 'Medical']);
  assert.deepEqual(alertBadgeLabels({ ...fresh, status: 'resolved' }), ['Resolved', 'SOS']);
});
