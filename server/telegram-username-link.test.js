const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
process.env.DB_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pb-username-link-')), 'test.db');
process.env.TELEGRAM_BOT_TOKEN = 'mock-test-token';
process.env.TELEGRAM_BOT_USERNAME = 'PatoghTestBot';
const sent = [];
globalThis.fetch = async (url, opts = {}) => {
  assert.match(String(url), /^https:\/\/api.telegram.org\//);
  if (opts.body && typeof opts.body === 'string') sent.push(JSON.parse(opts.body));
  return { ok: true, json: async () => ({ ok: true, result: { username: 'PatoghTestBot', message_id: 123 } }) };
};

const db = require('./db');
const link = require('./telegram-username-link');
const telegram = require('./telegram');
const session = require('./session');
const express = require('express');
const routes = require('./routes');
const now = Date.now();
for (let id = 101; id <= 112; id++) {
  db.prepare('INSERT INTO channels (id,slug,username,settings,created_at) VALUES (?,?,?,?,?)')
    .run(id, 'test_' + id, 'Test ' + id, JSON.stringify({bot_mod_status:'verified'}), now);
}
const app = express();
app.use(express.json());
app.use('/api', routes.api);
app.use((err, req, res, next) => res.status(err.httpStatus || 500).json({message:err.message}));
const server = http.createServer(app);
test.before(() => new Promise(resolve => server.listen(0,'127.0.0.1',resolve)));
test.after(() => new Promise(resolve => server.close(resolve)));

function post(token, path, body) {
  return new Promise((resolve,reject) => {
    const payload = JSON.stringify(body);
    const req = http.request({host:'127.0.0.1',port:server.address().port,method:'POST',path:'/api/telegram/'+path,
      headers:{cookie:'pb_session='+encodeURIComponent(token),'content-type':'application/json','content-length':Buffer.byteLength(payload)}},
    res => {let output='';res.on('data', c=>output+=c);res.on('end',()=>resolve({status:res.statusCode,json:JSON.parse(output)}));});
    req.on('error',reject);req.end(payload);
  });
}
let nextUpdate = 1;
async function start(id, username, opts={}) {
  await telegram.processUpdate({update_id: nextUpdate++,message:{text:'/start',
    chat:{id,type:opts.type || 'private'},from:{id:opts.actor ?? id,username,is_bot:opts.bot ?? false}}});
  return sent.at(-1)?.text?.match(/\n([a-f0-9]{32})$/)?.[1] || null;
}
const noLink = id => assert.equal(telegram.linkInfo(id), null);

test('owner dashboard + real private /start + one-time confirmation in same session', async () => {
  const tok = session.createSession(101,'owner');
  const other = session.createSession(101,'owner');
  const r = await post(tok,'username-link',{username:'@TestOwner'});
  assert.equal(r.status,200);assert.equal(r.json.username,'testowner');
  assert.match(r.json.url,/^https:\/\/t.me\//);assert.equal(r.json.expires_at-r.json.issued_at,600000);
  noLink(101);
  assert.equal(await start(5001,'WrongUsername'),null);
  assert.equal(await start(-10001,'TestOwner',{type:'group',actor:5001}),null);
  assert.equal(await start(5001,'TestOwner',{bot:true}),null);
  assert.equal(await start(5001,'TestOwner',{actor:9999}),null);
  const proof = await start(5001,'TESTOWNER');assert.match(proof,/^[a-f0-9]{32}$/);
  noLink(101);
  const row=db.prepare('SELECT * FROM telegram_username_challenges WHERE channel_id=101').get();
  assert.notEqual(row.proof_hash,proof);assert.notEqual(row.session_hash,tok);
  assert.equal((await post(other,'username-link/confirm',{code:proof})).status,400);
  assert.equal((await post(tok,'username-link/confirm',{code:'a'.repeat(32)})).status,400);
  noLink(101);
  const confirmed=await post(tok,'username-link/confirm',{code:proof});
  assert.equal(confirmed.status,200);assert.equal(confirmed.json.ok,true);
  assert.deepEqual(telegram.linkInfo(101),{chat_id:'5001',owner_tg_user_id:'5001',linked_at:confirmed.json.linked_at});
  assert.equal((await post(tok,'username-link/confirm',{code:proof})).status,400);
  assert.equal((await post(tok,'username-link',{username:'OtherAccount'})).status,409);
});
test('admin view-as and moderators cannot begin or confirm; username input is not a URL or numeric ID',async()=>{
  for (const role of ['admin','moderator']) {
    const tok=session.createSession(102,role,77);
    assert.equal((await post(tok,'username-link',{username:'ExampleUser'})).status,403);
    assert.equal((await post(tok,'username-link/confirm',{code:'a'.repeat(32)})).status,403);
  }
  const tok=session.createSession(102,'owner');
  assert.equal((await post(tok,'username-link',{username:'https://t.me/ExampleUser'})).status,400);
  assert.equal((await post(tok,'username-link',{username:'123456789'})).status,400);
  noLink(102);
});
test('ambiguous matching, expiry, and recycled username immutable sender pin protect both channels',async()=>{
  link.begin(103,'s103','MatchingName');
  link.begin(104,'s104','matchingname');
  assert.equal(await start(5003,'MatchingName'),null);
  noLink(103);noLink(104);
  link.cancel(104);
  const proof=await start(5003,'MatchingName');assert.ok(proof);
  db.prepare('UPDATE telegram_username_challenges SET proof_issued_at=? WHERE channel_id=103').run(now-30_000);
  assert.equal(await start(9999,'MatchingName'),null);
  assert.throws(()=>link.confirm(104,'s104',proof),/اشتباه یا منقضی/);
  db.prepare('UPDATE telegram_username_challenges SET expires_at=? WHERE channel_id=103').run(now-1);
  assert.throws(()=>link.confirm(103,'s103',proof),/اشتباه یا منقضی/);
  noLink(103);
});
test('existing Telegram owner or moderator cannot be claimed; final transaction checks conflict',async()=>{
  link.begin(105,'s105','TestOwner');
  assert.equal(await start(5001,'TestOwner'),null);
  db.prepare('INSERT INTO moderators(channel_id,kick_user_id,username,telegram_user_id,added_at) VALUES(?,?,?,?,?)')
    .run(101,8001,'test_moderator','8001',now);
  link.begin(106,'s106','TestModerator');
  assert.equal(await start(8001,'TestModerator'),null);
  link.begin(107,'s107','ConflictName');
  const proof=await start(5007,'ConflictName');assert.ok(proof);
  db.prepare('INSERT INTO telegram_links(channel_id,chat_id,owner_tg_user_id,linked_at) VALUES(108,?,?,?)').run('5007','5007',now);
  assert.throws(()=>link.confirm(107,'s107',proof),/اتصال امن ممکن نیست/);
  noLink(107);assert.equal(telegram.linkInfo(108).chat_id,'5007');
});
test('attempt and send bounds, old flow /start codes preserved; switching and unlink revoke challenges',async()=>{
  link.begin(109,'s109','LimitProof');
  const proof=await start(5009,'LimitProof');assert.ok(proof);
  assert.equal(await start(5009,'LimitProof'),null);
  for (let i=0;i<5;i++) assert.throws(()=>link.confirm(109,'s109','f'.repeat(32)),/اشتباه یا منقضی/);
  assert.throws(()=>link.confirm(109,'s109',proof),/تلاش‌های تأیید/);
  noLink(109);
  const legacy=telegram.createLinkCode(109);
  assert.equal(db.prepare('SELECT 1 FROM telegram_username_challenges WHERE channel_id=109').get(),undefined);
  await telegram.handle(5009,'/start '+legacy,{fromUserId:5009,chatType:'private'});
  assert.equal(telegram.linkInfo(109).chat_id,'5009');
  link.begin(110,'s110','CancelProof');
  const c=await start(5010,'CancelProof');assert.ok(c);
  telegram.unlink(110);
  assert.throws(()=>link.confirm(110,'s110',c),/اشتباه یا منقضی/);
  noLink(110);
});

test('session-specific cancellation, regenerated challenge and ambiguity after proof remain safe',async()=>{
  link.begin(111,'s111','FinalCheck');
  const proof=await start(5011,'FinalCheck');assert.ok(proof);
  link.cancelForSession(111,'wrong-session');
  assert.ok(db.prepare('SELECT 1 FROM telegram_username_challenges WHERE channel_id=111').get());
  link.begin(112,'s112','FinalCheck');
  assert.throws(()=>link.confirm(111,'s111',proof),/اتصال امن ممکن نیست/);
  noLink(111);noLink(112);
  link.cancelForSession(112,'s112');
  assert.equal(db.prepare('SELECT 1 FROM telegram_username_challenges WHERE channel_id=112').get(),undefined);
  link.begin(111,'s111','FinalCheck');
  const second=await start(5011,'FinalCheck');assert.ok(second);assert.notEqual(proof,second);
  assert.throws(()=>link.confirm(111,'s111',proof),/اشتباه یا منقضی/);
  assert.equal(link.confirm(111,'s111',second).ok,true);
});
