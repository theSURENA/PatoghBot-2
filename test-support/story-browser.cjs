require('./offline.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs = require('node:fs/promises');
const express=require('express');
const db=require('../server/db');
const {api}=require('../server/routes');
const session=require('../server/session');
const {chromium}=require('playwright-core');
const {once}=require('node:events');
const {featureShot}=require('./feature-shots.cjs');

test('Patogh Me preview, PNG download and explicit private Telegram delivery select real stories', {timeout:60000}, async t=>{
  const id=865782,now=Date.now();
  db.prepare('INSERT INTO channels(id,slug,username,access_token,token_expires_at,created_at) VALUES(?,?,?,?,?,?)').run(id,'story_fixture_stream','story_fixture_stream','fixture',now+360000,now);
  db.prepare('INSERT INTO stream_sessions(channel_id,started_at,ended_at,peak_viewers) VALUES(?,?,?,?)').run(id,now-3600000,now-1000,28);
  db.prepare('INSERT INTO events(channel_id,type,username,amount,created_at) VALUES(?,?,?,?,?)').run(id,'gift','fixture_actor',7,now-90000);
  db.prepare('INSERT INTO donations(channel_id,external_id,donor,amount,message,created_at,time_known) VALUES(?,?,?,?,?,?,?)').run(id,'fixture_donation','private_name',123456,'private message',now-50000,1);
  db.prepare('INSERT INTO telegram_links(channel_id,chat_id,owner_tg_user_id,linked_at) VALUES(?,?,?,?)').run(id,'86578201','86578201',now);
  const old=process.env.TELEGRAM_BOT_TOKEN;
  process.env.TELEGRAM_BOT_TOKEN='synthetic-story-fixture';
  t.after(()=>{if(old===undefined)delete process.env.TELEGRAM_BOT_TOKEN;else process.env.TELEGRAM_BOT_TOKEN=old;});
  const app=express();app.use(express.static('public',{index:false}));app.get('/',(_,res)=>res.sendFile(process.cwd()+'/public/app/index.html'));
  app.use(express.json());
  app.use('/api',(req,res,next)=>{
    if(req.path.startsWith('/assistant'))return next();
    if(req.path==='/me')return res.json({authenticated:true,channel:{id,slug:'story_fixture_stream'},role:'owner',account_connected:true,settings:{bot_mod_status:'verified'}});
    return res.json({items:[],widgets:[],queue:[],chat:[],counters:{},status:{}});
  },api);app.use((e,req,res,next)=>res.status(e.httpStatus||e.status||500).json({message:e.message}));
  const server=app.listen(0,'127.0.0.1');t.after(()=>server.close());await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  const realFetch=globalThis.fetch;
  const deliveries=[];
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    if(String(url).startsWith(origin))return realFetch(url,options);
    if(String(url).includes('/sendDocument')){
      const form=options.body,doc=form.get('document');
      deliveries.push({chat:form.get('chat_id'), mime:doc.type, data:Buffer.from(await doc.arrayBuffer())});
      return new Response(JSON.stringify({ok:true,result:{message_id:123,chat:{id:86578201,type:'private'}}}),{status:200});
    }
    return realFetch(url,options);
  });
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1366,height:920},reducedMotion:'reduce'});page.setDefaultTimeout(12000);
  await page.context().addCookies([{name:'pb_session',value:session.createSession(id),url:origin}]);
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'/#/assistant');
  await page.getByRole('tab',{name:'مرور پخش'}).click();
  const modes=page.getByRole('group',{name:'نوع استوری'});
  await modes.getByRole('button',{name:/جشن ساب‌ها/}).click();
  await page.locator('.story-numbers').getByText('۷',{exact:true}).first().waitFor();
  await modes.getByRole('button',{name:/اتفاق خاص/}).click();
  await page.getByLabel('رویداد مورد نظر').waitFor();
  await page.locator('.story-numbers').getByText('۷',{exact:true}).waitFor();
  await modes.getByRole('button',{name:/تشکر ویژه/}).click();
  const donations=page.getByLabel('حمایت مورد نظر');await donations.waitFor();
  await page.locator('.story-numbers').getByText('۱۲۳٬۴۵۶',{exact:true}).waitFor();
  const canvas=page.getByLabel('پیش‌نمایش استوری ۹:۱۶');
  assert.deepEqual(await canvas.evaluate(x=>[x.width,x.height]),[1080,1920]);
  if(process.env.PB_FEATURE_SHOTS)await page.waitForFunction(()=>{const c=document.querySelector('canvas[aria-label]');return c&&c.getContext('2d').getImageData(10,10,1,1).data[3]>0});
  await featureShot(page,'patogh-me-story');
  const dl=page.waitForEvent('download');await page.getByRole('button',{name:'تصویر استوری',exact:true}).click();
  const file=await dl;assert.equal(await file.failure(),null);
  const bytes=await fs.readFile(await file.path());assert.equal(bytes.readUInt32BE(16),1080);assert.equal(bytes.readUInt32BE(20),1920);
  await page.getByRole('button',{name:'ارسال تصویر به تلگرام',exact:true}).click();
  await page.getByText('فایل در گفت‌وگوی خصوصی تلگرام متصل تحویل داده شد.').waitFor();
  assert.equal(deliveries.length,1);assert.equal(deliveries[0].chat,'86578201');assert.equal(deliveries[0].mime,'image/png');
  assert.equal(deliveries[0].data.readUInt32BE(16),1080);
  const sendVideo=page.getByRole('button',{name:'ارسال ویدئو به تلگرام',exact:true});
  assert.equal(await sendVideo.isVisible(),true,'Chromium supports a silent video export');
  {
    await sendVideo.click();
    await page.getByText('فایل در گفت‌وگوی خصوصی تلگرام متصل تحویل داده شد.').waitFor({timeout:20000});
    assert.equal(deliveries.length,2);assert.equal(deliveries[1].chat,'86578201');
    assert.match(deliveries[1].mime,/^video\/(mp4|webm)$/);assert.ok(deliveries[1].data.length>100);
  }
  await page.setViewportSize({width:390,height:844});
  await canvas.scrollIntoViewIfNeeded();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  assert.deepEqual(errors,[]);
});
