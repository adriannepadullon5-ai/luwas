import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApiError } from '../src/lib/apiError';
import {
  decideLoginMode,
  describeConnectionFailure,
  formatCheckTime,
} from '../src/lib/connectionMessages';

const savedServerUrl = 'http://192.168.254.121:8787';

// --- failure messages -----------------------------------------------------------------------

test('a disallowed address says so plainly', () => {
  assert.match(
    describeConnectionFailure(new ApiError(0, 'Server address is not allowed')),
    /not allowed/i,
  );
});

test('HTTP errors include the status', () => {
  assert.match(describeConnectionFailure(new ApiError(503, 'nope')), /HTTP 503/);
  assert.match(describeConnectionFailure(new ApiError(404, 'nope')), /HTTP 404/);
});

test('a timeout is named as a timeout', () => {
  const aborted = new Error('The operation was aborted');
  aborted.name = 'AbortError';
  assert.match(describeConnectionFailure(aborted), /timeout/i);
  assert.match(describeConnectionFailure(new Error('Request timed out')), /timeout/i);
});

test('a refused connection also mentions cleartext http as a possible cause', () => {
  const message = describeConnectionFailure(new TypeError('Network request failed'));
  assert.match(message, /refused or blocked/i);
  assert.match(message, /cleartext/i);
});

// --- Live/Demo decision ---------------------------------------------------------------------

test('a saved reachable server always selects the one-time-code login', () => {
  const decision = decideLoginMode({ savedServerUrl, reachable: true, demoEnabled: true });
  assert.equal(decision.mode, 'code');
  assert.match(decision.detail, /one-time code/i);
});

test('an unreachable saved server asks instead of silently signing in as demo', () => {
  const decision = decideLoginMode({ savedServerUrl, reachable: false, demoEnabled: true });
  assert.equal(decision.mode, 'ask');
  assert.match(decision.detail, /not reachable/i);
});

test('a demo build with no server address uses local sample data', () => {
  const decision = decideLoginMode({ savedServerUrl: '', reachable: false, demoEnabled: true });
  assert.equal(decision.mode, 'demo');
});

test('a non-demo build never falls back to demo when the server is down', () => {
  const decision = decideLoginMode({ savedServerUrl, reachable: false, demoEnabled: false });
  assert.equal(decision.mode, 'error');
});

test('last-check times are shown as a local clock time', () => {
  assert.match(formatCheckTime(new Date(2026, 0, 1, 10, 32).getTime()), /10:32/);
});
