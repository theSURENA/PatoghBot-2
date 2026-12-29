const {chromium}=require('playwright-core'),http=require('http'),assert=require('node:assert/strict'),fs=require('fs');
const {collectionFor,chooseDesign}=require('./app-src/src/pages/widgetStudio/design/themes.mjs');
const {settings,registry}=require('./public/widget-engine/registry.mjs');
const themes=collectionFor('W09').filter(t=>t.gaming);
const app=require('express')();
app.get('/',(req,res)=>res.send(`<!doctype html><html dir=rtl lang=fa><meta charset=utf-8><style>
@font-face{font-family:p;src:url('/fonts/Dastkhat-widget.woff2')}*{box-sizing:border-box}body{margin:0;color:white;background:#0c0d14;font:22px p;padding:28px}
header{display:flex;justify-content:space-between;align-items:center;margin-bottom:20px;font-size:31px}b{font:600 16px monospace;letter-spacing:3px;color:#feca6e;direction:ltr}section{display:grid;grid-template-columns:420px 420px 610px;gap:18px}
article{background:#141623;border:1px solid #ffffff12;overflow:hidden;border-radius:18px}
figure{position:relative;height:485px;margin:0;overflow:hidden;background:#121424 url('/app/widget-arena.svg') center/cover}
article:nth-child(2) figure{background:linear-gradient(#f2fbffdb,#e7eff9d9),url('/app/widget-arena.svg') center/cover}
article:nth-child(n+3) figure{height:220px;background:radial-gradient(circle at top right,#343543,#141623)}
article:nth-child(3) figure+figure{height:168px}
iframe{position:absolute;border:0;width:400px;height:800px;top:50%;left:50%;transform:translate(-50%,-50%)}
footer{color:#d5d3de;padding:10px 18px;font-size:19px}aside{display:flex;gap:32px;align-items:center;margin-top:18px;font-size:20px;color:#dedce5}i{display:inline-block;width:22px;height:22px;border-radius:50%;margin-inline-end:6px}
</style><header>پاتوق ⁄ <span></span><b></b></header><section></section><aside></aside></html>`));
app.use(require('express').static('public'));
let connections=0,stream,deny=false;
const send=data=>stream.write('data: '+JSON.stringify(data)+'\r\n\r\n');
const packet=i=>({type:'activity',event:{id:'qa-'+i,actor:{displayName:'همراه'},source:'platform',kind:'chat',message:'chat-'+i,at:new Date().toISOString()}});
app.get('/api/widget-source/events',(req,res)=>{
 connections++;
 if(deny)return res.sendStatus(401);
 stream=res;res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store'});
 send({type:'snapshot',config:{...chooseDesign('W09',settings('W09'),themes[0]),numerals:'en'},recent:[],revision:1,kind:'W09'})
});
const server=http.createServer(app);
(async()=>{let browser;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const host='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
 const page=await browser.newPage({viewport:{width:1544,height:750}});page.setDefaultTimeout(8500);page.on('pageerror',err=>console.log('pageerror',err.message));
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 const config=(id,t)=>chooseDesign(id,settings(id),t);
 const results=[];
 for(const [i,t] of themes.entries()){
  await page.goto(host);
  const panels=['W09','W09','W01','W05'].map(kind=>({kind,config:config(kind,t),goalPercent:65,muted:true,eventType:'donation'}));
  await page.evaluate(({panels,t,i})=>{
    document.querySelector('header span').textContent=t.nameFa+'  ⁄  '+t.english;
    document.querySelector('header b').textContent='PATOGH    /    '+String(i+1).padStart(2,'0')+'    •    '+t.key.toUpperCase();
    const board=document.querySelector('section');
    for(const [j,o] of panels.entries()){
      const a=j===3?board.lastChild:document.createElement('article');
      const fig=document.createElement('figure'),f=document.createElement('iframe'),label=document.createElement('footer');
      label.textContent=['چت  ⁄  صحنهٔ بازی','چت  ⁄  نور روز','هشدار حمایت','هدف  ⁄  ۶۵ درصد'][j];
      if(j>=2)Object.assign(f.style,{width:'600px',height:j===2?'200px':'120px'});
      f.onload=()=>f.contentWindow.postMessage(o,location.origin);
      f.src='/widget-engine/?sandbox=demo';fig.append(f);a.append(fig,label);if(j!==3)board.append(a);
    }
    const legend=document.querySelector('aside');
    for(const color of [t.dark.bg,t.dark.accent,t.dark.secondary,t.dark.text]){
      const d=document.createElement('i');d.style.background=color;legend.append(d);
    }
    legend.append(t.descriptionFa+'    ·    '+t.gesture+'    ·    '+t.gauge);
  },{panels,t,i});
  await page.waitForFunction(()=>document.querySelectorAll('iframe')[3].contentDocument?.querySelector('.game-meter')&&document.querySelector('iframe').contentDocument?.querySelectorAll('.chat-line').length===3);
  await page.waitForTimeout(680);
  const report=await page.evaluate(()=>[...document.querySelectorAll('iframe')].map(f=>{
    const d=f.contentDocument,card=d.querySelector('#card');
    return [card.scrollWidth-card.clientWidth,card.scrollHeight-card.clientHeight,d.querySelector('main').style.fontSize,d.querySelector('.game-meter')?.dataset.progress||''];
  }));
  console.log('sheet',t.key,JSON.stringify(report));results.push({key:t.key,report});
  await page.screenshot({path:'screens/'+String(i+1).padStart(2,'0')+'-'+t.key+'.png',clip:{x:0,y:0,width:1544,height:715}});
 }
 const variants=[['W05','arcgoal'],['W05','seeds'],['W05','wavegoal'],['W05','thread'],['W05','ridge'],['W05','orbital'],
 ['W17a','countface'],['W17b','marathon'],['W17c','splits'],['W17d','clockwork'],['W17a','flipdigits'],['W23','deckmix'],['W18','crawl'],['W21','goblet'],['W25','trail'],['W34','board'],['W16','bounce'],['W16','shower'],['W16','confetti'],['W17a','digits'],['W18','flipper'],['W23','vinyl'],['W23','tapeplayer'],['W21','flask'],['W21','stack'],['W25','ledger'],['W25','podium'],['W34','chalk']];
 for(const [i,[kind,style]] of variants.entries()){
  await page.goto(host);
  const cfg=config(kind,collectionFor(kind).find(t=>t.key===style)||collectionFor(kind).find(t=>t.key==='clutch')||collectionFor(kind)[0]);
  if(style!=='clockwork')cfg.layout.instrument=style;
  if(kind==='W17c')cfg.options.elapsed=133;
  if(kind==='W17a'||kind==='W17b')cfg.options.elapsed=24;
  if(kind==='W16')cfg.options.particles=28;
  await page.evaluate(({kind,cfg})=>{
    document.body.innerHTML='<iframe></iframe>';document.body.style.background='#1c2134';
    const f=document.querySelector('iframe');
    f.style.width=Math.min(cfg.width,1350)+'px';f.style.height=Math.min(cfg.height,700)+'px';
    f.onload=()=>f.contentWindow.postMessage({kind,config:cfg,muted:true,goalPercent:65},location.origin);
    f.src='/widget-engine/?sandbox=demo'
  },{kind,cfg});
  await page.waitForFunction(()=>document.querySelector('iframe').contentDocument?.querySelector('main[data-kind]'));
  await page.waitForTimeout(kind==='W18'?2400:820);
  await page.locator('iframe').screenshot({path:'screens/tool-'+style+'.png'});
 }
 fs.writeFileSync('screens/layout.json',JSON.stringify(results));
 console.log('page errors',errors);
 assert.deepEqual(errors,[]);
 for(const [width,height] of [[1280,720],[1920,1080],[2560,1440]]){
  await page.setViewportSize({width,height});
  await page.goto('about:blank');await page.goto(host+'/widget-engine/#'+'x'.repeat(43),{waitUntil:'domcontentloaded'});
  await page.waitForSelector('main[data-game=clutch]',{state:'attached'});
  const perf=await page.context().newCDPSession(page);
  await perf.send('Performance.enable');
  const stats=async()=>Object.fromEntries((await perf.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
  const a=await stats();
  await page.evaluate(()=>{
    window.times=[];window.measure=true;
    const frame=n=>{times.push(n);if(measure)requestAnimationFrame(frame)};
    requestAnimationFrame(frame);
  });
  let ms=[];
  for(let j=1;j<=24;j++){
    const start=Date.now();
    send(packet(j));
    await page.waitForFunction(j=>document.querySelector('.chat-line:not(.leaving):last-child .chat-message')?.textContent==='chat-'+j,j);
    ms.push(Date.now()-start);
  }
  const burst=Date.now();for(let j=25;j<125;j++)send(packet(j));
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('.chat-message')).some(el=>el.textContent==='chat-124'));
  const burstMs=Date.now()-burst;
  assert.ok(await page.locator('.chat-line:not(.leaving)').count()<=8);
  await page.waitForTimeout(450);
  const f=await page.evaluate(()=>{measure=false;return (times.length-1)*1000/(times.at(-1)-times[0])});
  const b=await stats();await perf.detach();
  console.log('perf',JSON.stringify({width,roundtrip:ms.sort((a,b)=>a-b),burstMs,frames:f,mainThread:100*(b.TaskDuration-a.TaskDuration)/(b.Timestamp-a.Timestamp),heapMB:b.JSHeapUsedSize/1e6,count:await page.locator('.chat-line').count()}));
 }
 connections=0;
 await page.goto('about:blank');await page.goto(host+'/widget-engine/#'+'x'.repeat(43),{waitUntil:'domcontentloaded'});await page.waitForSelector("main[data-game=clutch]",{state:"attached"});send(packet(1));await page.waitForSelector('.chat-line');await page.evaluate(()=>window.first=document.querySelector('.chat-line'));
 send(packet(1));send(packet(2));await page.waitForTimeout(120);assert.equal(await page.locator('.chat-line').count(),2);assert.ok(await page.evaluate(()=>window.first.isConnected));
 const before=Date.now();for(let i=3;i<=102;i++)send(packet(i));await page.waitForFunction(()=>document.querySelector('.chat-line:last-child .chat-message')?.textContent.endsWith('102'));console.log('100 lines last visible ms',Date.now()-before,'count',await page.locator('.chat-line').count());
 const wait=async n=>{for(let i=0;i<60&&connections<n;i++)await page.waitForTimeout(50);assert.ok(connections>=n)};
 const t=Date.now();stream.end();await wait(2);await page.waitForTimeout(80);
 console.log('recovery ms',Date.now()-t);assert.ok((await page.locator('.chat-line').count())>0);
 await page.evaluate(()=>dispatchEvent(new Event('offline')));await page.evaluate(()=>dispatchEvent(new Event('online')));await wait(3);
 send({type:'heartbeat',revision:4});await wait(4);console.log('revision gap recovered');
 deny=true;stream.end();await page.evaluate(()=>dispatchEvent(new Event('online')));await wait(5);await page.waitForTimeout(950);assert.equal(connections,5);assert.ok(await page.locator('main').isHidden());console.log('401 stopped');
}finally{await browser?.close();server.closeAllConnections();server.close()}})()
