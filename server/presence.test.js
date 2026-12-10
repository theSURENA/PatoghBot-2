const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-presence-'));
process.env.DB_PATH = path.join(dir, 'test.db');
let clock = Date.parse('2026-12-07T20:00:00Z');
Date.now = () => clock;

const db = require('./db');
const stream = require('./stream');
const presence = require('./presence');

db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)').run(101, 'sample_channel', 'sample_channel', clock);
db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)').run(202, 'other', 'other', clock);
stream.setState(101, { is_live: true, started_at: clock });

test('minute-bucket dedupe: many messages in one minute count as exactly one minute', () => {
  assert.equal(presence.recordChatActivity({ channelId: 101, userId: 1, username: 'viewer-a' }), true);
  assert.equal(presence.recordChatActivity({ channelId: 101, userId: 1, username: 'viewer-a' }), false);
  assert.equal(presence.recordChatActivity({ channelId: 101, userId: 1, username: 'viewer-a' }), false);
  assert.equal(presence.getWatchTime(101, 1), 1);

  // Same minute, 30s later: still one minute.
  clock += 30e3;
  assert.equal(presence.recordChatActivity({ channelId: 101, userId: 1, username: 'viewer-a' }), false);
  assert.equal(presence.getWatchTime(101, 1), 1);

  // Next minute bucket: second minute.
  clock += 30e3;
  assert.equal(presence.recordChatActivity({ channelId: 101, userId: 1, username: 'viewer-a' }), true);
  assert.equal(presence.getWatchTime(101, 1), 2);

  // Back-to-back messages in that minute add nothing.
  assert.equal(presence.recordChatActivity({ channelId: 101, userId: 1, username: 'viewer-a' }), false);
  assert.equal(presence.getWatchTime(101, 1), 2);
});

test('offline stream counts nothing; minutes accumulate across streams', () => {
  stream.setState(101, { is_live: false });
  clock += 5 * 60e3;
  assert.equal(presence.recordChatActivity({ channelId: 101, userId: 1, username: 'viewer-a' }), false);
  assert.equal(presence.getWatchTime(101, 1), 2);

  // Stream goes live again: counting resumes and adds to the same total.
  stream.setState(101, { is_live: true, started_at: clock });
  assert.equal(presence.recordChatActivity({ channelId: 101, userId: 1, username: 'viewer-a' }), true);
  assert.equal(presence.getWatchTime(101, 1), 3);
});

test('top watchers are ordered by minutes desc, limited, and channel-isolated', () => {
  // viewer-a already has 3 minutes on channel 101.
  clock += 60e3;
  presence.recordChatActivity({ channelId: 101, userId: 2, username: 'viewer-b' });
  clock += 60e3;
  presence.recordChatActivity({ channelId: 101, userId: 2, username: 'viewer-b' });
  presence.recordChatActivity({ channelId: 101, userId: 3, username: 'viewer-c' });
  // Same user on another channel must not leak into this leaderboard.
  stream.setState(202, { is_live: true, started_at: clock });
  presence.recordChatActivity({ channelId: 202, userId: 2, username: 'viewer-b' });

  assert.deepEqual(presence.getTopWatchers(101), [
    { userId: 1, username: 'viewer-a', minutes: 3 },
    { userId: 2, username: 'viewer-b', minutes: 2 },
    { userId: 3, username: 'viewer-c', minutes: 1 },
  ]);
  assert.deepEqual(presence.getTopWatchers(101, 2), [
    { userId: 1, username: 'viewer-a', minutes: 3 },
    { userId: 2, username: 'viewer-b', minutes: 2 },
  ]);
  assert.deepEqual(presence.getTopWatchers(202), [
    { userId: 2, username: 'viewer-b', minutes: 1 },
  ]);
  assert.equal(presence.getWatchTime(101, 999), 0);
});

test('a rename does not split one user into two leaderboard rows', () => {
  clock += 60e3;
  assert.equal(presence.recordChatActivity({ channelId: 101, userId: 3, username: 'viewer-c-new' }), true);
  const top = presence.getTopWatchers(101);
  const renamed = top.find((r) => r.userId === 3);
  assert.deepEqual(renamed, { userId: 3, username: 'viewer-c-new', minutes: 2 });
  assert.equal(top.filter((r) => r.userId === 3).length, 1);
});

test('invalid input never throws and counts nothing', () => {
  assert.equal(presence.recordChatActivity({}), false);
  assert.equal(presence.recordChatActivity({ channelId: 101, userId: 0, username: 'x' }), false);
  assert.equal(presence.recordChatActivity({ channelId: 101, userId: 4, username: '' }), false);
  assert.equal(presence.recordChatActivity({ channelId: 101, userId: 4, username: 'x', now: 'nope' }), false);
  assert.equal(presence.getWatchTime(101, 4), 0);
  assert.equal(presence.getWatchTime('bad', 1), 0);
  assert.deepEqual(presence.getTopWatchers(999), []);
  assert.deepEqual(presence.getTopWatchers('bad'), []);
});
