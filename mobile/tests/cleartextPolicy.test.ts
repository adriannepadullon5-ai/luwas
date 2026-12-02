import assert from 'node:assert/strict';
import { after, before, mock, test } from 'node:test';

const originalDev = (globalThis as { __DEV__?: boolean }).__DEV__;
const extra: Record<string, unknown> = { allowCleartextTraffic: false };

mock.module('react-native', { namedExports: { Platform: { OS: 'android' } } });
mock.module('expo-constants', { defaultExport: { expoConfig: { extra } } });

let api: typeof import('../src/lib/api');

before(async () => {
  (globalThis as { __DEV__?: boolean }).__DEV__ = false;
  api = await import('../src/lib/api');
});

after(() => {
  (globalThis as { __DEV__?: boolean }).__DEV__ = originalDev;
  mock.restoreAll();
});

test('http://192.168.x.x:8787 is accepted in a local preview config', () => {
  extra.allowCleartextTraffic = true;
  assert.equal(api.isAllowedServerUrl('http://192.168.1.20:8787'), true);
  assert.equal(api.serverUrlProblem('http://192.168.1.20:8787'), null);
});

test('http://192.168.x.x:8787 is rejected in a production config', () => {
  extra.allowCleartextTraffic = false;
  assert.equal(api.isAllowedServerUrl('http://192.168.1.20:8787'), false);
  assert.match(api.serverUrlProblem('http://192.168.1.20:8787') ?? '', /secure \(https\) servers/);
});

test('localhost on a physical device is treated as unset', async () => {
  const { savedOrConfiguredServerUrl } = await import('../src/lib/serverDefaults');
  const original = process.env.EXPO_PUBLIC_DEFAULT_SERVER_URL;
  try {
    process.env.EXPO_PUBLIC_DEFAULT_SERVER_URL = 'http://192.168.254.121:8787';
    assert.equal(
      savedOrConfiguredServerUrl('http://localhost:8787', 'http://localhost:8787', { allowLoopback: false }),
      'http://192.168.254.121:8787',
    );
    assert.equal(
      savedOrConfiguredServerUrl('http://127.0.0.1:8787', 'http://localhost:8787', { allowLoopback: false }),
      'http://192.168.254.121:8787',
    );
  } finally {
    if (original === undefined) delete process.env.EXPO_PUBLIC_DEFAULT_SERVER_URL;
    else process.env.EXPO_PUBLIC_DEFAULT_SERVER_URL = original;
  }
});
