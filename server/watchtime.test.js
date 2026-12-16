const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-watchtime-'));
process.env.DB_PATH = path.join(dir, 'test.db');
let clock = Date.parse('2026-12-07T20:00:00Z');
Date.now = () => clock;

const db = require('./db');
const stream = require('./stream');
const presence = require('./presence');
const watchtime = require('./watchtime');

db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)').run(101, 'sample_channel', 'sample_channel', clock);
stream.setState(101, { is_live: true, started_at: clock });
presence.recordChatActivity({ channelId: 101, userId: 1, username: 'viewer-a' });
clock += 60e3;
presence.recordChatActivity({ channelId: 101, userId: 1, username: 'viewer-a' });
presence.recordChatActivity({ channelId: 101, userId: 2, username: 'viewer-b' });

function fakeRes() {
  const res = {
    statusCode: 200,
    body: null,
    headers: {},
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    setHeader(k, v) { this.headers[k] = v; },
  };
  return res;
}

test('GET /api/watch/:channel returns { channel, is_live, top } with no login', () => {
  const res = fakeRes();
  watchtime.handler({ params: { channel: 'sample_channel' }, query: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['Cache-Control'], 'no-store');
  assert.deepEqual(res.body, {
    channel: 'sample_channel',
    is_live: true,
    top: [
      { points: 0, streak: 0, username: 'viewer-a', minutes: 2 },
      { points: 0, streak: 0, username: 'viewer-b', minutes: 1 },
    ],
  });
});

test('channel slug matches case-insensitively; limit is clamped; offline is reported', () => {
  const res = fakeRes();
  watchtime.handler({ params: { channel: 'SaMpLe_ChAnNeL' }, query: { limit: '1' } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.channel, 'sample_channel');
  assert.deepEqual(res.body.top, [{ points: 0, streak: 0, username: 'viewer-a', minutes: 2 }]);

  stream.setState(101, { is_live: false });
  const offline = fakeRes();
  watchtime.handler({ params: { channel: 'sample_channel' }, query: {} }, offline);
  assert.equal(offline.body.is_live, false);
  assert.equal(offline.body.top.length, 2);
});

test('unknown channel is a 404, not an empty leaderboard', () => {
  const res = fakeRes();
  watchtime.handler({ params: { channel: 'no-such-channel' }, query: {} }, res);
  assert.equal(res.statusCode, 404);
  assert.equal(res.body.error, 'not_found');

  const empty = fakeRes();
  watchtime.handler({ params: { channel: '' }, query: {} }, empty);
  assert.equal(empty.statusCode, 404);
});

test('rank by the stronger presence signal before limiting and exclude bots', () => {
  db.prepare('INSERT INTO users(channel_id,kick_user_id,username,watch_minutes,streak_days,points,first_seen,last_seen) VALUES(101,2,?,8,4,42,1,2)').run('viewer-b');
  db.prepare('INSERT INTO watch_presence(channel_id,kick_user_id,username,minute) VALUES(101,3,?,?)').run('patoghbot',1);
  const res = fakeRes();
  watchtime.handler({ params:{channel:'sample_channel'},query:{limit:1} },res);
  assert.deepEqual(res.body.top,[{username:'viewer-b',minutes:8,points:42,streak:4}]);
  assert.equal(presence.publicBoard(101,10).length,2);
});
