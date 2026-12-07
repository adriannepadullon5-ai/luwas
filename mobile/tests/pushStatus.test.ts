import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  isMissingPushSetup,
  pushStatusDetail,
  pushStatusText,
  shouldShowTestPush,
  shortPushReason,
  type PushStatusLabel,
} from '../src/lib/pushStatus';

const LABELS: PushStatusLabel[] = ['On', 'Off: blocked', 'Not available', 'Could not turn on'];

test('push status uses one of the four short Profile labels', () => {
  assert.equal(pushStatusText({ token: 'ExpoPushToken[abc]' }), 'On');
  assert.equal(pushStatusText({ token: null, permissionDenied: true }), 'Off: blocked');
  assert.equal(pushStatusText({ token: null, setupMissing: true }), 'Not available');
  assert.equal(pushStatusText({ token: null, error: new Error('random failure') }), 'Could not turn on');
});

test('every push status label stays short enough for a status pill', () => {
  for (const label of LABELS) {
    assert.ok(label.length <= 20, `label "${label}" should be about 20 characters or less`);
  }
});

test('the real getExpoPushTokenAsync error supplies the short reason', () => {
  const error = Object.assign(new Error('Token service timed out'), {
    code: 'ERR_NOTIFICATIONS_FAILED_TO_FETCH_TOKEN',
  });
  assert.equal(isMissingPushSetup(error), false);
  assert.equal(pushStatusText({ token: null, error }), 'Could not turn on');
  assert.equal(shortPushReason(error).length <= 80, true);
});

test('a missing Firebase config error maps to the setup label', () => {
  const error = Object.assign(new Error('Could not load google-services.json'), {
    code: 'ERR_NOTIFICATIONS_NO_EXPERIENCE_ID',
  });
  assert.equal(isMissingPushSetup(error), true);
  assert.equal(pushStatusText({ token: null, error }), 'Not available');
});

test('technical details stay separate from the short status label', () => {
  assert.equal(pushStatusDetail({ token: null, setupMissing: true }), 'Firebase configuration missing.');
  assert.equal(pushStatusDetail({ token: 'ExpoPushToken[abc]' }), '');
  assert.equal(
    pushStatusDetail({ token: null, error: new Error('Token service timed out') }),
    'Token service timed out',
  );
});

test('the test notification button only shows when push is on and Live sync is on', () => {
  assert.equal(shouldShowTestPush('On', true), true);
  assert.equal(shouldShowTestPush('On', false), false);
  assert.equal(shouldShowTestPush('Off: blocked', true), false);
  assert.equal(shouldShowTestPush('Not available', true), false);
  assert.equal(shouldShowTestPush('Could not turn on', true), false);
});
