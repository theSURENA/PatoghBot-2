// Live Kick chat listener — Centrifugo transport.
//
// HOW IT WORKS (verified live 2026-12-10):
//   1. POST https://web.kick.com/api/v1/realtime/channels/{channelId}/chat/connection
//      -> { data: { connections: [{ provider: "centrifugo", credentials: { url } }] } }
//      The URL is region-specific (us-west-2, us-east-1, ...) — always use the
//      returned one, never a hardcoded host.
//   2. POST https://web.kick.com/api/v1/realtime/auth/connection { client_id }
//      -> { data: { token: <guest JWT> } } — no Kick login needed to READ a
//      public chat. Token TTL is ~2700s; we reconnect with a fresh token at 80%.
//   3. Centrifugo JSON protocol, newline-delimited frames:
//      -> {"id":1,"connect":{"token":<jwt>,"name":"js","version":""}}
//      <- {"id":1,"connect":{...,"ttl":2699,"ping":25}} then subscribe each room:
//      -> {"id":N,"subscribe":{"channel":"chatrooms.<id>.v2"}} <- {"id":N,"subscribe":{}}
//      Server ping is an empty object {} every ~25s; reply with the string "{}".
//      Publications arrive as {"push":{"channel":"...","pub":{"data":{"event":"ChatMessageEvent","data":"{...}"}}}}
//
// WHY NOT PUSHER (2026-12-10): Kick retired its Pusher app. The key
// 32cbd69e4b950bf97679 is rejected with 4001 ("not in this cluster") on EVERY
// Pusher cluster (us2, eu, mt1, us3, ap1-ap4, sa1 — all probed live). The old
// code "connected" (the TCP/WebSocket handshake succeeds) and then got its
// subscribe rejected and the socket closed — silently, forever — so the bot
// saw zero messages while looking healthy. This rewrite logs every failure
// (connect errors, close codes, error frames, subscribe acks) so a dead
// listener can never again look alive.
'use strict';

const crypto = require('crypto');
const WebSocket = require('ws');
const db = require('./db');
const webhooks = require('./webhooks');
const modVerify = require('./mod-verify');
const { getChannel, setChatroomId: storeChatroomId } = require('./channels');
const { log } = require('./log');
const protocol = require('./kick-chat-protocol');

const SYNC_EVERY_MS = 20e3; // batch 18: was 60s — new/resolved rooms join sooner
const RECONNECT_BASE_MS = 1000; // batch 18: was 3000 (exponential to RECONNECT_MAX_MS unchanged)
const RECONNECT_MAX_MS = 30000;
const REQUEST_TIMEOUT_MS = 15000;
// Token lives ~2700s: reconnect at 80% of TTL. Server pings every ~25s:
// if nothing arrives for 60s the link is dead.
const TOKEN_REFRESH_FRACTION = 0.8;
const PING_WATCHDOG_MS = 60e3;

let ws = null;
let started = false;
let connecting = false;
let retryCount = 0;
let reconnectTimer = null;
let syncTimer = null;
let tokenTimer = null;
let pingWatchdog = null;
let msgId = 0;

// Map chatroomId -> channelId (rooms we WANT), and rooms the server has
// confirmed (subscribed_rooms in status() counts CONFIRMED rooms only —
// the old code counted rooms it had merely asked for, which hid failures).
const roomToChannel = new Map();
const confirmedRooms = new Set();
const pendingSubscribes = new Map();

