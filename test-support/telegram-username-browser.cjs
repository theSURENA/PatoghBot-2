require('./offline.cjs');
const { test }=require('node:test');
const assert=require('node:assert/strict');
const express=require('express');
const db=require('../server/db');
const {api}=require('../server/routes');
const session=require('../server/session');
const telegram=require('../server/telegram');
const {chromium}=require('playwright-core');
const {once}=require('node:events');
const {featureShot}=require('./feature-shots.cjs');

test('Telegram username form requires private Telegram proof, verifies link and confirms disconnect', {timeout:60000}, async t=>{
  const id=765021, tgId=76502101, now=Date.now();
  db.prepare('INSERT INTO channels(id,slug,username,access_token,token_expires_at,settings,created_at) VALUES(?,?,?,?,?,?,?)')
    .run(id,'telegram_fixture_stream','telegram_fixture_stream','fixture',now+360000,JSON.stringify({bot_mod_status:'verified'}),now);
  const oldToken=process.env.TELEGRAM_BOT_TOKEN, oldUsername=process.env.TELEGRAM_BOT_USERNAME;
  process.env.TELEGRAM_BOT_TOKEN='synthetic-telegram-fixture';
  process.env.TELEGRAM_BOT_USERNAME='PatoghTestBot';
  t.after(()=>{if(oldToken===undefined)delete process.env.TELEGRAM_BOT_TOKEN;else process.env.TELEGRAM_BOT_TOKEN=oldToken;
    if(oldUsername===undefined)delete process.env.TELEGRAM_BOT_USERNAME;else process.env.TELEGRAM_BOT_USERNAME=oldUsername;});
  const app=express();app.use(express.static('public',{index:false}));app.get('/',(_,res)=>res.sendFile(process.cwd()+'/public/app/index.html'));
  app.use(express.json());
  app.use('/api',(req,res,next)=>{
    if(req.path.startsWith('/telegram'))return next();
    if(req.path==='/me')return res.json({authenticated:true,channel:{id,slug:'telegram_fixture_stream'},role:'owner',account_connected:true,settings:{bot_mod_status:'verified'}});
    return res.json({items:[],widgets:[],queue:[],chat:[],counters:{},status:{}});
  },api);
  app.use((e,req,res,next)=>res.status(e.httpStatus||e.status||500).json({message:e.message}));
  const server=app.listen(0,'127.0.0.1');t.after(()=>server.close());await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  const realFetch=globalThis.fetch, sent=[];
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    if(String(url).startsWith(origin))return realFetch(url,opts);
    if(String(url).startsWith('https://api.telegram.org/')){
      if(String(url).endsWith('/sendMessage'))sent.push(JSON.parse(opts.body));
      return new Response(JSON.stringify({ok:true,result:{username:'PatoghTestBot',message_id:123}}),{status:200});
    }
    return realFetch(url,opts);
  });
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1366,height:920},reducedMotion:'reduce'});page.setDefaultTimeout(12000);
  await page.context().addCookies([{name:'pb_session',value:session.createSession(id),url:origin}]);
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'/#/telegram');
  const region=page.getByRole('region',{name:'روش دیگر: نام کاربری شخصی'});
  await region.getByLabel('نام کاربری تلگرام شما').fill('@FixtureChatUser');
  await region.getByRole('button',{name:'دریافت درخواست اتصال'}).click();
  const field=region.getByLabel('کد یک‌بارمصرف دریافتی از ربات');
  await field.waitFor();
  assert.equal(await region.getByRole('link',{name:/باز کردن ربات و Start/}).getAttribute('href'),'https://t.me/PatoghTestBot');
  assert.equal(telegram.linkInfo(id),null);
  assert.equal(sent.length,0,'dashboard does not send a Telegram message');
  await featureShot(page,'telegram-username-confirm');
  // Simulated authenticated Bot API update, no Telegram network.
  await telegram.processUpdate({update_id:99123456,message:{text:'/start',chat:{id:tgId,type:'private'},from:{id:tgId,username:'fixturechatuser',is_bot:false}}});
  const proof=sent.at(-1).text.match(/\n([a-f0-9]{32})$/)[1];
  await field.fill('a'.repeat(32));
  await region.getByRole('button',{name:'تأیید اتصال حساب شخصی'}).click();
  await region.getByRole('alert').waitFor();
  assert.equal(telegram.linkInfo(id),null);
  // Simulate full Telegram message paste; the editor extracts the 32-character proof.
  await field.evaluate((el,text)=>{
    const data=new DataTransfer(); data.setData('text',text);
    el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));
  },sent.at(-1).text);
  assert.equal(await field.inputValue(),proof);
  await region.getByRole('button',{name:'تأیید اتصال حساب شخصی'}).click();
  await region.getByText('حساب شخصی متصل شد.').waitFor();
  assert.equal(telegram.linkInfo(id).chat_id,String(tgId));
  await page.reload();
  await region.getByRole('button',{name:'قطع اتصال فعلی',exact:true}).click();
  assert.ok(telegram.linkInfo(id),'the initial click is confirmation only');
  await region.getByRole('button',{name:'تأیید قطع اتصال فعلی'}).click();
  await region.getByLabel('نام کاربری تلگرام شما').waitFor();
  assert.equal(telegram.linkInfo(id),null);
  assert.deepEqual(errors,[]);
});
