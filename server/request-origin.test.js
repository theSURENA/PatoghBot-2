const test=require('node:test');
const assert=require('node:assert/strict');
const {configuredOrigin,requestOrigin,proxyTrust}=require('./request-origin');
function req({trust=false,headers={},protocol='http'}={}){
  return {app:{get:()=>()=>trust},socket:{remoteAddress:'127.0.0.1'},get:name=>headers[name],protocol,secure:protocol==='https'};
}
test('canonical configured origin wins over spoofed forwarded host and malformed input',()=>{
 const r=req({trust:true,headers:{host:'127.0.0.1:3000','x-forwarded-host':'untrusted.invalid'},protocol:'https'});
 assert.equal(requestOrigin(r,'https://patoghbot.ir/'),'https://patoghbot.ir');
 assert.equal(configuredOrigin('https://fake.invalid/other'),'');
 assert.equal(configuredOrigin('https://user:pass@fake.invalid'),'');
 assert.equal(configuredOrigin('https://foo.ai.studio'),'');
});
test('untrusted forward headers ignored; valid trusted proxy and localhost preserved',()=>{
 assert.equal(requestOrigin(req({headers:{host:'localhost:3000','x-forwarded-host':'untrusted.invalid'}}),''),'http://localhost:3000');
 assert.equal(requestOrigin(req({trust:true,headers:{host:'localhost:3000','x-forwarded-host':'patoghbot.ir'},protocol:'https'}),''),'https://patoghbot.ir');
 for(const h of ['user@patoghbot.ir','patoghbot.ir/other','patoghbot.ir\\evil','patoghbot.ir?foo'])assert.equal(requestOrigin(req({headers:{host:h}}),''),'');
 assert.equal(proxyTrust('true'),'loopback');assert.equal(proxyTrust('0.0.0.0/0'),'loopback');assert.equal(proxyTrust('::/0'),'loopback');assert.equal(proxyTrust(''), 'loopback');
 assert.deepEqual(proxyTrust('127.0.0.1,10.1.2.3'),['127.0.0.1','10.1.2.3']);
});
