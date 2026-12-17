const test=require('node:test');
const assert=require('node:assert/strict');
const {sample,chat,delay}=require('./flows/health');
const {control}=require('./flows/console');

test('OBS interval bitrate, drop warning, reconnect and per-channel chat estimate expire',()=>{
  const first=sample({live:true,duration:3000,bytes:1000,dropped:0},null,3000);
  assert.equal(first.kbps,undefined);
  const next=sample({live:true,duration:7000,bytes:3001000,dropped:2},first,7000);
  assert.equal(next.kbps,6000);assert.match(next.warning,/فریم/);
  assert.match(sample({reconnecting:true},next,9000).warning,/بازیابی/);
  assert.equal(sample({live:true},next,30000).warning,undefined);
  chat(-701,120,340);chat(-701,110,340);chat(-701,10,340);chat(-701,440,340);
  assert.equal(delay(-701,400),230);
  assert.equal(delay(-702,400),null);
  assert.equal(delay(-701,121000),null);
});
test('remote OBS commands accept typed controls only',()=>{
  for(const a of [{type:'GetStreamServiceSettings'},{type:'stream',on:'0'},{type:'volume',source:'fixture',volume:-2},{type:'item',scene:'x',on:false}])
    assert.throws(()=>control(a),{httpStatus:400});
  for(const a of [{type:'scene',scene:'آغاز'},{type:'hotkey',name:'fixture'},{type:'record',on:true},{type:'filter',filter:'fixture',source:'fixture',on:false}])
    assert.deepEqual(control(a),a);
});
