const {test}=require('node:test');
const assert=require('node:assert/strict');
const db=require('./db');
const songs=require('./songs');
const {updateSettings}=require('./channels');
const data=require('./youtube-data');
const fixtureKey='mock-not-a-real-api-key';
const fixtureId='fixture001a';
const fixture={id:fixtureId,snippet:{title:'Fictional Test Tone',channelTitle:'Synthetic Artist',liveBroadcastContent:'none'},status:{embeddable:true,privacyStatus:'public',uploadStatus:'processed'},contentDetails:{duration:'PT1M15S'}};
function channel(id){db.prepare('INSERT INTO channels (id,slug,username,created_at) VALUES (?,?,?,?)').run(id,'hybrid'+id,'hybrid'+id,Date.now());return id;}
function mocked(calls,items=[fixture]){
 return async (url,options)=>{
  const u=new URL(url);calls.push(u.pathname);assert.ok(options.signal);
  if(u.hostname==='api.audius.co')return {ok:false,status:403};
  assert.equal(u.hostname,'www.googleapis.com');
  assert.equal(u.searchParams.get('key'),fixtureKey);
  if(u.pathname==='/youtube/v3/search')return {ok:true,json:async()=>({items:items.map(v=>({id:{videoId:v.id}}))})};
  if(u.pathname==='/youtube/v3/videos')return {ok:true,json:async()=>({items})};
  throw Error('Non-metadata endpoint');
 };
}
test('official video metadata excludes private, live, restricted, unknown and overlong content',()=>{
 assert.equal(data.durationSeconds('PT1H2M3S'),3723);
 assert.equal(data.durationSeconds('P1D'),0);
 assert.equal(data.eligible(fixture,100).duration_sec,75);
 for(const v of [{...fixture,status:{...fixture.status,embeddable:false}},{...fixture,status:{...fixture.status,privacyStatus:'private'}},{...fixture,snippet:{...fixture.snippet,liveBroadcastContent:'live'}},{...fixture,contentDetails:{duration:'PT0S'}},{...fixture,contentDetails:{duration:'PT75S',contentRating:{ytRating:'ytAgeRestricted'}}}]){
  assert.equal(data.eligible(v,100),null);
 }
 assert.equal(data.eligible(fixture,74),null);
});
test('hybrid request respects opt-in, API configuration, official metadata, exact URLs and shared queue',async()=>{
 const previous=process.env.YOUTUBE_DATA_API_KEY;
 const id=channel(-61903),other=channel(-61904);
 const calls=[],fetchImpl=mocked(calls);
 try{
  delete process.env.YOUTUBE_DATA_API_KEY;
  const link='https://youtu.be/'+fixtureId;
  assert.equal((await songs.requestSong(id,link,'fixture',{fetchImpl})).ok,false);
  assert.equal(calls.length,0);
  updateSettings(id,{song:{youtube_enabled:true,user_cooldown_sec:0}});
  assert.match((await songs.requestSong(id,link,'fixture',{fetchImpl})).message,/پیکربندی/);
  assert.equal(songs.queueOf(id).length,0);
  process.env.YOUTUBE_DATA_API_KEY=fixtureKey;
  const found=await songs.searchAudio('Fictional Test Tone',600,fetchImpl,id);
  assert.equal(found.ok,true);assert.equal(found.items[0].video_id,fixtureId);
  assert.deepEqual(calls,['/v1/tracks/search','/youtube/v3/search','/youtube/v3/videos']);
  const added=await songs.requestSong(id,link,'fixture',{fetchImpl});
  assert.equal(added.ok,true);assert.equal(added.song.audio_id,null);assert.equal(added.song.video_id,fixtureId);
  assert.equal((await songs.addByVideoId(other,fixtureId,'fixture',{fetchImpl})).ok,false);
  assert.equal((await songs.requestSong(id,link,'fixture2',{fetchImpl})).ok,false);
  const selected=await songs.addByVideoId(id,fixtureId,'fixture_owner',{fetchImpl});
  assert.equal(selected.ok,true);assert.equal(songs.view(id).queue.length,1);
  const lease=songs.claim(id,'hybrid-lease','site');assert.equal(lease.claimed,true);
  assert.equal(songs.claim(id,'other-lease','site').claimed,false);
  assert.equal(songs.playerEnded(id,'hybrid-lease',added.song.id).ok,true);
  assert.equal(songs.view(id).current.id,selected.song.id);
  assert.equal(songs.playerEnded(id,'hybrid-lease',added.song.id).ok,false);
  const bad=await songs.addByVideoId(id,'bad00000000','fixture_owner',{fetchImpl});
  assert.equal(bad.ok,false);
  assert.equal(songs.queueOf(id).length,1);
  assert.equal(songs.view(id).youtube_configured,true);
  assert.equal(JSON.stringify(songs.view(id)).includes(fixtureKey),false);
 } finally {if(previous===undefined)delete process.env.YOUTUBE_DATA_API_KEY;else process.env.YOUTUBE_DATA_API_KEY=previous;}
});
