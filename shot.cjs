const {chromium}=require('playwright-core'),http=require('http'),assert=require('node:assert/strict');
const {collectionFor,chooseDesign}=require('./app-src/src/pages/widgetStudio/design/themes.mjs');
const {settings}=require('./public/widget-engine/registry.mjs');
const themes=collectionFor('W09').filter(t=>t.companion);
const app=require('express')();
app.get('/',(req,res)=>res.send(`<!doctype html><html dir=rtl lang=fa><style>@font-face{font-family:p;src:url('/fonts/Dastkhat-widget.woff2')}*{box-sizing:border-box}body{margin:0;color:white;background:#100e18;font:24px p;padding:26px}header{display:flex;justify-content:space-between;align-items:center;margin-bottom:24px;font-size:30px}b{font:600 16px monospace;letter-spacing:4px;color:#ffba65}section{display:grid;grid-template-columns:repeat(4,1fr);gap:18px}article{background:linear-gradient(130deg,#382940,#15182c 70%);border-radius:24px;padding:8px;overflow:hidden}figure{position:relative;height:432px;margin:0;overflow:hidden}iframe{position:absolute;border:0;width:400px;height:800px;top:50%;left:50%;transform:translate(-50%,-50%)}footer{display:flex;justify-content:space-between;background:#15131f;border-radius:16px;padding:9px 18px;font-size:23px;align-items:center}small{color:#d1b3df;font-size:18px}</style><header>پاتوق ⁄ چت زنده · نمایش آزمایشی<b>PATOGH / CHAT STUDIO</b></header><section></section></html>`));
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
 const page=await browser.newPage({viewport:{width:1706,height:700}});page.setDefaultTimeout(7500);page.on('pageerror',err=>console.log('pageerror',err.message));
 for(let k=0;k<5;k++){
  await page.goto(host);
  const items=themes.slice(k*4,k*4+4).map(t=>[t.nameFa,t.group,chooseDesign('W09',settings('W09'),t)]);
  await page.evaluate(items=>{for(const [n,g,config] of items){
   const el=document.createElement('article');
   el.innerHTML='<figure><iframe></iframe></figure><footer><span></span><small></small></footer>';
   el.querySelector('span').textContent=n;el.querySelector('small').textContent=g;
   const f=el.querySelector('iframe');
   f.onload=()=>f.contentWindow.postMessage({kind:'W09',config,muted:true},location.origin);
   f.src='/widget-engine/?sandbox=demo';document.querySelector('section').append(el);
  }},items);
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('iframe')).every(f=>f.contentDocument.querySelectorAll('.chat-line').length===3));
  await page.waitForTimeout(800);
  const bounds=await page.locator('section').boundingBox();
  await page.screenshot({path:'screens/Chat-'+(k+1)+'.png',clip:{x:0,y:0,width:1706,height:Math.round(bounds.y+bounds.height+26)}});
 }
 await page.goto(host+'/widget-engine/#'+'x'.repeat(43),{waitUntil:'domcontentloaded'});await page.waitForTimeout(250);send(packet(1));await page.waitForSelector('.chat-line');await page.evaluate(()=>window.first=document.querySelector('.chat-line'));
 send(packet(1));send(packet(2));await page.waitForTimeout(120);assert.equal(await page.locator('.chat-line').count(),2);assert.ok(await page.evaluate(()=>window.first.isConnected));
 const before=Date.now();for(let i=3;i<=102;i++)send(packet(i));await page.waitForFunction(()=>document.querySelector('.chat-line:last-child .chat-message')?.textContent.endsWith('102'));console.log('100 lines last visible ms',Date.now()-before,'count',await page.locator('.chat-line').count());
 const wait=async n=>{for(let i=0;i<60&&connections<n;i++)await page.waitForTimeout(50);assert.ok(connections>=n)};
 const t=Date.now();stream.end();await wait(2);await page.waitForTimeout(80);
 console.log('recovery ms',Date.now()-t);assert.ok((await page.locator('.chat-line').count())>0);
 await page.evaluate(()=>dispatchEvent(new Event('offline')));await page.evaluate(()=>dispatchEvent(new Event('online')));await wait(3);
 send({type:'heartbeat',revision:4});await wait(4);console.log('revision gap recovered');
 deny=true;stream.end();await page.evaluate(()=>dispatchEvent(new Event('online')));await wait(5);await page.waitForTimeout(950);assert.equal(connections,5);assert.ok(await page.locator('main').isHidden());console.log('401 stopped');
}finally{await browser?.close();server.closeAllConnections();server.close()}})()
