import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { createWorker, clientIP, clientCountry } from '../server/worker.js';
import { countryLabel } from '../server/countries.js';
import { createPlayTracker } from '../src/analytics.js';

const ORIGIN = 'https://game.example';
const PLAYER = '12345678-1234-4234-8234-123456789abc';
const SESSION = '23456789-1234-4234-8234-123456789abc';
const SECRET = 'a'.repeat(64);
const DAY = 86_400_000;
function fixture() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('../server/migrations/0000_analytics.sql', import.meta.url), 'utf8'));
  sqlite.exec(readFileSync(new URL('../server/migrations/0001_country.sql', import.meta.url), 'utf8'));
  const DB = { prepare(sql) {
    const statement = sqlite.prepare(sql);
    const prepared = { bind(...values) { this.values = values; return this; }, values: [],
      async first() { return statement.get(...this.values) || null; },
      async run() { return statement.run(...this.values); },
      async all() { return { results: statement.all(...this.values) }; } };
    return prepared;
  }, async batch(statements) { return Promise.all(statements.map(s => s.all())); } };
  let now = Date.UTC(2026, 10, 27);
  const worker = createWorker({ '/index.html': { body: 'GAME', type: 'text/html' },
    '/stats.html': { body: 'PRIVATE DASHBOARD', type: 'text/html' }, '/stats-login.html': { body: 'SIGN IN', type: 'text/html' } }, () => now);
  const env = { DB, STATS_OWNER_EMAIL: 'owner@example.test', ANALYTICS_ENABLED: 'true', ANALYTICS_IP_MODE: 'full' };
  const ownerHeaders = { 'oai-authenticated-user-id': 'owner-site-id', 'oai-authenticated-user-email': 'owner@example.test' };
  const request = (path, options) => worker.fetch(new Request(ORIGIN + path, options), env);
  const event = (data, headers = {}) => request('/api/analytics/event', { method: 'POST', headers: { origin: ORIGIN, 'cf-connecting-ip': '203.0.113.5', ...headers }, body: JSON.stringify(data) });
  const begin = (extra = {}) => event({ op: 'start', sessionId: SESSION, token: SECRET, playerId: PLAYER, version: 2, ...extra });
  const beat = (activeMs, extra = {}) => event({ op: 'heartbeat', sessionId: SESSION, token: SECRET, activeMs, ended: false, ...extra });
  return { sqlite, env, request, event, begin, beat, ownerHeaders, advance: ms => { now += ms; } };
}

test('anonymous gameplay stays public; both stats entry points enforce owner identity', async () => {
  const f = fixture();
  assert.equal(await (await f.request('/')).text(), 'GAME');
  assert.equal(await (await f.request('/stats')).text(), 'SIGN IN');
  assert.equal((await f.request('/api/stats')).status, 401);
  assert.equal((await f.request('/stats.html')).status, 404);
  assert.equal((await f.request('/api/stats', { headers: { 'oai-authenticated-user-email': 'owner@example.test' } })).status, 401);
  assert.equal((await f.request('/api/stats', { headers: { 'oai-authenticated-user-id': 'stranger', 'oai-authenticated-user-email': 'stranger@example.test' } })).status, 403);
  const allowed = await f.request('/api/stats', { headers: f.ownerHeaders });
  assert.equal(allowed.status, 200);
  assert.match(allowed.headers.get('cache-control'), /no-store/);
  assert.equal((await f.request('/api/stats', { headers: { ...f.ownerHeaders, 'oai-authenticated-user-id': 'other-id' } })).status, 403);
  assert.equal(await (await f.request('/stats', { headers: f.ownerHeaders })).text(), 'PRIVATE DASHBOARD');
  f.sqlite.close();
});

