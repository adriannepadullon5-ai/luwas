#!/usr/bin/env node
/**
 * Luwas campus sync server (hardened prototype).
 *
 * Dependency-free Node.js server. Compared with the first prototype it now:
 *   - requires a signed bearer token for every endpoint except /api/health and /api/auth/*
 *   - logs people in with a one-time code (simulated SMS printed to this console)
 *   - filters alerts and broadcasts on the server by role and program
 *   - builds records from a whitelist of validated fields (clients cannot forge identity or status)
 *   - rate-limits requests, limits body size and SSE connections
 *   - restricts CORS to an allowlist of origins
 *   - optionally serves HTTPS (LUWAS_TLS_KEY / LUWAS_TLS_CERT)
 *
 * Start:  node server/index.mjs
 * Reset:  node server/index.mjs --reset
 *
 * Environment (all optional):
 *   PORT, HOST                     listen address (default 8787, 0.0.0.0)
 *   LUWAS_DATA_DIR                 folder for data.json and .secret (default: this folder)
 *   LUWAS_SECRET                   token signing secret (default: generated in server/.secret)
 *   LUWAS_DEMO_OTP                 fixed 6-digit login code for demos (never use in production)
 *   LUWAS_ALLOWED_ORIGINS          comma-separated browser origins allowed by CORS
 *   LUWAS_PUSH_URL                 Expo Push Service send URL (override with a local stub in tests)
 *   LUWAS_PUSH_RECEIPTS_URL        Expo Push Service receipts URL (override with a local stub in tests)
 *   LUWAS_TLS_KEY, LUWAS_TLS_CERT  paths to a TLS key and certificate to serve HTTPS
 *   LUWAS_TRUST_PROXY=1            use X-Forwarded-For for client IPs (only behind a trusted proxy)
 */

import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DIRECTORY, PROGRAMS, findPersonBySchoolId, maskContact, normalizeId } from './directory.mjs';
import { seedState } from './seed.mjs';
import {
  BROADCAST_DURATION_MS,
  isExpiredBroadcast,
  isStaleSos,
  staleSosReason,
} from './expiry.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// /api/health reports this hash so a phone can prove it is talking to the current code.
const SERVER_SOURCE_FILES = fs.readdirSync(__dirname).filter((file) => file.endsWith('.mjs')).sort();
const SERVER_BUILD_HASH = crypto
  .createHash('sha256')
  .update(
    SERVER_SOURCE_FILES.map(
      (file) => `${file}:${fs.readFileSync(path.join(__dirname, file), 'utf8')}`,
    ).join('\n'),
  )
  .digest('hex')
  .slice(0, 12);

// LUWAS_DATA_DIR/LUWAS_DATA_FILE let tests and deployments keep state outside the source folder.
const DATA_DIR = process.env.LUWAS_DATA_DIR ? path.resolve(process.env.LUWAS_DATA_DIR) : __dirname;
const DATA_FILE = process.env.LUWAS_DATA_FILE
  ? path.resolve(process.env.LUWAS_DATA_FILE)
  : path.join(DATA_DIR, 'data.json');
const SECRET_FILE = process.env.LUWAS_SECRET_FILE
  ? path.resolve(process.env.LUWAS_SECRET_FILE)
  : path.join(DATA_DIR, '.secret');
const ADMIN_DIST = process.env.LUWAS_ADMIN_DIST
  ? path.resolve(process.env.LUWAS_ADMIN_DIST)
  : path.join(__dirname, '..', 'admin-web', 'dist');
const ADMIN_INDEX = path.join(ADMIN_DIST, 'index.html');
const MAPTILER_TILE_HOST = 'https://api.maptiler.com';
const PORT = Number(process.env.PORT ?? 8787);
const HOST = process.env.HOST ?? '0.0.0.0';
const RESET = process.argv.includes('--reset');
const TRUST_PROXY = process.env.LUWAS_TRUST_PROXY === '1';

const TOKEN_TTL_MS = 8 * 60 * 60_000;
const OTP_TTL_MS = 5 * 60_000;
const OTP_MAX_ATTEMPTS = 5;
const MAX_BODY_BYTES = 64 * 1024;
const MAX_SSE_CLIENTS = 100;
const MAX_ACTIVE_ALERTS_PER_STUDENT = 3;
const MAX_PUSH_TOKENS_PER_PERSON = 3;
const PUSH_BATCH_SIZE = 100;
const PUSH_URL = process.env.LUWAS_PUSH_URL || 'https://exp.host/--/api/v2/push/send';
const PUSH_RECEIPTS_URL =
  process.env.LUWAS_PUSH_RECEIPTS_URL || PUSH_URL.replace(/\/send\/?$/, '/getReceipts');
const PUSH_TOKEN_PATTERN = /^Expo(nent)?PushToken\[[\w-]+\]$/;
const EMERGENCY_TYPES = ['medical', 'fire', 'mobility', 'unsafe', 'other'];

const DEMO_OTP = /^\d{6}$/.test(process.env.LUWAS_DEMO_OTP ?? '') ? process.env.LUWAS_DEMO_OTP : null;

const ALLOWED_ORIGINS = new Set(
  (process.env.LUWAS_ALLOWED_ORIGINS ??
    'http://localhost:8081,http://127.0.0.1:8081,http://localhost:19006,http://127.0.0.1:19006')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
);

