require('../test-support/offline.cjs');
const test=require('node:test');
const assert=require('node:assert/strict');
const express=require('express');
const {once}=require('node:events');
const db=require('./db');
const session=require('./session');
const {api}=require('./routes');
const tools=require('./stream-tools');
const channels=require('./channels');
const stream=require('./stream');
const webhook=require('./webhooks');
const actions=require('./redeem-actions');
const source=require('./redeem-source');
const draws=require('./raffles-polls');
const timers=require('./timers');
const overlay=require('./overlay');

for (let id=801;id<=807;id++) {
  const slug='fixture_pb_'+id;
  db.prepare('INSERT INTO channels(id,slug,username,created_at) VALUES(?,?,?,?)').run(id,slug,slug,Date.now());
}
async function client(t,id,mod=null){
  const cookie='pb_session='+session.createSession(id,mod?'moderator':'owner',mod);
  const app=express().use(express.json()).use('/api',api);
  app.use((e,req,res,next)=>res.status(e.httpStatus||500).json({message:e.message}));
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  return async(path,body)=>{
    const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{
      headers:{Cookie:cookie,'Content-Type':'application/json'},method:body?'POST':'GET',body:JSON.stringify(body)});
    return {status:r.status,data:await r.json()};
  };
}
const chat=(channel,id,content)=>webhook.onChat(channels.getChannel(channel),{
  message_id:'fixture-message-'+id,content,created_at:new Date().toISOString(),
  sender:{user_id:910,username:'fixture_pb_910',identity:{badges:[]}}});

test('saved bonus is paid once per live day, bare raffle keyword enters only its channel',async t=>{
  const req=await client(t,801);
  assert.equal((await req('setup',{settings:{dailyBonusPoints:19}})).status,200);
  assert.equal((await req('me')).data.settings.daily_bonus,19);
  assert.equal((await req('setup',{settings:{dailyBonusPoints:-1}})).status,400);
  stream.setState(801,{is_live:true});
  draws.createRaffle(801,{title:'دور اول',keyword:'گردونه'});
  await chat(801,1,'گردونه');
  await chat(801,2,'گردونه');
  assert.equal(draws.activeRaffle(801).entries.length,1);
  assert.equal(db.prepare('SELECT points FROM users WHERE channel_id=801').get().points,20);
  assert.equal(draws.activeRaffle(802),null);
});
test('moderator grants apply independently to writes after reload',async t=>{
  db.prepare("INSERT INTO moderators(channel_id,kick_user_id,username,added_at,edit_commands,manage_raffle) VALUES(802,801,'fixture_pb_801',?,0,0)").run(Date.now());
  const mod=await client(t,802,801);
  assert.equal((await mod('commands',{name:'نام'})).status,403);
  assert.equal((await mod('timers',{})).status,403);
  assert.equal((await mod('raffles',{title:'جوایز'})).status,403);
  assert.equal((await mod('setup',{settings:{dailyBonusPoints:50}})).status,403);
  db.prepare('UPDATE moderators SET manage_raffle=1 WHERE channel_id=802').run();
  assert.equal((await mod('raffles',{title:'جوایز'})).status,200);
  assert.equal((await mod('timers',{})).status,403);
});
test('timer rotates single links only on successful delivery',async()=>{
  channels.updateSettings(803,{social:{telegram:[{handle:'fixture_pb_03'}],instagram:[{handle:'fixture_pb_04'}]}});
  timers.create(803,{name:'چرخشی',message:'{شبکه‌ها}',interval_sec:60,live_only:false});
  const sent=[];
  const send=async(_,text)=>sent.push(text);
  await timers.runDue(803,send,60000);
  await timers.runDue(803,send,119999);
  await assert.rejects(timers.runDue(803,async()=>{throw Error('failed')},120000));
  await timers.runDue(803,send,120001);
  await timers.runDue(803,send,180001);
  assert.equal(sent.length,3);
  assert.equal(sent[0],sent[2]);assert.notEqual(sent[0],sent[1]);
  assert.ok(sent.every(text=>text.match(/https:/g)?.length===1));
});
test('automation respects threshold, live state, cooldown, channel and failure',async t=>{
  const request=await client(t,804);
  const body={trigger:'donation',minimum:100,cooldown:60,live_only:true,enabled:true,message:'درود {user}'};
  assert.equal((await request('automations',body)).status,200);
  const row=(await request('automations')).data.items[0];
  assert.equal(row.message,body.message);
  const sent=[];
  const fire=(amount)=>tools.fire(804,'donation',{donor:'بیننده',amount},async(_,text)=>sent.push(text));
  await fire(101);stream.setState(804,{is_live:true});await fire(99);
  assert.deepEqual(sent,[]);
  await Promise.all([fire(100),fire(101)]);
  assert.deepEqual(sent,['درود بیننده']);
  assert.throws(()=>tools.save(805,{...body,id:row.id}));
  tools.save(804,{...body,trigger:'follow',minimum:0});
  await tools.fire(804,'follow',{},async()=>{throw Error('offline')});
  assert.equal(tools.rules(804)[0].outcome,'failed');
});
test('private OBS feed is channel scoped, does not rotate old overlay, consumes all media in order',()=>{
  const existing=overlay.rotate(805);
  const key=source.source(805);
  const cursor=source.events(key).redeem_cursor;
  const steps=['sound','video','image','image','text'].map((type,i)=>({type,template:'پخش',source:{kind:'url',value:'https://example.org/test.'+['mp3','mp4','png','gif','txt'][i]}}));
  actions.setAction(805,'fixture-reward',{steps});
  actions.testRun(805,'fixture-reward','جایزه');
  const page=source.events(key,cursor);
  assert.deepEqual(page.redeem_runs[0].steps.map(s=>s.type),steps.map(s=>s.type));
  assert.deepEqual(source.events(key,page.redeem_cursor).redeem_runs,[]);
  assert.deepEqual(source.events(source.source(806),0).redeem_runs,[]);
  assert.equal(source.source(805),key);
  source.source(805,true);assert.equal(source.events(key),null);
  assert.equal(overlay.channelIdOfToken(existing),805);
});
test('multi-winner draw without replacement and exclusion on next round',()=>{
  const row=draws.createRaffle(806,{title:'دور یک',winnerCount:2,weightingMode:'points'});
  for(const id of [1,2]) draws.enterRaffle(806,id,'fixture_pb_'+id);
  const result=draws.drawRaffle(806,row.id);
  assert.equal(new Set(result.winners.map(w=>w.username)).size,2);
  assert.throws(()=>draws.drawRaffle(806,row.id));
  const next=draws.createRaffle(806,{title:'دور دو',excludePreviousWinners:true});
  for(const id of [1,2,3]) draws.enterRaffle(806,id,'fixture_pb_'+id);
  assert.equal(draws.drawRaffle(806,next.id).winner_id,3);
});
test('raid cannot self-credit, threshold and single approval and atomic plan redemption',()=>{
  const now=Date.now();
  const channel=channels.getChannel(807);
  stream.setState(807,{is_live:true});
  db.prepare("INSERT INTO directory_streamers(slug,kick_url,first_seen,updated_at,is_live,live_checked_at) VALUES('fixture_pb_806','https://example.org',?,?,1,?)").run(now,now,now);
  tools.requestRaid(channel,'fixture_pb_806');
  const {id}=db.prepare('SELECT id FROM raid_requests WHERE channel_id=807').get();
  assert.equal(tools.balance(807),0);
  assert.throws(()=>tools.review(id,5,1));
  tools.review(id,6,1);
  assert.throws(()=>tools.review(id,6,1));
  assert.equal(tools.balance(807),1);
  tools.spend(channel);
  assert.equal(channels.getChannel(807).plan,'pro');
  assert.throws(()=>tools.spend(channel));
  assert.equal(tools.balance(807),0);
});