// Channels that want a room but have none: channelId -> { reason, at }.
// A room that cannot be resolved is REPORTED here and in status(), never
// swallowed: the 2026-12-10 outage was exactly this — Centrifugo
// "connected", zero subscriptions, zero messages, and not one log line,
// because syncAll() swallowed every resolution failure. Kick's website
// API (kick.com/api/v2) answers 403 to datacenter IPs, so from Fly the
// chatroom id can never be resolved server-side; the failure must be
// loud and visible until the id is supplied another way (see
// setChatroomId below).
const unresolvedChannels = new Map();
// Throttle the repeated "still unresolved" error so the logs table is
// loud without drowning: first failure logs at once, repeats at most
// once per 10 minutes per channel.
const UNRESOLVED_LOG_MS = 10 * 60e3;
function logUnresolved(channelId, slug, reason) {
  const prev = unresolvedChannels.get(channelId);
  const now = Date.now();
  if (prev && prev.reason === reason && now - (prev.loggedAt || 0) < UNRESOLVED_LOG_MS) return;
  unresolvedChannels.set(channelId, { reason, at: now, loggedAt: now });
  const hint = reason === 'chatroom_unresolved'
    ? ' — شناسه چت‌روم را از مرورگر (kick.com/api/v2/channels/<slug>) بگیرید و ثبت کنید'
    : '';
  log('error', 'kick-chat', `چت‌روم کانال ${channelId} (${slug || '؟'}) حل نشد (${reason}) — شنود چت این کانال خاموش است${hint}`, channelId);
}

function markResolved(channelId) {
  unresolvedChannels.delete(channelId);
}

function parseJsonSafe(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(String(raw));
  } catch {
    return null;
  }
}

function normalizePusherChat(channel, rawInput) {
  const raw = parseJsonSafe(rawInput);
  if (!raw || typeof raw !== 'object') return null;
  const messageId = String(raw.id || raw.message_id || '').trim();
  const content = String(raw.content || '');
  if (!messageId) return null;

  const sender = raw.sender || {};
  const senderId = Number(sender.id ?? sender.user_id);
  const username = String(sender.username || sender.slug || '').trim();
  if (!Number.isSafeInteger(senderId) || senderId <= 0 || !username) return null;

  const identity = sender.identity || {};
  const badges = Array.isArray(identity.badges) ? identity.badges : [];
  const meta = raw.metadata || {};
  let repliesTo = raw.replies_to && typeof raw.replies_to === 'object' ? raw.replies_to : null;
  if (!repliesTo && meta.original_message) {
    repliesTo = {
      message_id: String(meta.original_message.id || meta.original_message.message_id || ''),
      content: String(meta.original_message.content || ''),
      sender: { username: String(meta.original_sender?.username || '') },
    };
  }

  return {
    message_id: messageId,
    broadcaster: { user_id: channel.id, username: channel.username, slug: channel.slug },
    sender: {
      user_id: senderId,
      username,
      identity: {
        username_color: identity.username_color || null,
        badges,
      },
    },
    content,
    created_at: raw.created_at || new Date().toISOString(),
    replies_to: repliesTo,
  };
}

function subscribeRoom(chatroomId) {
  const cid = Number(chatroomId);
  if (!Number.isSafeInteger(cid) || cid <= 0) return;
  if (!ws || ws.readyState !== WebSocket.OPEN || !connected) return;
  if (confirmedRooms.has(cid)) return;
  const id = ++msgId;
  pendingSubscribes.set(id, cid);
  ws.send(JSON.stringify(protocol.subscribeCommand(id, cid)));
}

let connected = false;

async function postJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`POST ${url} -> HTTP ${res.status}: ${text.slice(0, 200)}`);
  return JSON.parse(text);
}

async function syncChannel(channelId) {
  const ch = getChannel(channelId);
  if (!ch) return null;
  // Repo-3 §7: chat listening does not depend on the streamer's token.
  // A known chatroom (or a slug we can resolve) is enough to subscribe.
  let chatroomId = ch.chatroom_id ? Number(ch.chatroom_id) : null;
  if (!chatroomId) {
    try {
      chatroomId = await modVerify.resolveChatroomId(ch.id, ch.slug);
    } catch (e) {
      log('error', 'kick-chat', `حل چت‌روم کانال ${ch.id} (${ch.slug}) خطا داد: ${e.message}`, ch.id);
      chatroomId = null;
    }
    if (!chatroomId) {
      // resolveChatroomId only ever fails this way on Fly: kick.com/api/v2
      // is Cloudflare-blocked for datacenter IPs (HTTP 403). The room is
      // recorded as unresolved and reported loudly — never silent.
      logUnresolved(channelId, ch.slug, 'chatroom_unresolved');
      return null;
    }
  }
  markResolved(channelId);
  roomToChannel.set(chatroomId, ch.id);
  subscribeRoom(chatroomId);
  return chatroomId;
}

