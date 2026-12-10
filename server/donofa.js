const WebSocket = require('ws');
const config = require('./config');
const db = require('./db');
const realtime = require('./realtime');
const bot = require('./bot');
const { isFeatureEnabled, getSettings: getChannelSettings } = require('./channels');
const { log } = require('./log');
const { httpError } = require('./errors');

const D = config.donofa;
const EVERY_MS = 30e3;
const RECONNECT_BASE_MS = 5000;
const RECONNECT_MAX_MS = 60000;
// Every streamer uses only their own Donofa key. Each channel has its own socket, goal and top list.
const state = new Map();

const stateOf = (channelId) => {
  let s = state.get(channelId);
  if (!s) {
    s = {
      goal: null,
      goalAt: 0,
      top: null,
      topAt: 0,
      ws: null,
      wsStatus: 'disconnected',
      lastSyncAt: 0,
      lastError: null,
      retryCount: 0,
      reconnectTimer: null,
    };
    state.set(channelId, s);
  }
  return s;
};

function keyOf(channelId) {
  return db.prepare('SELECT api_key FROM donofa_keys WHERE channel_id = ?').get(channelId)?.api_key || '';
}

const hasKey = (channelId) => !!keyOf(channelId);

// The streamer enters only the bare Donofa key; the server adds the `Api `
// prefix itself when sending the Authorization header. A pasted `Api `
// prefix (any casing) and surrounding whitespace are stripped first, so the
// header is always exactly `Authorization: Api <bare-key>` — never `Api Api`.
function normalizeKey(raw) {
  return String(raw || '').trim().replace(/^api\s+/i, '').trim();
}
const authHeader = (apiKey) => `Api ${normalizeKey(apiKey)}`;

// Checks the key against Donofa before it is stored: 401/403 means the key is wrong,
// anything else non-OK means Donofa itself is unreachable. Never stores an unverified key.
async function verifyKey(apiKey) {
  const res = await fetch(`${D.base}/api/v2/goals/default`, {
    headers: { Authorization: authHeader(apiKey) },
    signal: AbortSignal.timeout(10000),
  }).catch(() => { throw httpError(502, 'دونوفا در دسترس نیست؛ دوباره تلاش کنید'); });
  if (res.status === 401 || res.status === 403) throw httpError(400, 'کلید Donofa معتبر نیست؛ کلید را از داشبورد Donofa خودتان بررسی کنید');
  if (!res.ok) throw httpError(502, `دونوفا در دسترس نیست (خطای ${res.status})؛ دوباره تلاش کنید`);
  return true;
}

function saveKey(channelId, apiKey) {
  db.prepare(`INSERT INTO donofa_keys (channel_id, api_key, updated_at) VALUES (?, ?, ?)
    ON CONFLICT(channel_id) DO UPDATE SET api_key = excluded.api_key, updated_at = excluded.updated_at`)
    .run(channelId, normalizeKey(apiKey), Date.now());
  const s = stateOf(channelId);
  s.lastError = null;
}

function deleteKey(channelId) {
  db.prepare('DELETE FROM donofa_keys WHERE channel_id = ?').run(channelId);
  const s = state.get(channelId);
  if (s) {
    s.goal = null;
    s.top = null;
    s.lastError = null;
    s.wsStatus = 'disconnected';
    if (s.reconnectTimer) clearTimeout(s.reconnectTimer);
    s.reconnectTimer = null;
    if (s.ws) s.ws.terminate();
    s.ws = null;
  }
}

async function call(apiKey, path) {
  const res = await fetch(`${D.base}${path}`, {
    headers: { Authorization: authHeader(apiKey) },
    signal: AbortSignal.timeout(10000),
  }).catch(() => {
    throw httpError(502, 'ارتباط با سرور Donofa برقرار نشد');
  });
  // Donofa answers 401 (docs) or 403 (live) for a wrong key; 404 means the
  // streamer has not created a goal yet; 429 is rate limiting. Each gets a
  // plain Persian message instead of silence or a bare status number.
  if (res.status === 401 || res.status === 403) throw httpError(502, 'کلید Donofa معتبر نیست؛ کلید را از داشبورد Donofa خودتان بررسی کنید');
  if (res.status === 404) throw httpError(502, 'هنوز هدفی در Donofa نساخته‌اید؛ اول در داشبورد Donofa یک هدف بسازید');
  if (res.status === 429) throw httpError(502, 'دونوفا موقتاً محدودیت نرخ گذاشته؛ چند دقیقه دیگر دوباره تلاش کنید');
  if (!res.ok) throw httpError(502, `دونوفا: خطای ${res.status}`);
  return res.json();
}

const items = (d) => (Array.isArray(d) ? d : Array.isArray(d?.data) ? d.data : []);

