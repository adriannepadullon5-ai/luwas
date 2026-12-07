import test from 'node:test';
import assert from 'node:assert/strict';
import { mapBackgroundShakeStatus } from '../src/lib/backgroundShakeStatus';

test('background shake status: running when supported, permitted, and service is running', () => {
  assert.equal(
    mapBackgroundShakeStatus({
      supported: true,
      notificationGranted: true,
      backgroundLocationGranted: true,
      running: true,
    }),
    'running',
  );
});

test('background shake status: needs permission when notification is missing', () => {
  assert.equal(
    mapBackgroundShakeStatus({
      supported: true,
      notificationGranted: false,
      backgroundLocationGranted: true,
      running: false,
    }),
    'needs_permission',
  );
});

test('background shake status: needs permission when background location is missing', () => {
  assert.equal(
    mapBackgroundShakeStatus({
      supported: true,
      notificationGranted: true,
      backgroundLocationGranted: false,
      running: true,
    }),
    'needs_permission',
  );
});

test('background shake status: stopped by phone when permitted but not running', () => {
  assert.equal(
    mapBackgroundShakeStatus({
      supported: true,
      notificationGranted: true,
      backgroundLocationGranted: true,
      running: false,
    }),
    'stopped',
  );
});

test('background shake status: unsupported platforms report stopped', () => {
  assert.equal(
    mapBackgroundShakeStatus({
      supported: false,
      notificationGranted: true,
      backgroundLocationGranted: true,
      running: true,
    }),
    'stopped',
  );
});