// Expo picks the next free port when 8081 is taken (for example 8082), so also accept any
// loopback origin. Requests still need a signed-in bearer token; CORS only protects browsers.
const LOOPBACK_ORIGIN = /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i;

function isAllowedOrigin(origin) {
  return ALLOWED_ORIGINS.has(origin) || LOOPBACK_ORIGIN.test(origin);
}

// ---------------------------------------------------------------------------
// Secrets and tokens
// ---------------------------------------------------------------------------

function loadSecret() {
  if (process.env.LUWAS_SECRET && process.env.LUWAS_SECRET.length >= 32) {
    return process.env.LUWAS_SECRET;
  }
  try {
    const existing = fs.readFileSync(SECRET_FILE, 'utf8').trim();
    if (existing.length >= 32) return existing;
  } catch {
    // fall through and create one
  }
  const created = crypto.randomBytes(48).toString('base64url');
  try {
    fs.mkdirSync(path.dirname(SECRET_FILE), { recursive: true });
    fs.writeFileSync(SECRET_FILE, created, { mode: 0o600 });
  } catch (error) {
    console.error('[luwas] Could not save signing secret (tokens will reset on restart):', error.message);
  }
  return created;
}

const SECRET = loadSecret();

function sign(payloadB64) {
  return crypto.createHmac('sha256', SECRET).update(payloadB64).digest('base64url');
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

function issueToken(person) {
  const payload = Buffer.from(
    JSON.stringify({ sub: person.idNumber, exp: Date.now() + TOKEN_TTL_MS, jti: crypto.randomUUID() }),
  ).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

/** Returns the directory record for a valid, unexpired token, otherwise null. */
function authenticate(req) {
  const header = req.headers.authorization ?? '';
  const match = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec(header);
  if (!match) return null;
  const [payload, signature] = match[1].split('.');
  if (!safeEqual(signature, sign(payload))) return null;
  try {
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (typeof claims.exp !== 'number' || claims.exp < Date.now()) return null;
    return findPersonBySchoolId(claims.sub) ?? null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// One-time login codes
// ---------------------------------------------------------------------------

const otpStore = new Map(); // normalized id -> { code, expiresAt, attempts }

function createOtp(person) {
  const code = DEMO_OTP ?? String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  otpStore.set(normalizeId(person.idNumber), {
    code,
    expiresAt: Date.now() + OTP_TTL_MS,
    attempts: 0,
  });
  // Stand-in for an SMS gateway. In production this goes to the registered phone number.
  console.log(
    `[luwas] Login code for ${person.idNumber} (${person.name}, ${maskContact(person.contact)}): ${code}  (valid 5 min)`,
  );
}

function checkOtp(person, code) {
  const key = normalizeId(person.idNumber);
  const entry = otpStore.get(key);
  if (!entry || entry.expiresAt < Date.now()) {
    otpStore.delete(key);
    return false;
  }
  entry.attempts += 1;
  if (entry.attempts > OTP_MAX_ATTEMPTS) {
    otpStore.delete(key);
    return false;
  }
  if (!safeEqual(entry.code, code)) return false;
  otpStore.delete(key); // single use
  return true;
}

// ---------------------------------------------------------------------------
// Rate limiting (in memory)
// ---------------------------------------------------------------------------

const buckets = new Map();

/** Returns true when the action is allowed. */
function allow(key, max, windowMs) {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  bucket.count += 1;
  return bucket.count <= max;
}

setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets) if (bucket.resetAt <= now) buckets.delete(key);
  for (const [key, entry] of otpStore) if (entry.expiresAt <= now) otpStore.delete(key);
  expireStaleState();
}, 60_000).unref();

function clientIp(req) {
  if (TRUST_PROXY) {
    const forwarded = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim();
    if (forwarded) return forwarded;
  }
  return req.socket.remoteAddress ?? 'unknown';
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

function normalizePushTokens(raw) {
  const tokens = {};
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [key, values] of Object.entries(raw)) {
      if (Array.isArray(values)) {
        const valid = values.filter(
          (token) => typeof token === 'string' && PUSH_TOKEN_PATTERN.test(token),
        );
        if (valid.length) tokens[key] = valid.slice(-MAX_PUSH_TOKENS_PER_PERSON);
      }
    }
  }
  return tokens;
}

function loadState() {
  if (RESET) return { ...seedState(), pushTokens: {} };
  try {
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    if (!Array.isArray(parsed.alerts) || !Array.isArray(parsed.broadcasts)) {
      throw new Error('Unexpected data shape');
    }
    return { ...parsed, pushTokens: normalizePushTokens(parsed.pushTokens) };
  } catch {
    return { ...seedState(), pushTokens: {} };
  }
}

let state = loadState();
const sseClients = new Map(); // response -> directory person

function persist() {
  try {
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    const tmp = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), { mode: 0o600 });
    fs.renameSync(tmp, DATA_FILE);
  } catch (error) {
    console.error('[luwas] Could not persist data:', error.message);
  }
}

