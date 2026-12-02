import assert from 'node:assert/strict';
import { after, before, beforeEach, mock, test } from 'node:test';
import type { FindServerOptions, LocalServerScanResult, ServerDiscoveryResult } from '../src/lib/serverDiscovery';

Object.assign(globalThis, { __DEV__: true });
mock.module('react-native', { namedExports: { Platform: { OS: 'android' } } });
mock.module('expo-constants', { defaultExport: { expoConfig: {} } });
mock.module('expo-network', {
  defaultExport: { getIpAddressAsync: async () => '192.168.1.42' },
  namedExports: { getIpAddressAsync: async () => '192.168.1.42' },
});

let discovery: typeof import('../src/lib/serverDiscovery');

before(async () => {
  discovery = await import('../src/lib/serverDiscovery');
});

after(() => {
  globalThis.fetch = (async () => new Response('{}', { status: 200 })) as typeof fetch;
});

function luwasResponse() {
  return new Response(JSON.stringify({ ok: true, service: 'luwas-sync', build: 'test-build' }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

function notLuwasResponse() {
  return new Response(JSON.stringify({ ok: true, service: 'another-service' }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(() => {
  globalThis.fetch = (async () => notLuwasResponse()) as typeof fetch;
});

test('the local network scan generates the phone subnet without the phone itself', () => {
  const hosts = discovery.localNetworkHosts('192.168.1.42');
  assert.equal(hosts.length, 254);
  assert.equal(hosts[0], '192.168.1.1');
  assert.equal(hosts[253], '192.168.1.255');
  assert.ok(!hosts.includes('192.168.1.42'));
});

test('the health response must identify the Luwas sync service', async () => {
  globalThis.fetch = (async () => notLuwasResponse()) as typeof fetch;
  const result = await discovery.findServerForLiveLogin({
    savedServerUrl: 'http://127.0.0.1:8787',
    configuredServerUrl: 'http://127.0.0.1:8787',
    demoEnabled: true,
    fetchImpl: globalThis.fetch,
  });
  assert.equal(result.status, 'unavailable');
});

test('a local scan cancel finishes as cancelled', async () => {
  const controller = new AbortController();
  const scanPromise = discovery.scanLocalServer({
    signal: controller.signal,
    getIpAddress: async () => '192.168.1.42',
    fetchImpl: globalThis.fetch,
    demoEnabled: true,
  });
  controller.abort();
  const result: LocalServerScanResult = await scanPromise;
  assert.equal(result.status, 'cancelled');
});

test('server discovery checks the saved address before the build default', async () => {
  globalThis.fetch = (async () => luwasResponse()) as typeof fetch;
  const result: ServerDiscoveryResult = await discovery.findServerForLiveLogin({
    savedServerUrl: 'http://127.0.0.1:8787',
    configuredServerUrl: 'http://127.0.0.1:8787',
    demoEnabled: true,
    fetchImpl: globalThis.fetch,
  });
  assert.equal(result.status, 'found');
  assert.equal(result.source, 'saved');
  assert.equal(result.url, 'http://127.0.0.1:8787');
});

test('server discovery checks the build default only when the saved address failed', async () => {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    return url.startsWith('http://127.0.0.1:8787') ? notLuwasResponse() : luwasResponse();
  }) as typeof fetch;
  const result = await discovery.findServerForLiveLogin({
    savedServerUrl: 'http://127.0.0.1:8787',
    configuredServerUrl: 'http://127.0.0.1:8788',
    demoEnabled: true,
    fetchImpl: globalThis.fetch,
  });
  assert.equal(result.status, 'found');
  assert.equal(result.source, 'build-default');
  assert.equal(result.url, 'http://127.0.0.1:8788');
});

test('server discovery scans the local network after saved and build defaults fail', async () => {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    return url.includes('192.168.1.99') ? luwasResponse() : notLuwasResponse();
  }) as typeof fetch;
  const options: FindServerOptions = {
    savedServerUrl: 'http://127.0.0.1:8787',
    configuredServerUrl: 'http://127.0.0.1:8788',
    demoEnabled: true,
    fetchImpl: globalThis.fetch,
    getIpAddress: async () => '192.168.1.42',
  };
  const result = await discovery.findServerForLiveLogin(options);
  assert.equal(result.status, 'found');
  assert.equal(result.source, 'scan');
  assert.equal(result.url, 'http://192.168.1.99:8787');
});
