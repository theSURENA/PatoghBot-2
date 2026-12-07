const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Moderator login: sessions carry a role, a moderator session binds to one channel,
// and a moderator's cockpit message goes out with their own token, under their own name.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-mod-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const calls = [];
const json = (obj) => ({ ok: true, status: 200, json: async () => obj });
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  let body = null;
  try { body = opts.body ? JSON.parse(opts.body) : null; } catch { body = String(opts.body || ''); }
  calls.push({ url: u, body });
  if (u.includes('oauth/token')) return json({ access_token: 'mod-token-new', refresh_token: 'mod-refresh-new', expires_in: 3600 });
  if (u.includes('/public/v1/chat')) return json({ data: { message_id: 'm-mod-1' } });
  return json({});
};

const db = require('./db');
const session = require('./session');
const kick = require('./kick');
const bot = require('./bot');

const C = 8001;
const MOD = 555;
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(C, 'modchan', 'modchan', 'token-owner', now + 3600e3, now);
db.prepare('INSERT INTO moderators (channel_id, kick_user_id, username, access_token, refresh_token, token_expires_at, added_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
  .run(C, MOD, 'moduser', 'mod-token-old', 'mod-refresh-old', now - 1000, now);

test('نشست مادریتور نقش و شناسه‌ی مادریتور را نگه می‌دارد', () => {
  const token = session.createSession(C, 'moderator', MOD);
  const s = session.sessionOf({ headers: { cookie: `pb_session=${token}` } });
  assert.equal(s.channel_id, C);
  assert.equal(s.role, 'moderator');
  assert.equal(s.kick_user_id, MOD);
  const owner = session.createSession(C);
  assert.equal(session.sessionOf({ headers: { cookie: `pb_session=${owner}` } }).role, 'owner');
});

test('توکن منقضی‌شده‌ی مادریتور تازه می‌شود و ذخیره می‌گردد', async () => {
  const t = await kick.moderatorToken(C, MOD);
  assert.equal(t, 'mod-token-new');
  const row = db.prepare('SELECT access_token, refresh_token FROM moderators WHERE channel_id = ? AND kick_user_id = ?').get(C, MOD);
  assert.equal(row.access_token, 'mod-token-new');
  assert.equal(row.refresh_token, 'mod-refresh-new');
});

test('پیام مادریتور از کاکپیت با توکن خودش و نام خودش فرستاده می‌شود', async () => {
  calls.length = 0;
  const id = await bot.say(C, 'سلام از ماد', { as: 'moderator', moderatorId: MOD });
  assert.equal(id, 'm-mod-1');
  const chatCall = calls.find((c) => c.url.includes('/public/v1/chat'));
  assert.ok(chatCall, 'chat API called');
  const row = db.prepare('SELECT sender_id, username, badges FROM chat_messages WHERE id = ?').get('m-mod-1');
  assert.equal(row.sender_id, MOD);
  assert.equal(row.username, 'moduser');
  assert.equal(JSON.parse(row.badges)[0].type, 'moderator');
});