function sortState() {
  const rank = { active: 0, acknowledged: 1, resolved: 2 };
  state.alerts.sort((a, b) => {
    if (a.status !== b.status) return (rank[a.status] ?? 3) - (rank[b.status] ?? 3);
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
  state.broadcasts.sort((a, b) => {
    if (a.active !== b.active) return a.active ? -1 : 1;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

// ---------------------------------------------------------------------------
// Authorization: who may see and change what
// ---------------------------------------------------------------------------

const isStudent = (person) => person.role === 'student';
const isCampusAdmin = (person) => person.role === 'admin' && person.adminLevel === 'campus';
const programOf = (person) => person.programCode ?? person.adminProgram;

function canSeeAlert(person, alert) {
  if (isCampusAdmin(person)) return true;
  if (isStudent(person)) return alert.studentIdNumber === person.idNumber;
  return alert.programCode === person.adminProgram;
}

function canSeeBroadcast(person, broadcast) {
  if (isCampusAdmin(person)) return true;
  if (broadcast.scope === 'campus') return true;
  return broadcast.programCode === programOf(person);
}

function canManageBroadcast(person, broadcast) {
  if (isCampusAdmin(person)) return true;
  return (
    person.role === 'admin' &&
    broadcast.scope === 'program' &&
    broadcast.programCode === person.adminProgram
  );
}

// ---------------------------------------------------------------------------
// Push notifications (best effort: delivery problems never fail an SOS request)
// ---------------------------------------------------------------------------

const pushKey = (person) => normalizeId(person.idNumber);

function addPushToken(person, token) {
  const key = pushKey(person);
  const current = Array.isArray(state.pushTokens[key]) ? state.pushTokens[key] : [];
  const next = current.filter((item) => item !== token);
  next.push(token);
  state.pushTokens[key] = next.slice(-MAX_PUSH_TOKENS_PER_PERSON);
  persist();
  return state.pushTokens[key].length;
}

function removePushToken(person, token) {
  const key = pushKey(person);
  const current = Array.isArray(state.pushTokens[key]) ? state.pushTokens[key] : [];
  state.pushTokens[key] = token ? current.filter((item) => item !== token) : [];
  if (!state.pushTokens[key].length) delete state.pushTokens[key];
  persist();
  return state.pushTokens[key]?.length ?? 0;
}

/**
 * Sends one Expo push message per registered token, in batches of 100. Tickets and
 * receipts are logged; DeviceNotRegistered tokens are removed. Delivery problems
 * are swallowed so an SOS is never held up by the push service.
 */
async function sendPush(people, title, body, data = {}, options = {}) {
  try {
    const seenPeople = new Set();
    const messages = [];
    const tokenOwners = new Map();

    for (const person of people ?? []) {
      const key = pushKey(person);
      if (!key || seenPeople.has(key)) continue;
      seenPeople.add(key);
      for (const token of state.pushTokens[key] ?? []) {
        tokenOwners.set(token, key);
        messages.push({
          to: token,
          title,
          body,
          data,
          ...(options.emergency
            ? { priority: 'high', channelId: 'luwas-emergency-v2', sound: 'default' }
            : {}),
        });
      }
    }

    for (let index = 0; index < messages.length; index += PUSH_BATCH_SIZE) {
      const batch = messages.slice(index, index + PUSH_BATCH_SIZE);
      const response = await fetch(PUSH_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(batch),
        signal: AbortSignal.timeout?.(5_000),
      });
      if (!response.ok) {
        console.warn('[luwas] Push send failed:', response.status, await response.text());
        continue;
      }
      const result = await response.json();
      const tickets = Array.isArray(result?.data) ? result.data : [];
      console.log('[luwas] Push tickets:', JSON.stringify(tickets));

      const invalid = new Set();
      const tokenByTicket = new Map();
      tickets.forEach((ticket, position) => {
        const token = batch[position]?.to;
        if (!token) return;
        if (ticket?.id) tokenByTicket.set(ticket.id, token);
        if (ticket?.details?.error === 'DeviceNotRegistered') invalid.add(token);
      });

      const ticketIds = [...tokenByTicket.keys()];
      if (ticketIds.length) {
        try {
          const receiptResponse = await fetch(PUSH_RECEIPTS_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify(ticketIds),
            signal: AbortSignal.timeout?.(5_000),
          });
          if (!receiptResponse.ok) {
            console.warn(
              '[luwas] Push receipt request failed:',
              receiptResponse.status,
              await receiptResponse.text(),
            );
          } else {
            const receiptResult = await receiptResponse.json();
            const receipts = receiptResult?.data ?? {};
            console.log('[luwas] Push receipts:', JSON.stringify(receipts));
            for (const [ticketId, receipt] of Object.entries(receipts)) {
              if (receipt?.details?.error === 'DeviceNotRegistered' && tokenByTicket.has(ticketId)) {
                invalid.add(tokenByTicket.get(ticketId));
              }
            }
          }
        } catch (error) {
          console.warn('[luwas] Push receipt check failed:', error?.message ?? error);
        }
      }

      for (const token of invalid) {
        const key = tokenOwners.get(token);
        if (key) {
          const current = Array.isArray(state.pushTokens[key]) ? state.pushTokens[key] : [];
          state.pushTokens[key] = current.filter((item) => item !== token);
          if (!state.pushTokens[key].length) delete state.pushTokens[key];
        }
      }
      if (invalid.size) persist();
    }
  } catch (error) {
    console.warn('[luwas] Push delivery failed:', error?.message ?? error);
  }
}

function alertPushRecipients(alert) {
  return DIRECTORY.filter(
    (person) =>
      person.role === 'admin' &&
      (person.adminLevel === 'campus' || person.adminProgram === alert.programCode),
  );
}

function broadcastPushRecipients(broadcast) {
  return DIRECTORY.filter((person) => canSeeBroadcast(person, broadcast));
}

/** Demo data must not stay "active" forever: 12 h for SOS, 4 h for broadcasts. */
function expireStaleState() {
  let changed = false;
  for (const alert of state.alerts) {
    if (!isStaleSos(alert)) continue;
    const now = new Date().toISOString();
    alert.status = 'resolved';
    alert.acknowledgedBy = alert.acknowledgedBy ?? staleSosReason();
    alert.resolvedAt = now;
    alert.updatedAt = now;
    changed = true;
  }
  for (const broadcast of state.broadcasts) {
    if (!isExpiredBroadcast(broadcast)) continue;
    broadcast.active = false;
    broadcast.endedAt = new Date().toISOString();
    changed = true;
  }
  if (changed) {
    state.updatedAt = new Date().toISOString();
    persist();
  }
}

function stateFor(person) {
  expireStaleState();
  return {
    updatedAt: state.updatedAt,
    alerts: state.alerts.filter((alert) => canSeeAlert(person, alert)),
    broadcasts: state.broadcasts.filter((broadcast) => canSeeBroadcast(person, broadcast)),
  };
}

function publicUser(person) {
  return {
    idNumber: person.idNumber,
    name: person.name,
    role: person.role,
    programCode: person.programCode,
    adminLevel: person.adminLevel,
    adminProgram: person.adminProgram,
    title: person.title,
    disability: person.disability,
    contact: person.contact,
  };
}

function publish() {
  state.updatedAt = new Date().toISOString();
  persist();
  for (const [client, person] of sseClients) {
    try {
      client.write(`event: state\ndata: ${JSON.stringify(stateFor(person))}\n\n`);
    } catch {
      sseClients.delete(client);
    }
  }
}

// ---------------------------------------------------------------------------
// Validation helpers
// ---------------------------------------------------------------------------

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function text(value, { field, max, min = 0, required = false }) {
  if (value === undefined || value === null || value === '') {
    if (required) throw new HttpError(400, `${field} is required`);
    return undefined;
  }
  if (typeof value !== 'string') throw new HttpError(400, `${field} must be text`);
  const trimmed = value.trim().replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  if (trimmed.length < min) throw new HttpError(400, `${field} is too short`);
  if (trimmed.length > max) throw new HttpError(400, `${field} must be at most ${max} characters`);
  return trimmed;
}

function number(value, { field, min, max, required = false }) {
  if (value === undefined || value === null) {
    if (required) throw new HttpError(400, `${field} is required`);
    return undefined;
  }
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new HttpError(400, `${field} must be a number between ${min} and ${max}`);
  }
  return value;
}

function oneOf(value, options, field) {
  if (!options.includes(value)) throw new HttpError(400, `${field} must be one of: ${options.join(', ')}`);
  return value;
}

const ID_PATTERN = /^[a-z]+-[a-z0-9-]{6,64}$/i;
const PHONE_PATTERN = /^[0-9+\-() ]{0,30}$/;

// ---------------------------------------------------------------------------
// HTTP plumbing
// ---------------------------------------------------------------------------

function corsHeaders(req) {
  const origin = req.headers.origin;
  if (!origin || !isAllowedOrigin(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    Vary: 'Origin',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '600',
  };
}

const BASE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
};

function sendJson(req, res, status, body, extraHeaders = {}) {
  const json = JSON.stringify(body);
  res.writeHead(status, {
    ...BASE_HEADERS,
    ...corsHeaders(req),
    ...extraHeaders,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(json),
  });
  res.end(json);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length'] ?? 0);
    if (declared > MAX_BODY_BYTES) {
      reject(new HttpError(413, 'Request body too large'));
      req.resume();
      return;
    }
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new HttpError(413, 'Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (size === 0) return resolve({});
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('not an object');
        }
        resolve(parsed);
      } catch {
        reject(new HttpError(400, 'Body must be a JSON object'));
      }
    });
    req.on('error', reject);
  });
}

