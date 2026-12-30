// Trusted-browser credentials are separate from API/session tokens. They
// permit one visible login factor only after a full password + TOTP enrollment.
const crypto=require('node:crypto');
const db=require('./db');
const totp=require('./totp');
const COOKIE='pb_admin_device';
const TTL=30*86400e3;
db.exec(`CREATE TABLE IF NOT EXISTS admin_trusted_devices (
  digest TEXT PRIMARY KEY, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS admin_totp_used (
  counter INTEGER PRIMARY KEY, used_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS admin_auth_attempts (
  bucket TEXT PRIMARY KEY, window_start INTEGER NOT NULL, count INTEGER NOT NULL
);`);
const cookieOptions={httpOnly:true,secure:true,sameSite:'strict',path:'/admin/api'};
function tokenOf(req){
  const match=String(req.get('cookie')||'').match(/(?:^|;\s*)pb_admin_device=([A-Za-z0-9_-]{43})(?:;|$)/);
  return match?.[1]||'';
}
const digest=(token,key)=>crypto.createHmac('sha256',key).update('admin-device:'+token).digest('hex');
function lookup(req,key){
  const token=tokenOf(req);
  if(!token||!key)return null;
  const hash=digest(token,key);
  const row=db.prepare('SELECT digest,expires_at FROM admin_trusted_devices WHERE digest=?').get(hash);
  return row&&row.expires_at>Date.now()?row:null;
}
function enroll(req,res,key){
  const token=crypto.randomBytes(32).toString('base64url'),now=Date.now();
  const old=lookup(req,key);
  db.transaction(()=>{
    db.prepare('DELETE FROM admin_trusted_devices WHERE expires_at<=?').run(now);
    if(old)db.prepare('DELETE FROM admin_trusted_devices WHERE digest=?').run(old.digest);
    db.prepare('INSERT INTO admin_trusted_devices(digest,created_at,expires_at) VALUES(?,?,?)').run(digest(token,key),now,now+TTL);
  })();
  res.cookie(COOKIE,token,{...cookieOptions,maxAge:TTL});
}
function revokeAll(res){
  db.prepare('DELETE FROM admin_trusted_devices').run();
  res?.clearCookie(COOKIE,cookieOptions);
}
function activeCount(){
  return db.prepare('SELECT COUNT(*) AS n FROM admin_trusted_devices WHERE expires_at>?').get(Date.now()).n;
}
// Persistent fixed-window throttle only after a valid password or device
// possession is verified. A distributed unauthenticated caller cannot
// exhaust the owner's TOTP attempt budget without one valid factor.
function allowAttempt(bucket,now=Date.now()){
  const window=15*60e3;
  return db.transaction(()=>{
    db.prepare('DELETE FROM admin_auth_attempts WHERE window_start<=?').run(now-window);
    const row=db.prepare('SELECT count FROM admin_auth_attempts WHERE bucket=?').get(bucket);
    if((row?.count||0)>=8)return false;
    db.prepare('INSERT INTO admin_auth_attempts(bucket,window_start,count) VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET count=count+1').run(bucket,now);
    return true;
  })();
}
function consumeCode(secret,input,now=Date.now()){
  const normalized=String(input||'').replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)%16)).replace(/\s/g,'');
  if(!/^\d{6}$/.test(normalized))return false;
  const possible=[0,-30000,30000].find(offset=>crypto.timingSafeEqual(Buffer.from(totp.code(secret,now+offset)),Buffer.from(normalized)));
  if(possible===undefined)return false;
  const counter=Math.floor((now+possible)/30000);
  return db.transaction(()=>{
    db.prepare('DELETE FROM admin_totp_used WHERE used_at<?').run(now-86400e3);
    return !!db.prepare('INSERT OR IGNORE INTO admin_totp_used(counter,used_at) VALUES(?,?)').run(counter,now).changes;
  })();
}
function resetCodes(){db.prepare('DELETE FROM admin_totp_used').run();db.prepare('DELETE FROM admin_auth_attempts').run();}
module.exports={lookup,enroll,revokeAll,activeCount,allowAttempt,consumeCode,resetCodes};
