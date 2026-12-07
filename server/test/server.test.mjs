/**
 * Integration tests for the sync server. Each run starts the real server as a child process
 * on a free port with a throwaway data folder and a fixed login code, then talks to it over HTTP.
 *
 *   npm run test:server
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import { createConnection, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  BROADCAST_DURATION_MS,
  isExpiredBroadcast,
  isStaleSos,
  STALE_SOS_MS,
  staleSosReason,
} from '../expiry.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const SERVER = path.join(here, '..', 'index.mjs');
const CODE = '246810';

let child;
let base;
let dataDir;
let pushServer;
let pushBase;
let pushMode = 'ok';
let receiptMode = 'ok';
let serverOutput = '';
const pushRequests = [];
const receiptRequests = [];

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
    probe.on('error', reject);
  });
}

function waitForOutput(fragment, timeoutMs = 2_000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const check = () => {
      if (serverOutput.includes(fragment)) return resolve();
      if (Date.now() - started > timeoutMs) {
        return reject(new Error(`server log did not contain ${fragment}`));
      }
      setTimeout(check, 20);
    };
    check();
  });
}

function waitForPushRequests(count, timeoutMs = 2_000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const check = () => {
      if (pushRequests.length >= count) return resolve(pushRequests.slice(-count));
      if (Date.now() - started > timeoutMs) {
        return reject(new Error(`expected ${count} push requests, got ${pushRequests.length}`));
      }
      setTimeout(check, 20);
    };
    check();
  });
}

function waitForReceiptRequests(count, timeoutMs = 2_000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const check = () => {
      if (receiptRequests.length >= count) return resolve(receiptRequests.slice(-count));
      if (Date.now() - started > timeoutMs) {
        return reject(new Error(`expected ${count} receipt requests, got ${receiptRequests.length}`));
      }
      setTimeout(check, 20);
    };
    check();
  });
}

const sentPushMessages = () => pushRequests.flatMap((request) => request.messages);

function resetPushStub(mode = 'ok', nextReceiptMode = 'ok') {
  pushRequests.length = 0;
  receiptRequests.length = 0;
  pushMode = mode;
  receiptMode = nextReceiptMode;
}

async function registerToken(idNumber, token) {
  const auth = await login(idNumber);
  assert.equal(
    (await api('POST', '/api/push-token', { token: auth, body: { token } })).status,
    200,
    `register ${token}`,
  );
}

async function unregisterToken(idNumber, token) {
  const auth = await login(idNumber);
  await api('DELETE', '/api/push-token', { token: auth, body: token ? { token } : {} });
}

function waitForStoredTokenRemoval(token, timeoutMs = 2_000) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const file = path.join(dataDir, 'data.json');
    const check = () => {
      const stored = JSON.parse(readFileSync(file, 'utf8'));
      const stillThere = Object.values(stored.pushTokens ?? {}).some((tokens) => tokens.includes(token));
      if (!stillThere) return resolve();
      if (Date.now() - started > timeoutMs) return reject(new Error(`token ${token} was not removed`));
      setTimeout(check, 20);
    };
    check();
  });
}

async function api(method, route, { token, body, headers } = {}) {
  const response = await fetch(`${base}${route}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try {
    json = await response.json();
  } catch {
    // no body
  }
  return { status: response.status, json, headers: response.headers };
}

// The server rate-limits logins per IP (20 verifies / 10 min), so each account signs in once.
const tokenCache = new Map();

async function login(idNumber) {
  if (tokenCache.has(idNumber)) return tokenCache.get(idNumber);
  const request = await api('POST', '/api/auth/request', { body: { idNumber } });
  assert.equal(request.status, 200);
  const verify = await api('POST', '/api/auth/verify', { body: { idNumber, code: CODE } });
  assert.equal(verify.status, 200, `login failed for ${idNumber}`);
  tokenCache.set(idNumber, verify.json.token);
  return verify.json.token;
}

const sos = (extra = {}) => ({ kind: 'sos', lat: 10.2974, lng: 123.8937, locationLabel: 'Main Gate', ...extra });

before(async () => {
  dataDir = mkdtempSync(path.join(tmpdir(), 'luwas-test-'));
  resetPushStub();

  const pushPort = await freePort();
  pushBase = `http://127.0.0.1:${pushPort}`;
  pushServer = createHttpServer((req, res) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      let payload = [];
      try {
        payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch {
        // Record an empty batch; the test will fail on its assertions.
      }
      if (req.url === '/getReceipts') {
        receiptRequests.push(payload);
        const receipts = {};
        for (const id of payload) {
          receipts[id] =
            receiptMode === 'device-not-registered'
              ? { status: 'error', details: { error: 'DeviceNotRegistered' } }
              : { status: 'ok' };
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ data: receipts }));
        return;
      }
      pushRequests.push({ method: req.method, url: req.url, messages: payload });
      if (pushMode === 'fail') {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'stub failure' }));
        return;
      }
      const data = payload.map((_, index) =>
        pushMode === 'device-not-registered'
          ? { status: 'error', details: { error: 'DeviceNotRegistered' } }
          : { status: 'ok', id: `ticket-${index}` },
      );
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ data }));
    });
  });
  await new Promise((resolve) => pushServer.listen(pushPort, '127.0.0.1', resolve));

  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, [SERVER, '--reset'], {
    env: {
      ...process.env,
      PORT: String(port),
      HOST: '127.0.0.1',
      LUWAS_DATA_DIR: dataDir,
      LUWAS_DEMO_OTP: CODE,
      LUWAS_PUSH_URL: `${pushBase}/send`,
      LUWAS_PUSH_RECEIPTS_URL: `${pushBase}/getReceipts`,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server did not start')), 8_000);
    child.stdout.on('data', (chunk) => {
      const text = String(chunk);
      serverOutput += text;
      if (text.includes('LUWAS sync server')) {
        clearTimeout(timer);
        resolve();
      }
    });
    child.on('exit', (code) => reject(new Error(`server exited early (${code})`)));
  });
});

after(async () => {
  child?.kill();
  if (pushServer) await new Promise((resolve) => pushServer.close(resolve));
  if (dataDir) rmSync(dataDir, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------

test('health is public, reports the running build, and leaks no data', async () => {
  const { status, json } = await api('GET', '/api/health');
  assert.equal(status, 200);
  assert.deepEqual(Object.keys(json).sort(), ['build', 'ok', 'service', 'time']);
  assert.match(json.build, /^[0-9a-f]{12}$/);
  assert.match(serverOutput, /Build:   [0-9a-f]{12}/);
});

test('data endpoints reject requests without a valid token', async () => {
  for (const [method, route] of [
    ['GET', '/api/state'],
    ['GET', '/api/me'],
    ['POST', '/api/alerts'],
    ['POST', '/api/broadcasts'],
    ['POST', '/api/reset'],
  ]) {
    assert.equal((await api(method, route)).status, 401, `${method} ${route}`);
  }
  assert.equal((await api('GET', '/api/state', { token: 'abc.def' })).status, 401);
});

test('push-token endpoints require sign-in and reject malformed Expo tokens', async () => {
  assert.equal(
    (await api('POST', '/api/push-token', { body: { token: 'ExpoPushToken[valid]' } })).status,
    401,
  );
  assert.equal(
    (await api('DELETE', '/api/push-token', { body: { token: 'ExpoPushToken[valid]' } })).status,
    401,
  );

  const admin = await login('ADM-BSIT');
  for (const bad of ['not-a-token', 'ExpoPushToken[]', 'FcmToken[abc]', 'ExpoPushToken[a b]']) {
    assert.equal(
      (await api('POST', '/api/push-token', { token: admin, body: { token: bad } })).status,
      400,
      bad,
    );
  }
});

test('push tokens are capped at three per person and persisted until removed', async () => {
  const admin = await login('ADM-BSIT');
  const tokens = [
    'ExpoPushToken[cap-one]',
    'ExpoPushToken[cap-two]',
    'ExponentPushToken[cap-three]',
    'ExpoPushToken[cap-four]',
  ];
  const responses = [];
  for (const token of tokens) {
    responses.push((await api('POST', '/api/push-token', { token: admin, body: { token } })).status);
  }
  assert.deepEqual(responses, [200, 200, 200, 200]);

  const stored = JSON.parse(readFileSync(path.join(dataDir, 'data.json'), 'utf8'));
  const mine = stored.pushTokens.ADMBSIT;
  assert.equal(mine.length, 3);
  assert.ok(!mine.includes(tokens[0]), 'oldest token is dropped');

  const removed = await api('DELETE', '/api/push-token', {
    token: admin,
    body: { token: tokens[3] },
  });
  assert.equal(removed.status, 200);
  const after = JSON.parse(readFileSync(path.join(dataDir, 'data.json'), 'utf8'));
  assert.ok(!after.pushTokens.ADMBSIT.includes(tokens[3]));

  // Do not leak registrations into the delivery tests below.
  await unregisterToken('ADM-BSIT');
});

test('POST /api/push-test sends one generic push only to the caller and is rate-limited', async () => {
  resetPushStub();
  const callerToken = 'ExpoPushToken[push-test-caller]';
  const otherToken = 'ExpoPushToken[push-test-other]';
  await registerToken('ADM-BSBA', callerToken);
  await registerToken('2022-18831', otherToken);

  try {
    assert.equal((await api('POST', '/api/push-test')).status, 401);
    const caller = await login('ADM-BSBA');
    for (let index = 0; index < 5; index += 1) {
      const response = await api('POST', '/api/push-test', { token: caller });
      assert.equal(response.status, 200);
      assert.equal(response.json.sent, 1);
    }
    assert.equal((await api('POST', '/api/push-test', { token: caller })).status, 429);
    await waitForPushRequests(5);

    const messages = sentPushMessages();
    assert.equal(messages.length, 5);
    for (const message of messages) {
      assert.equal(message.to, callerToken);
      assert.equal(message.title, 'Luwas test notification');
      assert.equal(message.body, 'Luwas test notification');
      assert.deepEqual(message.data, { type: 'push-test' });
    }
    assert.ok(!messages.some((message) => message.to === otherToken));
    assert.ok(serverOutput.includes('[luwas] Push tickets:'));
    assert.ok(serverOutput.includes('[luwas] Push receipts:'));
  } finally {
    resetPushStub();
    await unregisterToken('ADM-BSBA');
    await unregisterToken('2022-18831');
  }
});

test('a DeviceNotRegistered receipt removes that token from the server', async () => {
  resetPushStub('ok', 'device-not-registered');
  const token = 'ExpoPushToken[receipt-device-token]';
  await registerToken('2021-09322', token);

  try {
    const caller = await login('2021-09322');
    const response = await api('POST', '/api/push-test', { token: caller });
    assert.equal(response.status, 200);
    const [ticketIds] = await waitForReceiptRequests(1);
    assert.deepEqual(ticketIds, ['ticket-0']);
    await waitForStoredTokenRemoval(token);
  } finally {
    resetPushStub();
    await unregisterToken('2021-09322');
  }
});

test('an SOS pushes only to the student’s program admin and the campus director', async () => {
  resetPushStub();
  const wrongProgramToken = 'ExpoPushToken[target-wrong-program]';
  const bsnToken = 'ExpoPushToken[target-bsn-admin]';
  const campusToken = 'ExponentPushToken[target-campus]';
  const studentToken = 'ExpoPushToken[target-student]';
  await registerToken('ADM-BSIT', wrongProgramToken);
  await registerToken('ADM-BSN', bsnToken);
  await registerToken('CAMPUS-0001', campusToken);
  await registerToken('2023-10482', studentToken);

  try {
    const student = await login('2021-09322'); // Ana, BSN
    const created = await api('POST', '/api/alerts', {
      token: student,
      body: sos({
        id: 'sos-push-target-0001',
        locationLabel: 'Nursing Building basement',
        emergencyType: 'fire',
      }),
    });
    assert.equal(created.status, 201);
    assert.equal(created.json.alert.emergencyType, undefined, 'type is set after the SOS, not at send time');
    await waitForPushRequests(1);

    const messages = sentPushMessages();
    assert.deepEqual(
      messages.map((message) => message.to).sort(),
      [bsnToken, campusToken].sort(),
    );
    for (const message of messages) {
      assert.equal(message.data.type, 'sos');
      assert.equal(message.data.alertId, created.json.alert.id);
      assert.equal(message.priority, 'high');
      assert.equal(message.channelId, 'luwas-emergency-v2');
      assert.equal(message.sound, 'default');
      assert.equal(message.title, 'SOS alert');
      assert.ok(!JSON.stringify(message).includes('Nursing Building basement'));
      assert.ok(!JSON.stringify(message).includes('Hearing impairment'));
      assert.ok(!JSON.stringify(message).includes('emergencyType'));
      assert.ok(!JSON.stringify(message).includes('fire'));
    }
  } finally {
    pushMode = 'ok';
    await Promise.all([
      unregisterToken('ADM-BSIT'),
      unregisterToken('ADM-BSN'),
      unregisterToken('CAMPUS-0001'),
      unregisterToken('2023-10482'),
    ]);
    const student = await login('2021-09322');
    await api('PATCH', '/api/alerts/sos-push-target-0001', { token: student, body: { status: 'resolved' } });
  }
});

test('push delivery failure does not fail an SOS', async () => {
  resetPushStub('fail');
  const token = 'ExpoPushToken[push-failure-test]';
  await registerToken('CAMPUS-0001', token);

  try {
    const student = await login('2022-06652'); // Carlo, BSIT
    const created = await api('POST', '/api/alerts', {
      token: student,
      body: sos({ id: 'sos-push-failure-0001' }),
    });
    assert.equal(created.status, 201, 'alert must still be accepted when the push stub fails');
    const pushed = await waitForPushRequests(1);
    assert.equal(pushed[0].messages.length, 1);
    assert.equal(pushed[0].messages[0].to, token);

    const state = await api('GET', '/api/state', { token: student });
    assert.ok(state.json.alerts.some((alert) => alert.id === 'sos-push-failure-0001'));
  } finally {
    pushMode = 'ok';
    await unregisterToken('CAMPUS-0001');
    const student = await login('2022-06652');
    await api('PATCH', '/api/alerts/sos-push-failure-0001', { token: student, body: { status: 'resolved' } });
  }
});

test('a DeviceNotRegistered ticket removes that token from the server', async () => {
  resetPushStub('device-not-registered');
  const token = 'ExpoPushToken[device-not-registered]';
  await registerToken('ADM-BSIT', token);

  try {
    const student = await login('2023-10482'); // Maria, BSIT
    const created = await api('POST', '/api/alerts', {
      token: student,
      body: sos({ id: 'sos-device-token-0001' }),
    });
    assert.equal(created.status, 201);
    await waitForPushRequests(1);
    await waitForStoredTokenRemoval(token);
  } finally {
    pushMode = 'ok';
    await unregisterToken('ADM-BSIT');
    const student = await login('2023-10482');
    await api('PATCH', '/api/alerts/sos-device-token-0001', { token: student, body: { status: 'resolved' } });
  }
});

test('an emergency broadcast pushes high-priority messages to everyone who can see it', async () => {
  resetPushStub();
  const directorToken = 'ExpoPushToken[emergency-director]';
  const adminToken = 'ExpoPushToken[emergency-admin]';
  const studentToken = 'ExponentPushToken[emergency-student]';
  await registerToken('CAMPUS-0001', directorToken);
  await registerToken('ADM-BSBA', adminToken);
  await registerToken('2022-18831', studentToken);

  try {
    const director = await login('CAMPUS-0001');
    const created = await api('POST', '/api/broadcasts', {
      token: director,
      body: {
        id: 'broadcast-emergency-push-01',
        title: 'Typhoon signal 2',
        message: 'Classes are suspended until further notice.',
        severity: 'emergency',
        scope: 'campus',
      },
    });
    assert.equal(created.status, 201);
    await waitForPushRequests(1);

    const messages = sentPushMessages();
    assert.deepEqual(
      messages.map((message) => message.to).sort(),
      [directorToken, adminToken, studentToken].sort(),
    );
    for (const message of messages) {
      assert.equal(message.priority, 'high');
      assert.equal(message.channelId, 'luwas-emergency-v2');
      assert.equal(message.sound, 'default');
      assert.equal(message.title, 'Typhoon signal 2');
      assert.equal(message.body, 'Classes are suspended until further notice.');
      assert.deepEqual(message.data, {
        type: 'broadcast',
        broadcastId: created.json.broadcast.id,
        severity: 'emergency',
      });
    }
  } finally {
    await Promise.all([
      unregisterToken('CAMPUS-0001'),
      unregisterToken('ADM-BSBA'),
      unregisterToken('2022-18831'),
    ]);
    const director = await login('CAMPUS-0001');
    await api('PATCH', '/api/broadcasts/broadcast-emergency-push-01', {
      token: director,
      body: { active: false },
    });
  }
});

test('a tampered token is rejected', async () => {
  const token = await login('2023-10482');
  const [payload, signature] = token.split('.');
  const forgedPayload = Buffer.from(
    JSON.stringify({ sub: 'CAMPUS-0001', exp: Date.now() + 3_600_000 }),
  ).toString('base64url');
  assert.equal((await api('GET', '/api/me', { token: `${forgedPayload}.${signature}` })).status, 401);
  assert.equal((await api('GET', '/api/me', { token: `${payload}.${signature.slice(0, -2)}xx` })).status, 401);
});

test('login: wrong code fails, unknown ID looks the same as a known one', async () => {
  const known = await api('POST', '/api/auth/request', { body: { idNumber: '2023-10482' } });
  const unknown = await api('POST', '/api/auth/request', { body: { idNumber: '9999-00000' } });
  assert.equal(known.status, 200);
  assert.deepEqual(known.json, unknown.json, 'responses must not reveal whether an ID exists');

  const wrong = await api('POST', '/api/auth/verify', { body: { idNumber: '2023-10482', code: '000000' } });
  assert.equal(wrong.status, 401);
});

test('login code is single use', async () => {
  const id = '2024-01120';
  await api('POST', '/api/auth/request', { body: { idNumber: id } });
  const first = await api('POST', '/api/auth/verify', { body: { idNumber: id, code: CODE } });
  assert.equal(first.status, 200);
  tokenCache.set(id, first.json.token);
  const replay = await api('POST', '/api/auth/verify', { body: { idNumber: id, code: CODE } });
  assert.equal(replay.status, 401);
});

test('login code locks out after too many wrong guesses', async () => {
  const id = '2023-07741';
  await api('POST', '/api/auth/request', { body: { idNumber: id } });
  for (let i = 0; i < 6; i += 1) {
    await api('POST', '/api/auth/verify', { body: { idNumber: id, code: '111111' } });
  }
  // Even the right code no longer works once attempts are exhausted.
  const result = await api('POST', '/api/auth/verify', { body: { idNumber: id, code: CODE } });
  assert.equal(result.status, 401);
});

test('students can send an SOS; identity and program come from the token, not the body', async () => {
  const token = await login('2023-10482'); // Maria, BSIT
  const created = await api('POST', '/api/alerts', {
    token,
    body: sos({
      studentIdNumber: 'ADM-BSN',
      studentName: 'Someone Else',
      programCode: 'BSN',
      status: 'resolved',
      acknowledgedBy: 'Forged Admin',
    }),
  });
  assert.equal(created.status, 201);
  const { alert } = created.json;
  assert.equal(alert.studentIdNumber, '2023-10482');
  assert.equal(alert.studentName, 'Maria Santos');
  assert.equal(alert.programCode, 'BSIT');
  assert.equal(alert.status, 'active');
  assert.equal(alert.acknowledgedBy, undefined);
});

test('SOS input is validated', async () => {
  const token = await login('2022-06652'); // Carlo
  assert.equal((await api('POST', '/api/alerts', { token, body: sos({ lat: 999 }) })).status, 400);
  assert.equal((await api('POST', '/api/alerts', { token, body: sos({ lat: 'ten' }) })).status, 400);
  assert.equal((await api('POST', '/api/alerts', { token, body: sos({ kind: 'prank' }) })).status, 400);
  assert.equal((await api('POST', '/api/alerts', { token, body: sos({ caregiverPhone: '<script>' }) })).status, 400);
  assert.equal(
    (await api('POST', '/api/alerts', { token, body: sos({ locationLabel: 'x'.repeat(500) }) })).status,
    400,
  );
});

test('SOS accepts a landmark the student chose when GPS is unavailable', async () => {
  const token = await login('2021-09322'); // Ana
  const created = await api('POST', '/api/alerts', {
    token,
    body: sos({
      locationSource: 'manual',
      locationLabel: 'Main Library (selected by student)',
    }),
  });
  assert.equal(created.status, 201);
  assert.equal(created.json.alert.locationSource, 'manual');
  assert.equal(created.json.alert.locationLabel, 'Main Library (selected by student)');
});

test('retrying an SOS with the same id is idempotent', async () => {
  const token = await login('2022-18831'); // Jomar
  const id = 'sos-retry-test-0001';
  const first = await api('POST', '/api/alerts', { token, body: sos({ id }) });
  const second = await api('POST', '/api/alerts', { token, body: sos({ id }) });
  assert.equal(first.status, 201);
  assert.equal(second.status, 200);
  assert.equal(second.json.alert.id, first.json.alert.id);
  const state = await api('GET', '/api/state', { token });
  assert.equal(state.json.alerts.filter((a) => a.id === id).length, 1);
});

test('another student cannot claim an existing alert id', async () => {
  const jomar = await login('2022-18831');
  const maria = await login('2023-10482');
  const id = 'sos-claimed-by-jomar-01';
  // Jomar may already hold the max open alerts from earlier tests; resolve them first.
  const mine = (await api('GET', '/api/state', { token: jomar })).json.alerts;
  for (const a of mine.filter((x) => x.status !== 'resolved')) {
    await api('PATCH', `/api/alerts/${a.id}`, { token: jomar, body: { status: 'resolved' } });
  }
  assert.equal((await api('POST', '/api/alerts', { token: jomar, body: sos({ id }) })).status, 201);
  assert.equal((await api('POST', '/api/alerts', { token: maria, body: sos({ id }) })).status, 409);
});

test('only students can send an SOS', async () => {
  const admin = await login('ADM-BSIT');
  assert.equal((await api('POST', '/api/alerts', { token: admin, body: sos() })).status, 403);
});

test('program scoping: admins only see their own program; the campus director sees all', async () => {
  const student = await login('2021-09322'); // Ana, BSN
  const created = await api('POST', '/api/alerts', { token: student, body: sos({ id: 'sos-ana-scope-0001' }) });
  assert.equal(created.status, 201);

  const bsn = await login('ADM-BSN');
  const bsit = await login('ADM-BSIT');
  const bsba = await login('ADM-BSBA');
  const campus = await login('CAMPUS-0001');

  const seen = async (token) => (await api('GET', '/api/state', { token })).json.alerts;
  assert.ok((await seen(bsn)).some((a) => a.id === 'sos-ana-scope-0001'), 'BSN admin sees BSN alert');
  assert.ok(!(await seen(bsit)).some((a) => a.id === 'sos-ana-scope-0001'), 'BSIT admin must not see it');
  assert.ok(!(await seen(bsba)).some((a) => a.id === 'sos-ana-scope-0001'), 'BSBA admin must not see it');
  assert.ok((await seen(campus)).some((a) => a.id === 'sos-ana-scope-0001'), 'director sees all');

  for (const [name, list] of [['BSIT', await seen(bsit)], ['BSBA', await seen(bsba)]]) {
    assert.ok(list.every((a) => a.programCode === name), `${name} admin only sees ${name} alerts`);
  }
});

test('students only see their own alerts', async () => {
  const carlo = await login('2022-06652');
  const alerts = (await api('GET', '/api/state', { token: carlo })).json.alerts;
  assert.ok(alerts.every((a) => a.studentIdNumber === '2022-06652'));
});

test('an admin outside the program cannot acknowledge, and gets the same 404 as a missing alert', async () => {
  const bsit = await login('ADM-BSIT');
  const outside = await api('PATCH', '/api/alerts/sos-ana-scope-0001', { token: bsit, body: { status: 'acknowledged' } });
  const missing = await api('PATCH', '/api/alerts/does-not-exist', { token: bsit, body: { status: 'acknowledged' } });
  assert.equal(outside.status, 404);
  assert.equal(missing.status, 404);
  assert.deepEqual(outside.json, missing.json);
});

test('alert lifecycle: acknowledge, then resolve; terminal states are final', async () => {
  const bsn = await login('ADM-BSN');
  const ack = await api('PATCH', '/api/alerts/sos-ana-scope-0001', { token: bsn, body: { status: 'acknowledged' } });
  assert.equal(ack.status, 200);
  assert.equal(ack.json.alert.status, 'acknowledged');
  assert.equal(ack.json.alert.acknowledgedBy, 'Lorna Aquino', 'name comes from the token');

  const again = await api('PATCH', '/api/alerts/sos-ana-scope-0001', { token: bsn, body: { status: 'acknowledged' } });
  assert.equal(again.status, 409);

  const resolved = await api('PATCH', '/api/alerts/sos-ana-scope-0001', { token: bsn, body: { status: 'resolved' } });
  assert.equal(resolved.status, 200);
  const after = await api('PATCH', '/api/alerts/sos-ana-scope-0001', { token: bsn, body: { status: 'resolved' } });
  assert.equal(after.status, 409);
});

test('students can cancel their own alert but not acknowledge it', async () => {
  const token = await login('2024-01120'); // Paolo
  const created = await api('POST', '/api/alerts', { token, body: sos({ id: 'sos-paolo-cancel-001' }) });
  assert.equal(created.status, 201);
  const forbidden = await api('PATCH', '/api/alerts/sos-paolo-cancel-001', { token, body: { status: 'acknowledged' } });
  assert.equal(forbidden.status, 403);
  const cancelled = await api('PATCH', '/api/alerts/sos-paolo-cancel-001', { token, body: { status: 'resolved' } });
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.json.alert.acknowledgedBy, 'Cancelled by student');
});

test('emergency type is optional, whitelisted, and can only be set by the student who sent the alert', async () => {
  const student = await login('2024-01120'); // Paolo, BSED; not rate-limited by earlier SOS tests
  const before = (await api('GET', '/api/state', { token: student })).json.alerts;
  for (const alert of before.filter((item) => item.status !== 'resolved')) {
    await api('PATCH', `/api/alerts/${alert.id}`, { token: student, body: { status: 'resolved' } });
  }
  const id = 'sos-emergency-type-0001';
  const created = await api('POST', '/api/alerts', { token: student, body: sos({ id }) });
  assert.equal(created.status, 201);
  assert.equal(created.json.alert.emergencyType, undefined, 'old alerts without a type stay valid');

  for (const bad of ['explosion', 'FIRE', '', null, 7]) {
    const rejected = await api('PATCH', `/api/alerts/${id}`, {
      token: student,
      body: { emergencyType: bad },
    });
    assert.equal(rejected.status, 400, `bad type ${String(bad)}`);
  }

  const campus = await login('CAMPUS-0001');
  assert.equal(
    (await api('PATCH', `/api/alerts/${id}`, { token: campus, body: { emergencyType: 'medical' } })).status,
    403,
    'an admin who can see the alert still cannot set its type',
  );
  const maria = await login('2023-10482');
  assert.equal(
    (await api('PATCH', `/api/alerts/${id}`, { token: maria, body: { emergencyType: 'medical' } })).status,
    404,
    'another student gets the same answer as for a missing alert',
  );

  for (const type of ['medical', 'fire', 'mobility', 'unsafe', 'other']) {
    const patched = await api('PATCH', `/api/alerts/${id}`, { token: student, body: { emergencyType: type } });
    assert.equal(patched.status, 200, type);
    assert.equal(patched.json.alert.emergencyType, type);
  }
  const adminState = await api('GET', '/api/state', { token: campus });
  assert.equal(adminState.json.alerts.find((alert) => alert.id === id)?.emergencyType, 'other', 'admin sees the type');

  const neither = await api('PATCH', `/api/alerts/${id}`, { token: student, body: {} });
  assert.equal(neither.status, 400);
  assert.match(neither.json.error, /status or emergencyType is required/);
  const badStatus = await api('PATCH', `/api/alerts/${id}`, { token: student, body: { status: 'done' } });
  assert.equal(badStatus.status, 400);
  assert.equal(badStatus.json.error, 'status must be one of: acknowledged, resolved');

  const resolved = await api('PATCH', `/api/alerts/${id}`, { token: student, body: { status: 'resolved' } });
  assert.equal(resolved.status, 200);
  assert.equal(
    (await api('PATCH', `/api/alerts/${id}`, { token: student, body: { emergencyType: 'medical' } })).status,
    409,
    'a resolved alert cannot be changed',
  );
});

test('the client’s exact type-only PATCH is accepted and logged with its status', async () => {
  const student = await login('2024-01120');
  const id = 'sos-client-patch-0001';
  const created = await api('POST', '/api/alerts', { token: student, body: sos({ id }) });
  assert.equal(created.status, 201);

  // Same body and headers built by mobile/src/lib/api.ts:updateAlertOnServer().
  const response = await fetch(`${base}/api/alerts/${id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${student}`,
    },
    body: JSON.stringify({ emergencyType: 'medical' }),
  });
  const json = await response.json();
  assert.equal(response.status, 200, json.error);
  assert.equal(json.alert.emergencyType, 'medical');
  assert.match(
    serverOutput,
    /PATCH \/api\/alerts\/sos-client-patch-0001 body=\{"emergencyType":"medical"\}/,
  );
  await waitForOutput('PATCH /api/alerts/sos-client-patch-0001 status=200');

  await api('PATCH', `/api/alerts/${id}`, { token: student, body: { status: 'resolved' } });
});

test('a student cannot cancel somebody else’s alert', async () => {
  const maria = await login('2023-10482');
  const carlo = await login('2022-06652');
  const created = await api('POST', '/api/alerts', { token: maria, body: sos({ id: 'sos-maria-private-01' }) });
  assert.equal(created.status, 201);
  const attempt = await api('PATCH', '/api/alerts/sos-maria-private-01', { token: carlo, body: { status: 'resolved' } });
  assert.equal(attempt.status, 404);
});

test('a student cannot hold more than three open alerts', async () => {
  const token = await login('2023-07741'); // Grace
  const statuses = [];
  for (let i = 0; i < 5; i += 1) {
    statuses.push((await api('POST', '/api/alerts', { token, body: sos({ id: `sos-grace-flood-0${i}` }) })).status);
  }
  assert.deepEqual(statuses.slice(0, 3), [201, 201, 201]);
  assert.ok(statuses.slice(3).every((s) => s === 409), `got ${statuses}`);
});

test('broadcasts: students cannot send; program admins are limited to their own program', async () => {
  const student = await login('2022-06652');
  assert.equal((await api('POST', '/api/broadcasts', { token: student, body: { title: 'x', message: 'y' } })).status, 403);

  const bsit = await login('ADM-BSIT');
  const created = await api('POST', '/api/broadcasts', {
    token: bsit,
    body: { title: 'Class moved', message: 'Room 204', severity: 'info', scope: 'campus', programCode: 'BSN' },
  });
  assert.equal(created.status, 201);
  assert.equal(created.json.broadcast.scope, 'program', 'program admin cannot go campus-wide');
  assert.equal(created.json.broadcast.programCode, 'BSIT', 'program admin cannot target another program');
  assert.equal(created.json.broadcast.createdBy, 'Rico Fernandez');

  const bsn = await login('ADM-BSN');
  const seenByBsn = (await api('GET', '/api/state', { token: bsn })).json.broadcasts;
  assert.ok(!seenByBsn.some((b) => b.id === created.json.broadcast.id), 'BSN must not see a BSIT announcement');
});

test('campus director can broadcast campus-wide; everyone sees it; program admins cannot end it', async () => {
  const director = await login('CAMPUS-0001');
  const created = await api('POST', '/api/broadcasts', {
    token: director,
    body: { title: 'Typhoon signal 2', message: 'Classes suspended', severity: 'emergency', scope: 'campus' },
  });
  assert.equal(created.status, 201);
  const id = created.json.broadcast.id;

  for (const who of ['2022-06652', 'ADM-BSBA', 'ADM-BSN']) {
    const token = await login(who);
    const list = (await api('GET', '/api/state', { token })).json.broadcasts;
    assert.ok(list.some((b) => b.id === id), `${who} should see the campus emergency`);
  }

  const bsba = await login('ADM-BSBA');
  assert.equal((await api('PATCH', `/api/broadcasts/${id}`, { token: bsba, body: { active: false } })).status, 403);
  const ended = await api('PATCH', `/api/broadcasts/${id}`, { token: director, body: { active: false } });
  assert.equal(ended.status, 200);
  assert.equal(ended.json.broadcast.active, false);
});

test('broadcast input is validated', async () => {
  const director = await login('CAMPUS-0001');
  assert.equal((await api('POST', '/api/broadcasts', { token: director, body: { title: '', message: 'x' } })).status, 400);
  assert.equal(
    (await api('POST', '/api/broadcasts', { token: director, body: { title: 'a', message: 'b', severity: 'panic' } })).status,
    400,
  );
  assert.equal(
    (await api('POST', '/api/broadcasts', { token: director, body: { title: 'a', message: 'b', scope: 'program', programCode: 'NOPE' } })).status,
    400,
  );
});

test('only the campus director can reset demo data', async () => {
  const bsit = await login('ADM-BSIT');
  const student = await login('2022-06652');
  assert.equal((await api('POST', '/api/reset', { token: bsit })).status, 403);
  assert.equal((await api('POST', '/api/reset', { token: student })).status, 403);
  const director = await login('CAMPUS-0001');
  assert.equal((await api('POST', '/api/reset', { token: director })).status, 200);
});

test('oversized and malformed bodies are rejected', async () => {
  const token = await login('2024-01120'); // Paolo: still has SOS rate-limit budget
  const big = await api('POST', '/api/alerts', { token, body: sos({ locationLabel: 'x'.repeat(100_000) }) });
  assert.equal(big.status, 413);
  const bad = await fetch(`${base}/api/alerts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: '{not json',
  });
  assert.equal(bad.status, 400);
});

test('CORS: unknown origins get no allow header; security headers are set', async () => {
  const evil = await api('GET', '/api/health', { headers: { Origin: 'https://evil.example' } });
  assert.equal(evil.headers.get('access-control-allow-origin'), null);
  const local = await api('GET', '/api/health', { headers: { Origin: 'http://localhost:8081' } });
  assert.equal(local.headers.get('access-control-allow-origin'), 'http://localhost:8081');
  assert.equal(local.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(local.headers.get('cache-control'), 'no-store');
});

test('CORS: a loopback Expo web server on any port is allowed', async () => {
  const alt = await api('GET', '/api/health', { headers: { Origin: 'http://localhost:8082' } });
  assert.equal(alt.headers.get('access-control-allow-origin'), 'http://localhost:8082');
  const preflight = await api('OPTIONS', '/api/state', {
    headers: { Origin: 'http://localhost:8082', 'Access-Control-Request-Method': 'GET' },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), 'http://localhost:8082');
});

test('unknown routes return 404 for signed-in users', async () => {
  const token = await login('2022-06652');
  assert.equal((await api('GET', '/api/nope', { token })).status, 404);
});

test('stale SOS closes after 12 hours and broadcasts expire after 4 hours', () => {
  assert.equal(STALE_SOS_MS, 43_200_000);
  assert.equal(BROADCAST_DURATION_MS, 14_400_000);
  const now = Date.UTC(2026, 0, 2, 12, 0, 0);
  const active = { status: 'active', createdAt: new Date(now - 11 * 3_600_000).toISOString() };
  const stale = { status: 'acknowledged', createdAt: new Date(now - 13 * 3_600_000).toISOString() };
  assert.equal(isStaleSos(active, now), false);
  assert.equal(isStaleSos(stale, now), true);
  assert.equal(isStaleSos({ ...stale, status: 'resolved' }, now), false);
  assert.equal(staleSosReason(), 'Auto-closed after 12 hours');

  const freshBroadcast = { active: true, createdAt: new Date(now - 3 * 3_600_000).toISOString() };
  const oldBroadcast = { active: true, createdAt: new Date(now - 5 * 3_600_000).toISOString() };
  assert.equal(isExpiredBroadcast(freshBroadcast, now), false);
  assert.equal(isExpiredBroadcast(oldBroadcast, now), true);
  assert.equal(isExpiredBroadcast({ ...oldBroadcast, active: false }, now), false);
});

test('role rejection: students cannot perform admin-only actions', async () => {
  const student = await login('2023-10482');
  // Students cannot send broadcasts
  const b = await api('POST', '/api/broadcasts', {
    token: student,
    body: { title: 'Nope', message: 'Nope', severity: 'info', scope: 'campus' },
  });
  assert.equal(b.status, 403);
  // Students cannot reset demo data
  const r = await api('POST', '/api/reset', { token: student });
  assert.equal(r.status, 403);
});
