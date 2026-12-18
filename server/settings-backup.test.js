const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-settings-backup-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const express = require('express');
const db = require('./db');
const session = require('./session');
const donofa = require('./donofa');
const routes = require('./routes');
const { updateSettings } = require('./channels');

donofa.sync = async () => {};

const A = 4001;
const B = 4002;
const now = Date.now();
const insertChannel = db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)');
insertChannel.run(A, 'channel-a', 'channel-a', 'token-A', now + 3600e3, now);
insertChannel.run(B, 'channel-b', 'channel-b', 'token-B', now + 3600e3, now);
const sessions = { [A]: session.createSession(A), [B]: session.createSession(B) };
const insertCommand = db.prepare(`INSERT INTO commands (channel_id, name, response, aliases, created_at)
  VALUES (?, ?, ?, '[]', ?)`);
const insertTimer = db.prepare('INSERT INTO timers (channel_id, name, message, interval_sec) VALUES (?, ?, ?, ?)');
insertCommand.run(A, 'old', 'old response', now);
insertCommand.run(B, 'keep', 'keep response', now);
insertTimer.run(A, 'old timer', 'old timer message', 900);
insertTimer.run(B, 'keep timer', 'keep timer message', 900);
donofa.saveKey(A, 'private-donofa-key');
updateSettings(A, { muted: true });

const app = express();
app.use('/api/settings/import', express.json({ limit: '4mb' }));
app.use(express.json({ limit: '32kb' }));
app.use('/api', routes.api);
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  res.status(err.httpStatus || err.status || 500).json({ error: 'request_failed', message: err.message });
});
const server = http.createServer(app);

test.before(() => new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)));
test.after(() => new Promise((resolve) => server.close(resolve)));

function request(method, pathname, token, value) {
  return new Promise((resolve, reject) => {
    const body = value === undefined ? '' : JSON.stringify(value);
    const req = http.request({
      hostname: '127.0.0.1',
      port: server.address().port,
      path: pathname,
      method,
      headers: {
        ...(token ? { Cookie: `pb_session=${encodeURIComponent(token)}` } : {}),
        ...(body ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } : {}),
      },
    }, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (part) => { data += part; });
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    });
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

const backup = {
  format: 'patoghbot-settings',
  version: 1,
  settings: {
    prefix: '?', bot_name: 'Patogh', greeting: 'درود', banned_words: ['spam'],
    moderation_filters: { links: true, caps: false, repeated: true, duplicates: false, max_message_length: 250, allowed_domains: ['kick.com'] },
    features: { greeting: true, filters: false, timers: true, donofa_thanks: true, loyalty: true, raffles_polls: true, live_rates: true, song_queue: true, point_drops: true, predictions: true, viewer_queue: true },
    streamer_usernames: ['cohost'], stream_safe: true, cockpit_layout: { hidden: ['status'], chat_wide: true },
    social: { instagram: [], x: [], telegram: [], youtube: [], discord: [], twitch: [] },
  },
  commands: [{
    name: 'hello', response: 'درود {user}', aliases: ['hi'], enabled: false,
    cooldown_sec: 20, user_cooldown_sec: 5, required_role: 'subscriber', live_only: true,
  }],
  timers: [{ name: 'reminder', message: 'یادآوری', interval_sec: 1200, enabled: false }],
};

test('خروجی تنظیمات فقط داده‌های کانال جاری را دارد و هیچ کلیدی صادر نمی‌کند', async () => {
  const res = await request('GET', '/api/settings/export', sessions[A]);
  assert.equal(res.status, 200);
  const data = JSON.parse(res.body);
  assert.equal(data.format, 'patoghbot-settings');
  assert.equal(data.version, 1);
  assert.deepEqual(data.commands.map((c) => c.name), ['old']);
  assert.deepEqual(data.timers.map((t) => t.name), ['old timer']);
  assert.equal(res.body.includes('private-donofa-key'), false);
  assert.equal(Object.hasOwn(data, 'tokens'), false);
});

test('واردکردن فایل، فقط تنظیمات و دستورها و تایمرهای همان کانال را جایگزین می‌کند', async () => {
  const res = await request('PUT', '/api/settings/import', sessions[A], backup);
  assert.equal(res.status, 200);
  const result = JSON.parse(res.body);
  assert.equal(result.commands, 1);
  assert.equal(result.timers, 1);
  assert.equal(result.settings.muted, true);

  assert.deepEqual(db.prepare('SELECT name, response, enabled, required_role, live_only FROM commands WHERE channel_id = ?').all(A), [
    { name: 'hello', response: 'درود {user}', enabled: 0, required_role: 'subscriber', live_only: 1 },
  ]);
  assert.deepEqual(db.prepare('SELECT name, interval_sec, enabled FROM timers WHERE channel_id = ?').all(A), [
    { name: 'reminder', interval_sec: 1200, enabled: 0 },
  ]);
  assert.equal(db.prepare('SELECT name FROM commands WHERE channel_id = ?').get(B).name, 'keep');
  assert.equal(db.prepare('SELECT name FROM timers WHERE channel_id = ?').get(B).name, 'keep timer');
  assert.equal(db.prepare('SELECT api_key FROM donofa_keys WHERE channel_id = ?').get(A).api_key, 'private-donofa-key');

  const exported = await request('GET', '/api/settings/export', sessions[A]);
  assert.deepEqual(JSON.parse(exported.body).settings, backup.settings);
});

test('فایل نامعتبر هیچ‌یک از داده‌های کانال را تغییر نمی‌دهد', async () => {
  const invalid = { ...backup, commands: [{ ...backup.commands[0], aliases: ['same', 'same'] }] };
  const res = await request('PUT', '/api/settings/import', sessions[A], invalid);
  assert.equal(res.status, 400);
  assert.equal(db.prepare('SELECT name FROM commands WHERE channel_id = ?').get(A).name, 'hello');
  assert.equal(db.prepare('SELECT name FROM timers WHERE channel_id = ?').get(A).name, 'reminder');
});
