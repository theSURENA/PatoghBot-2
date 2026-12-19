// Batch 12 — YouTube song queue. Fictional names/ids only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-batch12-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const db = require('./db');
const youtube = require('./youtube');
const songs = require('./songs');
const { updateSettings } = require('./channels');
const bot = require('./bot');

const C = 9401;
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, scopes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
  .run(C, 'fictional-chan', 'fictional-chan', 'token-x', now + 3600e3, 'user:read chat:write', now);
updateSettings(C, { song: { mode: 'both', user_cooldown_sec: 0, per_user_limit: 4 } });

const item = (id, title, extra = {}) => ({
  video_id: id, title, channel_title: extra.channel || 'Fictional Artist',
  duration_sec: extra.duration ?? 210, thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
  view_count: extra.views ?? 100000, is_live: !!extra.live, verified: !!extra.verified,
  rank: extra.rank ?? 0,
});

test('parseVideoId: watch, youtu.be, shorts, bare id; junk rejected', () => {
  assert.equal(youtube.parseVideoId('https://www.youtube.com/watch?v=abcdefghijk'), 'abcdefghijk');
  assert.equal(youtube.parseVideoId('https://youtu.be/abcdefghijk?t=3'), 'abcdefghijk');
  assert.equal(youtube.parseVideoId('https://www.youtube.com/shorts/abcdefghijk'), 'abcdefghijk');
  assert.equal(youtube.parseVideoId('abcdefghijk'), 'abcdefghijk');
  assert.equal(youtube.parseVideoId('نام آهنگ'), null);
  assert.equal(youtube.parseVideoId('https://example.com/watch?v=abcdefghijk'), null);
});

test('scoring: official topic audio beats compilation, live and cover', () => {
  const q = 'fictional artist blue sky';
  const ranked = youtube.rankResults(q, [
    item('aaaaaaaaaaa', 'Fictional Artist - Blue Sky (1 Hour Compilation)', { rank: 0, duration: 3600 }),
    item('bbbbbbbbbbb', 'Blue Sky', { channel: 'Fictional Artist - Topic', rank: 3 }),
    item('ccccccccccc', 'Fictional Artist Blue Sky LIVE', { rank: 1, live: true }),
    item('ddddddddddd', 'Blue Sky cover by someone', { rank: 2 }),
    item('eeeeeeeeeee', 'Fictional Artist - Blue Sky (Official Audio)', { rank: 4, verified: true }),
  ], { maxDurationSec: 600 });
  assert.ok(['bbbbbbbbbbb', 'eeeeeeeeeee'].includes(ranked[0].video_id),
    'official/topic source wins');
  const pos = (id) => ranked.findIndex((r) => r.video_id === id);
  assert.ok(pos('bbbbbbbbbbb') < pos('ddddddddddd'), 'topic above cover');
  assert.ok(pos('eeeeeeeeeee') < pos('ccccccccccc'), 'official above live');
  assert.ok(!ranked.some((r) => r.video_id === 'aaaaaaaaaaa'), 'over-duration excluded');
  assert.ok(ranked.at(-1).score < ranked[0].score);
});

test('scoring: penalty term asked for in the query is not penalized', () => {
  const remix = item('fffffffffff', 'Blue Sky Remix', { channel: 'Fictional Artist' });
  const plain = youtube.scoreResult('blue sky', remix);
  const asked = youtube.scoreResult('blue sky remix', remix);
  assert.ok(asked > plain + 15);
});