async function syncAll() {
  let rows;
  try {
    rows = db.prepare('SELECT id FROM channels WHERE access_token IS NOT NULL OR chatroom_id IS NOT NULL').all();
  } catch (e) {
    log('error', 'kick-chat', `خواندن کانال‌ها برای همگام‌سازی چت ناموفق بود: ${e.message}`);
    return 0;
  }
  for (const row of rows) {
    try {
      await syncChannel(row.id);
    } catch (e) {
      // syncChannel is not supposed to throw, but a failure here must
      // never again vanish into a bare .catch(()=>{}).
      logUnresolved(row.id, null, 'sync_error');
      log('error', 'kick-chat', `همگام‌سازی چت کانال ${row.id} ناموفق بود: ${e.message}`, row.id);
    }
  }
  return rows.length;
}

// Recovery hook: register a chatroom id learned outside the server
// (e.g. the owner reads it from kick.com/api/v2/channels/<slug> in
// their own browser, where Kick answers, and an admin/cockpit endpoint
// hands it here). Persists it and subscribes immediately, so the room
// does not wait for the next 60s sync.
function setChatroomId(channelId, rawId) {
  const cid = storeChatroomId(channelId, rawId);
  if (!cid) return null;
  markResolved(channelId);
  roomToChannel.set(cid, channelId);
  subscribeRoom(cid);
  log('info', 'kick-chat', `چت‌روم ${cid} برای کانال ${channelId} ثبت و مشترک شد`, channelId);
  return cid;
}

function armTokenRefresh(ttlSeconds) {
  clearTimeout(tokenTimer);
  tokenTimer = null;
  const ms = Math.max(60e3, Math.floor((ttlSeconds || 2700) * TOKEN_REFRESH_FRACTION * 1000));
  tokenTimer = setTimeout(() => {
    log('info', 'kick-chat', 'توکن چت زنده به پایان نزدیک است — اتصال تازه');
    reconnect('token-refresh');
  }, ms);
  if (typeof tokenTimer.unref === 'function') tokenTimer.unref();
}

function armPingWatchdog() {
  clearTimeout(pingWatchdog);
  pingWatchdog = setTimeout(() => {
    log('warn', 'kick-chat', '۶۰ ثانیه داده‌ای از چت کانال نرسید — اتصال دوباره');
    reconnect('ping-timeout');
  }, PING_WATCHDOG_MS);
  if (typeof pingWatchdog.unref === 'function') pingWatchdog.unref();
}

function clearTimers() {
  clearTimeout(tokenTimer);
  clearTimeout(pingWatchdog);
  tokenTimer = null;
  pingWatchdog = null;
}

function scheduleReconnect() {
  if (!started || reconnectTimer) return;
  const delay = Math.min(RECONNECT_MAX_MS, RECONNECT_BASE_MS * (2 ** Math.min(retryCount, 4)));
  retryCount += 1;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connect();
  }, delay);
  if (typeof reconnectTimer.unref === 'function') reconnectTimer.unref();
}

function reconnect(reason) {
  if (!started) return;
  // Dedupe: the token timer and the socket 'close' fire together — without
  // this, two reconnects stack up and open two sockets that Kick closes as
  // "stale", retriggering reconnects forever.
  if (reconnectTimer) return;
  try {
    if (ws) ws.close();
  } catch {}
  ws = null;
  connected = false;
  confirmedRooms.clear();
  pendingSubscribes.clear();
  clearTimers();
  log('info', 'kick-chat', `اتصال دوباره به چت کانال (${reason})`);
  scheduleReconnect();
}

