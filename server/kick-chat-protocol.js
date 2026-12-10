// Pure Centrifugo protocol helpers for Kick's live chat (server/kick-chat.js).
// Zero dependencies and zero I/O, so this module is unit-testable on its own.
//
// Why Centrifugo and not Pusher: Kick retired its Pusher app — the key
// 32cbd69e4b950bf97679 is rejected with 4001 ("not in this cluster") on
// EVERY Pusher cluster (probed 2026-12-10: us2, eu, mt1, us3, ap1-ap4,
// sa1). Kick's own web client now uses Centrifugo: POST the realtime
// connection endpoint, POST the auth endpoint for a guest JWT, then speak
// Centrifugo's newline-delimited JSON protocol. This flow is proven live
// by the Khamseh bot since 2026-11-22 and was re-verified live for
// challengingsub (chatroom 86657745) on 2026-12-10: connect ack
// (ttl 2699, ping 25), subscribe ack for chatrooms.86657745.v2 in 0.1s,
// server ping {} answered with "{}".
'use strict';

const REALTIME_BASE = 'https://web.kick.com/api/v1/realtime';

function realtimeConnectionUrl(channelId) {
  return `${REALTIME_BASE}/channels/${Number(channelId)}/chat/connection`;
}

function realtimeAuthUrl() {
  return `${REALTIME_BASE}/auth/connection`;
}

// Body for the connection endpoint. Kick answers with connections[]; we
// always pick the centrifugo entry (its credentials.url is region-specific
// — never hardcode a realtime host).
function connectionRequestBody(clientId) {
  return {
    client: { id: String(clientId), type: 'web' },
    capabilities: { accepted_providers: [{ provider: 'pusher' }, { provider: 'centrifugo' }] },
  };
}

function connectCommand(id, token) {
  return { id, connect: { token: String(token), name: 'js', version: '' } };
}

function subscribeCommand(id, chatroomId) {
  return { id, subscribe: { channel: `chatrooms.${Number(chatroomId)}.v2` } };
}

// Kick namespaces live events, e.g. "App\Events\ChatMessageEvent" (seen with
// both one and two backslashes) — strip the prefix before routing.
function stripEventPrefix(event) {
  return String(event || '').replace(/^App\\+Events\\+/, '');
}

function isChatMessageEvent(event) {
  return stripEventPrefix(event) === 'ChatMessageEvent';
}

// Classify one newline-delimited Centrifugo frame. Returns null for blank
// or unparseable lines; { kind: 'ping' } for the server's empty-object
// ping (the client must answer with the string "{}").
function parseFrame(line) {
  if (!line || !String(line).trim()) return null;
  let msg;
  try {
    msg = JSON.parse(String(line));
  } catch {
    return null;
  }
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return null;
  if (Object.keys(msg).length === 0) return { kind: 'ping' };
  if (msg.connect) {
    return {
      kind: 'connect',
      client: msg.connect.client || null,
      version: msg.connect.version || null,
      ttl: Number(msg.connect.ttl) || 0,
      ping: Number(msg.connect.ping) || 0,
    };
  }
  if (msg.subscribe !== undefined) return { kind: 'subscribe', id: msg.id ?? null };
  if (msg.push && msg.push.pub && msg.push.pub.data !== undefined) {
    return { kind: 'push', channel: msg.push.channel || null, data: msg.push.pub.data };
  }
  if (msg.error) return { kind: 'error', error: msg.error, id: msg.id ?? null };
  return { kind: 'unknown', msg };
}

// Pull the chat event out of a push payload: { event, data } where data may
// be a JSON string or an object already. Returns null when there is no
// usable event.
function extractChatEvent(pushData) {
  if (!pushData || typeof pushData !== 'object') return null;
  const event = pushData.event;
  if (!event) return null;
  let payload = pushData.data;
  if (typeof payload === 'string') {
    try {
      payload = JSON.parse(payload);
    } catch {
      return null;
    }
  }
  if (!payload || typeof payload !== 'object') return null;
  return { event: stripEventPrefix(event), payload };
}

module.exports = {
  REALTIME_BASE,
  realtimeConnectionUrl,
  realtimeAuthUrl,
  connectionRequestBody,
  connectCommand,
  subscribeCommand,
  stripEventPrefix,
  isChatMessageEvent,
  parseFrame,
  extractChatEvent,
};
