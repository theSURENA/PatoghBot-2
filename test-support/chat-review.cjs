const {chromium}=require('playwright-core');
const app=require('express')(),server=require('http').createServer(app);
const {settings}=require('../public/widget-engine/registry.mjs');
const {collectionFor,chooseDesign}=require('../app-src/src/pages/widgetStudio/design/themes.mjs');
const {flows,flowFor}=require('../public/widget-flow/presets.mjs');
const styles=collectionFor('W09').slice(0,9).map(t=>{
 const c=chooseDesign('W09',settings('W09'),t);
 c.options.limit=3;c.title='';c.width=440;c.height=296;c.textSize=26;c.layout.timestamps=false;c.layout.intensity='cinematic';
 return {kind:'W09',config:c,muted:true,eventType:'chat',name:flows[flowFor(t.id)][0]};
});
app.get('/',(req,res)=>res.send(`<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:d;src:url('/fonts/Dastkhat-widget.woff2')}
*{box-sizing:border-box}
body{margin:0;direction:rtl;font:22px d;color:#faf8ff;background:radial-gradient(ellipse at top,#2b2b46,#0e0e19 78%);padding:0 36px}
header{height:94px;display:flex;align-items:center;justify-content:space-between;font-size:36px;font-weight:bold}
code{font:600 19px monospace;direction:ltr;letter-spacing:3px;color:#acf3db}
section{display:grid;grid-template-columns:repeat(3,1fr);gap:10px 24px}
article{border-top:1px solid #ffffff27;position:relative;display:grid;grid-template-rows:39px 296px}
span{display:flex;align-items:center;color:#c5c6e0;font-size:23px;padding-right:15px}
iframe{width:440px;height:296px;border:0}
</style><header>ورود پیام‌های چت<code>PATOGH / CHAT</code></header><section></section>`));
app.use(require('express').static('public'));
(async()=>{let b;try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 b=await chromium.launch({executablePath:process.env.CHROME_BIN});
 const p=await b.newPage({viewport:{width:1440,height:1120}});p.setDefaultTimeout(7500);
 p.on('pageerror',err=>console.log('Frame error',err.message));
 const epoch=new Date('2026-01-01T00:00:00Z');
 await p.clock.install({time:epoch});
 await p.goto('http://127.0.0.1:'+server.address().port);
 await p.evaluate(async arr=>{
  await Promise.all(arr.map(data=>new Promise(resolve=>{
    const f=document.createElement('iframe'),a=document.createElement('article'),s=document.createElement('span');
    s.textContent=data.name;a.append(s,f);document.querySelector('section').append(a);
    f.onload=()=>{f.draw=n=>f.contentWindow.postMessage({...data,test:n>0,sequence:n,chatText:['','چه شروع خوبی!','تا آخر این دست هستم 🔥','چت آماده‌ست؟','GG ✨','این یکی رو ببریم','وقت یه دست دیگه‌ست!'][n]},location.origin);f.draw(0);resolve()};
    f.src='/widget-engine/?sandbox=demo'
  })));
 },styles);
 await p.waitForFunction(()=>[...document.querySelectorAll('iframe')].every(f=>f.contentDocument.querySelector('.chat-line')));
 await p.evaluate(()=>Promise.all([...document.querySelectorAll('iframe')].map(f=>f.contentDocument.fonts.ready.then(()=>true))));
 await p.clock.pauseAt(new Date(epoch.getTime()+20000));
 await p.evaluate(()=>document.querySelectorAll('iframe').forEach(f=>{const style=f.contentDocument.createElement('style');style.textContent='b{display:none!important}';f.contentDocument.head.append(style)}));
 const sequence={11:1,50:2,90:3,123:4,146:5,187:6};
 for(let i=0;i<228;i++){
   if(sequence[i])await p.evaluate(n=>document.querySelectorAll('iframe').forEach(f=>f.draw(n)),sequence[i]);
   await p.clock.runFor(i%3===0?34:33);
   await p.evaluate(i=>document.querySelectorAll('iframe').forEach(f=>{
     for(const a of f.contentDocument.getAnimations()){
       if(!a.__start)a.__start=i+1;
       a.pause();a.currentTime=(i+1-a.__start)*1000/30;
       if(a.currentTime>=a.effect.getComputedTiming().endTime){a.finish();}
     }
   }),i);
   await p.screenshot({path:'proof/'+String(i).padStart(3,'0')+'.jpg',type:'jpeg',quality:90});
 }
 console.log('Captured 228 frames');
}finally{await b?.close();server.closeAllConnections();server.close()}})()