function handlePush(frame) {
  const extracted = protocol.extractChatEvent(frame.data);
  if (!extracted || !protocol.isChatMessageEvent(extracted.event)) return;
  const channelName = String(frame.channel || '');
  const match = /^chatrooms\.(\d+)\.v2$/i.exec(channelName);
  if (!match) return;
  const chatroomId = Number(match[1]);
  let channelId = roomToChannel.get(chatroomId);
  if (!channelId) {
    const row = db.prepare('SELECT id FROM channels WHERE chatroom_id = ? LIMIT 1').get(chatroomId);
    channelId = row?.id || null;
    if (channelId) roomToChannel.set(chatroomId, channelId);
  }
  if (!channelId) return;
  const channel = getChannel(channelId);
  if (!channel) return;
  const payload = normalizePusherChat(channel, extracted.payload);
  if (!payload) return;
  webhooks.onChat(channel, payload, chatroomId).catch((e) => log('warn', 'kick-chat', e.message, channel.id));
}

function handleFrame(line) {
  const frame = protocol.parseFrame(line);
  if (!frame) return;
  if (frame.kind === 'ping') {
    if (ws && ws.readyState === WebSocket.OPEN) ws.send('{}');
    return;
  }
  if (frame.kind === 'connect') {
    connected = true;
    retryCount = 0;
    armTokenRefresh(frame.ttl);
    for (const roomId of roomToChannel.keys()) subscribeRoom(roomId);
    syncAll()
      .catch((e) => log('error', 'kick-chat', `همگام‌سازی چت پس از اتصال ناموفق بود: ${e.message}`))
      .finally(() => {
        if (roomToChannel.size === 0) {
          log('warn', 'kick-chat', 'شنود زنده چت کانال (Centrifugo) متصل شد اما هیچ چت‌رومی برای شنود نیست — شناسه چت‌روم هیچ کانالی حل نشده است');
        } else {
          log('info', 'kick-chat', 'شنود زنده چت کانال (Centrifugo) متصل شد');
        }
      });
    return;
  }
  if (frame.kind === 'subscribe') {
    const roomId = pendingSubscribes.get(frame.id);
    pendingSubscribes.delete(frame.id);
    if (roomId) {
      confirmedRooms.add(roomId);
      log('info', 'kick-chat', `مشترک چت‌روم ${roomId} شد`);
    }
    return;
  }
  if (frame.kind === 'push') {
    handlePush(frame);
    return;
  }
  if (frame.kind === 'error') {
    log('warn', 'kick-chat', `خطای Centrifugo: ${JSON.stringify(frame.error).slice(0, 300)}`);
    return;
  }
}

async function connect() {
  if (!started || connecting || ws) return;
  connecting = true;
  if (!started) {
    connecting = false;
    return;
  }
  try {
    // The connection endpoint needs one channel id; any connected channel
    // works — the returned Centrifugo URL is regional, not per-channel.
    const rows = db.prepare('SELECT id FROM channels ORDER BY (access_token IS NULL), id LIMIT 1').all();
    if (!rows.length) {
      connecting = false;
      return;
    }
    const channelId = rows[0].id;
    const clientId = crypto.randomUUID();
    const connData = await postJson(
      protocol.realtimeConnectionUrl(channelId),
      protocol.connectionRequestBody(clientId),
    );
    const conns = (connData.data && connData.data.connections) || [];
    const conn = conns.find((x) => x.provider === 'centrifugo') || conns[0];
    if (!conn) throw new Error('سرویس پخش اتصال زنده برنگرداند');
    if (conn.provider !== 'centrifugo') {
      throw new Error(`ارائه‌دهنده چت زنده پشتیبانی نمی‌شود: ${conn.provider}`);
    }
    const url = conn.credentials && conn.credentials.url;
    if (!url) throw new Error('سرویس پخش نشانی Centrifugo برنگرداند');
    const tokenData = await postJson(protocol.realtimeAuthUrl(), { client_id: clientId });
    const token = tokenData.data && tokenData.data.token;
    if (!token) throw new Error('سرویس پخش توکن چت زنده برنگرداند');

    const sock = new WebSocket(url);
    ws = sock;
    sock.on('open', () => {
      connecting = false;
      armPingWatchdog();
      sock.send(JSON.stringify(protocol.connectCommand(++msgId, token)));
    });
    sock.on('message', (data) => {
      armPingWatchdog();
      lastMessageAt = Date.now();
      for (const line of String(data).split('\n')) {
        if (line.trim()) handleFrame(line);
      }
    });
    sock.on('error', (e) => {
      log('warn', 'kick-chat', `وب‌سوکت چت کانال: ${e.message}`);
    });
    sock.on('close', (code, reason) => {
      connecting = false;
      if (ws === sock) ws = null;
      connected = false;
      confirmedRooms.clear();
      pendingSubscribes.clear();
      clearTimers();
      // Never fail silently: the old Pusher code died here with no log line
      // at all while claiming to be "connected".
      log('warn', 'kick-chat', `اتصال چت کانال قطع شد (کد ${code}) ${String(reason || '').slice(0, 120)}`);
      scheduleReconnect();
    });
  } catch (e) {
    connecting = false;
    log('warn', 'kick-chat', `خطا در اتصال چت کانال: ${e.message}`);
    scheduleReconnect();
  }
}

