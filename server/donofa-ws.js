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
// The socket is the live path. «Connected» means the subscription was
// accepted (pusher:subscription_succeeded), not merely that the socket
// opened — a dead-but-open socket must not suppress REST polling. A
// pusher:error or ~90s without any activity (ping/donation/goal) tears
// the socket down and reconnects with exponential backoff (5s base, 60s
// cap) until disconnect() is called. When it is down, the caller falls
// back to the v2 REST API (60s polling, plus a slow reconciliation poll
// even while the socket is up).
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
const ACTIVITY_TIMEOUT_MS = 90000;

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
  activityTimeoutMs = ACTIVITY_TIMEOUT_MS,
} = {}) {
  // channelId -> { ws, status, retryCount, reconnectTimer, wanted }
  const sockets = new Map();

  const entryOf = (channelId) => {
    let e = sockets.get(channelId);
    if (!e) {
      e = { ws: null, status: 'disconnected', retryCount: 0, reconnectTimer: null, activityTimer: null, pingTimer: null, wanted: false, apiKey: null, lastError: null };
      sockets.set(channelId, e);
    }
    return e;
  };

  const setStatus = (channelId, status, error = null) => {
    const e = entryOf(channelId);
    if (error) e.lastError = error;
    if (status === 'connected') e.lastError = null;
    if (e.status !== status || error) {
      e.status = status;
      onStatus(channelId, status, error);
    }
  };

  const clearActivity = (e) => {
    if (e.activityTimer) { clearTimeout(e.activityTimer); e.activityTimer = null; }
  };
  const clearTimers = (e) => {
    clearActivity(e);
    if (e.pingTimer) { clearInterval(e.pingTimer); e.pingTimer = null; }
  };

  // Client-side ping at half the activity window: a quiet-but-healthy
  // socket answers with pong and stays up; a dead one stays silent and
  // the activity timer tears it down.
  const armPing = (channelId) => {
    const e = entryOf(channelId);
    if (e.pingTimer) clearInterval(e.pingTimer);
    e.pingTimer = setInterval(() => {
      if (e.ws) {
        try { e.ws.send(JSON.stringify({ event: 'pusher:ping', data: {} })); } catch { /* close handler follows */ }
      }
    }, Math.max(10, Math.floor(activityTimeoutMs / 2)));
    if (typeof e.pingTimer.unref === 'function') e.pingTimer.unref();
  };

  // Any inbound frame proves liveness; silence for activityTimeoutMs means
  // the socket is dead even if TCP still looks open.
  const armActivity = (channelId) => {
    const e = entryOf(channelId);
    clearActivity(e);
    e.activityTimer = setTimeout(() => {
      e.activityTimer = null;
      log('warn', 'donofa-ws', 'سوکت دونوفا بی‌حرکت ماند؛ اتصال دوباره', channelId);
      teardown(channelId, 'اتصال زنده دونوفا بی‌حرکت ماند');
    }, activityTimeoutMs);
    if (typeof e.activityTimer.unref === 'function') e.activityTimer.unref();
  };

  // Tear a broken socket down and schedule reconnect (when still wanted).
  function teardown(channelId, error) {
    const e = entryOf(channelId);
    clearTimers(e);
    const ws = e.ws;
    e.ws = null;
    if (ws) { try { ws.terminate(); } catch { /* already gone */ } }
    if (!e.wanted) { setStatus(channelId, 'disconnected', error); return; }
    setStatus(channelId, 'reconnecting', error);
    scheduleReconnect(channelId);
  }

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
    armActivity(channelId);
    if (m.event === 'pusher:ping') {
      if (e.ws) e.ws.send(JSON.stringify({ event: 'pusher:pong', data: {} }));
      return;
    }
    if (m.event === 'pusher:connection_established') return;
    if (m.event === 'pusher:subscription_succeeded') {
      // Only now is the feed actually live.
      if (!m.channel || m.channel === `user.${e.apiKey}`) {
        e.retryCount = 0;
        setStatus(channelId, 'connected');
        log('info', 'donofa-ws', 'اتصال زنده دونیت برقرار شد', channelId);
      }
      return;
    }
    if (m.event === 'pusher:error') {
      const data = parseData(m.data) || {};
      const detail = data.message || data.error || JSON.stringify(data).slice(0, 120);
      log('warn', 'donofa-ws', `خطای سابسکرایب: ${detail}`, channelId);
      teardown(channelId, `خطای اتصال زنده دونوفا: ${detail}`.slice(0, 180));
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
    if (e.ws && e.apiKey && e.apiKey !== apiKey) {
      // Key replaced: the old account's user.<old-key> subscription must
      // die before the new one starts — never two accounts on one channel.
      clearTimers(e);
      const old = e.ws;
      e.ws = null;
      try { old.terminate(); } catch { /* already gone */ }
    }
    e.apiKey = apiKey;
    e.wanted = true;
    if (e.ws) return; // already connected or connecting with this key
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
      if (e.ws !== ws) return;
      // Open is not connected: stay 'connecting' until Donofa confirms the
      // subscription, so REST polling keeps running in the meantime.
      setStatus(channelId, 'connecting');
      armActivity(channelId);
      armPing(channelId);
      ws.send(JSON.stringify({ event: 'pusher:subscribe', data: { channel: `user.${apiKey}` } }));
    });
    ws.on('message', (raw) => handleMessage(channelId, raw));
    ws.on('error', (err) => {
      log('warn', 'donofa-ws', `وب‌سوکت: ${err.message || 'خطا'}`, channelId);
    });
    ws.on('close', () => {
      if (e.ws !== ws) return; // superseded socket (key change/teardown)
      e.ws = null;
      clearTimers(e);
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
    clearTimers(e);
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

module.exports = { createDonofaWs, RECONNECT_BASE_MS, RECONNECT_MAX_MS, ACTIVITY_TIMEOUT_MS };
