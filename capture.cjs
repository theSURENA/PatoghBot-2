const {chromium}=require('playwright-core');
const app=require('express')(),server=require('http').createServer(app);
const {settings}=require('./public/widget-engine/registry.mjs');
const {collectionFor,chooseDesign}=require('./app-src/src/pages/widgetStudio/design/themes.mjs');
const all=collectionFor('W05');
const picks=['ember','wavegoal','storm','solar','rank','seeds','abyss','zone'];
const styles=picks.map(key=>{
 const t=all.find(t=>t.key===key||t.id==='art-'+key||t.id==='art-game-'+key)||all.find(t=>t.id==='studio-ruby');
 const c=chooseDesign('W05',settings('W05'),t);
 c.options.remaining=false;
 if(key==='seeds')c.layout.instrument=key;
 return {kind:'W05',config:c,muted:true,name:key==='seeds'?'انار':t.nameFa};
});
app.get('/',(req,res)=>res.send(`<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:d;src:url('/fonts/Dastkhat-widget.woff2')}
*{box-sizing:border-box}
body{margin:0;direction:rtl;font:22px d;color:#faf8ff;background:radial-gradient(ellipse at top,#2b2b46,#0e0e19 78%);padding:0 36px}
header{height:94px;display:flex;align-items:center;justify-content:space-between;font-size:33px;font-weight:bold}
code{font:600 19px monospace;direction:ltr;letter-spacing:3px;color:#ffbd66}
section{display:grid;grid-template-columns:repeat(2,1fr);gap:10px 24px}
article{border-top:1px solid #ffffff27;position:relative;display:grid;grid-template-rows:32px 120px}
span{display:flex;align-items:center;color:#c5c6e0;font-size:18px;padding-right:24px}
iframe{width:600px;height:120px;border:0}
</style><header>ریتم حمایت‌ها<code>PATOGH / GOALS</code></header><section></section>`));
app.use(require('express').static('public'));
(async()=>{let b;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 b=await chromium.launch({executablePath:process.env.CHROME_BIN});
 const p=await b.newPage({viewport:{width:1296,height:756}});p.setDefaultTimeout(7500);
 p.on('pageerror',err=>console.log('Frame error',err.message));
 const epoch=new Date('2026-01-01T00:00:00Z');
 await p.clock.install({time:epoch});
 await p.goto('http://127.0.0.1:'+server.address().port);
 await p.evaluate(async arr=>{
  await Promise.all(arr.map(data=>new Promise(resolve=>{
    const f=document.createElement('iframe'),a=document.createElement('article'),s=document.createElement('span');
    s.textContent=data.name;a.append(s,f);document.querySelector('section').append(a);
    f.onload=()=>{f.draw=n=>f.contentWindow.postMessage({...data,goalPercent:n},location.origin);f.draw(0);resolve()};
    f.src='/widget-engine/?sandbox=demo'
  })));
 },styles);
 await p.waitForFunction(()=>[...document.querySelectorAll('iframe')].every(f=>f.contentDocument.querySelector('.fund-track')));
 await p.evaluate(()=>Promise.all([...document.querySelectorAll('iframe')].map(f=>f.contentDocument.fonts.ready.then(()=>true))));
 await p.clock.pauseAt(new Date(epoch.getTime()+20000));
 const sequence={6:14,39:32,74:45,94:53,103:63,145:84,183:100};
 for(let i=0;i<228;i++){
   if(sequence[i])await p.evaluate(n=>document.querySelectorAll('iframe').forEach(f=>f.draw(n)),sequence[i]);
   await p.clock.runFor(i%3===0?34:33);
   await p.evaluate(i=>document.querySelectorAll('iframe').forEach(f=>{
     for(const a of f.contentDocument.getAnimations()){
       if(!a.__start)a.__start=i+1;
       a.pause();a.currentTime=(i+1-a.__start)*1000/30;
     }
   }),i);
   await p.screenshot({path:'motion/'+String(i).padStart(3,'0')+'.jpg',type:'jpeg',quality:90});
 }
 console.log('Captured 228 frames');
}finally{await b?.close();server.closeAllConnections();server.close()}})()
