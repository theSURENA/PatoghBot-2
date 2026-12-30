const { WebSocketServer } = require('ws');
const session = require('./session');
const config = require('./config');
const { verifyInitData, resolveTelegramAccess } = require('./telegram-webapp');

// One WebSocket per logged-in cockpit or Telegram Mini App tab.
const clients = new Set();
// Item G: moderators receive donation/goal/settings events too.

function parseTgWsAuth(req) {
  const header = String(req.headers['sec-websocket-protocol'] || '');
  const protocols = header.split(',').map((p) => p.trim()).filter(Boolean);
  const authProto = protocols.find((p) => p.startsWith('tg-auth.'));
  if (!authProto) return null;
  let initData = '';
  try {
    initData = Buffer.from(authProto.slice('tg-auth.'.length), 'base64url').toString('utf8');
  } catch {
    return null;
  }
  const chProto = protocols.find((p) => p.startsWith('tg-ch.'));
  const requestedChannelId = chProto ? Number(chProto.slice('tg-ch.'.length)) || null : null;
  const verified = verifyInitData(initData, process.env.TELEGRAM_BOT_TOKEN || config.telegram.token);
  if (!verified.ok) return null;
  const access = resolveTelegramAccess(verified.tgUserId, requestedChannelId);
  if (!access.ok) return null;
  return { channelId: access.channel.id, role: access.role, moderatorId:access.moderatorId, protocol: authProto };
}

// Application-level ping from dashboard/dock clients: browsers cannot
// send protocol ping frames, so clients send {type:'ping'} and use
// the pong as a watchdog against half-open sockets (VPN/IP change).
function onClientMessage(ws, raw) {
  try {
    const msg = JSON.parse(String(raw || ''));
    if (msg && msg.type === 'ping' && ws.readyState === 1) {
      ws.send(JSON.stringify({ type: 'pong', at: Date.now() }));
    }
  } catch { /* ignore malformed frames */ }
}

function attach(server) {
  const wss = new WebSocketServer({
    noServer: true,
    handleProtocols(protocols) {
      for (const p of protocols) {
        if (p.startsWith('tg-auth.')) return p;
      }
      return false;
    },
  });

  server.on('upgrade', (req, socket, head) => {
    if (!session.sameSite(req)) return socket.destroy();
    const url = String(req.url || '');
    if (url === '/ws-flow-obs') {
      const owner=session.sessionOf(req);
      if(owner?.role==='owner'||owner?.role==='admin') req.pbOwner=owner.channel_id;
      return require('./flows/obs').upgrade(req,socket,head);
    }
    if (url.startsWith('/ws-tg')) {
      const tgAuth = parseTgWsAuth(req);
      if (!tgAuth) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        return socket.destroy();
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        const client = { ws, channelId: tgAuth.channelId, role: tgAuth.role, moderatorId:tgAuth.moderatorId, alive: true };
        clients.add(client);
        ws.on('pong', () => { client.alive = true; });
        ws.on('message', (raw) => { client.alive = true; onClientMessage(ws, raw); });
        ws.on('close', () => clients.delete(client));
        ws.on('error', () => clients.delete(client));
      });
      return;
    }

    if (!url.startsWith('/ws')) return socket.destroy();
    const sess = session.sessionOf(req);
    if (!sess || !sess.channel_id || (sess.role === 'moderator' && !require('./moderator-access').read(sess.channel_id,sess.kick_user_id))) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      return socket.destroy();
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      const client = { ws, token:session.readToken(req), channelId: sess.channel_id, role: sess.role || 'owner', moderatorId:sess.kick_user_id, alive: true };
      clients.add(client);
      ws.on('pong', () => { client.alive = true; });
      ws.on('message', (raw) => { client.alive = true; onClientMessage(ws, raw); });
      ws.on('close', () => clients.delete(client));
      ws.on('error', () => clients.delete(client));
    });
  });

  const heartbeat=setInterval(() => {
    for (const c of clients) {
      if (!c.alive || (c.token && !require('./db').prepare("SELECT 1 FROM sessions WHERE token=? AND expires_at>?").get(c.token,Date.now()))) { c.ws.terminate(); clients.delete(c); continue; }
      c.alive = false;
      c.ws.ping();
    }
  }, 30e3).unref();
  server.once('close',()=>clearInterval(heartbeat));
}

function publish(channelId, type, data) {
  if(type==='chat_update' && data?.deleted && data.id) {
    try{require('./widget-events').bus.emit('chatRemoved',channelId,data.id)}catch{}
  }
  if (type === 'poll' || type === 'raffle' || type === 'pinned') {
    try { require('./widget-events').bus.emit('interaction',channelId,type); }
    catch { console.warn('[widgets] تازه‌سازی تعامل ناموفق بود'); }
  }
  if (type === 'donation' || type === 'event' || type === 'live' || type === 'offline') {
    const trigger = type === 'event' ? (data.type === 'reward' ? 'redeem' : data.type) : type;
    require('./stream-tools').fire(channelId,trigger,data).catch(() => console.warn('automation dispatch failed'));
  }
  if (type === 'settings' && data?.mod_pair_code) {
    data = { ...data };
    delete data.mod_pair_code;
  }
  const msg = JSON.stringify({ type, data, at: Date.now() });
  for (const c of clients) {
    if (c.channelId !== channelId || c.ws.readyState !== 1) continue;
    c.ws.send(msg);
  }
  // Batch 18: OBS widget renderers long-poll /api/widget-render/events
  // instead of polling every 2s. Every publish already marks a moment
  // widget-visible state may have changed (chat, donation, event,
  // goal, songs, poll, viewers...), so wake that channel's waiters;
  // each rechecks its own cursor and answers only with real new rows.
  // Lazy require: widgets.js must never require realtime (cycle), and
  // realtime is loaded before widgets in several entry paths.
  try { require('./widgets').notify(channelId); } catch { /* widgets unavailable: cockpit WS above already delivered */ }
}

function revokeModerator(channelId,userId) {
  for (const c of clients) if (c.role==='moderator' && c.channelId===channelId && c.moderatorId===userId) {
    clients.delete(c);
    c.ws.terminate();
  }
}
function revokeSession(token) {
  for (const c of clients) if (c.token === token) {
    clients.delete(c);
    c.ws.terminate();
  }
}
module.exports = { revokeSession, attach, publish, revokeModerator, onClientMessage };