function requireUser(req) {
  const person = authenticate(req);
  if (!person) throw new HttpError(401, 'Sign in again');
  return person;
}

// ---------------------------------------------------------------------------
// Route handlers
// ---------------------------------------------------------------------------

async function handleAuthRequest(req, res) {
  const ip = clientIp(req);
  if (!allow(`auth:${ip}`, 30, 10 * 60_000)) throw new HttpError(429, 'Too many attempts. Try again later.');
  const body = await readBody(req);
  const idNumber = text(body.idNumber, { field: 'idNumber', max: 32, required: true });
  const person = findPersonBySchoolId(idNumber);
  // Same response whether or not the ID exists, so IDs cannot be enumerated.
  if (person && allow(`otp:${normalizeId(person.idNumber)}`, 5, 10 * 60_000)) createOtp(person);
  sendJson(req, res, 200, {
    ok: true,
    message: 'If the ID is registered, a login code was sent to the phone number on file.',
    expiresInSeconds: OTP_TTL_MS / 1000,
  });
}

async function handleAuthVerify(req, res) {
  const ip = clientIp(req);
  if (!allow(`verify:${ip}`, 20, 10 * 60_000)) throw new HttpError(429, 'Too many attempts. Try again later.');
  const body = await readBody(req);
  const idNumber = text(body.idNumber, { field: 'idNumber', max: 32, required: true });
  const code = text(body.code, { field: 'code', max: 6, min: 6, required: true });
  const person = findPersonBySchoolId(idNumber);
  if (!person || !/^\d{6}$/.test(code) || !checkOtp(person, code)) {
    throw new HttpError(401, 'That code is not valid or has expired.');
  }
  sendJson(req, res, 200, {
    token: issueToken(person),
    expiresAt: new Date(Date.now() + TOKEN_TTL_MS).toISOString(),
    user: publicUser(person),
  });
}