test('shop speech goes to the OBS source once and only after approval',()=>{
  const rewards=require('./rewards');
  const id=802;
  const key=source.source(id);
  const cursor=source.events(key).redeem_cursor;
  const item=rewards.create(id,{name:'خواندن متن',cost_points:10,iconKey:'mic'});
  require('./points').awardPoints(id,912,'fixture_pb_912',20,'bonus','آزمون');
  const order=rewards.purchase(id,912,'fixture_pb_912',item,'درود');
  assert.equal(source.events(key,cursor).redeem_runs.length,0);
  rewards.fulfillRedemption(id,order.id);
  const runs=source.events(key,cursor).redeem_runs;
  assert.equal(runs.length,1);
  assert.equal(runs[0].steps[0].text,'درود');
  assert.throws(()=>rewards.fulfillRedemption(id,order.id));
});
test('combined automation records partial delivery and sends its overlay exactly once',async()=>{
  const key=source.source(803);
  const cursor=source.events(key).redeem_cursor;
  tools.save(803,{trigger:'gift',action:'both',minimum:2,live_only:false,enabled:true,cooldown:30,message:'هدیه {amount}'});
  const fail=async()=>{throw Error('offline')};
  await tools.fire(803,'gift',{amount:3},fail);
  await tools.fire(803,'gift',{amount:4},fail);
  const runs=source.events(key,cursor).redeem_runs;
  assert.equal(runs.length,1);
  assert.equal(runs[0].steps[0].text,'هدیه ۳');
  assert.equal(tools.rules(803)[0].outcome,'queued_failed');
});

