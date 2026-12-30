const {test}=require('node:test');
const assert=require('node:assert/strict');
const express=require('express');
const { once } = require('node:events');
const db=require('./db');
const session=require('./session');
const story=require('./assistant/story');
const {api}=require('./routes');

let next=88500;
const channel=()=>{
  const id=++next;
  db.prepare('INSERT INTO channels(id,slug,username,created_at) VALUES(?,?,?,?)').run(id,'story_fixture_'+id,'story_fixture_'+id,Date.now());
  return id;
};
const link=(id,chat,owner=chat)=>db.prepare('INSERT INTO telegram_links(channel_id,chat_id,owner_tg_user_id,linked_at) VALUES(?,?,?,?)').run(id,String(chat),String(owner),Date.now());
const png=()=>{
  const b=Buffer.alloc(33);
  Buffer.from([137,80,78,71,13,10,26,10]).copy(b);
  b.writeUInt32BE(13,8);b.write('IHDR',12,'ascii');b.writeUInt32BE(1080,16);b.writeUInt32BE(1920,20);
  return b;
};
const webm=()=>Buffer.from([0x1a,0x45,0xdf,0xa3,0,0,0,0,0,0,0,0,0,0,0,0]);
function useToken(t){
  const old=process.env.TELEGRAM_BOT_TOKEN;
  process.env.TELEGRAM_BOT_TOKEN='synthetic-token-never-sent';
  t.after(()=>{if(old===undefined)delete process.env.TELEGRAM_BOT_TOKEN;else process.env.TELEGRAM_BOT_TOKEN=old;});
}
test('story catalogue uses real latest stream, gift quantities, deduped known-time donation totals and no names/messages', t=>{
  useToken(t);
  const a=channel(),b=channel(),now=Date.now(),from=now-3600000,to=now-10000;
  db.prepare('INSERT INTO stream_sessions(channel_id,started_at,ended_at,peak_viewers) VALUES(?,?,?,?)').run(a,from,to,25);
  db.prepare('INSERT INTO stream_sessions(channel_id,started_at,ended_at,peak_viewers) VALUES(?,?,?,?)').run(b,from,to,999);
  const addEvent=db.prepare('INSERT INTO events(channel_id,type,username,amount,created_at) VALUES(?,?,?,?,?)');
  for(const [type,amount] of [['sub',3],['renew',2],['gift',5],['gift',2],['follow',0],['raid',4]])addEvent.run(a,type,'hidden_event_name',amount,from+5000);
  addEvent.run(b,'gift','other_channel',1000,from+5000);
  const addDon=db.prepare('INSERT INTO donations(channel_id,external_id,donor,amount,message,created_at,time_known,currency,source) VALUES(?,?,?,?,?,?,?,?,?)');
  addDon.run(a,'story_don_1','hidden_name',100,'private@example.invalid',from+1000,1,null,'donofa');
  addDon.run(a,'story_don_2','hidden_name',100,null,from+1000,1,null,'donofa');
  addDon.run(a,'story_don_3','hidden_name',250,'private message',from+9000,1,'USD','foreign');
  addDon.run(a,'story_don_4','hidden_name',777,'unknown time',from+12000,0,null,'donofa');
  addDon.run(a,'story_don_5','hidden_name',888,'old',from-1,1,null,'reymit');
  addDon.run(b,'other','other_channel',9000,'other',from+1000,1,null,'donofa');
  const out=story.storyCatalog(a,now);
  assert.equal(out.latest.peak,25);
  assert.equal(out.latest.subs,1);
  assert.equal(out.latest.renewals,1);
  assert.equal(out.latest.gifts,7);
  assert.equal(out.latest.donations,2);
  assert.equal(out.latest.amount,350);
  assert.equal(out.latest.approximate,true);
  assert.equal(out.donations.length,4);
  assert.equal(out.donations.find(d=>d.amount===777).at,null);
  assert.equal(out.donations.find(d=>d.amount===250).approximate,true);
  const encoded=JSON.stringify(out);
  for(const privateValue of ['hidden_name','hidden_event_name','private@example.invalid','other_channel','story_don_1'])assert.ok(!encoded.includes(privateValue));
  assert.equal(story.storyCatalog(channel(),now).latest,null);
  assert.equal(out.events.length,6);
  assert.ok(out.events.some(e=>e.type==='gift'&&e.amount===5));
  assert.equal(out.telegram.available,false);
});