async function handleRegisterPushToken(req, res, person) {
  if (!allow(`push:${pushKey(person)}`, 20, 60_000)) {
    throw new HttpError(429, 'Too many push registrations. Try again later.');
  }
  const body = await readBody(req);
  const token = text(body.token, { field: 'token', max: 128, required: true });
  if (!PUSH_TOKEN_PATTERN.test(token)) throw new HttpError(400, 'Invalid Expo push token');
  sendJson(req, res, 200, { ok: true, tokens: addPushToken(person, token) });
}

async function handleUnregisterPushToken(req, res, person) {
  const body = await readBody(req);
  const token = text(body.token, { field: 'token', max: 128 });
  if (token && !PUSH_TOKEN_PATTERN.test(token)) throw new HttpError(400, 'Invalid Expo push token');
  sendJson(req, res, 200, { ok: true, tokens: removePushToken(person, token) });
}

async function handlePushTest(req, res, person) {
  if (!allow(`push-test:${pushKey(person)}`, 5, 10 * 60_000)) {
    throw new HttpError(429, 'Too many test notifications. Try again later.');
  }
  const tokens = state.pushTokens[pushKey(person)] ?? [];
  if (!tokens.length) {
    throw new HttpError(400, 'No push token is registered for this account. Reopen the app to register.');
  }
  await sendPush([person], 'Luwas test notification', 'Luwas test notification', { type: 'push-test' });
  sendJson(req, res, 200, { ok: true, sent: tokens.length });
}


async function handlePushTestEmergency(req, res, person) {
  if (!allow(`push-test-emergency:${pushKey(person)}`, 5, 10 * 60_000)) {
    throw new HttpError(429, 'Too many test pushes. Try again later.');
  }
  await sendPush(
    [person],
    'Luwas emergency test',
    'Emergency test alert. This should vibrate.',
    { type: 'broadcast', severity: 'emergency', broadcastId: 'test-emergency' },
    { emergency: true },
  );
  sendJson(req, res, 200, { ok: true });
}

async function handleCreateAlert(req, res, person) {
  if (!isStudent(person)) throw new HttpError(403, 'Only students can send an SOS');
  if (!allow(`sos:${person.idNumber}`, 6, 60_000)) throw new HttpError(429, 'Too many alerts. Wait a moment.');
  const body = await readBody(req);

  const kind = oneOf(body.kind, ['sos', 'silent'], 'kind');
  const lat = number(body.lat, { field: 'lat', min: -90, max: 90, required: true });
  const lng = number(body.lng, { field: 'lng', min: -180, max: 180, required: true });
  const locationLabel = text(body.locationLabel, { field: 'locationLabel', max: 160 }) ?? 'Location not provided';
  const locationSource =
    body.locationSource === undefined ? 'gps' : oneOf(body.locationSource, ['gps', 'last-known', 'manual', 'unavailable'], 'locationSource');
  const locationAccuracy = number(body.locationAccuracy, { field: 'locationAccuracy', min: 0, max: 100_000 });
  const device = text(body.device, { field: 'device', max: 60 });
  const caregiverName = text(body.caregiverName, { field: 'caregiverName', max: 80 });
  const caregiverPhone = text(body.caregiverPhone, { field: 'caregiverPhone', max: 30 });
  if (caregiverPhone && !PHONE_PATTERN.test(caregiverPhone)) {
    throw new HttpError(400, 'caregiverPhone has invalid characters');
  }

  // A retry with the same id is idempotent (the app retries failed sends).
  const requestedId = typeof body.id === 'string' && ID_PATTERN.test(body.id) ? body.id : null;
  if (requestedId) {
    const existing = state.alerts.find((item) => item.id === requestedId);
    if (existing) {
      if (existing.studentIdNumber !== person.idNumber) throw new HttpError(409, 'ID already in use');
      sendJson(req, res, 200, { alert: existing });
      return;
    }
  }

  const openAlerts = state.alerts.filter(
    (item) => item.studentIdNumber === person.idNumber && item.status !== 'resolved',
  ).length;
  if (openAlerts >= MAX_ACTIVE_ALERTS_PER_STUDENT) {
    throw new HttpError(409, 'You already have active alerts. Responders have been notified.');
  }

  const now = new Date().toISOString();
  const alert = {
    id: requestedId ?? `sos-${crypto.randomUUID()}`,
    studentIdNumber: person.idNumber,
    studentName: person.name,
    programCode: person.programCode,
    programName: PROGRAMS[person.programCode] ?? 'Unassigned program',
    kind,
    status: 'active',
    lat,
    lng,
    locationLabel,
    locationSource,
    locationAccuracy,
    createdAt: now,
    updatedAt: now,
    device,
    studentDisability: person.disability,
    caregiverName,
    caregiverPhone,
  };
  state.alerts.unshift(alert);
  sortState();
  publish();
  // Never put the student's location or disability in a notification body.
  void sendPush(
    alertPushRecipients(alert),
    'SOS alert',
    'A student needs help. Open Luwas to see the alert.',
    { type: 'sos', alertId: alert.id, kind: alert.kind },
    { emergency: true },
  );
  sendJson(req, res, 201, { alert });
}