function normGoal(d) {
  const g = d?.data && !Array.isArray(d.data) ? d.data : d || {};
  return {
    title: String(g.title ?? g.name ?? 'هدف دونیت'),
    target: Number(g.target ?? g.amount ?? 0) || 0,
    current: Number(g.current ?? g.collected ?? 0) || 0,
  };
}

async function refreshGoal(channelId) {
  const apiKey = keyOf(channelId);
  if (!apiKey) return;
  const s = stateOf(channelId);
  try {
    s.goal = normGoal(await call(apiKey, '/api/v2/goals/default'));
    s.goalAt = Date.now();
    s.lastSyncAt = s.goalAt;
    s.lastError = null;
    realtime.publish(channelId, 'goal', goalFor(channelId));
  } catch (e) {
    s.lastError = String(e.message || 'خطا در همگام‌سازی دونوفا').slice(0, 180);
    log('warn', 'donofa', e.message, channelId);
  }
}

async function top(channelId) {
  const apiKey = keyOf(channelId);
  if (!apiKey) return [];
  const s = stateOf(channelId);
  if (s.top && Date.now() - s.topAt < 60e3) return s.top;
  try {
    s.top = items(await call(apiKey, '/api/v2/donates/top')).slice(0, 10).map((d) => ({
      name: String(d.name ?? d.donor ?? d.username ?? 'ناشناس'),
      amount: Number(d.amount ?? d.total ?? 0) || 0,
    }));
    s.topAt = Date.now();
    s.lastSyncAt = Math.max(s.lastSyncAt, s.topAt);
    s.lastError = null;
    return s.top;
  } catch (e) {
    s.lastError = String(e.message || 'خطا در خواندن برترین دونیت‌ها').slice(0, 180);
    throw e;
  }
}

// A donation is stored once by its Donofa id; repeats from the socket and the poll are ignored.
function ingest(channelId, d, live) {
  const donor = String(d.name ?? d.donor ?? d.username ?? 'ناشناس').slice(0, 100);
  const amount = Math.round(Number(d.amount ?? d.price ?? 0)) || 0;
  const message = d.message ? String(d.message).slice(0, 300) : null;
  const at = Date.parse(d.created_at ?? d.date ?? '') || Date.now();
  const externalId = String(d.id ?? d.uuid ?? '') || `${donor}|${amount}|${at}`;
  const r = db.prepare(`INSERT OR IGNORE INTO donations (channel_id, external_id, donor, amount, message, created_at)
    VALUES (?, ?, ?, ?, ?, ?)`).run(channelId, externalId, donor, amount, message, at);
  if (!r.changes) return;
  if (live) {
    realtime.publish(channelId, 'donation', { donor, amount, message, at });
    // Automatic thanks, only when bot + donofa_thanks are enabled and amount clears threshold.
    const ds = getSettings(channelId);
    const chSettings = getChannelSettings(channelId);
    if (isFeatureEnabled(chSettings, 'donofa_thanks') && ds.thanks_text && amount >= ds.min_alert_amount) {
      const text = ds.thanks_text.replaceAll('{donor}', donor).replaceAll('{amount}', String(amount));
      bot.say(channelId, text).catch((e) => log('warn', 'donofa', `تشکر خودکار: ${e.message}`, channelId));
    }
  }
  realtime.publish(channelId, 'counters', {});
  refreshGoal(channelId);
}

// Live feed: Pusher-style socket, channel user.<this streamer's key>, event .donate.created.
function connect(channelId) {
  const apiKey = keyOf(channelId);
  const s = stateOf(channelId);
  if (!apiKey || s.ws) return;
  if (s.reconnectTimer) {
    clearTimeout(s.reconnectTimer);
    s.reconnectTimer = null;
  }
  s.wsStatus = s.retryCount > 0 ? 'reconnecting' : 'connecting';
  const ws = new WebSocket(D.wsUrl);
  s.ws = ws;
  ws.on('open', () => {
    s.retryCount = 0;
    s.wsStatus = 'connected';
    s.lastSyncAt = Date.now();
    s.lastError = null;
    ws.send(JSON.stringify({ event: 'pusher:subscribe', data: { channel: `user.${normalizeKey(apiKey)}` } }));
    log('info', 'donofa', 'اتصال زنده دونیت برقرار شد', channelId);
  });
  ws.on('message', (raw) => {
    let m;
    try { m = JSON.parse(raw.toString()); } catch { return; }
    if (m.event === 'pusher:ping') return ws.send(JSON.stringify({ event: 'pusher:pong', data: {} }));
    if (m.event === '.donate.created') {
      try {
        ingest(channelId, typeof m.data === 'string' ? JSON.parse(m.data) : m.data, true);
      } catch (e) {
        log('warn', 'donofa', `پیام نامعتبر: ${e.message}`, channelId);
      }
    }
  });
  ws.on('error', (e) => {
    s.lastError = String(e.message || 'خطا در وب‌سوکت دونوفا').slice(0, 180);
    s.wsStatus = 'reconnecting';
    log('warn', 'donofa', `وب‌سوکت: ${e.message}`, channelId);
  });
  ws.on('close', () => {
    if (s.ws === ws) s.ws = null;
    if (!hasKey(channelId)) {
      s.wsStatus = 'disconnected';
      return;
    }
    s.wsStatus = 'reconnecting';
    const delay = Math.min(RECONNECT_MAX_MS, RECONNECT_BASE_MS * (2 ** Math.min(s.retryCount, 4)));
    s.retryCount += 1;
    s.reconnectTimer = setTimeout(() => connect(channelId), delay);
    if (typeof s.reconnectTimer.unref === 'function') s.reconnectTimer.unref();
  });
}

