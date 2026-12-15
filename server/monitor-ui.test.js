// OBS monitor dock (2026-12-11): the streamer's chat view must carry replies,
// always sit on the latest message, mark fresh messages — same .cmsg
// look as the cockpit — and render ALL Kick emotes as images.
// 2026-12-11 v2: sticky liquid-glass header (never scrolls away), donation
// highlight + time-ago, collapsed chat-send composer, bottom note removed.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

// The emote list comes from kick.com/emotes/<slug> (server-side, cached
// 5 min). Stub fetch so the test never touches the network.
globalThis.fetch = async (url) => {
  if (String(url).includes('/emotes/')) {
    return { ok: true, json: async () => ([
      { slug: 'monchan', emotes: [{ id: '111', name: 'KEKW' }] },
      { name: 'Global', emotes: [{ id: '222', name: 'catJAM' }] },
      { name: 'Emojis', emotes: [{ id: '333', name: 'smile' }] },
    ]) };
  }
  return { ok: false, status: 404, json: async () => ({}) };
};

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-monitor-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const db = require('./db');
const monitor = require('./monitor');

const now = Date.now();
const CH = 7002;
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(CH, 'monchan', 'monchan', 'token-monchan', now + 3600e3, now);

const insertChat = db.prepare(`INSERT INTO chat_messages (id, channel_id, sender_id, username, color, badges, content, reply_to_id, reply_to_username, reply_to_content, flagged, flag_reason, is_command, created_at)
  VALUES (@id, @channel_id, @sender_id, @username, @color, @badges, @content, @reply_to_id, @reply_to_username, @reply_to_content, 0, NULL, 0, @created_at)`);
insertChat.run({ id: 'm1', channel_id: CH, sender_id: 11, username: 'alice', color: '#FF6B6B', badges: '[]', content: 'سلام چطوری؟', reply_to_id: null, reply_to_username: null, reply_to_content: null, created_at: now - 9000 });
insertChat.run({ id: 'm2', channel_id: CH, sender_id: 22, username: 'bob', color: '#4ADE80', badges: '[]', content: 'خوبم مرسی', reply_to_id: 'm1', reply_to_username: 'alice', reply_to_content: 'سلام چطوری؟', created_at: now - 1000 });
insertChat.run({ id: 'm3', channel_id: CH, sender_id: 33, username: 'carol', color: '#60A5FA', badges: '[]', content: 'KEKW [emote:111:KEKW]', reply_to_id: null, reply_to_username: null, reply_to_content: null, created_at: now - 500 });
db.prepare('INSERT INTO donations (channel_id, donor, amount, message, created_at, external_id) VALUES (?, ?, ?, ?, ?, ?)')
  .run(CH, 'alice', 50000, 'دمت گرم', now - 120000, 'd1');

test('monitor data carries reply fields, oldest first', async () => {
  const token = monitor.rotate(CH);
  const d = await monitor.data(token);
  assert.ok(d, 'data must be returned for a valid token');
  assert.equal(d.chat.length, 3);
  assert.equal(d.chat[0].id, 'm1');
  assert.equal(d.chat[0].reply_to_username, null);
  assert.equal(d.chat[1].id, 'm2');
  assert.equal(d.chat[1].reply_to_username, 'alice');
  assert.equal(d.chat[1].reply_to_content, 'سلام چطوری؟');
});

test('monitor data returns null for a bad token', async () => {
  assert.equal(await monitor.data('x'.repeat(43)), null);
});

test('monitor data carries the full emote list (channel + global + emoji)', async () => {
  const token = monitor.rotate(CH);
  const d = await monitor.data(token);
  assert.ok(Array.isArray(d.emotes), 'emotes must be an array');
  const names = d.emotes.map((e) => e.name);
  assert.ok(names.includes('KEKW'), 'channel emote must be present');
  assert.ok(names.includes('catJAM'), 'global emote must be present');
  assert.ok(names.includes('smile'), 'emoji must be present');
});