test('automatic collection validates its protocol and origin; IP comes from the trusted edge header', async () => {
  const f = fixture();
  const config = await (await f.request('/api/analytics/config')).json();
  assert.equal(config.collection, 'automatic');
  assert.equal(config.protocol, 2);
  assert.equal((await f.begin({ version: 99 })).status, 400);
  const payload = { op: 'start', sessionId: SESSION, token: SECRET, playerId: PLAYER, version: 2, ip: '1.1.1.1' };
  assert.equal((await f.event(payload, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await f.event(payload, { 'x-forwarded-for': '8.8.8.8' })).status, 200);
  assert.equal(f.sqlite.prepare('SELECT ip FROM analytics_sessions').get().ip, '203.0.113.5');
  assert.equal(f.sqlite.prepare('SELECT token_hash FROM analytics_sessions').get().token_hash.length, 64);
  assert.notEqual(f.sqlite.prepare('SELECT token_hash FROM analytics_sessions').get().token_hash, SECRET);
  assert.equal((await f.begin({ version: undefined, consent: 'firstle-analytics-1' })).status, 200, 'already-open old clients remain compatible');
  f.sqlite.close();
});

test('retries and out-of-order events never double-count; times cannot exceed wall time', async () => {
  const f = fixture();
  await f.begin(); await f.begin();
  f.advance(20_000);
  assert.equal((await f.beat(15_000)).status, 200);
  await f.beat(15_000); await f.beat(8_000);
  assert.equal(f.sqlite.prepare('SELECT active_ms FROM analytics_sessions').get().active_ms, 15_000);
  await f.beat(1_000_000);
  assert.equal(f.sqlite.prepare('SELECT active_ms FROM analytics_sessions').get().active_ms, 20_000);
  assert.equal((await f.beat(100, { token: 'b'.repeat(64) })).status, 403);
  assert.equal((await f.beat(-1)).status, 400);
  const stats = await (await f.request('/api/stats', { headers: f.ownerHeaders })).json();
  assert.deepEqual(stats.summary, { games: 1, players: 1, active_ms: 20_000 });
  assert.equal(stats.rows[0].ip, '203.0.113.5');
  assert.equal('token_hash' in stats.rows[0], false);
  f.sqlite.close();
});

test('retention removes old records and database filters honor the requested period', async () => {
  const f = fixture();
  await f.begin(); f.advance(2 * DAY);
  let stats = await (await f.request('/api/stats?days=1', { headers: f.ownerHeaders })).json();
  assert.equal(stats.summary.games, 0);
  stats = await (await f.request('/api/stats?days=7', { headers: f.ownerHeaders })).json();
  assert.equal(stats.summary.games, 1);
  assert.equal((await f.beat(1000)).status, 403);
  f.advance(29 * DAY);
  await f.request('/api/stats', { headers: f.ownerHeaders });
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM analytics_sessions').get().n, 0);
  f.sqlite.close();
});

test('a session can be discarded only with its original capability, without touching other records', async () => {
  const f = fixture();
  await f.begin();
  await f.begin({ sessionId: '34567890-1234-4234-8234-123456789abc' });
  assert.equal((await f.event({ op: 'discard', sessionId: SESSION, token: 'b'.repeat(64) })).status, 403);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM analytics_sessions').get().n, 2);
  assert.equal((await f.event({ op: 'discard', sessionId: SESSION, token: SECRET })).status, 200);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM analytics_sessions').get().n, 1);
  assert.equal((await f.event({ op: 'discard', sessionId: SESSION, token: SECRET })).status, 200);
  f.sqlite.close();
});

test('unavailable bindings fail closed for stats, while the game still works', async () => {
  const f = fixture();
  f.env.DB = null;
  assert.equal((await f.request('/api/stats')).status, 503);
  assert.equal((await f.begin()).status, 503);
  assert.equal(await (await f.request('/')).text(), 'GAME');
  f.sqlite.close();
});

test('address handling supports privacy modes and rejects proxy placeholder / invalid IP', () => {
  const req = ip => new Request(ORIGIN, { headers: { 'cf-connecting-ip': ip } });
  assert.equal(clientIP(req('203.0.113.9'), 'none'), null);
  assert.equal(clientIP(req('203.0.113.9'), 'network'), '203.0.113.0/24');
  assert.equal(clientIP(req('2001:db8:1234:5678::1'), 'network'), '2001:db8:1234::/48');
  assert.equal(clientIP(req('2a06:98c0:3600::103')), null);
  assert.equal(clientIP(req('999.0.0.1')), null);
  assert.equal(clientIP(req('bad-header')), null);
});

test('country uses edge metadata, distinguishes unknown and Tor, and renders Russian names', () => {
  const request = new Request(ORIGIN, { headers: { 'cf-ipcountry': 'DE', 'accept-language': 'fr' } });
  Object.defineProperty(request, 'cf', { value: { country: 'UZ', colo: 'FRA' } });
  assert.equal(clientCountry(request), 'UZ', 'metadata takes precedence over header and edge location');
  assert.equal(countryLabel(clientCountry(request)), 'Узбекистан');
  assert.equal(countryLabel('RU'), 'Россия');
  for (const value of ['XX', 'ZZ', 'EU', 'United States', '<script>', '']) {
    assert.equal(clientCountry(new Request(ORIGIN, { headers: { 'cf-ipcountry': value } })), null);
  }
  assert.equal(clientCountry(new Request(ORIGIN)), null);
  assert.equal(clientCountry(new Request(ORIGIN, { headers: { 'cf-ipcountry': ' us ' } })), 'US');
  assert.equal(clientCountry(new Request(ORIGIN, { headers: { 'cf-ipcountry': 'T1' } })), 'T1');
  assert.equal(countryLabel('T1'), 'Tor — страна скрыта');
  assert.equal(countryLabel(null), 'Не определена');
  assert.equal(countryLabel('XX'), 'Не определена');
});

test('country migration preserves recorded time and leaves old locations unknown', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../server/migrations/0000_analytics.sql', import.meta.url), 'utf8'));
  db.prepare('INSERT INTO analytics_sessions (id, token_hash, player_id, ip, started_at, last_seen, active_ms) VALUES (?, ?, ?, ?, ?, ?, ?)').run(SESSION, SECRET, PLAYER, '203.0.113.5', 1000, 2000, 1000);
  db.exec(readFileSync(new URL('../server/migrations/0001_country.sql', import.meta.url), 'utf8'));
  const row = db.prepare('SELECT * FROM analytics_sessions').get();
  assert.equal(row.id, SESSION);
  assert.equal(row.active_ms, 1000);
  assert.equal(row.country, null);
  const journal = JSON.parse(readFileSync(new URL('../server/migrations/meta/_journal.json', import.meta.url), 'utf8'));
  assert.deepEqual(journal.entries[0], { idx: 0, version: '6', when: 1795795200000, tag: '0000_analytics', breakpoints: true });
  assert.equal(journal.entries[1].tag, '0001_country');
  db.close();
});

