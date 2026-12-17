// Owner-only PATOGHbot connection ticket. Signed + short-lived so it
// verifies on ANY instance (Vercel serverless / future VPS alike);
// identity validation in the OAuth callback still stores only PATOGHbot.
'use strict';
const crypto = require('crypto');
const config = require('./config');
const TICKET_TTL_MS = 5 * 60e3;
function secret(){return (config.oauthStateSecret||'').trim()||(config.adminKey||'').trim()||(config.kick.clientSecret||'').trim();}
function createTicket(scope){
  const s=secret(); if(!s) throw new Error('bot connect secret not configured');
  const payload=Buffer.from(JSON.stringify({scope:scope==='moderation'?'moderation':'default',exp:Date.now()+TICKET_TTL_MS,nonce:crypto.randomBytes(16).toString('base64url')})).toString('base64url');
  const sig=crypto.createHmac('sha256',s).update('bot-connect:'+payload).digest('base64url');
  return payload+'.'+sig;
}
function consumeTicket(ticket){
  try{
    const s=secret(); if(!s||typeof ticket!=='string') return null;
    const i=ticket.lastIndexOf('.'); if(i<=0) return null;
    const payload=ticket.slice(0,i), sig=ticket.slice(i+1);
    const expected=crypto.createHmac('sha256',s).update('bot-connect:'+payload).digest('base64url');
    const a=Buffer.from(sig), b=Buffer.from(expected);
    if(a.length!==b.length||!crypto.timingSafeEqual(a,b)) return null;
    const data=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'));
    if(!data||typeof data.exp!=='number'||data.exp<=Date.now()||typeof data.nonce!=='string') return null;
    try{const db=require('./db');db.exec('CREATE TABLE IF NOT EXISTS bot_connect_tickets (nonce TEXT PRIMARY KEY, expires_at INTEGER NOT NULL)');db.prepare('DELETE FROM bot_connect_tickets WHERE expires_at<=?').run(Date.now());db.prepare('INSERT INTO bot_connect_tickets (nonce,expires_at) VALUES (?,?)').run(crypto.createHash('sha256').update(data.nonce).digest('hex'),data.exp);}catch(e){if(String(e.message||'').includes('UNIQUE'))return null;}
    return {scope:data.scope==='moderation'?'moderation':'default',expiresAt:data.exp};
  }catch{return null;}
}
module.exports={createTicket,consumeTicket,TICKET_TTL_MS};
