const { WebSocketServer } = require('ws');
const { randomBytes, randomUUID } = require('node:crypto');
const db = require('../db');
const { hash } = require('./engine');
const { httpError } = require('../errors');
db.exec(
  'CREATE TABLE IF NOT EXISTS flow_obs(channel INTEGER PRIMARY KEY REFERENCES channels(id) ON DELETE CASCADE, digest TEXT UNIQUE NOT NULL)',
);
const clients = new Map();
function rotate(channel) {
  const token = randomBytes(32).toString('base64url');
  db.prepare('INSERT OR REPLACE INTO flow_obs VALUES(?,?)').run(channel, hash(token));
  clients.get(channel)?.ws.terminate();
  clients.delete(channel);
  return token;
}
const offline = () => httpError(409, 'اتصال کنترل OBS برقرار نیست. برنامه و رابط را بررسی کنید.');
const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
function upgrade(req, socket, head) {
  const digest = hash(String(req.headers.authorization || '').replace(/^Bearer /, ''));
  const row = db.prepare('SELECT channel FROM flow_obs WHERE digest=?').get(digest);
  if (!row) return socket.destroy();
  const c = row.channel;
  wss.handleUpgrade(req, socket, head, (ws) => {
    clients.get(c)?.ws.terminate();
    const pending = new Map();
    clients.set(c, { ws, pending });
    let alive = true;
    const heartbeat = setInterval(() => {
      if (!alive) return ws.terminate();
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
        if (m.reply) pending.get(m.reply)?.(m.ok === true);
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
    function done(ok) {
      client.pending.delete(id);
      clearTimeout(timer);
      if (ok) resolve('تأیید OBS');
      else
        reject(
          ok === false ? httpError(409, 'OBS فرمان را نپذیرفت. نام صحنه یا منبع را بررسی کنید.') : offline(),
        );
    }
    client.pending.set(id, done);
    client.ws.send(JSON.stringify({ id, action }));
  });
}
module.exports = { rotate, upgrade, request, connected: (c) => clients.has(c) };
