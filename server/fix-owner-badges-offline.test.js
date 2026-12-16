const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Owner order 2026-12-16 night: directory exclusion must not wipe real
// badges, level-number badge exists, commands answer while offline.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-owner-'));
process.env.DB_PATH = path.join(dir, 'test.db');
const calls = [];
globalThis.fetch = async (url, opts = {}) => {
  calls.push({ url: String(url), body: opts.body ? JSON.parse(opts.body) : null });
  return { ok: true, status: 200, json: async () => ({ data: { message_id: `m-${calls.length}` } }) };
};

const db = require('./db');
const bot = require('./bot');
const stream = require('./stream');
const directory = require('./streamer-directory');
const { updateSettings } = require('./channels');
const now = Date.now();
const C = 7101;
const excludedFixture = 'fixture_pb_excluded_7101';
directory.EXCLUDED_SLUGS.add(excludedFixture);
test.after(() => directory.EXCLUDED_SLUGS.delete(excludedFixture));
db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)').run(C, 'fictional_channel', 'fictional_channel', now);
db.prepare('INSERT INTO bot_account (id, kick_user_id, username, access_token, token_expires_at, updated_at) VALUES (1, ?, ?, ?, ?, ?)')
  .run(900, 'PatoghKickBot', 'bot-token', now + 3600e3, now);
stream.setState(C, { is_live: false });
db.prepare(`INSERT INTO users (channel_id, kick_user_id, username, points, experience, first_seen, last_seen)
  VALUES (?, ?, ?, ?, ?, ?, ?)`).run(C, 4242, excludedFixture, 50, 350, now, now);
db.prepare(`INSERT INTO users (channel_id, kick_user_id, username, points, experience, first_seen, last_seen)
  VALUES (?, ?, ?, ?, ?, ?, ?)`).run(C, 5555, 'fictional_viewer', 10, 120, now, now);

const row = (sender_id, username, badges = '[]') => ({
  id: 'x', channel_id: C, sender_id, username, color: '#fff', badges,
  content: 'hi', flagged: 0, pinned: 0, deleted: 0, is_command: 0, created_at: now,
});

test('excluded owner keeps real badges + level, no guest badge, not in directory', () => {
  const view = bot.toChatView(row(4242, excludedFixture, JSON.stringify([{ type: 'moderator' }, { type: 'og' }])));
  const types = view.badges.map((b) => b.type);
  assert.ok(types.includes('moderator'));
  assert.ok(types.includes('og'));
  assert.ok(types.includes('level'));
  assert.equal(view.level, 4);
  assert.equal(view.guest_streamer, false);
  assert.ok(!directory.listDirectory({ limit: 500 }).items.some((i) => i.slug === excludedFixture));
});

test('level badge number follows experience', () => {
  const view = bot.toChatView(row(5555, 'fictional_viewer'));
  assert.equal(view.level, 2);
  assert.equal(view.badges.find((b) => b.type === 'level').text, 'لول 2');
});

test('main/social/custom/coin commands answer while stream is offline', async () => {
  updateSettings(C, { social: require('./social').cleanSocial({ telegram: 'fictional_channel' }) });
  db.prepare(`INSERT INTO commands (channel_id, name, response, aliases, cooldown_sec, user_cooldown_sec, required_role, live_only, created_at)
    VALUES (?, ?, ?, ?, 0, 0, 'all', 0, ?)`).run(C, 'fictionalcmd', 'پاسخ آفلاین', '[]', now);
  const viewer = { id: 5555, username: 'fictional_viewer' };
  calls.length = 0;
  await bot.runCommand(C, viewer, '!points');
  await bot.runCommand(C, viewer, '!telegram');
  await bot.runCommand(C, viewer, '!fictionalcmd');
  const replies = calls.map((c) => c.body.content);
  assert.equal(replies.length, 3, `offline replies: ${JSON.stringify(replies)}`);
  assert.match(replies[0], /سکه: 10/);
  assert.match(replies[1], /t\.me\/fictional_channel/);
  assert.equal(replies[2], 'پاسخ آفلاین');
});

test('Persian chat command resolves first eligible YouTube result and queues the next request',async t=>{
  const previous=globalThis.fetch;
  t.after(()=>{globalThis.fetch=previous});
  let count=0;
  globalThis.fetch=async (url,options)=>{
    if(!String(url).includes('youtubei/v1/search'))return previous(url,options);
    const id=++count;
    const video=(videoId,title,length)=>({videoRenderer:{videoId,title:{simpleText:title},lengthText:{simpleText:length}}});
    return {ok:true,json:async()=>({items:[video('zzzzzzzzzz9','طولانی','59:45'),video('aaaaaaaaaa'+id,'قطعه '+id,'3:00'),video('bbbbbbbbbb2','موسیقی آزمایشی','4:00')]})};
  };
  updateSettings(C,{song:{mode:'site',user_cooldown_sec:0}});
  for(const id of [42,43])await bot.runCommand(C,{id,username:'fixture_pb_'+id,badges:[]},'!آهنگ موسیقی آزمایشی');
  const board=require('./songs').view(C);
  assert.equal(board.current?.video_id,'aaaaaaaaaa1');
  assert.equal(board.queue[0]?.video_id,'aaaaaaaaaa2');
});