async function handlePatchAlert(req, res, person, id, body) {
  const index = state.alerts.findIndex((item) => item.id === id);
  // Same answer for "missing" and "not yours" so alert IDs cannot be probed.
  if (index < 0 || !canSeeAlert(person, state.alerts[index])) throw new HttpError(404, 'Alert not found');
  const current = state.alerts[index];
  const hasStatus = body.status !== undefined;
  const hasType = body.emergencyType !== undefined;
  if (!hasStatus && !hasType) throw new HttpError(400, 'status or emergencyType is required');
  if (hasStatus && hasType) throw new HttpError(400, 'Patch either status or emergencyType');
  const status = hasStatus ? oneOf(body.status, ['acknowledged', 'resolved'], 'status') : undefined;
  const emergencyType = hasType
    ? oneOf(body.emergencyType, EMERGENCY_TYPES, 'emergencyType')
    : undefined;
  const now = new Date().toISOString();
  const next = { ...current, updatedAt: now };

  if (current.status === 'resolved') throw new HttpError(409, 'This alert is already resolved');

  if (hasType) {
    if (!isStudent(person) || current.studentIdNumber !== person.idNumber) {
      throw new HttpError(403, 'Only the student who sent this alert can set its type');
    }
    next.emergencyType = emergencyType;
  }

  if (!hasStatus) {
    state.alerts[index] = next;
    publish();
    sendJson(req, res, 200, { alert: next });
    return;
  }

  if (isStudent(person)) {
    if (status !== 'resolved') throw new HttpError(403, 'Students can only cancel their own alert');
    next.status = 'resolved';
    next.resolvedAt = now;
    next.acknowledgedBy = 'Cancelled by student';
  } else if (status === 'acknowledged') {
    if (current.status !== 'active') throw new HttpError(409, 'Alert is already acknowledged');
    next.status = 'acknowledged';
    next.acknowledgedBy = person.name;
    next.acknowledgedAt = now;
  } else {
    next.status = 'resolved';
    next.resolvedAt = now;
  }

  state.alerts[index] = next;
  sortState();
  publish();
  sendJson(req, res, 200, { alert: next });
}

async function handleCreateBroadcast(req, res, person) {
  if (person.role !== 'admin') throw new HttpError(403, 'Only administrators can send announcements');
  if (!allow(`broadcast:${person.idNumber}`, 10, 60_000)) throw new HttpError(429, 'Too many announcements.');
  const body = await readBody(req);

  const title = text(body.title, { field: 'title', max: 100, min: 1, required: true });
  const message = text(body.message, { field: 'message', max: 1000, min: 1, required: true });
  const severity = oneOf(body.severity ?? 'info', ['info', 'warning', 'emergency'], 'severity');
  let scope = oneOf(body.scope ?? 'campus', ['campus', 'program'], 'scope');
  let programCode;

  if (isCampusAdmin(person)) {
    if (scope === 'program') {
      programCode = oneOf(body.programCode, Object.keys(PROGRAMS), 'programCode');
    }
  } else {
    scope = 'program'; // program admins can only reach their own program
    programCode = person.adminProgram;
  }

  // Accept the app's own id (so "end announcement" works before the next refresh) when it is safe.
  const requestedId =
    typeof body.id === 'string' && ID_PATTERN.test(body.id) && !state.broadcasts.some((item) => item.id === body.id)
      ? body.id
      : null;

  const broadcast = {
    id: requestedId ?? `broadcast-${crypto.randomUUID()}`,
    title,
    message,
    severity,
    scope,
    programCode,
    programName: programCode ? PROGRAMS[programCode] : undefined,
    createdAt: new Date().toISOString(),
    createdBy: person.name,
    active: true,
    endsAt: new Date(Date.now() + BROADCAST_DURATION_MS).toISOString(),
  };
  state.broadcasts.unshift(broadcast);
  sortState();
  publish();
  console.log(`[luwas] ${severity.toUpperCase()} broadcast "${title}" sent by ${person.name} (${scope}${programCode ? ` ${programCode}` : ''})`);
  void sendPush(
    broadcastPushRecipients(broadcast),
    title,
    message,
    { type: 'broadcast', broadcastId: broadcast.id, severity: broadcast.severity },
    { emergency: severity === 'emergency' },
  );
  sendJson(req, res, 201, { broadcast });
}