test('send story accepts valid media only and refuses groups, wrong owner, admin view-as, mod, changed private chat', async t=>{
  useToken(t);
  const a=channel(),b=channel(),c=channel();
  link(a,-8850101,8850101);link(b,8850102,8850103);link(c,8850104);
  assert.equal(story.deliveryStatus(a).available,false);assert.equal(story.deliveryStatus(b).available,false);
  assert.deepEqual(story.deliveryStatus(c),{available:true,reason:''});
  const calls=[];
  const mock=async(url,options)=>{
    calls.push(url);
    assert.ok(url.endsWith('/sendDocument'));
    assert.equal(options.body.get('chat_id'),'8850104');
    assert.ok(options.body.get('document').size>0);
    return new Response(JSON.stringify({ok:true,result:{message_id:1,chat:{id:8850104,type:'private'}}}),{status:200});
  };
  for(const req of [
    {role:'owner',channel:{id:a}},
    {role:'owner',channel:{id:b}},
    {role:'moderator',channel:{id:c}},
    {role:'admin',channel:{id:c}},
    {role:'owner',channel:{id:c},tgUser:{id:999}},
    {role:'owner',channel:{id:c},storyDelivery:'8850999'},
  ])await assert.rejects(story.sendStory(req,'image/png',png(),mock));
  const own={role:'owner',channel:{id:c},tgUser:{id:8850104}};
  await assert.rejects(story.sendStory(own,'image/png',Buffer.alloc(33),mock));
  await assert.rejects(story.sendStory(own,'image/svg+xml',png(),mock));
  assert.equal(calls.length,0);
  assert.equal((await story.sendStory(own,'image/png',png(),mock)).ok,true);
  assert.equal((await story.sendStory(own,'video/webm',webm(),mock)).ok,true);
  assert.equal(calls.length,2);
  const wrong=async()=>new Response(JSON.stringify({ok:true,result:{message_id:2,chat:{id:8850105,type:'private'}}}),{status:200});
  await assert.rejects(story.sendStory(own,'image/png',png(),wrong),e=>e.httpStatus===502);
  await assert.rejects(story.sendStory(own,'video/webm',webm(),()=>Promise.reject(new Error('offline'))),e=>e.httpStatus===502);
});

test('authenticated binary upload through actual assistant route sends only to active channel private link', async t=>{
  useToken(t);
  const a=channel(),b=channel();
  link(a,8850201);link(b,8850202);
  const app=express();
  app.use(express.json({limit:'32kb'}));app.use('/api',api);
  app.use((e,req,res,next)=>res.status(e.httpStatus||e.status||500).json({message:e.message}));
  const server=app.listen(0,'127.0.0.1');t.after(()=>server.close());
  await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  const realFetch=globalThis.fetch;
  const deliveries=[];
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    if(String(url).startsWith(origin))return realFetch(url,options);
    assert.ok(String(url).endsWith('/sendDocument'));
    const chat_id=options.body.get('chat_id');
    deliveries.push(chat_id);
    return new Response(JSON.stringify({ok:true,result:{message_id:1,chat:{id:Number(chat_id),type:'private'}}}),{status:200});
  });
  const headers={cookie:'pb_session='+session.createSession(a),origin, 'content-type':'image/png','x-patogh-channel':String(a)};
  const out=await realFetch(origin+'/api/assistant/story',{headers:{cookie:headers.cookie}});
  assert.equal(out.status,200);
  assert.equal((await out.json()).telegram.available,true);
  const route=origin+'/api/assistant/story/telegram';
  const refused=await realFetch(route,{method:'POST',headers:{...headers,'x-patogh-channel':String(b)},body:png()});
  assert.equal(refused.status,409);
  const guest=await realFetch(route,{method:'POST',headers:{'content-type':'image/png',origin},body:png()});
  assert.equal(guest.status,401);
  const wrongType=await realFetch(route,{method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify({chat_id:8850202})});
  assert.equal(wrongType.status,415);
  const accepted=await realFetch(route+'?chat_id=8850202',{method:'POST',headers,body:png()});
  assert.equal(accepted.status,200);
  assert.equal((await accepted.json()).ok,true);
  assert.deepEqual(deliveries,['8850201']);
});
