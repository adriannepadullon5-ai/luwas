import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  isMissingPushSetup,
  pushStatusText,
  shortPushReason,
} from '../src/lib/pushStatus';

test('push status uses one of the four Profile labels', () => {
  assert.equal(pushStatusText({ token: 'ExpoPushToken[abc]' }), 'On');
  assert.equal(
    pushStatusText({ token: null, permissionDenied: true }),
    'Notifications blocked: open settings',
  );
  assert.equal(
    pushStatusText({ token: null, setupMissing: true }),
    'Not set up: Firebase file missing in this build',
  );
  assert.equal(
    pushStatusText({ token: null, error: new Error('random failure') }),
    'Could not register: random failure',
  );
});

test('the real getExpoPushTokenAsync error supplies the short reason', () => {
  const error = Object.assign(new Error('Token service timed out'), {
    code: 'ERR_NOTIFICATIONS_FAILED_TO_FETCH_TOKEN',
  });
  assert.equal(isMissingPushSetup(error), false);
  assert.equal(
    pushStatusText({ token: null, error }),
    'Could not register: ERR_NOTIFICATIONS_FAILED_TO_FETCH_TOKEN Token service timed out',
  );
  assert.equal(shortPushReason(error).length <= 80, true);
});

test('a missing Firebase config error maps to the setup label', () => {
  const error = Object.assign(new Error('Could not load google-services.json'), {
    code: 'ERR_NOTIFICATIONS_NO_EXPERIENCE_ID',
  });
  assert.equal(isMissingPushSetup(error), true);
  assert.equal(
    pushStatusText({ token: null, error }),
    'Not set up: Firebase file missing in this build',
  );
});
