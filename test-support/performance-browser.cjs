require('./offline.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const express = require('express');
const { chromium } = require('playwright-core');

test('cold dashboard does not wait on Kick rewards; source copy remains available during reward read', {timeout:30000}, async t=>{
  const app=express();let timerCalls=0,rewardCalls=0,resolveRewards;
  let hold=new Promise(resolve=>{resolveRewards=resolve});
  t.after(()=>resolveRewards());
  app.use('/app',express.static('public/app'));app.use(express.json());
  app.use('/api',async(req,res)=>{
    const channel={id:8818,slug:'fixture_perf_channel'};
    if(req.path==='/me')return res.json({authenticated:true,role:'owner',channel,account_connected:true,settings:{bot_mod_status:'verified'},chatroom_id:'8818'});
    if(req.path==='/cockpit')return res.json({channel,status:{is_live:false},bot_mod_status:'verified',chat:[],events:[],counters:{},donations:[]});
    if(req.path==='/timers') timerCalls++;
    if(req.path==='/channel-points'){
      rewardCalls++;await hold;return res.json({rewards:[{id:'perf-reward',title:'پاداش آزمون سرعت',cost:50,enabled:true}],actions:{}});
    }
    if(req.path==='/channel-points/source')return res.json({url:'/redeem-overlay.html#r.'+'A'.repeat(43)});
    res.json({items:[],widgets:[],chat:[],counters:{},status:{},leaderboard:[]});
  });
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1360,height:850},reducedMotion:'reduce'});page.setDefaultTimeout(7500);
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await page.goto(origin+'/app/#/dashboard');
  await page.locator('.studio-home').waitFor();
  assert.equal(timerCalls,0,'timer list is only requested on its own route');
  assert.equal(rewardCalls,0,'unrelated Kick rewards not queried at startup');
  await page.getByRole('button',{name:'چنل‌پوینت',exact:true}).click();
  await page.getByText('در حال دریافت پاداش‌های چنل‌پوینت از Kick…',{exact:true}).waitFor();
  assert.equal(rewardCalls,1);
  assert.equal(await page.getByText('ساخت پاداش چنل‌پوینت',{exact:true}).count(),0);
  await page.getByRole('button',{name:'کپی لینک OBS',exact:true}).click();
  const link=page.locator('#redeem-private-link');await link.waitFor();
  const copied=await link.inputValue();
  resolveRewards();
  await page.getByText('پاداش آزمون سرعت',{exact:true}).waitFor();
  assert.equal(await link.inputValue(),copied,'source is not reset when deferred rewards arrive');
});

test('private monitor skips all dashboard identity and unrelated bootstrap APIs', {timeout:20000},async t=>{
  const app=express();const calls=[];
  app.use('/app',express.static('public/app'));
  app.get('/monitor.html',(_,res)=>res.sendFile('public/app/index.html',{root:process.cwd()}));
  app.use('/api',(req,res)=>{
    calls.push(req.path);
    if(req.path==='/monitor/data'||req.path==='/monitor/chat')return res.json({channel:{slug:'fixture_private'},title:'پخش آزمایشی',category_name:'نمونه',viewers:10,live:true,fetched_at:Date.now(),chat:[{id:'private-chat-1',username:'fixture_viewer',content:'پیام مستقل داک',created_at:Date.now(),badges:[]}]});
    if(req.path==='/me')return res.json({authenticated:true,role:'owner',channel:{id:99,slug:'unrelated_cookie'},account_connected:true,settings:{bot_mod_status:'verified'}});
    res.json({items:[],chat:[],status:{},counters:{}});
  });
  const server=app.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>server.close());
  const origin='http://127.0.0.1:'+server.address().port;
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:360,height:720},reducedMotion:'reduce'});page.setDefaultTimeout(7500);
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await page.goto(origin+'/monitor.html?token=fixture-perf-private');
  await page.getByText('پیام مستقل داک',{exact:true}).waitFor();
  assert.ok(calls.includes('/monitor/data')||calls.includes('/monitor/chat'));
  assert.ok(calls.every(path=>path.startsWith('/monitor/')),JSON.stringify(calls));
  assert.equal(await page.getByText('unrelated_cookie',{exact:true}).count(),0);
});
