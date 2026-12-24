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
  const view = bot.toChatView(row(4242, excludedFixture, JSON.stringify([{ type: 'moderator' }, { type: 'og' }, {type:'level',count:1}])));
  const types = view.badges.map((b) => b.type);
  assert.ok(types.includes('moderator'));
  assert.ok(types.includes('og'));
  assert.ok(types.includes('level'));
  assert.equal(view.level, 1);
  assert.equal(view.guest_streamer, false);
  assert.ok(!directory.listDirectory({ limit: 500 }).items.some((i) => i.slug === excludedFixture));
});

test('chat never derives a Kick badge from experience, other counts, or ambiguous levels', () => {
  for(const raw of [[],[{type:'subscriber',count:12}],[{type:'level'}],[{type:'level',count:0}],
    [{type:'level',count:3.5}],[{type:'level',count:12,visible:false}],
    [{type:'level',count:2},{type:'level',count:1}]]) {
    const view=bot.toChatView(row(5555,'fictional_viewer',JSON.stringify(raw)));
    assert.equal(view.level,null);
    assert.equal(view.kick_level,null);
    assert.ok(!view.badges.some(b=>b.type==='level'));
  }
  const next=bot.toChatView(row(5555,'fictional_viewer',JSON.stringify([{type:'level',text:'Level 17'}])));
  assert.equal(next.level,17);
  assert.equal(next.badges.find(b=>b.type==='level').text,'لول 17');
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

test('Persian chat command resolves first eligible audio result and queues the next request',async t=>{
  const previous=globalThis.fetch;
  t.after(()=>{globalThis.fetch=previous});
  let count=0;
  globalThis.fetch=async (url,options)=>{
    if(!String(url).includes('api.audius.co/v1/tracks/search'))return previous(url,options);
    const id=++count;
    return {ok:true,json:async()=>({data:[{id:'tooLong',title:'طولانی',duration:5000,is_streamable:true},
      {id:'unrelated'+id,title:'نام نامرتبط',duration:180,is_streamable:true},
      {id:'offline'+id,title:'موسیقی آزمایشی '+id,duration:180,is_streamable:true}]})};
  };
  updateSettings(C,{song:{mode:'site',user_cooldown_sec:0}});
  for(const id of [42,43])await bot.runCommand(C,{id,username:'fixture_pb_'+id,badges:[]},'!آهنگ موسیقی آزمایشی');
  const board=require('./songs').view(C);
  assert.equal(board.current?.audio_id,'offline1');
  assert.equal(board.queue[0]?.audio_id,'offline2');
});

test('Kick message level one survives persistence and dock readback, hidden on the very next message',async()=>{
  const monitor=require('./monitor');
  const hook=require('./webhooks');
  const channel=require('./channels').getChannel(C);
  const sender={user_id:-9912,username:'fixture_level_visitor'};
  for(const [suffix,badges] of [['visible',[{type:'level',count:'1'},{type:'level',count:1}]],['hidden',[]]]){
    await hook.onChat(channel,{message_id:'fixture_level_'+suffix,sender:{...sender,identity:{badges}},
      content:'آزمایش',created_at:new Date().toISOString()});
  }
  const stored=db.prepare('SELECT * FROM chat_messages WHERE channel_id=? AND sender_id=? ORDER BY rowid').all(C,sender.user_id);
  assert.deepEqual(stored.map(r=>bot.toChatView(r).level),[1,null]);
  const dock=await monitor.data(monitor.rotate(C));
  const visible=dock.chat.find(m=>m.id==='fixture_level_visible');
  assert.equal(visible.kick_level,1);
  assert.equal(visible.badges.filter(b=>b.type==='level').length,1);
  assert.equal(dock.chat.find(m=>m.id==='fixture_level_hidden').level,null);
});
