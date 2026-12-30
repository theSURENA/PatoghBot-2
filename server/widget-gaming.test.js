const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {gzipSync}=require('node:zlib');
const {collectionFor,chooseDesign}=require('../app-src/src/pages/widgetStudio/design/themes.mjs');
const {settings,registry}=require('../public/widget-engine/registry.mjs');
const {accepts}=require('../public/widget-engine/catalog.mjs');
const {artFor,gameEditions}=require('../public/widget-engine/collection.mjs');
const {userRole,suppress}=require('../public/widget-gaming/effects.mjs');
const {instrument}=require('../public/widget-gaming/instruments.mjs');
const {gameMeter,emblem}=require('../public/widget-gaming/graphics.mjs');

test('gaming motion, emblem and progress exist for every edition and every registered kind',t=>{
  const prior=global.document;
  global.document={createElementNS(){return {dataset:{},setAttribute(){}}}};
  t.after(()=>{global.document=prior});
  const css=fs.readFileSync(require.resolve('../public/widget-gaming/arena.css'),'utf8');
  const paths=new Set();
  let count=0;
  for(const theme of gameEditions){
    assert.ok(css.includes('@keyframes arrive-'+theme.key+'{'));
    const path=emblem(theme.key).innerHTML;
    assert.ok(!path.includes('undefined'));
    paths.add(path);
    const samples=[0,65,100,125].map(v=>{
      let el;gameMeter({append(x){el=x}},theme.key,v);
      assert.equal(+el.dataset.progress,Math.min(100,v));
      assert.doesNotMatch(el.innerHTML,/undefined|NaN/);
      return el.innerHTML;
    });
    assert.equal(new Set(samples).size,3);
  }
  assert.equal(paths.size,27);
  for (const id of registry.keys()){
    const themes=collectionFor(id).filter(t=>t.gaming);
    if(['W09','W38','W01','W05'].includes(id))assert.equal(themes.length,27);
    for(const theme of themes){
      assert.ok(artFor(id,theme.id));
      const config=chooseDesign(id,settings(id),theme);
      Object.assign(config.layout,{intensity:'cinematic',artwork:'image:'+'a'.repeat(32),highlightRole:true,chatGap:12});
      assert.deepEqual(settings(id,JSON.parse(JSON.stringify(config)),true),config);
      count++;
    }
  }
  t.diagnostic(count+' compatible sources');
});
test('independent timer roles and no arbitrary media paths',()=>{
  for(const [id,name] of [['W17a','countface'],['W17b','marathon'],['W17c','splits'],['W17d','clockwork'],['W21','goblet'],['W23','deckmix'],['W18','crawl']]){
    const c=settings(id);
    assert.equal(instrument(id,c),name);
    const ref='image:'+'a'.repeat(32);
    for(const artwork of ['image:../other',[ref],true,0,null]){
      c.layout.artwork=artwork;
      assert.throws(()=>settings(id,c,true));
    }
    for(const artwork of ['', 'none',ref]){
      c.layout.artwork=artwork;
      assert.equal(settings(id,c,true).layout.artwork,artwork);
    }
  }
});
test('rain ignores malformed tokens and normal text, accepts emoji clusters and emotes',()=>{
  const c=settings('W16');
  for(const message of ['سلام، GG!','[emote:23:', '[emote:x:hi]', '2', '🇮'])
    assert.equal(accepts('W16',c,{kind:'chat',message}),false);
  for(const message of ['[emote:123:wave]', '🇮🇷','سلام 👩🏽‍💻','2️⃣'])
    assert.equal(accepts('W16',c,{kind:'chat',message}),true);
});
test('chat tip is opt-in, role hints cannot grant moderation and text cannot pose as badges',()=>{
  const c=settings('W09'),evt={kind:'donation',amount:{value:200,currency:'IRT'},source:'finance'};
  assert.equal(accepts('W09',c,evt),false);
  c.layout.showTips=true;
  assert.equal(accepts('W09',c,evt),true);
  assert.equal(accepts('scene',{enabled:true,layers:[{kind:'W09',config:c}]},evt),false);
  for(const [badge,title] of [['vip','VIP'],['moderator','مدیر'],['broadcaster','استریمر'],['subscriber','ساب']])
    assert.equal(userRole({actor:{badges:[badge]}}),title);
  assert.equal(userRole({message:'vip',actor:{displayName:'مدیر'}}),'');
  assert.ok(suppress({actor:{badges:['bot']}},{hideBot:true}));
  assert.ok(suppress({actor:{badges:['system']}},{hideSystem:true}));
});
test('creator overlays stay local and lightweight',t=>{
  let bytes=0;
  for(const file of fs.readdirSync('public/widget-gaming')){
    const data=fs.readFileSync('public/widget-gaming/'+file);
    assert.doesNotMatch(data.toString(),/fetch\(|new WebSocket|https?:\/\/(?!www\.w3\.org\/2000\/svg)/i);
    bytes+=gzipSync(data).length;
  }
  t.diagnostic(bytes+' bytes compressed');
  assert.ok(bytes<22000);
});

test('guest streamer role has its own independent badge switch and cannot imply moderation',()=>{
  const {chatBadges,userRole}=require('../public/widget-gaming/effects.mjs');
  const event={actor:{badges:['guest_streamer','subscriber']},operator:false};
  assert.equal(userRole(event),'استریمر مهمان');
  assert.deepEqual(chatBadges(event,{roles:true}).map(b=>b.key),['guest_streamer','subscriber']);
  assert.deepEqual(chatBadges(event,{roles:true,showGuestStreamer:false}).map(b=>b.key),['subscriber']);
  assert.deepEqual(chatBadges(event,{roles:false,showGuestStreamer:true}).map(b=>b.key),['guest_streamer']);
  assert.deepEqual(chatBadges({...event,actor:{badges:['bot','guest_streamer']}},{roles:true}).map(b=>b.key),['bot']);
});
