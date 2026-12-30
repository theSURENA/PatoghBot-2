require('./offline.cjs');
process.env.ENCRYPTION_KEY ||= require('node:crypto').randomBytes(32).toString('base64url');
const test=require('node:test'),assert=require('node:assert/strict');
const path=require('node:path');
const express=require('express');
const {once}=require('node:events'),{chromium}=require('playwright-core');
const db=require('../server/db'),session=require('../server/session'),{api}=require('../server/routes');
const {settings}=require('../public/widget-engine/registry.mjs');

test('three-stop widget gradient, solid HEX edit, preview, persisted OBS source and shape-specific meter',{timeout:90000},async t=>{
  const slug='FixtureGradient',id=db.prepare('INSERT INTO channels(slug,username,created_at) VALUES(?,?,?)').run(slug,slug,Date.now()).lastInsertRowid;
  const app=express();
  app.get('/widget-engine/sandbox.html',require('../server/widget-sandbox'));
  app.use(express.static('public'));
  app.use(express.json({limit:'128kb'}));
  app.use('/api/widget-source',require('../server/widget-studio').source);
  app.use('/api',(req,res,next)=>{
    if(req.path.startsWith('/widget-studio'))return next();
    if(req.path==='/me')return res.json({authenticated:true,channel:{slug},account_connected:true,settings:{bot_mod_status:'verified'}});
    res.json({items:[],widgets:[],chat:[],counters:{},status:{},leaderboard:[]});
  },api);
  app.use((err,req,res,next)=>res.status(err.httpStatus||err.status||500).json({message:'خطای آزمون'}));
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(()=>{server.close();server.closeAllConnections();});
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1440,height:940},reducedMotion:'reduce'});
  page.setDefaultTimeout(10000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.context().addCookies([{name:'pb_session',value:session.createSession(id),url:origin}]);
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const apiPath=origin+'/api/widget-studio/W05';
  async function post(p,data){
    const r=await page.context().request.post(apiPath+p,{data,headers:{'X-Patogh-Widget':'1'}});
    assert.equal(r.status(),200,await r.text());return r.json();
  }
  const read=async()=> (await page.context().request.get(apiPath)).json();
  const initial=await post('/open',{});
  await post('/save',{revision:initial.revision,config:settings('W05',{...initial.config,theme:'studio-pixel',style:'clean',options:{...initial.config.options,count:600000}})});
  const link=(await post('/link',{})).url;
  await page.goto(origin+'/app/#/widgets?source=W05');
  const studio=page.locator('.widget-studio'),frame=studio.frameLocator('.ws-screen iframe');
  await studio.getByRole('tab',{name:'ظاهر',exact:true}).click();
  const section=studio.locator('details.ws-acc').filter({hasText:'رنگ‌ها و گرادیان'});
  if(await section.getAttribute('open')===null)await section.locator('summary').click();
  const group=label=>section.locator('section.ws-gradient-control[aria-label="'+label+'"]');
  const hex=async(label,value)=>{
    const input=section.getByLabel(label+' کد HEX',{exact:true});
    await input.fill(value);await input.press('Enter');
  };
  const enable=label=>group(label).getByRole('button',{name:'گرادیان',exact:true}).click();
  const middle=label=>group(label).getByRole('button',{name:'+ رنگ میانی',exact:true}).click();
  const angle=async(label,value)=>{await group(label).getByLabel(label+' زاویه',{exact:true}).fill(String(value));};

  await hex('متن اصلی','#FFFFFF');
  await enable('پس‌زمینه');
  await hex('پس‌زمینه شروع','#102040');
  await hex('پس‌زمینه پایان','#334455');
  await middle('پس‌زمینه');
  await hex('پس‌زمینه میانی','#223355');
  await angle('پس‌زمینه',45);
  await enable('پیشرفت');
  await hex('پیشرفت شروع','#00CCFF');
  await hex('پیشرفت پایان','#FFAA00');
  await middle('پیشرفت');
  await hex('پیشرفت میانی','#8844DD');
  await angle('پیشرفت',70);
  await enable('عنوان');
  await hex('عنوان شروع','#FFFFFF');
  await hex('عنوان پایان','#A0CCFF');
  await angle('عنوان',120);
  const expectImage=async(locator,pattern)=>{
    await locator.waitFor({state:'attached'});
    // Preview is asynchronously re-rendered in the sandbox; poll computed CSS.
    for(let n=0;n<30;n++){
      const css=await locator.evaluate(el=>getComputedStyle(el).backgroundImage);
      if(pattern.test(css))return;
      if(n===29)assert.match(css,pattern);
      await new Promise(r=>setTimeout(r,80));
    }
  };
  const bg=/linear-gradient\(45deg, rgb\(16, 32, 64\), rgb\(34, 51, 85\), rgb\(51, 68, 85\)\)/;
  const meter=/linear-gradient\(70deg, rgb\(0, 204, 255\), rgb\(136, 68, 221\), rgb\(255, 170, 0\)\)/;
  const title=/linear-gradient\(120deg, rgb\(255, 255, 255\), rgb\(160, 204, 255\)\)/;
  await expectImage(frame.locator('#card'),bg);
  await expectImage(frame.locator('.meter:not(.ring) .fill').first(),meter);
  await expectImage(frame.locator('#copy strong'),title);
  if(process.env.PB_FEATURE_SHOTS){
    const zoom=studio.getByLabel('بزرگ‌نمایی روی بوم',{exact:true});
    const max=Number(await zoom.getAttribute('max'));
    await zoom.fill(String(Math.min(2.7,max)));
    await group('پس‌زمینه').scrollIntoViewIfNeeded();
    await page.screenshot({path:path.join(process.env.PB_FEATURE_SHOTS,'widget-gradient-editor.png')});
  }
  await studio.getByRole('button',{name:'ذخیرهٔ ویجت',exact:true}).click();
  await studio.getByText('ذخیره‌شده روی سرور',{exact:true}).waitFor();
  const saved=await read();
  assert.deepEqual(saved.config.backgroundGradient,{enabled:true,angle:45,from:'#102040',middle:'#223355',to:'#334455'});
  assert.deepEqual(saved.config.progressGradient,{enabled:true,angle:70,from:'#00CCFF',middle:'#8844DD',to:'#FFAA00'});
  assert.equal(saved.config.typography.fill.angle,120);
  assert.equal(saved.config.textColor,'#FFFFFF');
  assert.equal((await post('/link',{})).url,link);
  await page.reload();
  await studio.getByRole('tab',{name:'ظاهر',exact:true}).click();
  if(await section.getAttribute('open')===null)await section.locator('summary').click();
  assert.equal(await section.getByLabel('پس‌زمینه میانی کد HEX',{exact:true}).inputValue(),'#223355');
  assert.equal(await section.getByLabel('پیشرفت زاویه',{exact:true}).inputValue(),'70');
  const source=await browser.newPage({viewport:{width:640,height:360},reducedMotion:'reduce'});
  source.setDefaultTimeout(10000);source.on('pageerror',e=>errors.push(e.message));
  await source.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await source.goto(origin+link);
  await expectImage(source.locator('#card'),bg);
  await expectImage(source.locator('.meter:not(.ring) .fill').first(),meter);
  await expectImage(source.locator('#copy strong'),title);
  if(process.env.PB_FEATURE_SHOTS)await source.screenshot({path:path.join(process.env.PB_FEATURE_SHOTS,'widget-gradient-obs.png')});

  // Explicit alpha must reveal the scene behind the card, not its old solid fill.
  const opacity=async (label,stop,value)=>group(label).getByLabel(label+' شفافیت '+stop,{exact:true}).fill(String(value));
  await opacity('پس‌زمینه','شروع',100);
  await opacity('پس‌زمینه','میانی',50);
  await opacity('پس‌زمینه','پایان',0);
  await opacity('پیشرفت','پایان',100);
  const faded=/linear-gradient\(45deg, rgba\(16, 32, 64, 0\), rgba\(34, 51, 85, 0\.5(?:0[12])?\), rgb\(51, 68, 85\)\)/;
  await expectImage(frame.locator('#card'),faded);
  assert.equal(await frame.locator('#card').evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');
  assert.equal(await frame.locator('#copy strong').evaluate(e=>getComputedStyle(e).opacity),'1');
  await studio.getByRole('button',{name:'ذخیرهٔ تغییرات',exact:true}).click();
  await studio.getByText('ذخیره‌شده روی سرور',{exact:true}).waitFor();
  assert.equal((await read()).config.backgroundGradient.fromOpacity,0);
  await expectImage(source.locator('#card'),faded);
  assert.equal(await source.locator('#card').evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');
  await page.reload();
  await studio.getByRole('tab',{name:'ظاهر',exact:true}).click();
  if(await section.getAttribute('open')===null)await section.locator('summary').click();
  assert.equal(await group('پس‌زمینه').getByLabel('پس‌زمینه شفافیت شروع',{exact:true}).inputValue(),'100');
  if(process.env.PB_FEATURE_SHOTS){await group('پس‌زمینه').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(process.env.PB_FEATURE_SHOTS,'widget-gradient-transparent.png')});}

  // Ring and custom SVG bars use the same saved gradient without rotating URL.
  let current=await read();
  await post('/save',{revision:current.revision,config:{...current.config,options:{...current.config.options,shape:'حلقه'},layout:{...current.config.layout,model:''}}});
  await source.reload();
  await expectImage(source.locator('.meter.ring'),/conic-gradient\(from 70deg/);
  current=await read();
  await post('/save',{revision:current.revision,config:settings('W05',{...current.config,theme:'art-game-clutch'})});
  await source.reload();
  const svg=source.locator('svg.fund-track');
  await svg.waitFor({state:'attached'});
  assert.deepEqual(await svg.locator('#fund-light stop').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('stop-color'))),['#00CCFF','#8844DD','#FFAA00']);
  assert.deepEqual(await svg.locator('#fund-light stop').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('stop-opacity'))),['1','1','0']);
  assert.equal((await post('/link',{})).url,link);
  // A vertical chat layout has individual message surfaces. The user gradient
  // must be applied to those surfaces and leave the message text fully opaque.
  const chatPost=async(p,data)=>{const r=await page.context().request.post(origin+'/api/widget-studio/W09'+p,{data,headers:{'X-Patogh-Widget':'1'}});assert.equal(r.status(),200,await r.text());return r.json();};
  const chat=await chatPost('/open',{});
  await chatPost('/save',{revision:chat.revision,config:settings('W09',{...chat.config,theme:'amber',style:'clean',backgroundGradient:{enabled:true,angle:90,from:'#102040',to:'#334455',fromOpacity:0,toOpacity:100},layout:{...chat.config.layout,chatFlow:'stack',plain:false}})});
  const chatLink=(await chatPost('/link',{})).url;
  await page.goto(origin+'/app/#/widgets?source=W09');
  await page.reload();
  const chatPattern=/linear-gradient\(90deg, rgba\(16, 32, 64, 0\), rgb\(51, 68, 85\)\)/;
  await expectImage(frame.locator('.chat-line').first(),chatPattern);
  await source.goto(origin+chatLink);
  await source.locator('main[data-kind=W09]').waitFor({state:'attached'});
  await require('../server/webhooks').onChat(require('../server/channels').getChannel(id),{message_id:'fixture-grad-alpha',content:'سلام تست شفافیت',created_at:new Date().toISOString(),sender:{user_id:90019,username:'Fixture_Alpha',identity:{badges:[]}}});
  const row=source.locator('.chat-line').filter({hasText:'سلام تست شفافیت'}).first();
  await expectImage(row,chatPattern);
  assert.equal(await row.evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');
  assert.equal(await row.locator('.chat-message').evaluate(el=>getComputedStyle(el).opacity),'1');
  assert.deepEqual(errors,[]);
});