async function handlePatchBroadcast(req, res, person, id) {
  const body = await readBody(req);
  const index = state.broadcasts.findIndex((item) => item.id === id);
  if (index < 0 || !canSeeBroadcast(person, state.broadcasts[index])) {
    throw new HttpError(404, 'Broadcast not found');
  }
  const current = state.broadcasts[index];
  if (!canManageBroadcast(person, current)) throw new HttpError(403, 'You cannot change this announcement');
  if (body.active !== false) throw new HttpError(400, 'Only { "active": false } is supported');
  if (!current.active) {
    sendJson(req, res, 200, { broadcast: current });
    return;
  }
  const next = { ...current, active: false, endedAt: new Date().toISOString() };
  state.broadcasts[index] = next;
  sortState();
  publish();
  sendJson(req, res, 200, { broadcast: next });
}

function handleStream(req, res, person) {
  if (sseClients.size >= MAX_SSE_CLIENTS) throw new HttpError(503, 'Too many live connections');
  res.writeHead(200, {
    ...BASE_HEADERS,
    ...corsHeaders(req),
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
  });
  res.write(`event: state\ndata: ${JSON.stringify(stateFor(person))}\n\n`);
  sseClients.set(res, person);
  const keepAlive = setInterval(() => {
    try {
      res.write(': keep-alive\n\n');
    } catch {
      clearInterval(keepAlive);
      sseClients.delete(res);
    }
  }, 25_000);
  req.on('close', () => {
    clearInterval(keepAlive);
    sseClients.delete(res);
  });
}

// ---------------------------------------------------------------------------
// Admin web static serving (dependency-free)
// ---------------------------------------------------------------------------

const ADMIN_MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function adminContentType(filePath) {
  return ADMIN_MIME_TYPES[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream';
}

function adminCsp() {
  // Strict CSP: only this origin, MapTiler tiles, and inline styles (Leaflet uses them).
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: " + MAPTILER_TILE_HOST,
    "connect-src 'self' " + MAPTILER_TILE_HOST,
    "font-src 'self' data:",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "form-action 'self'",
  ].join('; ');
}

function safeAdminPath(pathname) {
  const prefix = pathname === '/admin' ? '/' : pathname.slice('/admin'.length);
  const decoded = decodeURIComponent(prefix);
  if (decoded.includes('\0')) return null;
  const normalized = path.normalize(decoded).replace(/^(\.\.(\/|\\|$))+/, '');
  const relative = normalized.replace(/^[/\\]+/, '');
  const resolved = path.resolve(ADMIN_DIST, relative);
  if (resolved !== ADMIN_DIST && !resolved.startsWith(ADMIN_DIST + path.sep)) return null;
  return resolved;
}

function serveAdminFile(req, res, filePath, { fallback = false } = {}) {
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return false;
  }
  if (stat.isDirectory()) {
    return serveAdminFile(req, res, path.join(filePath, 'index.html'), { fallback });
  }
  if (!stat.isFile()) return false;

  const isIndex = path.resolve(filePath) === path.resolve(ADMIN_INDEX);
  const cacheControl = isIndex
    ? 'no-store'
    : 'public, max-age=31536000, immutable';
  const headers = {
    ...BASE_HEADERS,
    ...corsHeaders(req),
    'Content-Type': adminContentType(filePath),
    'Content-Security-Policy': adminCsp(),
    'Cache-Control': cacheControl,
  };
  const body = fs.readFileSync(filePath);
  res.writeHead(200, headers);
  if (req.method === 'HEAD') {
    res.end();
    return true;
  }
  res.end(body);
  return true;
}

function handleAdminRequest(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendJson(req, res, 405, { error: 'Method not allowed' });
    return true;
  }

  if (pathname === '/admin') {
    res.writeHead(302, {
      ...BASE_HEADERS,
      ...corsHeaders(req),
      Location: '/admin/',
      'Cache-Control': 'no-store',
    });
    res.end();
    return true;
  }

  if (!pathname.startsWith('/admin/')) return false;

  const filePath = safeAdminPath(pathname);
  if (!filePath) {
    sendJson(req, res, 403, { error: 'Forbidden' });
    return true;
  }

  if (serveAdminFile(req, res, filePath)) return true;

  // SPA fallback for extensionless client routes. Missing asset files should 404.
  const lastSegment = pathname.split('/').pop() ?? '';
  const looksLikeFile = lastSegment.includes('.');
  if (!looksLikeFile) {
    if (serveAdminFile(req, res, ADMIN_INDEX, { fallback: true })) return true;
  }

  const notBuilt = !fs.existsSync(ADMIN_INDEX);
  sendJson(req, res, 404, {
    error: notBuilt ? 'Admin dashboard not built. Run npm run admin:build.' : 'Not found',
  });
  return true;
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

