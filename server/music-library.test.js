const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'pb-library-'));
process.env.DB_PATH = path.join(dir, 'library.db');
const db = require('./db');
const library = require('./music-library');
const songs = require('./songs');
const { updateSettings } = require('./channels');
const bot = require('./bot');
test.after(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

function channel(id) {
  const name = 'fixture_music_' + id;
  db.prepare('INSERT INTO channels(id,slug,username,created_at) VALUES (?,?,?,?)').run(
    id,
    name,
    name,
    Date.now(),
  );
  updateSettings(id, { song: { mode: 'site', user_cooldown_sec: 0 } });
  return id;
}
function upload(id, title) {
  // For storage tests only. Browser coverage uses real silent PCM.
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.write('WAVE', 8);
  return library.saveFile(id, { title, artist: 'اجرای آزمایشی', duration: 65 }, header);
}

test('direct metadata search ranks the requested version, filters locked and unrelated results and tolerates a typo', async () => {
  const results = ['Empty Sky', 'Amber Test (Remix)', 'Amber Test', 'Amber Test (Official Audio)'].map(
    (title, i) => ({
      id: 'test' + i,
      title,
      duration: 82,
      user: { name: 'Sample Artist' },
      is_streamable: true,
      is_stream_gated: i === 2,
    }),
  );
  let calls = 0;
  const fetchImpl = async (url) => {
    calls++;
    assert.equal(new URL(url).searchParams.get('query'), 'Sample Artist Ambr Test');
    return { ok: true, json: async () => ({ data: results }) };
  };
  const found = await songs.searchAudio('Sample Artist Ambr Test', 120, fetchImpl);
  assert.equal(calls, 1);
  assert.deepEqual(
    found.items.map((t) => t.audio_id),
    ['test3', 'test1'],
  );
  assert.ok(
    songs.relevance('Amber Test Remix', { title: results[1].title }) >
      songs.relevance('Amber Test Remix', { title: results[2].title }),
  );
});

test('viewer command matches Persian spellings and numerals in its own channel, no provider needed', async () => {
  const id = channel(6101),
    other = channel(6102);
  const a = upload(id, 'رنگین کمان ۲');
  const peer = upload(other, a.title);
  assert.notEqual(a.audio_id, peer.audio_id);
  await bot.runCommand(
    id,
    { id: 6407, username: 'fixture_viewer', badges: [] },
    '!آهنگ رنگين كمان 2',
  );
  assert.equal(songs.currentOf(id).audio_id, a.audio_id);
  assert.equal(songs.currentOf(other), null);
  assert.equal((await songs.addByAudioId(other, a.audio_id, 'fixture_owner')).ok, false);
  assert.throws(() => library.removeFile(id, a.audio_id), { httpStatus: 409 });
  assert.equal((await songs.requestSong(id, a.title, 'fixture_next')).ok, false);
  songs.control(id, 'stop');
  library.removeFile(id, a.audio_id);
  assert.equal(fs.existsSync(path.join(library.directory, a.audio_id)), false);
  assert.equal(library.files(other).length, 1);
});

test('playlist edits check ownership and revision, append in order, and reject partial inserts', async () => {
  const id = channel(6103),
    other = channel(6104);
  const a = upload(id, 'قطعه نخست'),
    b = upload(id, 'قطعه دوم');
  const list = library.edit(id, { action: 'create', name: 'آغاز' });
  const edit = (revision, action, params = {}) => library.edit(id, { id: list, action, revision, ...params });
  assert.throws(() => library.list(other, list), { httpStatus: 404 });
  const first = await songs.addByAudioId(id, a.audio_id, 'fixture_owner');
  edit(1, 'add', { song: first.song.id });
  songs.control(id, 'stop');
  assert.throws(() => edit(1, 'add', { file: b.audio_id }), { httpStatus: 409 });
  assert.throws(() => edit(2, 'add', { file: a.audio_id }), { httpStatus: 409 });
  edit(2, 'add', { file: b.audio_id });
  edit(3, 'move', { key: b.audio_id, to: 0 });
  edit(4, 'rename', { name: 'پایان' });
  assert.equal(library.list(id, list).name, 'پایان');
  assert.throws(() => library.removeFile(id, b.audio_id), { httpStatus: 409 });
  updateSettings(id, { song: { queue_cap: 1 } });
  assert.throws(() => songs.enqueuePlaylist(id, list, 5, 'fixture_owner'), { httpStatus: 409 });
  assert.deepEqual(songs.queueOf(id), []);
  updateSettings(id, { song: { queue_cap: 4 } });
  assert.equal(songs.enqueuePlaylist(id, list, 5, 'fixture_owner').length, 2);
  assert.equal(songs.view(id).paused, false);
  assert.deepEqual(
    songs.queueOf(id).map((t) => t.audio_id),
    [b.audio_id, a.audio_id],
  );
  assert.throws(() => songs.enqueuePlaylist(id, list, 5, 'fixture_owner'), { httpStatus: 409 });
  edit(5, 'remove', { key: b.audio_id });
  edit(6, 'delete');
  assert.deepEqual(library.lists(id), []);
  assert.equal(songs.queueOf(id).length, 2);
});

test('a later request respects pause and queue-only mode blocks stale ended events', async () => {
  const id = channel(6105);
  assert.throws(() => library.saveFile(id, { title: 'invalid', duration: 20 }, Buffer.alloc(64)), {
    httpStatus: 422,
  });
  const a = upload(id, 'بخش اول'),
    b = upload(id, 'بخش دوم');
  await songs.requestSong(id, a.title, 'fixture_one');
  songs.control(id, 'pause');
  await songs.requestSong(id, b.title, 'fixture_two');
  assert.equal(songs.view(id).paused, true);
  const first = songs.claim(id, 'test-player', 'site').view.current;
  updateSettings(id, { song: { mode: 'off' } });
  assert.equal(songs.playerEnded(id, 'test-player', first.id).ok, false);
  assert.equal(songs.currentOf(id).id, first.id);
});

test('Audius lookup supports canonical links and strict eligibility without fetching audio', async () => {
  const id=channel(6106);
  const fixture={id:'synthetic-A1',title:'Synthetic tone metadata',duration:70,is_streamable:true,user:{name:'Fictional artist'}};
  const calls=[];
  const fetchImpl=async (url,options)=>{
    const u=new URL(url); calls.push(u);
    assert.ok(options.signal);
    if(u.pathname==='/v1/resolve')return {ok:true,json:async()=>({data:fixture})};
    if(u.pathname==='/v1/tracks/synthetic-A1')return {ok:true,json:async()=>({data:fixture})};
    throw Error('unexpected metadata endpoint');
  };
  const lookup=await songs.searchAudio('https://audius.co/fixture-artist/fixture-track?utm_source=x',120,fetchImpl,id);
  assert.equal(lookup.ok,true);
  assert.equal(lookup.items[0].audio_id,fixture.id);
  assert.equal(calls[0].searchParams.get('url'),'https://audius.co/fixture-artist/fixture-track');
  assert.equal((await songs.addByAudioId(id,fixture.id,'fixture_owner',{fetchImpl})).ok,true);
  assert.equal(songs.currentOf(id).audio_id,fixture.id);
  for(const entry of [{...fixture,is_available:false},{...fixture,is_stream_gated:true},{...fixture,access_authorities:['fixture']},{...fixture,allowed_api_keys:['fixture']},{...fixture,duration:Infinity}]){
    const lookup=await songs.searchAudio('https://audius.co/fixture-artist/fixture-track',120,async()=>({ok:true,json:async()=>({data:entry})}),id);
    assert.equal(lookup.ok,false);
  }
  assert.equal((await songs.searchAudio('https://example.invalid/audio.mp3',120,()=>{throw Error('must not fetch URL')},id)).ok,false);
});

test('blocked provider is transparent and does not retry or affect local music', async () => {
  const id=channel(6107);
  const local=upload(id,'قطعهٔ محلی آزمایشی');
  let calls=0;
  const blocked=async()=>{ calls++; return {ok:false,status:403}; };
  const fail=await songs.requestSong(id,'Unknown fictional title','fixture_owner',{fetchImpl:blocked,bypassLimits:true});
  assert.equal(fail.ok,false);
  assert.match(fail.message,/Audius/);
  assert.equal(calls,1);
  assert.equal(songs.queueOf(id).length,0);
  const ok=await songs.requestSong(id,'قطعه محلی آزمایشی','fixture_owner',{fetchImpl:blocked,bypassLimits:true});
  assert.equal(ok.ok,true);
  assert.equal(ok.song.audio_id,local.audio_id);
  assert.equal(calls,1);
});

test('dashboard respects capacity, duplicate reorder ids are safe and completed history stays intact', async () => {
  const id=channel(6108);
  const a=upload(id,'Tone A'), b=upload(id,'Tone B'), c=upload(id,'Tone C');
  updateSettings(id,{song:{queue_cap:2}});
  assert.equal((await songs.addByAudioId(id,a.audio_id,'fixture_owner')).ok,true);
  const second=await songs.addByAudioId(id,b.audio_id,'fixture_owner');
  assert.equal(second.ok,true);
  assert.equal((await songs.addByAudioId(id,c.audio_id,'fixture_owner')).ok,false);
  assert.equal(songs.queueOf(id).length,2);
  songs.reorder(id,[second.song.id,second.song.id]);
  assert.equal(songs.queueOf(id)[1].position,1);
  const first=songs.currentOf(id);
  songs.finishCurrent(id,'done');
  assert.equal(songs.removeSong(id,first.id).ok,false);
  assert.equal(songs.historyOf(id).find(t=>t.id===first.id).status,'done');
});
