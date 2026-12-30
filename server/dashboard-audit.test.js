require('../test-support/offline.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('./db');
const { rankings } = require('./reports');
const { createRaffle, enterRaffle, drawRaffle, activeRaffle } = require('./raffles-polls');

function channel(slug) {
  return db.prepare('INSERT INTO channels(slug, username, created_at) VALUES(?,?,?)').run(slug,slug,Date.now()).lastInsertRowid;
}
test('report rankings isolate channels, apply Tehran days and omit anonymous or undated gifts', () => {
  const id = channel('fixture-rank-red'), other = channel('fixture-rank-blue');
  const t = Date.parse('2026-12-26T00:00:00+03:30');
  const gift = db.prepare('INSERT INTO donations(channel_id,external_id,donor,amount,message,created_at,time_known) VALUES(?,?,?,?,?,?,?)');
  gift.run(id,'one','FixtureRed',200,'',t,1);
  gift.run(id,'two','FixtureGold',500,'',t-1,1);
  gift.run(id,'three','FixtureGold',800,'',t-3*86400000,1);
  gift.run(id,'four','ناشناس',999,'',t,1);
  gift.run(id,'five','FixtureUnknown',2000,'',t,0);
  gift.run(other,'six','FixtureBlue',900,'',t,1);
  const msg = db.prepare("INSERT INTO chat_messages(id,channel_id,sender_id,username,content,created_at,deleted) VALUES(?,?,1,?,'sample',?,?)");
  msg.run('r1',id,'FixtureRed',t,0);
  msg.run('r2',id,'FixtureGold',t-1,0);
  msg.run('r3',id,'FixtureGone',t,1);
  assert.deepEqual(rankings(id,1,t).topDonors,[{name:'FixtureRed',count:1,total:200}]);
  assert.deepEqual(rankings(id,1,t).topChatters,[{username:'FixtureRed',messagesCount:1}]);
  assert.equal(rankings(id,3,t).topChatters.length,2);
  assert.equal(rankings(id,3,t).topDonors[0].total,500);
  assert.equal(rankings(id,7,t).topDonors[0].total,1300);
  assert.deepEqual(rankings(other,3,t).topChatters,[]);
  assert.throws(()=>rankings(id,365,t));
});
test('raffle eligibility and draw use the same identities after a rename', () => {
  const id = channel('fixture-raffle');
  const first = createRaffle(id,{title:'Fixture'});
  enterRaffle(id,101,'FixtureOld');
  drawRaffle(id,first.id);
  const next = createRaffle(id,{title:'Fixture two',excludePreviousWinners:true});
  enterRaffle(id,101,'FixtureRenamed');
  enterRaffle(id,102,'FixtureNew');
  const entries = activeRaffle(id).entries;
  assert.equal(entries.find(e=>e.kick_user_id===101).eligible,false);
  assert.equal(entries.find(e=>e.kick_user_id===102).eligible,true);
  assert.equal(drawRaffle(id,next.id).winner_id,102);
  assert.throws(()=>drawRaffle(id,next.id));
});
