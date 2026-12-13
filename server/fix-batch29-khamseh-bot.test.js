// Batch 29 — owner order 2026-12-14: aghayekhamseh (the owner's own
// Khamseh bot account) leaves the streamer directory, loses any
// streamer/guest-streamer badge and carries the bot badge everywhere.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-b29-'));
process.env.DB_PATH = path.join(dir, 'test.db');
process.env.PATOGH_DIRECTORY_SYNC = 'off';

const db = require('./db');
const knownBots = require('./known-bots');
const directory = require('./streamer-directory');
const channels = require('./channels');
const points = require('./points');

const C = 29001;
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(C, 'chan29', 'chan29', 't', now + 3600e3, now);

test('aghayekhamseh is a known bot with bot badge and no streamer badge', () => {
  assert.equal(knownBots.isKnownBotUsername('aghayekhamseh'), true);
  assert.equal(knownBots.isKnownBotUsername('@AghayeKhamseh'), true);
  assert.equal(knownBots.isKnownBot('aghayekhamseh', 123, null, []), true);
  const badges = knownBots.normalizeBadges(
    [{ type: 'broadcaster', text: 'استریمر' }, { type: 'moderator', text: 'مادریشن' }],
    { channelId: C, senderId: 123, username: 'aghayekhamseh', knownStreamer: true },
  );
  assert.ok(badges.some((b) => b.type === 'bot'), 'bot badge present');
  assert.ok(!badges.some((b) => b.type === 'broadcaster'), 'streamer badge removed');
});

test('aghayekhamseh excluded from directory on every sync path', () => {
  assert.equal(directory.isExcluded('aghayekhamseh'), true);
  directory.upsertKickLive([
    { slug: 'aghayekhamseh', display_name: 'bot', avatar_url: null, viewers: 10, category: null, title: null },
    { slug: 'fictional_chan29', display_name: 'Fictional', avatar_url: null, viewers: 5, category: null, title: null },
  ]);
  assert.equal(directory.upsertTwitchFarsiEntry(
    { tf_slug: 'aghayekhamseh', display_name: 'bot', avatar_url: null, profile_url: 'https://twitchfarsi.com/aghayekhamseh', followers: 1 },
    { kick: 'https://kick.com/aghayekhamseh' },
  ), null);
  const parsed = directory.parseKickLivestreams({ data: { livestreams: [
    { language: 'fa', channel: { slug: 'aghayekhamseh', username: 'bot' }, viewer_count: 1 },
    { language: 'fa', channel: { slug: 'fictional_chan29', username: 'Fictional' }, viewer_count: 2 },
  ] } });
  assert.deepEqual(parsed.map((i) => i.slug), ['fictional_chan29']);
  const list = directory.listDirectory({});
  assert.ok(!list.items.some((i) => i.slug === 'aghayekhamseh'));
  assert.ok(list.items.some((i) => i.slug === 'fictional_chan29'));
});

test('no guest-streamer badge and never a known streamer', () => {
  // Even with a stale directory row present, guest fields stay off.
  db.prepare(`INSERT OR IGNORE INTO directory_streamers
    (slug, display_name, sources, kick_url, platform_links, first_seen, is_live, last_viewers, updated_at)
    VALUES ('aghayekhamseh', 'bot', '["kick"]', 'https://kick.com/aghayekhamseh', '{}', ?, 1, 9, ?)`)
    .run(now, now);
  directory.refreshGuestIndex();
  assert.equal(directory.guestInfo('aghayekhamseh'), null);
  assert.equal(directory.guestFields('aghayekhamseh', { senderId: 5, ownerId: C, ownerSlug: 'chan29' }).guest_streamer, false);
  db.prepare('DELETE FROM directory_streamers WHERE slug = ?').run('aghayekhamseh');
  directory.refreshGuestIndex();

  channels.recordKnownStreamer(777, 'aghayekhamseh', 'aghayekhamseh');
  assert.equal(channels.isKnownStreamer(777, 'aghayekhamseh'), false);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM known_streamers WHERE kick_user_id = 777').get().n, 0);
});

test('known bots never listed on points leaderboard', () => {
  const ins = db.prepare(`INSERT INTO users (channel_id, kick_user_id, username, points, first_seen, last_seen)
    VALUES (?, ?, ?, ?, ?, ?)`);
  ins.run(C, 11, 'aghayekhamseh', 9999, now, now);
  ins.run(C, 12, 'fictional_fan', 100, now, now);
  const top = points.topUsers(C, 'points', 10);
  assert.ok(!top.some((r) => r.username === 'aghayekhamseh'));
  assert.ok(top.some((r) => r.username === 'fictional_fan'));
  assert.ok(!points.leaderboard(C, 'points', 5).includes('aghayekhamseh'));
});