test('monitor data carries the last donation with its timestamp', async t => {
  t.mock.method(require('./donofa'), 'hasKey', () => true);
  const token = monitor.rotate(CH);
  const d = await monitor.data(token);
  assert.equal(d.last_donation.donor, 'alice');
  assert.equal(d.last_donation.amount, 50000);
  assert.equal(d.last_donation.created_at, now - 120000);
});

test('monitor client: auto-scrolls, marks fresh, renders replies and emotes', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'monitor.js'), 'utf8');
  assert.match(src, /scrollTop\s*=\s*chatEl\.scrollHeight/, 'must scroll to the latest message');
  assert.match(src, /fresh/, 'must mark fresh messages');
  assert.match(src, /reply_to_username/, 'must render replies');
  assert.match(src, /FRESH_MS/, 'fresh window must be bounded');
  assert.match(src, /emoteSegments/, 'must render emote tokens and bare names as images');
  assert.match(src, /emoteNameMap/, 'must build the emote name map from the payload');
  assert.match(src, /PB\.ago/, 'must show how long ago the last donation was');
  assert.match(src, /lastDonationKey/, 'must detect a new donation landing');
  assert.match(src, /\/api\/monitor\/send/, 'must send chat through the monitor token endpoint');
  assert.match(src, /monSendToggle/, 'must have a collapsed send composer with a toggle button');
});

test('monitor send route: token-gated, channel identity, hard rate limit', () => {
  const src = fs.readFileSync(path.join(__dirname, 'index.js'), 'utf8');
  assert.match(src, /app\.post\('\/api\/monitor\/send'/, 'send route must exist beside the data route');
  assert.match(src, /monitor\.channelIdOfToken\(String\(req\.body\?\.token/, 'send must validate the monitor token, not a session');
  assert.match(src, /bot\.say\(channelId, text, \{ as: 'channel', replyTo \}\)/, 'send must post as the channel (the streamer)');
  assert.match(src, /'\/api\/monitor\/send', rateLimit\(\{ windowMs: 60e3, max: 20 \}\)/, 'send must be hard rate-limited');
});

test('monitor html: sticky glass header, send composer, no bottom note', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'monitor.html'), 'utf8');
  assert.match(html, /class="monitor-head"/, 'header must be a separate sticky block');
  assert.match(html, /id="monSendToggle"/, 'send toggle button must exist');
  assert.match(html, /id="monDonationAgo"/, 'last-donation time-ago must have a slot');
  assert.match(html, /\/js\/emotes\.js\?v=9/, 'emote renderer must be loaded');
  assert.doesNotMatch(html, /monitor-note/, 'bottom note must be gone');
  assert.doesNotMatch(html, /مانیتور خصوصی استریمر است/, 'bottom note sentence must be gone');
});

test('monitor css: fixed layout, liquid glass, donation pulse', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'app.css'), 'utf8');
  assert.match(css, /\.page-monitor\{[^}]*height:100dvh;overflow:hidden/, 'page must never scroll — only the chat list does');
  assert.match(css, /\.monitor-chat\{[^}]*flex:1/, 'chat must fill the dock instead of a fixed height cap');
  assert.match(css, /\.monitor-head\{[^}]*position:sticky/, 'header must stick to the top');
  assert.match(css, /backdrop-filter:blur\(26px\) saturate\(175%\)/, 'glass must use the site liquid-glass frost');
  assert.match(css, /border:1px solid rgba\(255,255,255,\.45\)/, 'glass rim must use the docs brighter 1px white-at-45% edge');
  assert.match(css, /\.mon-donation\.fresh/, 'fresh donation highlight style must exist');
  assert.match(css, /@keyframes donPulse/, 'donation pulse animation must exist');
  assert.match(css, /\.monitor-chat \.cmsg\.fresh/, 'fresh highlight style must exist');
  assert.match(css, /content:'جدید'/, 'fresh messages must carry a «جدید» tag');
});
