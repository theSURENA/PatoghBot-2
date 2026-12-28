const test=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const express=require('express');
const {once}=require('node:events');
test('raid helper sends once after the grace period and leaves a nonempty composer untouched', {timeout:30000}, async t=>{
  const owner='demo_test_owner',target='demo_test_destination';
  const app=express();
  app.use('/app',express.static('public/app'));
  app.use('/api',(req,res)=>{
    if(req.path==='/me')return res.json({authenticated:true,role:'owner',channel:{slug:owner},account_connected:true,settings:{bot_mod_status:'verified'}});
    if(req.path==='/raids')return res.json({owner,checked_at:Date.now(),stale:false,items:[{slug:target,viewers:10,title:'پخش تست',category:'بازی'}]});
    res.json({items:[],widgets:[],counters:{},chat:[],status:{}});
  });
  app.get('/popout/:channel/chat',(_,res)=>res.send('<div contenteditable="true"></div>'));
  const server=app.listen(0,'127.0.0.1');
  await once(server,'listening');t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1250,height:875}});
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await page.goto(origin+'/app/#/raids');
  await page.evaluate(()=>{
    window.sent=[];
    window.chrome ??= {}; window.chrome.runtime={sendMessage:async msg=>{window.sent.push(msg);return 'submitted'}};
  });
  await page.addScriptTag({path:'extras/patogh-raid/panel.js'});
  const go=page.locator('button[data-raid-go]');
  await go.click();
  await page.keyboard.press('Escape');
  await page.locator('dialog[open]').waitFor({state:'hidden'});
  assert.deepEqual(await page.evaluate(()=>window.sent),[]);
  const start=Date.now();
  await go.click();
  if (process.env.PB_SCREEN_DIR) await page.screenshot({path:process.env.PB_SCREEN_DIR+'/raid-grace.png'});
  await page.getByText(/فرمان در چت وارد شد/).waitFor({timeout:9500});
  assert.ok(Date.now()-start>=5000);
  const sent=await page.evaluate(()=>window.sent);
  assert.deepEqual(sent,[{type:'raid',owner,target}]);
  for(const initial of ['','draft']){
    await page.goto(origin+'/popout/'+owner+'/chat');
    await page.evaluate(text=>{
      const field=document.querySelector('[contenteditable]');
      field.textContent=text;window.commands=[];
      field.addEventListener('keydown',e=>{if(e.key==='Enter'){window.commands.push(field.innerText);field.textContent=''}});
      window.chrome ??= {}; window.chrome.runtime={id:'mock',onMessage:{addListener:cb=>window.receive=cb}};
    },initial);
    await page.addScriptTag({path:'extras/patogh-raid/chat.js'});
    const answer=await page.evaluate(msg=>new Promise(resolve=>window.receive(msg,{id:'mock'},resolve)),sent[0]);
    assert.equal(answer,initial?'manual':'submitted');
    assert.deepEqual(await page.evaluate(()=>window.commands),initial?[]:['/raid '+target]);
    assert.equal(await page.locator('[contenteditable]').textContent(),initial);
  }
});