function start() {
  if (started) return;
  started = true;
  // Resolve rooms BEFORE opening the socket: the old code ran syncAll()
  // and connect() concurrently, so the first connect usually subscribed
  // to nothing and only the re-sync in the connect handler (or the 60s
  // timer) recovered it — when resolution worked at all.
  syncAll()
    .catch((e) => log('error', 'kick-chat', `همگام‌سازی اولیه چت ناموفق بود: ${e.message}`))
    .finally(() => { if (started) connect(); });
  syncTimer = setInterval(() => {
    syncAll().catch((e) => log('error', 'kick-chat', `همگام‌سازی دوره‌ای چت ناموفق بود: ${e.message}`));
    if (!ws && !connecting) connect();
  }, SYNC_EVERY_MS);
  if (typeof syncTimer.unref === 'function') syncTimer.unref();
}

function stop() {
  started = false;
  connecting = false;
  if (reconnectTimer) clearTimeout(reconnectTimer);
  if (syncTimer) clearInterval(syncTimer);
  reconnectTimer = null;
  syncTimer = null;
  clearTimers();
  if (ws) ws.terminate();
  ws = null;
  connected = false;
  confirmedRooms.clear();
  pendingSubscribes.clear();
  unresolvedChannels.clear();
  // Desired rooms are re-derived from the DB by syncAll() on the next
  // start(); keeping them here would report stale pending rooms.
  roomToChannel.clear();
}

let lastMessageAt = 0;
// Repo-3 §7 compat: a failed subscription is forgotten so the next sync
// retries it, instead of the room staying silently unsubscribed forever.
function handlePusherMessage(raw) {
  lastMessageAt = Date.now();
  let frame;
  try { frame = JSON.parse(String(raw)); } catch { return false; }
  if (frame?.event === 'pusher:subscription_error') {
    const m = /^chatrooms\.(\d+)\.v2$/i.exec(String(frame.channel || ''));
    if (m) { confirmedRooms.delete(Number(m[1])); }
    return true;
  }
  return false;
}
// Stale-socket watchdog: no frames for a while on a live socket = reconnect.
function watchdogTick(now = Date.now()) {
  if (!started || !ws || ws.readyState !== WebSocket.OPEN) return false;
  if (lastMessageAt && now - lastMessageAt > PING_WATCHDOG_MS) { reconnect('stale-socket'); return true; }
  return false;
}
function status() {
  return {
    started,
    connected: Boolean(ws && ws.readyState === WebSocket.OPEN && connected),
    subscribed_rooms: confirmedRooms.size,
    pending_rooms: roomToChannel.size - confirmedRooms.size,
    wanted_rooms: roomToChannel.size + unresolvedChannels.size,
    unresolved_channels: [...unresolvedChannels.entries()].map(([channel_id, v]) => ({ channel_id, reason: v.reason })),
    ...(lastMessageAt ? { last_message_at: lastMessageAt } : {}),
  };
}

module.exports = {
  start,
  stop,
  syncAll,
  syncChannel,
  setChatroomId,
  normalizePusherChat,
  handlePusherMessage,
  watchdogTick,
  isSubscribed: (channelId, roomId) => confirmedRooms.has(roomId) && roomToChannel.get(roomId) === channelId,
  status,
};
