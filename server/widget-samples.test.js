const test = require('node:test');
const assert = require('node:assert/strict');
const {alerts}=require('../public/widget-engine/catalog.mjs');
const {registry,settings}=require('../public/widget-engine/registry.mjs');
const fixture=require('../public/widget-samples/fixtures.mjs');
const at=Date.UTC(2026,11,30,18,24,31);

test('one synthetic event per alert family, with only meaningful amounts and counters',()=>{
  const events=Object.keys(alerts).map((kind,i)=>fixture.sampleEvent(kind,i,at));
  assert.equal(new Set(events.map(e=>e.id)).size,events.length);
  for(const e of events){
    assert.equal(e.source,'test');
    assert.ok(e.id.startsWith('demo-fixture-'));
    assert.equal(e.at,new Date(at).toISOString());
    assert.ok(e.actor.displayName.length>3);
    assert.doesNotMatch(JSON.stringify(e), /https?:\/\/|@\w+|user_id|token|stream_key/i);
  }
  assert.equal(fixture.sampleEvent('sub').months,1);
  assert.ok(fixture.sampleEvent('resub').months>1);
  assert.ok(fixture.sampleEvent('raid').count>1);
  assert.equal(fixture.sampleEvent('giftsub').count,1);
  assert.ok(fixture.sampleEvent('giftsub_bulk').count>1);
  assert.equal(fixture.sampleEvent('follow').amount,undefined);
  assert.notEqual(fixture.sampleEvent('donation',0).amount.value,fixture.sampleEvent('donation',1).amount.value);
});

test('curated chat has unique names, realistic mixed languages, badge roles and distinct timestamps',()=>{
  const chat=fixture.sampleChat(at,'پیام سفارشی',6);
  assert.equal(chat.length,6);
  assert.equal(chat[0].message,'پیام سفارشی');
  assert.equal(new Set(chat.map(e=>e.actor.displayName)).size,chat.length);
  assert.equal(new Set(chat.map(e=>e.at)).size,chat.length);
  assert.ok(chat[0].operator);
  assert.ok(chat.some(e=>e.actor.badges.includes('subscriber')));
  assert.ok(chat.some(e=>e.actor.badges.includes('vip')));
  assert.ok(chat.some(e=>/[a-z]/i.test(e.message)) && chat.some(e=>/[آ-ی]/.test(e.message)));
  assert.deepEqual(chat.map(e=>Date.parse(e.at)),chat.map(e=>Date.parse(e.at)).sort((a,b)=>b-a));
});

test('sample event feeds respect selected event and positive amount filters',()=>{
  const mixed=fixture.sampleFeed({event:'همه',limit:8},at);
  assert.ok(new Set(mixed.map(e=>e.kind)).size>4);
  const follows=fixture.sampleFeed({event:'فالو',limit:4},at);
  assert.equal(follows.length,4);
  assert.ok(follows.every(e=>e.kind==='follow'));
  assert.ok(fixture.sampleFeed({event:'همه',minimum:350000}).every(e=>e.kind==='donation'&&e.amount.value>=350000));
  assert.deepEqual(fixture.sampleFeed({event:'فالو',minimum:100}),[]);
});

test('reports and polls represent a coherent fictional session, no fabricated live data',()=>{
  const top=fixture.sampleReport({label:'برترین حامیان',period:'ماه',limit:8});
  const total=fixture.sampleReport({label:'مجموع حمایت',period:'ماه'})[0];
  assert.equal(total.amount,top.reduce((sum,item)=>sum+item.amount,0));
  assert.equal(total.count,top.reduce((sum,item)=>sum+item.count,0));
  assert.equal(fixture.sampleReport({label:'آخرین حمایت'}).length,1);
  assert.equal(fixture.sampleReport({label:'بزرگ‌ترین حمایت'}).length,1);
  assert.ok(top[0].amount>=top[1].amount);
  const poll=fixture.samplePoll(['گزینهٔ اول','گزینهٔ دوم'],'mid');
  assert.notEqual(poll[0].label,'گزینهٔ اول');
  assert.ok(poll.every(x=>x.votes>0));
  assert.equal(poll.reduce((sum,x)=>sum+x.percent,0),100);
  assert.ok(fixture.samplePoll(['A','B'],'start').every(x=>x.votes===0&&x.percent===0));
  assert.deepEqual(fixture.samplePoll(['تیم اول','تیم دوم'],'mid').map(x=>x.label),['تیم اول','تیم دوم']);
});

test('every widget can select a local sample without changing its config',()=>{
  for(const kind of registry.keys()){
    const c=settings(kind);
    const before=JSON.stringify(c);
    const event=fixture.sampleForWidget(kind,'donation',2,at,c.options);
    assert.equal(event.source,'test');
    assert.equal(JSON.stringify(c),before);
  }
  const song=fixture.sampleForWidget('W23','donation',0,at,{list:''});
  assert.equal(song.kind,'song');
  assert.match(song.message,/خیالی/);
  assert.ok(!song.amount);
  assert.equal(fixture.sampleForWidget('W23','follow',0,at,{list:'متن کاربر'}).message,'متن کاربر');
  assert.equal(fixture.sampleForWidget('W04','follow',0,at,{minimum:800000}).amount.value,800000);
  const timer=settings('W17a');
  timer.options.trigger='دستی';
  const before=JSON.stringify(timer);
  const sample=fixture.sampleTimerConfig(timer,'mid');
  assert.ok(sample.options.elapsed>0);
  assert.equal(JSON.stringify(timer),before);
});
