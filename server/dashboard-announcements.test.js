const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const dir = fs.mkdtempSync(path.join(os.tmpdir(),'pb-announcement-'));
process.env.DB_PATH=path.join(dir,'test.db');
process.env.ADMIN_KEY='fixture-admin-only-for-isolated-tests';
const express=require('express');
const db=require('./db');
const store=require('./dashboard-announcements');
const session=require('./session');
const channels=require('./channels');
const { api }=require('./routes');
const admin=require('./admin-routes');
const now=Date.now();
for(const [id,plan,expires] of [[4101,'free',null],[4102,'pro',null],[4103,'pro',now-1000]]) {
  db.prepare('INSERT INTO channels(id,slug,username,plan,plan_expires_at,created_at) VALUES(?,?,?,?,?,?)')
    .run(id,'fixture-'+id,'Fixture '+id,plan,expires,now);
  channels.updateSettings(id,{bot_mod_status:'not_mod',bot_setup_pending:true});
}
db.prepare('INSERT INTO moderators(channel_id,kick_user_id,username,edit_commands,manage_raffle,added_at) VALUES(?,?,?,?,?,?)').run(4102,4120,'fixture-mod',0,0,now);
const free=session.createSession(4101), pro=session.createSession(4102), expired=session.createSession(4103);
const mod=session.createSession(4102,'moderator',4120), viewAs=session.createSession(4102,'admin');
const app=express();
app.use(express.json());
app.use('/api',api);
app.use('/admin',admin);
app.use((err,req,res,next)=>res.status(err.httpStatus || 500).json({message:err.message}));
let server, origin;
test.before(async()=>{server=app.listen(0,'127.0.0.1');await once(server,'listening');origin='http://127.0.0.1:'+server.address().port;});
test.after(async()=>{await new Promise(r=>server.close(r));db.close();fs.rmSync(dir,{recursive:true,force:true});});
const tokA='a'.repeat(48),tokB='b'.repeat(48);
const base={title:'نسخه آزمایشی',message:'متن <script>alert(1)</script> فقط متن است.',audience:'pro',tone:'update',duration_hours:6,request_key:'c'.repeat(48),confirm:true};
async function call(path, {method='GET',body,cookie,owner=false,headers={}}={}){
  const r=await fetch(origin+path,{method,headers:{...headers,...(owner?{'x-admin-key':process.env.ADMIN_KEY}:{}),...(cookie?{Cookie:'pb_session='+encodeURIComponent(cookie)}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
  return {status:r.status,data:await r.json()};
}
const publish=(body=base,owner=true)=>call('/admin/api/dashboard-announcements',{method:'POST',owner,body});
const claim=(cookie,token=tokA,headers={})=>call('/api/dashboard-announcements/claim',{method:'POST',body:{token},cookie,headers});
const act=(cookie,id,action,token=tokA)=>call('/api/dashboard-announcements/'+id+'/'+action,{method:'POST',body:{token},cookie});

test('admin publish requires authorization and explicit preview confirmation; same key retries are idempotent', async()=>{
  assert.equal((await publish(base,false)).status,403);
  assert.equal((await call('/admin/api/dashboard-announcements',{cookie:free})).status,403);
  assert.equal((await publish({...base,confirm:false})).status,400);
  assert.equal((await publish({...base,audience:'invalid'})).status,400);
  assert.equal((await publish({...base,title:'a'.repeat(101)})).status,400);
  assert.equal((await publish({...base,message:'\u0000bad'})).status,400);
  const result=await publish();assert.equal(result.status,201);
  const id=result.data.item.id;
  assert.equal(result.data.item.message,base.message);
  const repeat=await publish();assert.equal(repeat.status,200);assert.equal(repeat.data.item.id,id);
  assert.equal((await publish({...base,message:'changed'})).status,409);
  const history=await call('/admin/api/dashboard-announcements',{owner:true});
  assert.equal(history.data.items.length,1);
  assert.equal(history.data.items[0].seen_count,0);
  assert.equal(history.data.items[0].request_key,undefined);
  assert.equal((await claim(null)).status,401);
});

test('audience respects effective plan; receipts isolate accounts and view-as cannot consume them',async()=>{
  assert.equal((await claim(free)).data.item,null);
  assert.equal((await claim(expired)).data.item,null);
  assert.equal((await claim(viewAs)).data.item,null);
  assert.equal((await claim(pro,tokA,{'sec-fetch-site':'cross-site'})).status,403);
  const got=await claim(pro);assert.equal(got.status,200);const id=got.data.item.id;
  assert.equal(got.data.item.title,base.title);
  // Only one tab owns the lease. A retry by that tab returns the same ID.
  assert.equal((await claim(pro,tokB)).data.item,null);
  assert.equal((await claim(pro,tokA)).data.item.id,id);
  assert.equal((await act(free,id,'dismiss')).status,409);
  assert.equal((await act(viewAs,id,'dismiss')).status,403);
  assert.equal((await act(pro,id,'seen')).status,200);
  assert.equal((await act(pro,id,'seen')).status,200);
  assert.equal((await act(pro,id,'dismiss')).status,200);
  assert.equal((await act(pro,id,'dismiss')).status,200);
  assert.equal((await claim(pro)).data.item,null);
  // Moderator is a distinct recipient, not the owner's account.
  const modItem=await claim(mod,tokB);assert.equal(modItem.status,200);assert.equal(modItem.data.item.id,id);
  assert.equal((await act(mod,id,'dismiss',tokB)).status,200);
  const history=await call('/admin/api/dashboard-announcements',{owner:true});
  assert.deepEqual([history.data.items[0].seen_count,history.data.items[0].dismissed_count],[2,2]);
  assert.doesNotMatch(JSON.stringify(history.data),/claim_token|user_id/);
});

test('expired lease is recoverable; withdrawn and expired notices cannot be claimed',async()=>{
  const prior=store.publish({...base,request_key:'d'.repeat(48),audience:'all'},'fixture',now).item;
  const person={id:99900,plan:'free'};
  assert.equal(store.claim(person,tokA,now).id,prior.id);
  assert.equal(store.claim(person,tokB,now+1),null);
  assert.equal(store.claim(person,tokB,now+store.LEASE_MS+1).id,prior.id);
  assert.throws(()=>store.receipt(person,prior.id,tokA,true),/نشست دیگری/);
  store.receipt(person,prior.id,tokB,true);
  assert.equal((await call('/admin/api/dashboard-announcements/'+prior.id+'/withdraw',{method:'POST',owner:true,body:{confirm:false}})).status,400);
  assert.equal((await call('/admin/api/dashboard-announcements/'+prior.id+'/withdraw',{method:'POST',owner:true,body:{confirm:true}})).status,200);
  assert.equal((await claim(free)).data.item,null);
  const stale=store.publish({...base,request_key:'e'.repeat(48),duration_hours:1,audience:'free'},'fixture',now-3600001).item;
  assert.ok(stale.expires_at<now);
  assert.equal((await claim(free)).data.item,null);
});
