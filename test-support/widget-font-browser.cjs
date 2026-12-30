require('./offline.cjs');
const test=require('node:test');
const assert=require('node:assert/strict');
const {once}=require('node:events');
const express=require('express');
const {chromium}=require('playwright-core');
const db=require('../server/db');
const session=require('../server/session');
const {api}=require('../server/routes');

test('widget Persian font styling updates actual preview and private Browser Source after verified save', {timeout:70000},async t=>{
  const name='font_fixture_channel';
  const id=db.prepare('INSERT INTO channels(slug,username,created_at) VALUES(?,?,?)').run(name,name,Date.now()).lastInsertRowid;
  const app=express();app.get('/widget-engine/sandbox.html',require('../server/widget-sandbox'));app.use(express.static('public'));app.use(express.json({limit:'128kb'}));
  app.use('/api/widget-source',require('../server/widget-studio').source);
  let failSave=false;
  app.use('/api',(req,res,next)=>{
    if(failSave&&req.path==='/widget-studio/W00/save')return res.status(503).json({message:'fixture offline'});
    if(req.path.startsWith('/widget-studio'))return next();
    if(req.path==='/me')return res.json({authenticated:true,channel:{slug:name},account_connected:true,settings:{bot_mod_status:'verified'}});
    res.json({items:[],widgets:[],queue:[],chat:[],counters:{},status:{},leaderboard:[]});
  },api);app.use((e,req,res,next)=>res.status(e.httpStatus||500).json({message:e.message}));
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>{server.close();server.closeAllConnections();});
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1440,height:950},reducedMotion:'reduce'});page.setDefaultTimeout(12000);
  await page.context().addCookies([{name:'pb_session',value:session.createSession(id),url:origin}]);
  const external=[],optional=[];
  page.on('request',r=>{if(/\/(?:Estedad-Variable|Lalezar-Regular|NotoSansArabic-Variable)\.woff2/.test(r.url()))optional.push(r.url())});
  await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===origin)return r.continue();if(/font/i.test(u.href))external.push(u.href);return r.abort();});
  const apiRoot=origin+'/api/widget-studio/W00',headers={'X-Patogh-Widget':'1'};
  const opened=await (await page.request.post(apiRoot+'/open',{headers,data:{}})).json();
  const text='پچژگکی سلام Test ۱۲۳';
  const saved=await page.request.post(apiRoot+'/save',{headers,data:{revision:opened.revision,config:{...opened.config,font:'Inter',title:text}}});
  assert.equal(saved.status(),200);
  const link=await (await page.request.post(apiRoot+'/link',{headers,data:{}})).json();
  const source=await browser.newPage({viewport:{width:640,height:200}});source.setDefaultTimeout(12000);
  await source.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await source.goto(origin+link.url);await source.locator('strong').filter({hasText:text}).waitFor();
  await page.goto(origin+'/app/#/widgets');
  const studio=page.locator('.widget-studio'),btn=name=>studio.getByRole('button',{name,exact:true});
  await studio.locator('[data-widget=W00]').click();
  await btn('باز کردن تنظیمات فعلی').click();
  const appearance=studio.getByRole('tab',{name:'ظاهر',exact:true});
  await appearance.click();
  const typography=studio.locator('summary').filter({hasText:'تایپوگرافی و فونت‌ها'});
  await typography.click();
  const family=studio.getByLabel('قلم فارسی',{exact:true}),weights=studio.getByLabel('سبک قلم',{exact:true});
  assert.deepEqual(await family.locator('option').evaluateAll(xs=>xs.map(x=>x.value)),['inherit','Vazirmatn','Estedad','Lalezar','Noto Sans Arabic']);
  assert.equal(await family.inputValue(),'Vazirmatn');
  assert.deepEqual(await weights.locator('option').evaluateAll(xs=>xs.map(x=>x.value)),['400','900']);
  const preview=studio.frameLocator('.ws-screen iframe').locator('strong');
  const inspect=async(locator,family,weight)=>{
    await locator.evaluate(async(el,{family,weight,text})=>{
      const fonts=el.ownerDocument.fonts;
      let loaded=[];
      for(let i=0;i<100;i++){
        loaded=await fonts.load(weight+' 42px "'+family+'"',text);
        if(loaded.some(f=>f.status==='loaded'))break;
        await new Promise(r=>setTimeout(r,80));
      }
      if(!loaded.some(f=>f.status==='loaded'))throw Error('local font file not loaded '+family+' '+weight);
      const c=el.ownerDocument.createElement('canvas');c.width=650;c.height=100;
      const g=c.getContext('2d');g.font=weight+' 42px "'+family+'"';g.fillText(text,0,65);
      return c.toDataURL();
    },{family,weight,text});
    await locator.evaluate(async(el,{family,weight})=>{
      await new Promise((resolve,reject)=>{
        let n=0;const check=()=>{const s=getComputedStyle(el);if(s.fontFamily.replace(/['"]/g,'').startsWith(family)&&s.fontWeight===String(weight))return resolve();
          if(++n>80)return reject(Error('font mismatch '+s.fontFamily+' '+s.fontWeight));setTimeout(check,80);};check();
      });
    },{family,weight});
    return locator.evaluate((el,{family,weight,text})=>{
      const c=el.ownerDocument.createElement('canvas');c.width=650;c.height=100;
      const g=c.getContext('2d');g.font=weight+' 42px "'+family+'"';g.fillText(text,0,65);
      return {width:g.measureText(text).width,pixels:c.toDataURL()};
    },{family,weight,text});
  };
  const old=await inspect(source.locator('strong'),'Patogh Vazirmatn',900);
  assert.equal(optional.length,0,'new optional fonts must not preload or fetch before selection');
  await family.selectOption('inherit');
  assert.deepEqual(await weights.locator('option').evaluateAll(xs=>xs.map(x=>x.textContent)),['Thin','ExtraLight','Light','Regular','Medium','SemiBold','Bold','ExtraBold','Black']);
  await weights.selectOption('600');
  const next=await inspect(preview,'Patogh Dastkhat',600);
  assert.notEqual(old.pixels,next.pixels);
  const pending=await inspect(source.locator('strong'),'Patogh Vazirmatn',900);
  assert.equal(pending.pixels,old.pixels);
  failSave=true;await btn('ذخیرهٔ ویجت').click();
  await studio.getByRole('button',{name:'تلاش مجدد',exact:true}).waitFor();
  const read=async()=>(await page.request.get(apiRoot,{headers})).json();
  assert.equal((await read()).config.font,'Inter');
  assert.equal((await inspect(source.locator('strong'),'Patogh Vazirmatn',900)).pixels,old.pixels);
  failSave=false;await studio.getByRole('button',{name:'تلاش مجدد',exact:true}).click();
  await page.getByText('ذخیره شد و از سرور بازخوانی شد.').waitFor();
  const after=await read();assert.equal(after.config.font,'inherit');assert.equal(after.config.typography.weight,600);
  const delivered=await inspect(source.locator('strong'),'Patogh Dastkhat',600);
  assert.equal(delivered.pixels,next.pixels);
  if(process.env.PB_FEATURE_SHOTS){
    const dir=process.env.PB_FEATURE_SHOTS;
    await page.setViewportSize({width:1600,height:1200});
    await weights.scrollIntoViewIfNeeded();
    await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    await page.locator('.ws-layout').screenshot({path:dir+'/widget-font-styles.png'});
    await source.screenshot({path:dir+'/widget-font-source.png'});
  }
  await page.reload();await appearance.click();await typography.click();
  assert.equal(await family.inputValue(),'inherit');assert.equal(await weights.inputValue(),'600');
  await family.selectOption('Noto Sans Arabic');
  await weights.selectOption('600');
  const noto=await inspect(preview,'Patogh Noto Sans Arabic',600);
  assert.notEqual(noto.pixels,next.pixels);
  await btn('ذخیرهٔ ویجت').click();
  await studio.getByText('ذخیره‌شده روی سرور',{exact:true}).waitFor();
  assert.equal((await inspect(source.locator('strong'),'Patogh Noto Sans Arabic',600)).pixels,noto.pixels);
  await page.evaluate(()=>new Promise(resolve=>{
    const frame=document.createElement('iframe');frame.id='font-chat-fixture';frame.src='/widget-engine/?sandbox=demo';
    frame.style.cssText='width:640px;height:360px';frame.onload=()=>resolve();document.body.append(frame);
  }));
  await page.evaluate(text=>document.getElementById('font-chat-fixture').contentWindow.postMessage({
    kind:'W09',config:{font:'Vazirmatn',typography:{weight:400}},test:true,eventType:'chat',muted:true,chatText:text,scenario:'mid'
  },location.origin),text);
  const chat=page.frameLocator('#font-chat-fixture');
  const message=chat.locator('.chat-message').filter({hasText:'سلام Test'}).first();
  await message.waitFor();
  await inspect(message,'Patogh Vazirmatn',400);
  assert.equal(await message.evaluate(el=>getComputedStyle(el).direction),'rtl');
  await page.evaluate(text=>document.getElementById('font-chat-fixture').contentWindow.postMessage({
    kind:'W09',config:{font:'inherit',typography:{weight:800}},test:true,eventType:'chat',muted:true,chatText:text,scenario:'mid'
  },location.origin),text);
  await inspect(message,'Patogh Dastkhat',800);
  assert.equal(external.length,0);
});

test('both chat widget editors save physical Persian/English text alignment and hide title in preview and real source',{timeout:65000},async t=>{
  const slug='TextLayoutFixture',id=db.prepare('INSERT INTO channels(slug,username,created_at) VALUES(?,?,?)').run(slug,slug,Date.now()).lastInsertRowid;
  const app=express();app.get('/widget-engine/sandbox.html',require('../server/widget-sandbox'));app.use(express.static('public'));app.use(express.json({limit:'128kb'}));
  app.use('/api/widget-source',require('../server/widget-studio').source);
  app.use('/api',(req,res,next)=>{
    if(req.path.startsWith('/widget-studio'))return next();
    if(req.path==='/me')return res.json({authenticated:true,channel:{slug},account_connected:true,settings:{bot_mod_status:'verified'}});
    res.json({items:[],widgets:[],chat:[],counters:{},status:{},leaderboard:[]});
  },api);app.use((e,req,res,next)=>res.status(e.httpStatus||500).json({message:e.message}));
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>{server.close();server.closeAllConnections();});
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1440,height:940},reducedMotion:'reduce'});page.setDefaultTimeout(10000);
  await page.context().addCookies([{name:'pb_session',value:session.createSession(id),url:origin}]);
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const studio=page.locator('.widget-studio'),btn=name=>studio.getByRole('button',{name,exact:true});
  const sample=['سلام پچژگکی Test 123','Hello سلام 123'];
  const inspect=async(frame,text,expected,font)=>{
    const row=frame.locator('.chat-line').filter({hasText:text}).first();
    await row.waitFor();
    const info=await row.evaluate(el=>({align:getComputedStyle(el).textAlign,dir:getComputedStyle(el).direction,text:el.querySelector('.chat-message').textContent,body:getComputedStyle(el.querySelector('.chat-message')).direction,font:getComputedStyle(el.querySelector('.chat-message')).fontFamily}));
    assert.deepEqual([info.align,info.dir,info.body],[expected,expected==='right'?'rtl':'ltr',expected==='right'?'rtl':'ltr']);
    assert.equal(info.text,text);
    assert.ok(info.font.includes(font));
  };
  for(const [kind,fontId,fontFamily] of [['W09','Estedad','Patogh Estedad'],['W38','Lalezar','Patogh Lalezar']]){
    const apiRoot=origin+'/api/widget-studio/'+kind,headers={'X-Patogh-Widget':'1'};
    const open=await (await page.request.post(apiRoot+'/open',{headers,data:{}})).json();
    const config={...open.config,numerals:'en',layout:{...open.config.layout,lifetime:0,roles:true},title:'عنوان قابل حذف'};
    assert.equal((await page.request.post(apiRoot+'/save',{headers,data:{revision:open.revision,config}})).status(),200);
    const link=(await (await page.request.post(apiRoot+'/link',{headers,data:{}})).json()).url;
    await page.goto(origin+'/app/#/widgets?source='+kind);await page.reload();
    const titleSwitch=studio.getByRole('switch',{name:'نمایش عنوان چت',exact:true});
    await titleSwitch.waitFor();assert.equal(await titleSwitch.getAttribute('aria-checked'),'true');
    const preview=studio.frameLocator('.ws-screen iframe');
    await preview.locator('#copy > strong').waitFor();
    await titleSwitch.click();await preview.locator('#copy > strong').waitFor({state:'hidden'});
    const appearance=studio.getByRole('tab',{name:'ظاهر',exact:true});await appearance.click();
    const typography=studio.locator('summary').filter({hasText:'تایپوگرافی و فونت‌ها'});await typography.click();
    await studio.getByLabel('قلم فارسی',{exact:true}).selectOption(fontId);
    await studio.getByLabel('چینش متن فارسی',{exact:true}).selectOption('right');
    await studio.getByLabel('چینش متن انگلیسی',{exact:true}).selectOption('left');
    const compose=studio.getByLabel('پیام آزمایشی',{exact:true});
    for(const [i,text] of sample.entries()){
      await compose.fill(text);await compose.press('Enter');
      await inspect(preview,text,i===0?'right':'left',fontFamily);
    }
    await btn('ذخیرهٔ ویجت').click();await studio.getByText('ذخیره‌شده روی سرور',{exact:true}).waitFor();
    const saved=await (await page.request.get(apiRoot)).json();
    assert.deepEqual([saved.config.layout.showTitle,saved.config.typography.faAlign,saved.config.typography.enAlign,saved.config.font],[false,'right','left',fontId]);
    const source=await browser.newPage({viewport:{width:640,height:880},reducedMotion:'reduce'});source.setDefaultTimeout(10000);
    await source.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
    await source.goto(origin+link);await source.locator('main[data-kind="'+kind+'"]').waitFor({state:'attached'});
    for(const [i,text] of sample.entries()){
      await require('../server/webhooks').onChat(require('../server/channels').getChannel(id),{
        message_id:'fixture-language-'+kind+i,content:text,created_at:new Date().toISOString(),
        sender:{user_id:901020+i,username:'Fixture_'+i,identity:{badges:[]}},
      });
      await inspect(source,text,i===0?'right':'left',fontFamily);
    }
    assert.equal(await source.locator('#copy > strong').isVisible(),false);
    assert.equal(await source.locator('#copy > strong').evaluate(el=>el.getBoundingClientRect().height),0);
    const loaded=await source.locator('.chat-message').first().evaluate(async(el,family)=>{
      for(let i=0;i<100;i++){
        const faces=await el.ownerDocument.fonts.load('400 28px "'+family+'"','پچژگکی Hello');
        if(faces.some(f=>f.status==='loaded'))return true;
        await new Promise(r=>setTimeout(r,50));
      }return false;
    },fontFamily);
    assert.equal(loaded,true);
    await page.reload();await titleSwitch.waitFor();assert.equal(await titleSwitch.getAttribute('aria-checked'),'false');
    await appearance.click();await typography.click();
    assert.equal(await studio.getByLabel('چینش متن فارسی',{exact:true}).inputValue(),'right');
    assert.equal(await studio.getByLabel('چینش متن انگلیسی',{exact:true}).inputValue(),'left');
    assert.equal(await studio.getByLabel('قلم فارسی',{exact:true}).inputValue(),fontId);
    await source.close();
  }
});
