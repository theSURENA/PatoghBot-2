const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-moderation-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const calls = [];
let responseStatus = 200;
globalThis.fetch = async (url, opts = {}) => {
  calls.push({
    url: String(url),
    method: opts.method,
    auth: opts.headers?.Authorization,
    body: opts.body ? JSON.parse(opts.body) : null,
  });
  return {
    ok: responseStatus < 400,
    status: responseStatus,
    json: async () => responseStatus < 400 ? { data: {} } : { message: 'Forbidden' },
  };
};

const db = require('./db');
const moderation = require('./moderation');
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(1001, 'parham', 'parham', 'token-parham', now + 3600e3, now);
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(1002, 'shimizu', 'shimizu', 'token-shimizu', now + 3600e3, now);

test('timeouts and permanent bans use the exact Kick request schema and the channel owner token', async () => {
  calls.length = 0;
  await moderation.ban(1001, 2001, { duration: 15, reason: 'Repeated spam' });
  await moderation.ban(1002, 2002);

  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'https://api.kick.com/public/v1/moderation/bans');
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[0].auth, 'Bearer token-parham');
  assert.deepEqual(calls[0].body, {
    broadcaster_user_id: 1001,
    user_id: 2001,
    duration: 15,
    reason: 'Repeated spam',
  });
  assert.equal(calls[1].auth, 'Bearer token-shimizu');
  assert.deepEqual(calls[1].body, { broadcaster_user_id: 1002, user_id: 2002 });
});

test('unban uses DELETE with only the required user IDs', async () => {
  calls.length = 0;
  await moderation.unban(1002, 2002);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'DELETE');
  assert.equal(calls[0].auth, 'Bearer token-shimizu');
  assert.deepEqual(calls[0].body, { broadcaster_user_id: 1002, user_id: 2002 });
});

test('invalid IDs, self-targets, timeout bounds and overlong reasons fail before calling Kick', async () => {
  calls.length = 0;
  await assert.rejects(moderation.ban(1001, 0), (e) => e.httpStatus === 400);
  await assert.rejects(moderation.ban(1001, 1001), (e) => e.httpStatus === 400);
  await assert.rejects(moderation.ban(1001, 2001, { duration: 0 }), (e) => e.httpStatus === 400);
  await assert.rejects(moderation.ban(1001, 2001, { duration: 10081 }), (e) => e.httpStatus === 400);
  await assert.rejects(moderation.ban(1001, 2001, { reason: 'x'.repeat(101) }), (e) => e.httpStatus === 400);
  assert.equal(calls.length, 0);
});

test('Kick scope denial asks the streamer to enable moderation:ban and reauthorize', async () => {
  calls.length = 0;
  responseStatus = 403;
  await assert.rejects(moderation.ban(1001, 2001), (e) => e.httpStatus === 403 && e.message.includes('moderation:ban'));
  assert.equal(calls.length, 1);
  responseStatus = 200;
});
