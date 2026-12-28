const { WebSocketServer } = require('ws');
const { randomBytes, randomUUID } = require('node:crypto');
const db = require('../db');
const { hash } = require('./engine');
const { httpError } = require('../errors');
db.exec(
  'CREATE TABLE IF NOT EXISTS flow_obs(channel INTEGER PRIMARY KEY REFERENCES channels(id) ON DELETE CASCADE, digest TEXT UNIQUE NOT NULL)',
);
const clients = new Map();
function rotate(channel,browser=false) {
  const token = randomBytes(32).toString('base64url');
  db.prepare('INSERT OR REPLACE INTO flow_obs VALUES(?,?)').run(channel, hash(browser?'browser:'+token:token));
  clients.get(channel)?.ws.terminate();
  clients.delete(channel);
  return token;
}
const offline = () => httpError(409, 'اتصال کنترل OBS برقرار نیست. برنامه و رابط را بررسی کنید.');
const wss = new WebSocketServer({ noServer: true, maxPayload: 256*1024 });
function upgrade(req, socket, head) {
  const protocol=String(req.headers['sec-websocket-protocol']||'');
  const key=protocol.match(/^pb-obs\.([\w-]{43})$/)?.[1];
  if(key) {
    let origin;
    try { origin=new URL(req.headers.origin); } catch { return socket.destroy(); }
    if(origin.host!==req.headers.host || !verify(req.pbOwner,key))return socket.destroy();
  }
  const digest = hash(key ? 'browser:'+key : String(req.headers.authorization || '').replace(/^Bearer /, ''));
  const row = db.prepare('SELECT channel FROM flow_obs WHERE digest=?').get(digest);
  if (!row) return socket.destroy();
  const c = row.channel;
  wss.handleUpgrade(req, socket, head, (ws) => {
    clients.get(c)?.ws.terminate();
    const pending = new Map();
    const client = {ws,pending,browser:!!key};
    clients.set(c,client);
    let alive = true;
    const heartbeat = setInterval(() => {
      if (!alive || (key && require('../session').sessionOf(req)?.channel_id!==c)) return ws.terminate();
      alive = false;
      ws.ping();
    }, 15000);
    ws.on('pong', () => {
      alive = true;
    });
    ws.on('close', () => {
      clearInterval(heartbeat);
      if (clients.get(c)?.ws === ws) clients.delete(c);
      for (const callback of pending.values()) callback(null);
    });
    ws.on('error', () => ws.terminate());
    ws.on('message', (data) => {
      if (clients.get(c)?.ws !== ws) return;
      try {
        const m = JSON.parse(data);
        if (m.reply) pending.get(m.reply)?.(m.ok === true, m.data);
        else if(m.type==='health' && key) {
          const metrics=require('./health').sample(m.data,client.metrics);
          metrics.scene=String(m.data.scene||'').slice(0,200);
          metrics.inputs=Array.isArray(m.data.inputs)?m.data.inputs.slice(0,48).map(x=>({name:String(x.name).slice(0,200),silent:x.silent===true,zero:x.zero===true,muted:x.muted===true})):[];
          require('../assistant/control').health(c,metrics,client.metrics);
          client.metrics=metrics;
        }
        else if (['scene', 'obs'].includes(m.type) && typeof m.value === 'string' && typeof m.id === 'string')
          require('./triggers').emit(c, m.type, m.id, { message: m.value.slice(0, 150) });
      } catch {
        ws.terminate();
      }
    });
  });
}
function request(channel, action) {
  const client = clients.get(channel);
  if (client?.ws.readyState !== 1) throw offline();
  return new Promise((resolve, reject) => {
    const id = randomUUID();
    const timer = setTimeout(() => done(null), 8000);
    function done(ok,data) {
      client.pending.delete(id);
      clearTimeout(timer);
      if (ok) resolve(['inventory','screenshot'].includes(action.type) ? data : 'تأیید OBS');
      else
        reject(
          ok === false ? httpError(409, 'OBS فرمان را نپذیرفت. نام صحنه یا منبع را بررسی کنید.') : offline(),
        );
    }
    client.pending.set(id, done);
    client.ws.send(JSON.stringify({ id, action }));
  });
}
function verify(channel,key) {
  return !!channel && typeof key==='string' && /^[\w-]{43}$/.test(key) && !!db.prepare('SELECT 1 FROM flow_obs WHERE channel=? AND digest=?').get(channel,hash('browser:'+key));
}
function status(channel) {
  const c=clients.get(channel);
  const metrics=c?.metrics && Date.now()-c.metrics.at<18000 ? c.metrics : null;
  return {connected:!!c && c.ws.readyState===1, browser:!!c?.browser, metrics,warning:metrics?.warning||null};
}
module.exports = { verify, status, rotate, upgrade, request, connected: (c) => clients.has(c) };