test('queue: add, position, duplicate, per-user limit, wrongsong', () => {
  const a = songs.addResolved(C, item('aaaaaaaaaa1', 'Song One'), 'viewer1');
  assert.equal(a.ok, true);
  assert.equal(a.now_playing, true);
  const b = songs.addResolved(C, item('bbbbbbbbbb2', 'Song Two'), 'viewer1');
  assert.equal(b.position, 1);
  const dup = songs.addResolved(C, item('bbbbbbbbbb2', 'Song Two'), 'viewer2');
  assert.equal(dup.ok, false);
  songs.addResolved(C, item('cccccccccc3', 'Song Three'), 'viewer1');
  songs.addResolved(C, item('dddddddddd4', 'Song Four'), 'viewer1');
  const over = songs.addResolved(C, item('eeeeeeeeee5', 'Song Five'), 'viewer1');
  assert.equal(over.ok, false, 'per-user limit 4');
  const wrong = songs.wrongSong(C, 'viewer1');
  assert.equal(wrong.ok, true);
  assert.match(wrong.message, /Song Four/);
  const v = songs.view(C);
  assert.equal(v.current.title, 'Song One');
  assert.deepEqual(v.queue.map((s) => s.title), ['Song Two', 'Song Three']);
});

test('reorder + remove + history', () => {
  const v = songs.view(C);
  const ids = v.queue.map((s) => s.id).reverse();
  const r = songs.reorder(C, ids);
  assert.deepEqual(r.view.queue.map((s) => s.title), ['Song Three', 'Song Two']);
  songs.removeSong(C, ids[0]);
  assert.deepEqual(songs.view(C).queue.map((s) => s.title), ['Song Two']);
  assert.ok(songs.view(C).history.some((s) => s.title === 'Song Three'));
});

test('claim: one active player, standby for second, mode gating, expiry', () => {
  const first = songs.claim(C, 'player-a', 'site');
  assert.equal(first.claimed, true);
  const second = songs.claim(C, 'player-b', 'site');
  assert.equal(second.claimed, false);
  assert.equal(second.standby, true);
  // Same player heartbeat keeps the claim.
  assert.equal(songs.claim(C, 'player-a', 'site').claimed, true);
  // Expire it: the other player may take over.
  db.prepare('UPDATE song_state SET claim_expires_at = ? WHERE channel_id = ?').run(Date.now() - 1, C);
  assert.equal(songs.claim(C, 'player-b', 'site').claimed, true);
  // Mode gating: site-only mode refuses the browser player.
  updateSettings(C, { song: { mode: 'site' } });
  songs.release(C, 'player-b');
  const gated = songs.claim(C, 'player-a', 'browser');
  assert.equal(gated.claimed, false);
  assert.equal(gated.reason, 'mode');
  updateSettings(C, { song: { mode: 'both' } });
});

test('playerEnded: only claim holder advances, stale ack ignored', () => {
  songs.claim(C, 'player-a', 'site');
  const cur = songs.view(C).current;
  const notHolder = songs.playerEnded(C, 'player-b', cur.id);
  assert.equal(notHolder.ok, false);
  const stale = songs.playerEnded(C, 'player-a', cur.id + 999);
  assert.equal(stale.ok, false);
  const done = songs.playerEnded(C, 'player-a', cur.id);
  assert.equal(done.ok, true);
  assert.equal(done.view.current.title, 'Song Two');
  assert.ok(done.view.history.some((s) => s.title === 'Song One' && s.status === 'done'));
});

test('voteSkip: votes accumulate, requester/mod skip instantly', () => {
  songs.addResolved(C, item('ffffffffff6', 'Song Six'), 'viewer9');
  const v1 = songs.voteSkip(C, 'voter1');
  assert.equal(v1.skipped, false);
  assert.match(v1.message, /1\/3/);
  songs.voteSkip(C, 'voter2');
  const v3 = songs.voteSkip(C, 'voter3');
  assert.equal(v3.skipped, true);
  assert.equal(songs.view(C).current.title, 'Song Six');
  const byRequester = songs.voteSkip(C, 'viewer9');
  assert.equal(byRequester.skipped, true);
  assert.equal(songs.view(C).current, null);
});

test('requestSong: honest failure when audio service unreachable, nothing queued', async () => {
  const before = songs.view(C).queue.length;
  const failFetch = async () => { throw new Error('network down'); };
  const r = await songs.requestSong(C, 'some song name', 'viewer1', { fetchImpl: failFetch });
  assert.equal(r.ok, false);
  assert.match(r.message, /ارتباط با سرویس صوتی/);
  assert.equal(songs.view(C).queue.length, before);
});

