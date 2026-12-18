const test=require('node:test');const assert=require('node:assert/strict');const totp=require('./totp');
// RFC 6238 SHA1 test secret "12345678901234567890" base32
const secret='GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
test('totp known vector and window',()=>{assert.equal(totp.code(secret,59000),'287082');assert.equal(totp.verify(secret,'287082',59000),true);assert.equal(totp.verify(secret,'000000',59000),false);assert.match(totp.generateSecret(),/^[A-Z2-7]{32}$/);});
