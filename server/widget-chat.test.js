const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {setTimeout:wait}=require('node:timers/promises');
const {settings,registry}=require('../public/widget-engine/registry.mjs');
const {collectionFor,chooseDesign}=require('../app-src/src/pages/widgetStudio/design/themes.mjs');
const themes=collectionFor('W09').filter(t=>t.companion);

test('both chat sources have 20 illustrated designs with distinct ids, CSS and persistent settings',()=>{
  const css=fs.readFileSync(require.resolve('../public/widget-engine/companions.css'),'utf8');
  assert.equal(new Set(themes.map(t=>t.id)).size,20);
  assert.ok(themes.filter(t=>t.tags.includes('دخترونه')).length>=8);
  for(const kind of ['W09','W38']){
    for(const theme of themes){
      const config=chooseDesign(kind,settings(kind),theme);
      assert.equal(settings(kind,config,true).theme,theme.id);
      assert.ok(css.includes('[data-companion='+theme.key+'] .entry.chat-line'));
    }
  }
  assert.ok(!collectionFor('W12').some(t=>t.companion));
});

// Run the actual source module with a synthetic streaming response. Only the DOM
// and network boundary are substituted. Never create an account or a real link.
class Element extends EventTarget{
  constructor(tag){
    super();
    this.tag=tag;this.children=[];this.dataset={};
    this.style={setProperty(k,v){this[k]=v}};
    this.classList=new Set();
    this.clientHeight=this.clientWidth=800;
    this.scrollHeight=this.scrollWidth=100;
  }
  get firstChild(){return this.children[0]||null}
  get nextSibling(){const a=this.parentNode.children;return a[a.indexOf(this)+1]||null}
  get childElementCount(){return this.children.length}
  append(...nodes){for(const node of nodes)this.insertBefore(node,null)}
  prepend(node){this.insertBefore(node,this.firstChild)}
  insertBefore(node,ref){
    if(typeof node==='object')node.parentNode=this;
    this.children.splice(ref?this.children.indexOf(ref):this.children.length,0,node);
  }
  replaceChildren(...nodes){this.children=[];this.append(...nodes)}
  remove(){this.parentNode.children.splice(this.parentNode.children.indexOf(this),1);this.parentNode=null}
  querySelector(sel){
    if(sel.includes(' > ')){const [parent,child]=sel.split(' > ');return this.querySelector(parent)?.children.find(n=>n.tag===child)}
    return this.children.find(n=>n.tag===sel || '.'+n.className===sel) || this.children.map(n=>n.querySelector?.(sel)).find(Boolean)
  }
  getAnimations(){return []}
  animate(){return {}}
}
test('chat coalesces bursts, reuses rows, resumes after a dropped stream and stops on revocation',async t=>{
  const stage=new Element('main'),card=new Element('#card'),copy=new Element('#copy');
  const title=new Element('strong'),sub=new Element('#sub'),glyph=new Element('svg');
  const nodes=[stage,card,copy,title,sub,glyph,...['#custom','#highlight','b','aside','#demo-label'].map(s=>new Element(s))];
  stage.append(card);card.append(copy,glyph);copy.append(title,sub);
  const win=new EventTarget(),doc=new EventTarget();
  Object.assign(doc,{hidden:false,fonts:{ready:Promise.resolve()},createElement:s=>new Element(s),querySelector:s=>nodes.find(n=>n.tag===s)});
  let calls=0,stream,deny=false,frames=0;
  const encoder=new TextEncoder();
  const send=data=>stream.enqueue(encoder.encode('data: '+JSON.stringify(data)+'\r\n\r\n'));
  const config=chooseDesign('W09',settings('W09'),themes[0]);
  config.layout.hideLinks=true;
  config.layout.timestamps=true;
  config.layout.lifetime=0;
  config.numerals='fa';
  config.timeZone='Asia/Tehran';
  const globals={
    window:win,document:doc,innerWidth:400,innerHeight:800,navigator:{onLine:true},
    location:{search:'',hash:'#'+'x'.repeat(43)},addEventListener:win.addEventListener.bind(win),
    requestAnimationFrame:cb=>{frames++;return setImmediate(cb)},matchMedia:()=>({matches:false}),
    fetch:async(url,{signal})=>{
      assert.equal(url,'/api/widget-source/events');calls++;
      if(deny)return new Response(null,{status:401});
      return new Response(new ReadableStream({start(c){
        stream=c;signal.addEventListener('abort',()=>{try{c.close()}catch{}},{once:true});
        send({type:'snapshot',config,kind:'W09',revision:1,recent:[]});
      }}));
    }
  };
  for(const [key,value] of Object.entries(globals)){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]});
  }
  t.after(()=>win.dispatchEvent(new Event('pagehide')));
  const until=async condition=>{
    for(let i=0;i<200;i++){if(condition())return;await wait(10)}
    assert.fail('Timed out waiting for the widget stream');
  };
  const msg=(id,message='پیام')=>send({type:'activity',event:{id:'sample-'+id,kind:'chat',source:'platform',actor:{displayName:'همراه'},message,at:'2026-12-30T20:34:20Z'}});
  await import('../public/widget-engine/render.mjs');
  await until(()=>title.textContent==='منتظر نخستین پیام');
  const rows=copy.querySelector('.visual').children;
  msg(1);await until(()=>rows.length===1);
  const stamp=rows[0].querySelector('.chat-time');
  assert.equal(stamp.textContent,'۰۰:۰۴');
  assert.equal(stamp.dir,'ltr');
  const original=rows[0];msg(1);msg(2);msg(3,'www.example.test');await until(()=>rows.length===2);
  assert.equal(rows[0],original);
  const before=frames;
  for(let i=4;i<104;i++)msg(i,i===103?'<em>تازه</em>':'پیام');
  await until(()=>rows.at(-1)?.children.at(-1)?.textContent==='<em>تازه</em>');
  assert.equal(frames-before,1);assert.equal(rows.length,config.options.limit);
  stream.close();await until(()=>calls===2);await wait(15);
  assert.equal(rows.at(-1).children.at(-1).textContent,'<em>تازه</em>');
  win.dispatchEvent(new Event('offline'));win.dispatchEvent(new Event('online'));
  await until(()=>calls===3);
  send({type:'heartbeat',revision:8});await until(()=>calls===4);
  deny=true;win.dispatchEvent(new Event('online'));await until(()=>stage.hidden);
  win.dispatchEvent(new Event('online'));assert.equal(calls,5);
});