test('requestSong: ignores restricted, unlisted and overlong tracks', async () => {
  const sample={id:'offlineTrack',duration:204,title:'Golden Hour',is_streamable:true,user:{name:'Fictional Artist'}};
  const payload={data:[{...sample,id:'locked',is_stream_gated:true},{...sample,id:'private',is_unlisted:true},{...sample,id:'long',duration:5000},sample]};
  const okFetch = async () => ({ ok: true, status: 200, json: async () => payload, text: async () => '' });
  const r = await songs.requestSong(C, 'fictional artist golden hour', 'viewer5', { fetchImpl: okFetch });
  assert.equal(r.ok, true);
  assert.equal(r.song.audio_id, 'offlineTrack');
  assert.equal(r.song.duration_sec, 204);
});

test('requestSong: unrelated first result is never queued as the wrong song', async () => {
  const before = songs.view(C).queue.length;
  const wrongFetch = async (url) => String(url).includes('audius')
    ? { ok: true, status: 200, json: async () => ({ data: [
        { id: 'unrelated1', duration: 200, title: 'Totally Different Track', is_streamable: true, user: { name: 'Someone Else' } },
        { id: 'goldenHour1', duration: 210, title: 'Golden Hour', is_streamable: true, user: { name: 'Fictional Artist' } },
      ] }), text: async () => '' }
    : { ok: false, status: 503, json: async () => ({}), text: async () => '' };
  const r = await songs.requestSong(C, 'fictional artist golden hour', 'viewer6', { fetchImpl: wrongFetch });
  assert.equal(r.ok, true);
  assert.equal(r.song.audio_id, 'goldenHour1');
  const noneFetch = async (url) => String(url).includes('audius')
    ? { ok: true, status: 200, json: async () => ({ data: [
        { id: 'unrelated2', duration: 200, title: 'Totally Different Track', is_streamable: true, user: { name: 'Someone Else' } },
      ] }), text: async () => '' }
    : { ok: false, status: 503, json: async () => ({}), text: async () => '' };
  const miss = await songs.requestSong(C, 'fictional artist golden hour', 'viewer7', { fetchImpl: noneFetch });
  assert.equal(miss.ok, false);
  assert.match(miss.message, /آهنگ اشتباه وارد صف نشد/);
  assert.equal(songs.view(C).queue.length, before + 1);
});

test('catalog: song commands exist with Persian aliases, no alias collisions', () => {
  const catalog = bot.BUILTIN_CATALOG;
  const seen = new Map();
  for (const entry of catalog) {
    for (const name of [entry.name, ...entry.aliases]) {
      const key = name.toLowerCase();
      assert.ok(!seen.has(key) || seen.get(key) === entry.key,
        `alias collision: ${key} (${seen.get(key)} vs ${entry.key})`);
      seen.set(key, entry.key);
    }
  }
  for (const key of ['songrequest', 'currentsong', 'songqueue', 'songskip', 'wrongsong', 'songpause', 'songvol']) {
    assert.ok(catalog.some((e) => e.key === key), key);
  }
  const sr = catalog.find((e) => e.key === 'songrequest');
  assert.ok(sr.aliases.includes('play') && sr.aliases.includes('sr'));
  assert.equal(sr.name, 'آهنگ');
});

test('song link can be reissued without changing existing OBS overlays',()=>{
  const src=require('./song-source');
  const overlay=require('./overlay');
  const old=overlay.rotate(C);
  const key=src.source(C);
  assert.equal(src.source(C),key);
  assert.equal(src.resolve(key),C);
  assert.equal(overlay.channelIdOfToken(key),null);
  src.source(C,true);
  assert.equal(src.resolve(key),undefined);
  assert.equal(overlay.channelIdOfToken(old),C);
});

test('stop clears the active row without leaving the next song playing',()=>{
  songs.addResolved(C,item('iiiiiiiiii9','Another song'),'fixture_pb_z');
  songs.control(C,'stop');
  assert.equal(songs.view(C).current,null);
  assert.deepEqual(songs.view(C).queue,[]);
});
