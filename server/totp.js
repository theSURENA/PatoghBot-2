const crypto=require('crypto');
const B32='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32(buf){let bits=0,val=0,out='';for(const b of buf){val=(val<<8)|b;bits+=8;while(bits>=5){out+=B32[(val>>>(bits-5))&31];bits-=5;}}if(bits>0)out+=B32[(val<<(5-bits))&31];return out;}
function decode(s){let bits=0,val=0,out=[];for(const c of String(s).toUpperCase().replace(/[^A-Z2-7]/g,'')){val=(val<<5)|B32.indexOf(c);bits+=5;if(bits>=8){out.push((val>>>(bits-8))&255);bits-=8;}}return Buffer.from(out);}
function code(secret,at=Date.now()){const counter=Math.floor(at/30000);const msg=Buffer.alloc(8);msg.writeBigUInt64BE(BigInt(counter));const h=crypto.createHmac('sha1',decode(secret)).update(msg).digest();const o=h[h.length-1]&15;const n=((h[o]&127)<<24)|((h[o+1]&255)<<16)|((h[o+2]&255)<<8)|(h[o+3]&255);return String(n%1000000).padStart(6,'0');}
function verify(secret,input,at=Date.now()){const c=String(input||'').replace(/\s/g,'');if(!/^\d{6}$/.test(c))return false;return [-30000,0,30000].some(d=>crypto.timingSafeEqual(Buffer.from(code(secret,at+d)),Buffer.from(c)));}
function generateSecret(){return base32(crypto.randomBytes(20));}
module.exports={base32,decode,code,verify,generateSecret};
