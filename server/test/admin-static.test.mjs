/**
 * Admin dashboard static serving tests. Spawns its own server so it tests the
 * current server/index.mjs (including /admin handling).
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { createConnection, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const SERVER = path.join(here, '..', 'index.mjs');
const ADMIN_DIST_DIR = path.join(here, '..', '..', 'admin-web', 'dist');
const CODE = '246810';

let child;
let base;
let dataDir;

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

function waitForOutput(proc, fragment, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    let out = '';
    const onData = (chunk) => {
      out += chunk.toString();
      if (out.includes(fragment)) {
        proc.stdout.off('data', onData);
        proc.stderr.off('data', onData);
        resolve(out);
      }
    };
    proc.stdout.on('data', onData);
    proc.stderr.on('data', onData);
    setTimeout(() => reject(new Error(`Timeout waiting for ${fragment}\n${out}`)), timeoutMs);
  });
}

function findAdminAsset(ext) {
  const dir = path.join(ADMIN_DIST_DIR, 'assets');
  const file = readdirSync(dir).find((name) => name.endsWith(ext));
  assert.ok(file, `expected admin-web/dist/assets/*${ext}; run npm run admin:build`);
  return `/admin/assets/${file}`;
}

before(async () => {
  dataDir = mkdtempSync(path.join(tmpdir(), 'luwas-admin-static-'));
  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  child = spawn(process.execPath, [SERVER], {
    env: {
      ...process.env,
      PORT: String(port),
      HOST: '127.0.0.1',
      LUWAS_DATA_DIR: dataDir,
      LUWAS_DEMO_OTP: CODE,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  await waitForOutput(child, 'LUWAS sync server');
});

after(async () => {
  if (child && !child.killed) {
    child.kill('SIGTERM');
    await new Promise((resolve) => child.on('exit', resolve));
  }
  rmSync(dataDir, { recursive: true, force: true });
});

test('admin dashboard: /admin redirects to /admin/', async () => {
  const res = await fetch(`${base}/admin`, { redirect: 'manual' });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), '/admin/');
  assert.equal(res.headers.get('cache-control'), 'no-store');
});

test('admin dashboard: serves index.html with strict headers', async () => {
  const res = await fetch(`${base}/admin/`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') ?? '', /text\/html/);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  const csp = res.headers.get('content-security-policy') ?? '';
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.match(csp, /script-src 'self'/);
  assert.match(csp, /https:\/\/api\.maptiler\.com/);
  const body = await res.text();
  assert.match(body, /Luwas Admin/);
});

test('admin dashboard: hashed assets are immutable with correct type', async () => {
  const asset = findAdminAsset('.js');
  const res = await fetch(`${base}${asset}`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type') ?? '', /text\/javascript/);
  assert.equal(res.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  const csp = res.headers.get('content-security-policy') ?? '';
  assert.match(csp, /default-src 'self'/);
});

test('admin dashboard: blocks path traversal', async () => {
  const raw = await new Promise((resolve, reject) => {
    const socket = createConnection({ host: '127.0.0.1', port: Number(new URL(base).port) }, () => {
      socket.write(
        'GET /admin/%2e%2e/%2e%2e/server/data.json HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n',
      );
    });
    let data = '';
    socket.on('data', (chunk) => { data += chunk.toString('utf8'); });
    socket.on('end', () => resolve(data));
    socket.on('error', reject);
  });
  // URL normalization may move dot-segments out of /admin before routing; either
  // way the request must be blocked and must not leak server data.
  assert.match(raw, /^HTTP\/1\.1 (401|403|404) /);
  assert.doesNotMatch(raw, /pushTokens|alerts|broadcasts/);
});

test('admin dashboard: missing asset returns 404, SPA route falls back to index', async () => {
  const missingAsset = await fetch(`${base}/admin/assets/does-not-exist-12345.js`);
  assert.equal(missingAsset.status, 404);

  const spaRoute = await fetch(`${base}/admin/some/client/route`);
  assert.equal(spaRoute.status, 200);
  assert.match(spaRoute.headers.get('content-type') ?? '', /text\/html/);
  assert.equal(spaRoute.headers.get('cache-control'), 'no-store');
});

test('admin dashboard: non-GET methods are rejected', async () => {
  const res = await fetch(`${base}/admin/`, { method: 'POST' });
  assert.equal(res.status, 405);
});
