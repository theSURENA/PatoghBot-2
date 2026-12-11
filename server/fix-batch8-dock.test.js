// Batch 8: dock reply + emote picker, Kick followers public fallback,
// social-stats unavailable reasons. Fictional data only.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('monitor send endpoint forwards reply_to_message_id to bot.say', () => {
  const src = read('server/index.js');
  assert.match(src, /reply_to_message_id/);
  assert.match(src, /bot\.say\(channelId, text, \{ as: 'channel', replyTo \}\)/);
  // still token-gated + rate limited
  assert.match(src, /app\.post\('\/api\/monitor\/send', rateLimit\(\{ windowMs: 60e3, max: 20 \}\)/);
});

test('dock UI has reply buttons, reply bar and emote picker', () => {
  const html = read('public/monitor.html');
  for (const id of ['monReplyBar', 'monReplyCancel', 'monEmoteBtn', 'monEmotePop', 'monEmoteGrid', 'monEmoteSearch']) {
    assert.ok(html.includes(`id="${id}"`), `monitor.html missing #${id}`);
  }
  const js = read('public/js/monitor.js');
  assert.match(js, /mon-reply-btn/);
  assert.match(js, /reply_to_message_id: replyTo \? replyTo\.id : undefined/);
  assert.match(js, /\[emote:' \+ btn\.getAttribute\('data-id'\)/);
  assert.match(js, /renderEmoteGrid/);
  const css = read('public/css/app.css');
  assert.match(css, /BATCH8-DOCK/);
  assert.match(css, /\.mon-emote-grid\{/);
});

test('parsePublicFollowers handles string count from public channel payload', () => {
  process.env.DB_PATH = process.env.DB_PATH || ':memory:';
  const poller = require('./poller');
  assert.strictEqual(poller.parsePublicFollowers({ followers_count: '208' }), 208);
  assert.strictEqual(poller.parsePublicFollowers({ followers_count: 0 }), 0);
  assert.strictEqual(poller.parsePublicFollowers({}), null);
  assert.strictEqual(poller.parsePublicFollowers(null), null);
  assert.strictEqual(poller.parsePublicFollowers({ followers_count: 'x' }), null);
});

test('fetchPublicFollowers parses count/chatroom/avatar and fails honestly', async () => {
  const poller = require('./poller');
  const okFetch = async (url) => {
    assert.match(url, /kick\.com\/api\/v2\/channels\/fictionalchan$/);
    return {
      ok: true,
      json: async () => ({
        followers_count: '1234',
        chatroom: { id: 555 },
        user: { profile_pic: 'https://example.invalid/a.png' },
      }),
    };
  };
  const got = await poller.fetchPublicFollowers('FictionalChan', okFetch);
  assert.deepStrictEqual(got, { count: 1234, chatroomId: 555, avatar: 'https://example.invalid/a.png' });
  const blocked = async () => ({ ok: false, status: 403, json: async () => ({}) });
  assert.strictEqual(await poller.fetchPublicFollowers('fictionalchan', blocked), null);
  assert.strictEqual(await poller.fetchPublicFollowers('', okFetch), null);
});

test('social stats unavailable carries a Persian reason', async () => {
  const socialStats = require('./social-stats');
  socialStats.clearCache();
  const discordUser = await socialStats.fetchOne('discord', { handle: 'someone', kind: 'user' });
  assert.strictEqual(discordUser.available, false);
  assert.match(discordUser.reason, /لینک دعوت/);
});