async function route(req, res) {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const { pathname } = url;

  if (req.method === 'OPTIONS') {
    const origin = req.headers.origin;
    if (origin && !isAllowedOrigin(origin)) {
      sendJson(req, res, 403, { error: 'Origin not allowed' });
      return;
    }
    res.writeHead(204, { ...BASE_HEADERS, ...corsHeaders(req) });
    res.end();
    return;
  }

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    if (handleAdminRequest(req, res, pathname)) return;
  }

  // Health checks stay cheap enough for a /24 discovery scan; everything else gets the coarse limit.
  if (pathname !== '/api/health' && !allow(`ip:${clientIp(req)}`, 240, 60_000)) {
    throw new HttpError(429, 'Too many requests');
  }

  if (req.method === 'GET' && pathname === '/api/health') {
    sendJson(req, res, 200, {
      ok: true,
      service: 'luwas-sync',
      build: SERVER_BUILD_HASH,
      time: new Date().toISOString(),
    });
    return;
  }
  if (req.method === 'POST' && pathname === '/api/auth/request') return handleAuthRequest(req, res);
  if (req.method === 'POST' && pathname === '/api/auth/verify') return handleAuthVerify(req, res);

  // Everything below requires a signed-in person.
  const person = requireUser(req);

  if (req.method === 'GET' && pathname === '/api/me') {
    sendJson(req, res, 200, { user: publicUser(person) });
    return;
  }
  if (req.method === 'GET' && pathname === '/api/state') {
    sendJson(req, res, 200, stateFor(person));
    return;
  }
  if (req.method === 'POST' && pathname === '/api/push-token') {
    return handleRegisterPushToken(req, res, person);
  }
  if (req.method === 'DELETE' && pathname === '/api/push-token') {
    return handleUnregisterPushToken(req, res, person);
  }
  if (req.method === 'POST' && pathname === '/api/push-test') return handlePushTest(req, res, person);
  if (req.method === 'POST' && pathname === '/api/push-test-emergency') return handlePushTestEmergency(req, res, person);
  if (req.method === 'GET' && pathname === '/api/stream') return handleStream(req, res, person);
  if (req.method === 'POST' && pathname === '/api/alerts') return handleCreateAlert(req, res, person);

  const alertMatch = pathname.match(/^\/api\/alerts\/([^/]+)$/);
  if (alertMatch && req.method === 'PATCH') {
    const id = decodeURIComponent(alertMatch[1]);
    let status = 500;
    try {
      const body = await readBody(req);
      console.log(`[luwas] PATCH ${pathname} body=${JSON.stringify(body)}`);
      await handlePatchAlert(req, res, person, id, body);
      status = res.statusCode;
    } catch (error) {
      status = error instanceof HttpError ? error.status : 500;
      throw error;
    } finally {
      console.log(`[luwas] PATCH ${pathname} status=${status}`);
    }
    return;
  }

  if (req.method === 'POST' && pathname === '/api/broadcasts') return handleCreateBroadcast(req, res, person);

  const broadcastMatch = pathname.match(/^\/api\/broadcasts\/([^/]+)$/);
  if (broadcastMatch && req.method === 'PATCH') {
    return handlePatchBroadcast(req, res, person, decodeURIComponent(broadcastMatch[1]));
  }

  if (req.method === 'POST' && pathname === '/api/reset') {
    if (!isCampusAdmin(person)) throw new HttpError(403, 'Only the campus director can reset demo data');
    state = { ...seedState(), pushTokens: {} };
    sortState();
    publish();
    console.log(`[luwas] Demo data reset by ${person.name}`);
    sendJson(req, res, 200, stateFor(person));
    return;
  }

  throw new HttpError(404, 'Not found');
}

const handler = async (req, res) => {
  try {
    await route(req, res);
  } catch (error) {
    if (res.headersSent) {
      res.end();
      return;
    }
    if (error instanceof HttpError) {
      sendJson(req, res, error.status, { error: error.message });
      return;
    }
    console.error('[luwas] Request failed:', error);
    sendJson(req, res, 500, { error: 'Something went wrong' });
  }
};

const tlsKey = process.env.LUWAS_TLS_KEY;
const tlsCert = process.env.LUWAS_TLS_CERT;
const useTls = Boolean(tlsKey && tlsCert);
const server = useTls
  ? https.createServer({ key: fs.readFileSync(tlsKey), cert: fs.readFileSync(tlsCert) }, handler)
  : http.createServer(handler);

server.requestTimeout = 15_000;
server.headersTimeout = 10_000;

server.listen(PORT, HOST, () => {
  const scheme = useTls ? 'https' : 'http';
  const addresses = Object.values(os.networkInterfaces())
    .flat()
    .filter((entry) => entry && entry.family === 'IPv4' && !entry.internal)
    .map((entry) => entry.address);

  console.log('');
  console.log('  LUWAS sync server');
  console.log(`  Build:   ${SERVER_BUILD_HASH}`);
  console.log(`  Local:   ${scheme}://localhost:${PORT}`);
  for (const address of addresses) {
    console.log(`  Network: ${scheme}://${address}:${PORT}   <- use this on a physical phone`);
  }
  console.log('');
  console.log(`  Accounts:       ${DIRECTORY.length} in the directory (login needs a one-time code)`);
  console.log(
    DEMO_OTP
      ? `  Login code:     ${DEMO_OTP} for every account (LUWAS_DEMO_OTP is set: demos only)`
      : '  Login code:     printed in this console when someone signs in',
  );
  console.log(`  Transport:      ${useTls ? 'HTTPS' : 'HTTP (plain text: use only on a trusted network, or set LUWAS_TLS_KEY / LUWAS_TLS_CERT)'}`);
  console.log(`  Data:           ${DATA_FILE}`);
  console.log('');
});

process.on('SIGINT', () => {
  console.log('\n[luwas] Saving and shutting down…');
  persist();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1_500).unref();
});
