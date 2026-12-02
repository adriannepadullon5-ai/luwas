import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

Object.assign(globalThis, { __DEV__: true });
mock.module('react-native', { namedExports: { Platform: { OS: 'android' } } });
mock.module('expo-constants', { defaultExport: { expoConfig: {} } });

test('updateAlertOnServer sends the exact emergency-type PATCH the phone sends', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    return { ok: true, status: 200, json: async () => ({ alert: {} }) } as unknown as Response;
  });

  const { setAuthToken, updateAlertOnServer } = await import('../src/lib/api');
  setAuthToken('test-token');
  await updateAlertOnServer('http://192.168.1.10:8787', 'sos-client-patch-0001', {
    emergencyType: 'medical',
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'http://192.168.1.10:8787/api/alerts/sos-client-patch-0001');
  assert.equal(calls[0].init?.method, 'PATCH');
  assert.equal(calls[0].init?.body, '{"emergencyType":"medical"}');
  const headers = calls[0].init?.headers as Record<string, string>;
  assert.equal(headers['Content-Type'], 'application/json');
  assert.equal(headers.Authorization, 'Bearer test-token');
});