async function pollLast(channelId) {
  const apiKey = keyOf(channelId);
  if (!apiKey) return;
  const s = stateOf(channelId);
  try {
    for (const d of items(await call(apiKey, '/api/v2/donates/last'))) ingest(channelId, d, false);
    s.lastSyncAt = Date.now();
    s.lastError = null;
  } catch (e) {
    s.lastError = String(e.message || 'خطا در همگام‌سازی دونوفا').slice(0, 180);
    log('warn', 'donofa', e.message, channelId);
  }
}

function goalFor(channelId) {
  const s = stateOf(channelId);
  let goal;
  if (s.goal) goal = { ...s.goal, source: 'donofa', fetched_at: s.goalAt };
  else {
    const current = db.prepare('SELECT COALESCE(SUM(amount), 0) AS s FROM donations WHERE channel_id = ?').get(channelId).s;
    goal = { title: 'هدف دونیت', target: 0, current, source: 'local', fetched_at: 0 };
  }
  // The streamer can override the goal title and target; the raised amount still comes from Donofa (or the local sum).
  const over = getSettings(channelId);
  if (over.goal_target > 0) {
    return { ...goal, title: over.goal_title || goal.title, target: over.goal_target, custom: true };
  }
  return { ...goal, custom: false };
}

function statusOf(channelId) {
  const configured = hasKey(channelId);
  if (!configured) {
    return { configured: false, status: 'unconfigured', last_sync_at: 0, error: null };
  }
  const s = stateOf(channelId);
  const apiOk = s.lastSyncAt > 0 && !s.lastError;
  let status = 'reconnecting';
  if (s.wsStatus === 'connected' || apiOk) status = 'connected';
  else if (s.lastError && s.wsStatus !== 'connecting') status = 'disconnected';
  return {
    configured: true,
    status,
    ws_status: s.wsStatus,
    last_sync_at: s.lastSyncAt || 0,
    error: s.lastError || null,
  };
}

function getSettings(channelId) {
  const row = db.prepare('SELECT * FROM donation_settings WHERE channel_id = ?').get(channelId);
  return {
    goal_title: row?.goal_title || null,
    goal_target: row?.goal_target || 0,
    thanks_text: row?.thanks_text || '',
    min_alert_amount: row?.min_alert_amount || 0,
  };
}

function saveSettings(channelId, patch) {
  const cur = getSettings(channelId);
  const next = {
    goal_title: patch.goal_title !== undefined ? patch.goal_title : cur.goal_title,
    goal_target: patch.goal_target !== undefined ? patch.goal_target : cur.goal_target,
    thanks_text: patch.thanks_text !== undefined ? patch.thanks_text : cur.thanks_text,
    min_alert_amount: patch.min_alert_amount !== undefined ? patch.min_alert_amount : cur.min_alert_amount,
  };
  db.prepare(`INSERT INTO donation_settings (channel_id, goal_title, goal_target, thanks_text, min_alert_amount, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(channel_id) DO UPDATE SET goal_title = excluded.goal_title, goal_target = excluded.goal_target,
      thanks_text = excluded.thanks_text, min_alert_amount = excluded.min_alert_amount, updated_at = excluded.updated_at`)
    .run(channelId, next.goal_title, next.goal_target, next.thanks_text, next.min_alert_amount, Date.now());
  return next;
}

// Brings one streamer's feed up to date now: the socket, the goal and the last donations.
async function sync(channelId) {
  if (!hasKey(channelId)) return;
  connect(channelId);
  await refreshGoal(channelId);
  await pollLast(channelId);
}

function start() {
  const tick = () => {
    for (const { channel_id: id } of db.prepare('SELECT channel_id FROM donofa_keys').all()) {
      sync(id).catch((e) => log('warn', 'donofa', e.message, id));
    }
  };
  tick();
  setInterval(tick, EVERY_MS).unref();
}

module.exports = { start, sync, goalFor, top, saveKey, deleteKey, hasKey, verifyKey, ingest, getSettings, saveSettings, statusOf, normalizeKey };
