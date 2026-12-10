'use strict';
// Realtime Donofa feed over the Laravel Reverb / Pusher websocket.
//
// One socket per streamer, subscribed to the Echo channel `user.<bare-key>`
// with that streamer's own Donofa key — a key only ever sees its own
// account. Events handled:
//   .donate.created  — a new donation (live alert + thanks)
//   .goal.updated    — the goal total moved (refresh the goal bar)
//   .goal.completed  — the goal was reached
//   .timer.updated   — a countdown timer on the goal changed
//
// The socket is the only live path. When it is down, the caller falls back
// to the v2 REST API (60s polling); the socket itself reconnects with
// exponential backoff (5s base, 60s cap) until disconnect() is called.
//
// No Donofa call is ever made from browser/client code — this module runs
// server-side only. The `ws` dependency already in package.json is used;
// no new npm dependency.
//
// Testability: the WebSocket constructor and the backoff timings are
// injectable, so tests can drive the whole lifecycle with a fake socket
// and no network.

const RECONNECT_BASE_MS = 5000;
const RECONNECT_MAX_MS = 60000;

function parseData(raw) {
  if (raw == null) return null;
  if (typeof raw === 'string') {
    try { return JSON.parse(raw); } catch { return null; }
  }
  return raw;
}

function createDonofaWs({
  wsUrl,
  WebSocketImpl = require('ws'),
  onDonate = () => {},
  onGoal = () => {},
  onTimer = () => {},
  onStatus = () => {},
  log = () => {},
  reconnectBaseMs = RECONNECT_BASE_MS,
  reconnectMaxMs = RECONNECT_MAX_MS,
} = {}) {
  // channelId -> { ws, status, retryCount, reconnectTimer, wanted }
  const sockets = new Map();

  const entryOf = (channelId) => {
    let e = sockets.get(channelId);
    if (!e) {
      e = { ws: null, status: 'disconnected', retryCount: 0, reconnectTimer: null, wanted: false };
      sockets.set(channelId, e);
    }
    return e;
  };

  const setStatus = (channelId, status) => {
    const e = entryOf(channelId);
    if (e.status !== status) {
      e.status = status;
      onStatus(channelId, status);
    }
  };

  const delayFor = (retryCount) =>
    Math.min(reconnectMaxMs, reconnectBaseMs * (2 ** Math.min(retryCount, 4)));

  const scheduleReconnect = (channelId) => {
    const e = entryOf(channelId);
    if (!e.wanted) return;
    const delay = delayFor(e.retryCount);
    e.retryCount += 1;
    setStatus(channelId, 'reconnecting');
    if (e.reconnectTimer) clearTimeout(e.reconnectTimer);
    e.reconnectTimer = setTimeout(() => {
      e.reconnectTimer = null;
      connect(channelId, e.apiKey);
    }, delay);
    if (typeof e.reconnectTimer.unref === 'function') e.reconnectTimer.unref();
  };

  const handleMessage = (channelId, raw) => {
    let m;
    try { m = JSON.parse(raw.toString()); } catch { return; }
    const e = entryOf(channelId);
    if (m.event === 'pusher:ping') {
      if (e.ws) e.ws.send(JSON.stringify({ event: 'pusher:pong', data: {} }));
      return;
    }
    if (m.event === 'pusher:connection_established' || m.event === 'pusher:subscription_succeeded') return;
    if (m.event === 'pusher:error') {
      log('warn', 'donofa-ws', `خطای سابسکرایب: ${JSON.stringify(m.data || {}).slice(0, 180)}`, channelId);
      return;
    }
    const data = parseData(m.data);
    if (m.event === '.donate.created') {
      if (data) onDonate(channelId, data);
    } else if (m.event === '.goal.updated' || m.event === '.goal.completed') {
      if (data) onGoal(channelId, data, m.event);
    } else if (m.event === '.timer.updated') {
      if (data) onTimer(channelId, data);
    }
    // Unknown events are ignored — Donofa may add more later.
  };

  function connect(channelId, apiKey) {
    const e = entryOf(channelId);
    if (!apiKey) return;
    e.apiKey = apiKey;
    e.wanted = true;
    if (e.ws) return; // already connected or connecting
    if (e.reconnectTimer) {
      clearTimeout(e.reconnectTimer);
      e.reconnectTimer = null;
    }
    setStatus(channelId, e.retryCount > 0 ? 'reconnecting' : 'connecting');
    let ws;
    try {
      ws = new WebSocketImpl(wsUrl);
    } catch (err) {
      log('warn', 'donofa-ws', `ساخت وب‌سوکت: ${err.message}`, channelId);
      scheduleReconnect(channelId);
      return;
    }
    e.ws = ws;
    ws.on('open', () => {
      e.retryCount = 0;
      setStatus(channelId, 'connected');
      ws.send(JSON.stringify({ event: 'pusher:subscribe', data: { channel: `user.${apiKey}` } }));
      log('info', 'donofa-ws', 'اتصال زنده دونیت برقرار شد', channelId);
    });
    ws.on('message', (raw) => handleMessage(channelId, raw));
    ws.on('error', (err) => {
      log('warn', 'donofa-ws', `وب‌سوکت: ${err.message || 'خطا'}`, channelId);
    });
    ws.on('close', () => {
      if (e.ws === ws) e.ws = null;
      if (!e.wanted) {
        setStatus(channelId, 'disconnected');
        return;
      }
      scheduleReconnect(channelId);
    });
  }

  function disconnect(channelId) {
    const e = sockets.get(channelId);
    if (!e) return;
    e.wanted = false;
    if (e.reconnectTimer) {
      clearTimeout(e.reconnectTimer);
      e.reconnectTimer = null;
    }
    if (e.ws) {
      try { e.ws.terminate(); } catch { /* already gone */ }
      e.ws = null;
    }
    setStatus(channelId, 'disconnected');
  }

  const status = (channelId) => entryOf(channelId).status;
  const isConnected = (channelId) => entryOf(channelId).status === 'connected';

  return { connect, disconnect, status, isConnected, delayFor };
}

module.exports = { createDonofaWs, RECONNECT_BASE_MS, RECONNECT_MAX_MS };
