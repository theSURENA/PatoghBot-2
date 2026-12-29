const {chromium}=require('playwright-core'),fs=require('fs'),assert=require('node:assert/strict');
const {collectionFor,chooseDesign}=require('./app-src/src/pages/widgetStudio/design/themes.mjs');
const {settings}=require('./public/widget-engine/registry.mjs');
const app=require('express')(),server=require('http').createServer(app);
app.get('/',(req,res)=>res.send('<!doctype html><meta charset=utf-8><style>@font-face{font-family:d;src:url(/fonts/Dastkhat-widget.woff2)}*{box-sizing:border-box}body{margin:0;background:#111320;color:#ffca75;font:20px d;display:grid;grid-template-columns:repeat(2,620px);gap:8px;padding:12px}article{padding:9px;background:#282c3a;border-radius:12px}iframe{display:block;width:600px;height:120px;border:0}span{font:13px monospace;color:#bbc1d3;float:left}</style><body dir=rtl>'));
app.use(require('express').static('public'));
let send;
const config=(t,k='W05')=>chooseDesign(k,settings(k),t);
let themes=collectionFor('W05');
const gaming=themes.filter(t=>t.gaming);
const presets=themes.map(t=>({name:t.nameFa,id:t.id,config:config(t)}));
for(const key of ['seeds','orbital','ridge']){const c=config(themes.find(t=>t.id===(key==='seeds'?'studio-ruby':'art-game-clutch')));c.layout.instrument=key;presets.unshift({name:{seeds:'انار دانه‌دانه',orbital:'مدار کامل',ridge:'موج ارتفاع'}[key],id:key,config:c})}
app.get('/api/widget-source/events',(req,res)=>{
 res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'});
 send=m=>res.write('data: '+JSON.stringify(m)+'\r\n\r\n');
 send({type:'snapshot',config:config(gaming[0]),total:180000,revision:1,kind:'W05'});
});
(async()=>{let browser;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const host='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
 const p=await browser.newPage({viewport:{width:1276,height:1100}});p.setDefaultTimeout(7500);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404'))errors.push(m.text().slice(0,150))});
 const reports=[];
 for(let i=0;i<presets.length;i+=12){
  await p.goto(host);
  await p.evaluate(async arr=>{await Promise.all(arr.map(t=>new Promise(resolve=>{
    const a=document.createElement('article'),f=document.createElement('iframe'),s=document.createElement('span');
    s.textContent=t.id;a.append(s,t.name,f);document.body.append(a);
    f.onload=()=>{f.contentWindow.postMessage({kind:'W05',config:t.config,muted:true,goalPercent:65},location.origin);resolve()};
    f.src='/widget-engine/?sandbox=demo'
  })))},presets.slice(i,i+12));
  await p.waitForFunction(()=>[...document.querySelectorAll('iframe')].every(f=>f.contentDocument.querySelector('main[data-plot]')));
  await p.waitForTimeout(970);
  const inspect=()=>p.evaluate(()=>[...document.querySelectorAll('iframe')].map(f=>{
    const d=f.contentDocument,m=d.querySelector('main'),c=d.querySelector('#card'),b=d.querySelector('.visual'),r=b.getBoundingClientRect(),s=d.querySelector('#sub').textContent;
    return {id:f.parentNode.querySelector('span').textContent,size:parseFloat(m.style.fontSize),plot:m.dataset.plot,w:r.width,h:r.height,overflow:[c.scrollWidth-c.clientWidth,c.scrollHeight-c.clientHeight],s,pc:b.dataset.percent,actual:b.firstElementChild?.dataset.progress,anim:d.getAnimations().length};
  }));
  const r=await inspect();reports.push(...r);
  if(!i)assert.equal(await p.frames().find(f=>f.url().includes('sandbox=demo')).locator('.fund-track').count(),1);
  console.log('sheet',i,JSON.stringify(r.map(t=>[t.id,t.size,Math.round(t.w),Math.round(t.h)])));
  await p.screenshot({path:'proof/goals-'+i+'.png',fullPage:true});
  for(const n of [0,100,125]){
    await p.evaluate(({arr,n})=>[...document.querySelectorAll('iframe')].forEach((f,j)=>f.contentWindow.postMessage({kind:'W05',config:{...arr[j].config,reducedMotion:'on'},muted:true,goalPercent:n},location.origin)),{arr:presets.slice(i,i+12),n});
    await p.waitForTimeout(120);
    const status=await inspect();
    for(const t of status.filter(t=>t.actual!=null))assert.equal(+t.actual,Math.min(100,n),t.id);
    if(i===0){
      const wave=await p.evaluate(()=>document.querySelectorAll('iframe')[5].contentDocument.querySelector('.fund-wave').parentElement.getAttribute('transform'));
      console.log('water',n,wave);assert.equal(wave,'translate(0 '+(115-Math.min(100,n)*1.1)+')');
    }
    if(i===0)await p.screenshot({path:'proof/level-'+n+'.png',fullPage:true});
  }
 }
 fs.writeFileSync('proof/layout.json',JSON.stringify(reports));
 console.log('errors',errors.slice(0,6));
 await p.goto(host+'/widget-engine/#'+'x'.repeat(43),{waitUntil:'domcontentloaded'});
 await p.waitForSelector('main[data-plot=rail]');await p.waitForTimeout(900);
 const read=()=>p.evaluate(()=>Number(document.querySelector('.fund-width').getAttribute('width')));
 const initial=await read();send({type:'total',value:720000});await p.waitForTimeout(180);const mid=await read();
 send({type:'total',value:870000});await p.waitForTimeout(40);const next=await read();
 await p.waitForTimeout(980);const final=await read();
 console.log('cursor',initial,mid,next,final);assert.ok(initial<mid&&mid<=next&&next<final&&Math.abs(final-(4+87*4.8))<.1);
 send({type:'total',value:1250000});await p.waitForTimeout(1100);assert.equal(await read(),484);
 console.log('passed all',reports.length);assert.deepEqual(errors,[]);
}finally{await browser?.close();server.closeAllConnections();server.close()}})()
