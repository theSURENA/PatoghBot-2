// Fix batch 4 — «استریمر مهمان» guest-streamer badge in cockpit + dock.
// Directory streamers visiting another channel's chat get a special pill;
// the channel owner never does. All slugs/names are fictional fixtures.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-guest-'));
process.env.DB_PATH = path.join(dir, 'test.db');
process.env.PATOGH_DIRECTORY_SYNC = 'off';

const db = require('./db');
const directory = require('./streamer-directory');
const bot = require('./bot');
const monitor = require('./monitor');

const now = Date.now();
const HOST = 8001;
db.prepare('INSERT INTO channels (id, slug, username, plan, created_at) VALUES (?, ?, ?, ?, ?)')
  .run(HOST, 'fictional_host', 'Fictional_Host', 'free', now);

// Directory: host themselves (live), a live guest, an offline guest, and a
// twitchfarsi-only row with no known Kick slug (must never badge anyone).
const insDir = db.prepare(`INSERT INTO directory_streamers
  (slug, display_name, sources, kick_url, first_seen, last_seen_live, last_viewers, is_live, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
insDir.run('fictional_host', 'Fictional_Host', '["kick"]', 'https://kick.com/fictional_host', now, now, 500, 1, now);
insDir.run('fictional_guest_live', 'Fictional_Guest_Live', '["kick","twitchfarsi"]', 'https://kick.com/fictional_guest_live', now, now, 321, 1, now);
insDir.run('fictional_guest_off', 'Fictional_Guest_Off', '["twitchfarsi"]', 'https://kick.com/fictional_guest_off', now, now - 86400e3, 42, 0, now);
insDir.run('fictional_tf_only', 'FictionalTfOnly', '["twitchfarsi"]', null, now, null, null, 0, now);
directory.refreshGuestIndex();

const row = (sender_id, username, badges = '[]') => ({
  id: `m-${username}`, channel_id: HOST, sender_id, username, color: '#fff', badges,
  content: 'hi', flagged: 0, pinned: 0, deleted: 0, is_command: 0, created_at: now,
});

test('guest streamer sender gets the flag with live state + viewers', () => {
  const v = bot.toChatView(row(9001, 'Fictional_Guest_Live'));
  assert.equal(v.guest_streamer, true);
  assert.equal(v.guest_live, true);
  assert.equal(v.guest_viewers, 321);
  assert.equal(v.guest_slug, 'fictional_guest_live');
});

test('offline guest is flagged but not live; match is case-insensitive', () => {
  const v = bot.toChatView(row(9002, 'FICTIONAL_GUEST_OFF'));
  assert.equal(v.guest_streamer, true);
  assert.equal(v.guest_live, false);
  assert.equal(v.guest_viewers, null);
});

test('channel owner is never a guest in their own chat (by id and by slug)', () => {
  assert.equal(bot.toChatView(row(HOST, 'Fictional_Host')).guest_streamer, false);
  // Same slug, different sender id (e.g. renamed/alt row) still excluded.
  assert.equal(bot.toChatView(row(1234, 'fictional_host')).guest_streamer, false);
});

test('unknown user and slug-less directory rows get no badge', () => {
  assert.equal(bot.toChatView(row(9003, 'regular_viewer')).guest_streamer, false);
  assert.equal(bot.toChatView(row(9004, 'fictional_tf_only')).guest_streamer, false);
});

test('moderator who streams elsewhere still gets the guest badge', () => {
  const v = bot.toChatView(row(9001, 'Fictional_Guest_Live', JSON.stringify([{ type: 'moderator', text: 'مادریشن' }])));
  assert.equal(v.guest_streamer, true);
  assert.equal(v.badges.some((b) => b.type === 'moderator'), true);
});

test('guest pill replaces the plain broadcaster badge (never both)', () => {
  db.prepare('INSERT INTO known_streamers (kick_user_id, slug, username, first_seen, last_seen) VALUES (?, ?, ?, ?, ?)')
    .run(9001, 'fictional_guest_live', 'Fictional_Guest_Live', now, now);
  const v = bot.toChatView(row(9001, 'Fictional_Guest_Live'));
  assert.equal(v.guest_streamer, true);
  assert.equal(v.badges.some((b) => b.type === 'broadcaster'), false);
});

test('monitor dock payload carries guest fields on historical messages', async () => {
  const insMsg = db.prepare(`INSERT INTO chat_messages
    (id, channel_id, sender_id, username, color, badges, content, deleted, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`);
  insMsg.run('h1', HOST, 9001, 'Fictional_Guest_Live', '#fff', JSON.stringify([{ type: 'moderator' }]), 'سلام مهمانم', now - 60e3);
  insMsg.run('h2', HOST, HOST, 'Fictional_Host', '#fff', '[]', 'خوش آمدی', now - 30e3);
  insMsg.run('h3', HOST, 9003, 'regular_viewer', '#fff', '[]', 'سلام', now);
  const token = monitor.rotate(HOST);
  const d = await monitor.data(token);
  const byUser = Object.fromEntries(d.chat.map((m) => [m.username, m]));
  assert.equal(byUser.Fictional_Guest_Live.guest_streamer, true);
  assert.equal(byUser.Fictional_Guest_Live.guest_live, true);
  assert.equal(byUser.Fictional_Guest_Live.badges[0].type, 'moderator');
  assert.equal(byUser.Fictional_Host.guest_streamer, false);
  assert.equal(byUser.regular_viewer.guest_streamer, false);
});

test('guest index refresh picks up newly synced directory rows', () => {
  assert.equal(directory.guestInfo('fictional_new_guest'), null);
  directory.upsertKickLive([{
    slug: 'fictional_new_guest', display_name: 'Fictional_New_Guest', avatar_url: null,
    viewers: 7, category: 'Just Chatting', title: 't', started_at: now,
  }], now);
  const info = directory.guestInfo('Fictional_New_Guest');
  assert.equal(info.live, true);
  assert.equal(info.viewers, 7);
});

test('UI renders the guest pill in cockpit, dock and Telegram cockpit', () => {
  const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
  const cockpit = read('public/js/cockpit.js');
  const dock = read('public/js/monitor.js');
  const tg = read('public/js/cockpit-tg.js');
  const css = read('public/css/app.css');
  for (const src of [cockpit, dock, tg]) {
    assert.match(src, /guest_streamer/);
    assert.match(src, /badge guest/);
    assert.match(src, /استریمر مهمان/);
  }
  // Dock renders the regular badges too (it rendered none before).
  assert.match(dock, /BADGE_META/);
  assert.match(dock, /badgesHtml\(m\)/);
  assert.match(css, /\.badge\.guest\{/);
  assert.match(css, /prefers-reduced-motion:reduce\)\{\.badge\.guest \.guest-live-dot\{animation:none\}\}/);
});
