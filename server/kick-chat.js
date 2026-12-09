const WebSocket = require('ws');
const db = require('./db');
const webhooks = require('./webhooks');
const modVerify = require('./mod-verify');
const { getChannel } = require('./channels');
const { log } = require('./log');

const PUSHER_URL = 'wss://ws-us2.pusher.com/app/32cbd69e4b950bf97679?protocol=7&client=js&version=7.6.0&flash=false';
const SYNC_EVERY_MS = 60e3;
const RECONNECT_BASE_MS = 3000;
const RECONNECT_MAX_MS = 30000;

let ws = null;
let started = false;
let retryCount = 0;
let reconnectTimer = null;
let syncTimer = null;

// Map chatroomId -> channelId, and track active Pusher subscriptions
const roomToChannel = new Map();
const subscribedRooms = new Set();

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
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  if (subscribedRooms.has(cid)) return;
  subscribedRooms.add(cid);
  ws.send(JSON.stringify({
    event: 'pusher:subscribe',
    data: { auth: '', channel: `chatrooms.${cid}.v2` },
  }));
}

async function syncChannel(channelId) {
  const ch = getChannel(channelId);
  if (!ch || !ch.access_token) return null;
  let chatroomId = ch.chatroom_id ? Number(ch.chatroom_id) : null;
  if (!chatroomId) {
    chatroomId = await modVerify.resolveChatroomId(ch.id, ch.slug).catch(() => null);
  }
  if (chatroomId) {
    roomToChannel.set(chatroomId, ch.id);
    subscribeRoom(chatroomId);
  }
  return chatroomId;
}

async function syncAll() {
  const rows = db.prepare('SELECT id FROM channels WHERE access_token IS NOT NULL').all();
  for (const row of rows) {
    await syncChannel(row.id).catch(() => {});
  }
}

function handlePusherMessage(rawText) {
  const msg = parseJsonSafe(rawText);
  if (!msg) return;
  if (msg.event === 'pusher:ping') {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ event: 'pusher:pong', data: {} }));
    }
    return;
  }
  if (msg.event === 'pusher:connection_established') {
    retryCount = 0;
    for (const roomId of roomToChannel.keys()) subscribeRoom(roomId);
    syncAll().catch(() => {});
    return;
  }
  if (msg.event === 'App\\Events\\ChatMessageEvent' || msg.event === 'App\\Events\\ChatMessageSentEvent') {
    const match = /^chatrooms\.(\d+)\.v2$/i.exec(String(msg.channel || ''));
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
    const payload = normalizePusherChat(channel, msg.data);
    if (!payload) return;
    webhooks.onChat(channel, payload).catch((e) => log('warn', 'kick-chat', e.message, channel.id));
  }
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

function connect() {
  if (!started || ws) return;
  subscribedRooms.clear();
  try {
    const sock = new WebSocket(PUSHER_URL, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Origin: 'https://kick.com',
      },
    });
    ws = sock;
    sock.on('open', () => {
      retryCount = 0;
      for (const roomId of roomToChannel.keys()) subscribeRoom(roomId);
      syncAll().catch(() => {});
      log('info', 'kick-chat', 'شنود زنده چت Kick (۲۴ ساعته) متصل شد');
    });
    sock.on('message', (data) => handlePusherMessage(data.toString()));
    sock.on('error', (e) => {
      log('warn', 'kick-chat', `وب‌سوکت چت Kick: ${e.message}`);
    });
    sock.on('close', () => {
      if (ws === sock) ws = null;
      subscribedRooms.clear();
      scheduleReconnect();
    });
  } catch (e) {
    ws = null;
    log('warn', 'kick-chat', `خطا در اتصال چت Kick: ${e.message}`);
    scheduleReconnect();
  }
}

function start() {
  if (started) return;
  started = true;
  syncAll().catch(() => {});
  connect();
  syncTimer = setInterval(() => {
    syncAll().catch(() => {});
  }, SYNC_EVERY_MS);
  if (typeof syncTimer.unref === 'function') syncTimer.unref();
}

function stop() {
  started = false;
  if (reconnectTimer) clearTimeout(reconnectTimer);
  if (syncTimer) clearInterval(syncTimer);
  reconnectTimer = null;
  syncTimer = null;
  if (ws) ws.terminate();
  ws = null;
  subscribedRooms.clear();
}

function status() {
  return {
    started,
    connected: Boolean(ws && ws.readyState === WebSocket.OPEN),
    subscribed_rooms: subscribedRooms.size,
  };
}

module.exports = {
  start,
  stop,
  syncAll,
  syncChannel,
  normalizePusherChat,
  status,
  PUSHER_URL,
};
