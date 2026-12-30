require('./offline.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const express = require('express');
const { chromium } = require('playwright-core');

// Deliberately use a local, fictional authenticated fixture; never send chat or
// rotate a token. The production renderer, theme selector, URL and styles run.
test('all 13 dock palettes preserve rendered contrast, focus, and private URL settings', {timeout:60000}, async t=>{
  const themes = [
    ['amber-glass','شیشه‌ای کهربایی','#F5B544'],['purple-glass','شیشه‌ای یاسی','#B3A3FF'],
    ['minimal-dark','مشکی مینیمال','#E2E8F0'],['warm-light','روشن گرم','#934512'],
    ['ocean','آبی اعماق','#63D7FF'],['forest','سبز جنگلی','#80EBB4'],['sakura','شکوفه','#FFA2CC'],
    ['contrast','کنتراست بالا','#FFEA36'],['paper','کاغذ آبی','#084B8C'],['terminal','ترمینال','#A9FF76'],
    ['telegram-night','تلگرام شب','#68a9da'],['graphite-warm','گرافیت گرم','#c4bb9e'],['sage-matte','سبز مریم‌گلی','#8fbea7'],
  ];
  const fixtureToken='fictional-dock-token';
  const message={id:'fixture-message',username:'کاربر آزمایشی',content:'پیام آزمایشی داک',created_at:Date.now(),color:'#222222',badges:[]};
  const snapshot={channel:{slug:'fixture-dock'},title:'پخش آزمایشی',category_name:'نمونه',viewers:10,live:true,chat:[message]};
  const app=express();
  app.use('/app',express.static('public/app'));
  app.get('/monitor.html',(_,res)=>res.sendFile('public/app/index.html',{root:process.cwd()}));
  app.use('/api',(req,res)=>{
    if(req.path==='/monitor/data'||req.path==='/monitor/chat')return res.json({...snapshot,fetched_at:Date.now()});
    if(req.path==='/monitor/token')return res.json({token:fixtureToken});
    if(req.path==='/me'||req.path==='/me/full')return res.json({authenticated:true,role:'owner',channel:{id:19988,slug:'fixture-dock'},account_connected:true,settings:{bot_mod_status:'verified'},chatroom_id:'19988'});
    res.json({items:[],chat:[],status:{},counters:{},events:[],donations:[],widgets:[],leaderboard:[]});
  });
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:360,height:850},reducedMotion:'reduce'});page.setDefaultTimeout(7500);
  const errors=[];page.on('pageerror',err=>errors.push(err.message));
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const contrast=(a,b)=>{const lum=c=>{const values=c.match(/\d+(?:\.\d+)?/g).slice(0,3).map(n=>Number(n)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);return .2126*values[0]+.7152*values[1]+.0722*values[2];};const [max,min]=[lum(a),lum(b)].sort((x,y)=>y-x);return (max+.05)/(min+.05);};
  for(const [id,,accent] of themes){
    await page.goto(origin+'/monitor.html?'+new URLSearchParams({token:fixtureToken,theme:id,accent}));
    await page.locator(`.studio-dock[data-theme="${id}"] .dock-message`).waitFor();
    await page.locator('.dock-composer input').fill('متن آزمون بدون ارسال');
    await page.locator('.dock-composer button[aria-label="ایموت‌ها"]').focus();await page.keyboard.press('Tab');
    assert.equal(await page.locator('.dock-composer input').evaluate(el=>el===document.activeElement),true);
    const c=await page.locator('.studio-dock').evaluate(dock=>{
      const css=sel=>getComputedStyle(dock.querySelector(sel));const root=getComputedStyle(dock), row=css('.dock-message'), text=css('.dock-message .dock-palette-text'), muted=css('.dock-message .dock-palette-muted'), control=css('.dock-action'), input=css('.dock-composer input'), action=css('.dock-composer button[type=submit]');
      return {shell:root.backgroundColor,card:css('.dock-chat').backgroundColor,row:row.backgroundColor,primary:text.color,muted:muted.color,button:action.backgroundColor,buttonText:action.color,control:control.backgroundColor,controlText:control.color,controlBorder:control.borderTopColor,input:input.backgroundColor,inputText:input.color,inputBorder:input.borderTopColor,focus:input.outlineColor,focusStyle:input.outlineStyle,focusWidth:input.outlineWidth,divider:row.borderBottomColor,username:css('.dock-message .font-extrabold').color};
    });
    for(const [a,b,min,label] of [[c.primary,c.row,4.5,'message'],[c.muted,c.row,4.5,'timestamp'],[c.username,c.row,7,'username'],[c.buttonText,c.button,4.5,'action label'],[c.button,c.shell,3,'action boundary'],[c.controlText,c.control,7,'control icon'],[c.controlBorder,c.control,3,'control border'],[c.inputText,c.input,4.5,'input'],[c.inputBorder,c.input,3,'input border'],[c.focus,c.shell,3,'focus ring']]){
      assert.ok(contrast(a,b)>=min,`${id} ${label} ${contrast(a,b).toFixed(2)} < ${min}`);
    }
    assert.equal(c.focusStyle,'solid');assert.equal(c.focusWidth,'2px');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
    if(id==='telegram-night'){
      assert.equal(c.shell,'rgb(21, 30, 39)');assert.equal(c.card,'rgb(28, 40, 52)');assert.equal(c.row,'rgb(32, 45, 57)');assert.equal(c.button,'rgb(40, 137, 218)');
      if(process.env.PB_DOCK_THEME_SCREENSHOT)await page.screenshot({path:process.env.PB_DOCK_THEME_SCREENSHOT});
    }
  }
  await page.goto(origin+'/app/#/dock');
  await page.locator('.dock-workbench').waitFor();
  assert.equal(await page.locator('.db-swatches button').count(),themes.length);
  for (const [id,label,accent] of themes.slice(-3)){
    await page.getByRole('button',{name:label,exact:true}).click();
    await page.locator(`.studio-dock[data-theme="${id}"]`).waitFor();
    const config=await page.evaluate(()=>JSON.parse(localStorage.getItem('patogh_obs_dock_config')));
    assert.equal(config.theme,id);assert.equal(config.accentColor,accent);
    await page.waitForFunction(()=>document.querySelector('.db-links input')?.value.includes('theme='+JSON.parse(localStorage.getItem('patogh_obs_dock_config')).theme));
    const url=new URL(await page.locator('.db-links input').inputValue());
    assert.equal(url.pathname,'/monitor.html');assert.equal(url.searchParams.get('token'),fixtureToken);assert.equal(url.searchParams.get('theme'),id);
  }
  await page.reload();await page.locator('.studio-dock[data-theme="sage-matte"]').waitFor();
  assert.deepEqual(errors,[]);
});