test('live raids follow every cursor, preserve metadata, skip self and keep the last complete list on failure',async t=>{
  const dir=require('./streamer-directory');
  dir._setProfileDelayForTest(0);
  t.after(()=>{dir._setFetchForTest(null);dir._setProfileDelayForTest(200)});
  const prefix='fixture-'+crypto.randomUUID().slice(0,6);
  const pro=prefix+'-12';
  db.prepare("INSERT INTO channels(slug,username,plan,created_at) VALUES(?,?,'pro',?)").run(pro,pro,Date.now());
  const host=channels.getChannel(801);
  let calls=0;
  dir._setFetchForTest(async url=>{
    calls++;
    const i=Number(new URL(url).searchParams.get('after') || 1);
    const row={language:'fa',channel:{slug:prefix+'-'+i},title:'عنوان '+i,category:{name:'بازی'},thumbnail:{src:'https://example.invalid/frame.jpg'},viewer_count:50-i};
    const body={data:{livestreams:[row,{...row,channel:{slug:host.slug}},{...row,language:'en',channel:{slug:prefix+'-en'}}],
      pagination:{next_cursor:i<12?String(i+1):null}}};
    return {ok:true,text:async()=>JSON.stringify(body)};
  });
  const synced=await dir.syncKick({force:true});
  assert.equal(synced.ok,true);
  assert.equal(calls,12);
  const call=await client(t,host.id);
  const {data}=await call('raids');
  assert.equal(calls,12);
  assert.equal(data.stale,false);
  assert.equal(data.items.length,12);
  assert.equal(data.items[0].slug,pro);
  assert.equal(data.items[0].pro,true);
  assert.equal(data.items[0].title,'عنوان 12');
  assert.equal(data.items[0].viewers,38);
  assert.equal(data.items[0].category,'بازی');
  assert.equal(data.items[0].thumbnail,'https://example.invalid/frame.jpg');
  dir._setFetchForTest(async()=>({ok:true,text:async()=>JSON.stringify({data:{livestreams:[],pagination:{next_cursor:'same'}}})}));
  assert.equal((await dir.syncKick({force:true})).ok,false);
  const stale=(await call('raids')).data;
  assert.equal(stale.stale,true);
  assert.equal(stale.items.length,12);
  assert.equal(stale.checked_at,data.checked_at);
});

test('official v2 Persian livestream pagination and thumbnail shape',async t=>{
  const dir=require('./streamer-directory'),kick=require('./kick'),original=kick.publicApi;
  t.after(()=>{kick.publicApi=original});
  kick.publicApi=async(path,q)=>{
    assert.equal(path,'/public/v2/livestreams');
    assert.equal(q.language_code,'fa');
    return {data:[{channel:{slug:q.cursor?'fixture-2':'fixture-1'},language_code:'fa-IR',viewer_count:7,
      title:'عنوان',thumbnail:'https://example.invalid/preview',category:{name:'بازی'}}],
      pagination:{next_cursor:q.cursor?null:'next'}};
  };
  const rows=await dir.readLivePages(true);
  assert.equal(rows.length,2);
  assert.equal(rows[1].thumbnail,'https://example.invalid/preview');
});

test('per-user grants are read back, apply immediately, block cross-channel updates and revoked sessions',async t=>{
  const admin=await client(t,805), a=await client(t,805,807), b=await client(t,805,806);
  for(const id of [806,807])db.prepare("INSERT INTO moderators(channel_id,kick_user_id,username,added_at) VALUES(805,?,?,0)").run(id,'fixture_access_'+id);
  const before=(await admin('moderators')).data.items;
  const grants=Object.fromEntries(Object.keys(before[0].permissions).map(k=>[k,false]));
  const path='moderators/807/access';
  assert.equal((await a(path,{permissions:grants})).status,403);
  assert.equal((await admin(path,{permissions:{...grants,chat:1}})).status,400);
  assert.equal((await (await client(t,804))(path,{permissions:grants})).status,404);
  assert.equal((await admin(path,{permissions:grants})).status,200);
  const after=(await (await client(t,805))('moderators')).data.items;
  assert.deepEqual(after.find(x=>x.kick_user_id===807).permissions,grants);
  for(const route of ['songs/control','bot/mute','stream/title','chat/say','commands','raffles','points/adjust','donofa/sync','automations/buttons','overlay/token'])
    assert.equal((await a(route,{})).status,403,route);
  assert.equal((await b('bot/mute',{muted:true})).status,200);
  assert.equal((await admin(path,{permissions:{...grants,settings:true}})).status,200);
  assert.equal((await a('bot/mute',{muted:false})).status,200);
  assert.equal((await a('songs/control',{action:'pause'})).status,403);
  db.prepare('DELETE FROM moderators WHERE channel_id=805 AND kick_user_id=807').run();
  assert.equal((await a('bot/mute',{muted:true})).status,403);
});
