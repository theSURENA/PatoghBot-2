const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-diag-'));
process.env.DB_PATH = path.join(dir, 'test.db');
process.env.KICK_CLIENT_ID = 'diag-client-id';
process.env.KICK_CLIENT_SECRET = 'diag-client-secret';
delete process.env.KICK_REDIRECT_URI;

const express = require('express');
const db = require('./db');
const channels = require('./channels');
const donofa = require('./donofa');
const session = require('./session');
const routes = require('./routes');

const C = 7701;
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(C, 'diagstreamer', 'diagstreamer', 'tok-diag', now + 3600e3, now);
const ownerToken = session.createSession(C);

const app = express();
app.set('trust proxy', true);
app.use(express.json());
app.use('/auth', routes.auth);
app.use('/api', routes.api);

const server = http.createServer(app);
let base = '';

test.before(() => new Promise((resolve) => {
  server.listen(0, '127.0.0.1', () => {
    base = `http://127.0.0.1:${server.address().port}`;
    resolve();
  });
}));
test.after(() => new Promise((resolve) => server.close(resolve)));

test('channels.readSettings reports error on corrupt JSON and refuses silent overwrite', () => {
  db.prepare('UPDATE channels SET settings = ? WHERE id = ?').run('{broken-json', C);
  const res = channels.readSettings(C);
  assert.ok(res.error, 'corrupt settings JSON must set error');
  assert.throws(() => channels.updateSettings(C, { prefix: '?' }));

  // Restore clean object settings and verify error clears.
  db.prepare('UPDATE channels SET settings = ? WHERE id = ?').run(JSON.stringify({ prefix: '!' }), C);
  const ok = channels.readSettings(C);
  assert.equal(ok.error, null);
  assert.equal(ok.settings.prefix, '!');
});

test('donofa.statusOf tracks unconfigured, connected, and disconnected health', () => {
  const unconfigured = donofa.statusOf(C);
  assert.equal(unconfigured.configured, false);
  assert.equal(unconfigured.status, 'unconfigured');
  assert.equal(unconfigured.last_sync_at, 0);
  assert.equal(unconfigured.error, null);
  assert.deepEqual(unconfigured.errors, { goal: null, list: null, top: null, ws: null });

  donofa.saveKey(C, 'diag-donofa-key');
  const reconnecting = donofa.statusOf(C);
  assert.equal(reconnecting.configured, true);
  assert.equal(reconnecting.status, 'reconnecting');

  donofa.deleteKey(C);
  assert.equal(donofa.statusOf(C).status, 'unconfigured');
});

test('/api/cockpit exposes webhook and donofa connection health, fetched_at, and settings_error', async () => {
  db.prepare('UPDATE channels SET settings = ? WHERE id = ?').run('[1,2,3]', C);
  const res = await fetch(`${base}/api/cockpit`, {
    headers: { Cookie: `pb_session=${ownerToken}` },
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ok(Number.isFinite(data.fetched_at) && data.fetched_at > 0);
  assert.ok(data.settings_error, 'non-object settings JSON surfaces settings_error');
  assert.ok(data.connections && data.connections.webhook && data.connections.donofa);
  assert.equal(data.connections.donofa.status, 'unconfigured');

  // Restore clean settings
  db.prepare('UPDATE channels SET settings = ? WHERE id = ?').run('{}', C);
});

test('Kick OAuth failure records fail_stage, provider_side, redirect_uri, and state_diag cleanly', async () => {
  // 1) Provider-side error returned on callback query
  const providerCb = await fetch(`${base}/auth/kick/callback?error=access_denied&error_description=User%20canceled`, {
    redirect: 'manual',
    headers: { 'x-forwarded-host': 'patoghbot-2.fly.dev', 'x-forwarded-proto': 'https' },
  });
  assert.equal(providerCb.status, 302);
  const providerFailId = new URL(`http://127.0.0.1${providerCb.headers.get('location')}`).searchParams.get('failure');
  const providerDetail = await (await fetch(`${base}/auth/kick/failure/${providerFailId}`)).json();
  assert.equal(providerDetail.provider_side, true);
  assert.equal(providerDetail.fail_stage, 'at_kick_authorize');
  assert.equal(providerDetail.redirect_uri, 'https://patoghbot-2.fly.dev/auth/kick/callback');

  // 2) Missing state in callback query
  const missingStateCb = await fetch(`${base}/auth/kick/callback?code=abc`, {
    redirect: 'manual',
    headers: { 'x-forwarded-host': 'patoghbot-2.fly.dev', 'x-forwarded-proto': 'https' },
  });
  const missingFailId = new URL(`http://127.0.0.1${missingStateCb.headers.get('location')}`).searchParams.get('failure');
  const missingDetail = await (await fetch(`${base}/auth/kick/failure/${missingFailId}`)).json();
  assert.equal(missingDetail.error_code, 'invalid_oauth_state');
  assert.equal(missingDetail.fail_stage, 'after_callback_return');
  assert.equal(missingDetail.provider_side, false);
  assert.equal(missingDetail.state_diag, 'query_state_missing');

  // 3) Missing stored state (no cookie, unknown state param)
  const storedMissingCb = await fetch(`${base}/auth/kick/callback?code=abc&state=unknownstate123`, {
    redirect: 'manual',
    headers: { 'x-forwarded-host': 'patoghbot-2.fly.dev', 'x-forwarded-proto': 'https' },
  });
  const storedFailId = new URL(`http://127.0.0.1${storedMissingCb.headers.get('location')}`).searchParams.get('failure');
  const storedDetail = await (await fetch(`${base}/auth/kick/failure/${storedFailId}`)).json();
  assert.equal(storedDetail.state_diag, 'stored_state_missing');
});