test('report enriches an old IP with its latest known country without duplicating sessions', async () => {
  const f = fixture();
  await f.begin();
  f.advance(1000);
  const base = { op: 'start', sessionId: '34567890-1234-4234-8234-123456789abc', token: SECRET,
    playerId: '45678901-1234-4234-8234-123456789abc', version: 2, country: 'DE' };
  await f.event(base, { 'cf-ipcountry': 'UZ' });
  let stats = await (await f.request('/api/stats', { headers: f.ownerHeaders })).json();
  assert.equal(stats.summary.games, 2);
  assert.equal(stats.totalRows, 2);
  assert.ok(stats.rows.every(row => row.country === 'UZ'));
  assert.equal(f.sqlite.prepare('SELECT country FROM analytics_sessions WHERE id = ?').get(SESSION).country, null, 'report enrichment does not rewrite history');
  assert.equal(f.sqlite.prepare('SELECT country FROM analytics_sessions WHERE id = ?').get(base.sessionId).country, 'UZ', 'body country is ignored');
  f.advance(1000);
  await f.event({ ...base, sessionId: '56789012-1234-4234-8234-123456789abc' }, { 'cf-ipcountry': 'US' });
  stats = await (await f.request('/api/stats', { headers: f.ownerHeaders })).json();
  assert.equal(stats.summary.games, 3);
  assert.equal(stats.totalRows, 2);
  assert.ok(stats.rows.every(row => row.country === 'US'));
  await f.event({ ...base, sessionId: '67890123-1234-4234-8234-123456789abc' }, { 'cf-connecting-ip': '198.51.100.8', 'cf-ipcountry': 'XX' });
  stats = await (await f.request('/api/stats', { headers: f.ownerHeaders })).json();
  assert.equal(stats.rows.find(row => row.ip === '198.51.100.8').country, null);
  assert.equal((await f.request('/api/stats')).status, 401);
  f.sqlite.close();
});

test('an existing session gains its missing country only from the same recorded IP', async () => {
  const f = fixture();
  await f.begin(); f.advance(1000);
  const beat = { op: 'heartbeat', sessionId: SESSION, token: SECRET, activeMs: 1000, ended: false };
  await f.event(beat, { 'cf-ipcountry': 'DE', 'cf-connecting-ip': '198.51.100.8' });
  assert.equal(f.sqlite.prepare('SELECT country FROM analytics_sessions').get().country, null);
  await f.event(beat, { 'cf-ipcountry': 'UZ' });
  assert.equal(f.sqlite.prepare('SELECT country FROM analytics_sessions').get().country, 'UZ');
  await f.event(beat, { 'cf-ipcountry': 'US' });
  assert.equal(f.sqlite.prepare('SELECT country FROM analytics_sessions').get().country, 'UZ', 'a recorded session keeps its observed country');
  f.sqlite.close();
});

test('browser tracker counts active play only and sends final time once per match', async () => {
  let clock = 0;
  const sent = [];
  const tracker = createPlayTracker({ playerId: PLAYER, uuid: () => SESSION, token: () => SECRET, now: () => clock,
    send: async (data, keepalive) => { sent.push({ ...data, keepalive }); } });
  tracker.start();
  await new Promise(setImmediate);
  tracker.setPlaying(true); clock += 12_000;
  tracker.setPlaying(false); clock += 300_000; // Hidden tab, pause, portrait or intermission.
  tracker.flush(true);
  await new Promise(setImmediate);
  assert.equal(sent.at(-1).activeMs, 12_000);
  tracker.setPlaying(true); clock += 8000;
  tracker.end();
  await new Promise(setImmediate);
  assert.equal(sent.at(-1).activeMs, 20_000);
  assert.equal(sent.at(-1).ended, true);
  assert.equal(sent.at(-1).keepalive, true);
  const count = sent.length;
  tracker.end(); tracker.flush();
  assert.equal(sent.length, count);
});

test('network failure is isolated and the next heartbeat retries the same session', async () => {
  let fail = true;
  let clock = 0;
  const sent = [];
  const tracker = createPlayTracker({ playerId: PLAYER, uuid: () => SESSION, token: () => SECRET, now: () => clock,
    send: async data => { if (fail) throw new Error('offline'); sent.push(data); } });
  tracker.start(); tracker.setPlaying(true);
  await new Promise(setImmediate);
  clock = 15_000; fail = false; tracker.flush();
  await new Promise(setImmediate);
  assert.equal(sent[0].op, 'start');
  assert.equal(sent[0].sessionId, SESSION);
  assert.equal(sent.at(-1).activeMs, 15_000);
});
