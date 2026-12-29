// Batch 15 part 1 — Studio widgets integrated into the live app.
//
// Widget instances are per-channel rows with a versioned JSON config
// (the Studio WidgetConfig contract, schemaVersion 1) and a Browser
// Source token that is stored ONLY as a sha256 hash (same pattern as
// overlay.js / monitor.js). The raw token is returned exactly once, at
// create / duplicate / rotate; list/get return it masked, so a leaked
// session or DB dump never reveals a live OBS link.
//
// The renderer (OBS, no session) polls with its token. Events are mapped
// from the SAME tables the rest of the app already writes — events
// (webhooks), donations (Donofa + Reymit), chat_messages,
// channel_point_redemptions — plus a state snapshot (goal, poll, song,
// viewers, leaderboards, pinned, ticker) rebuilt from live tables on
// every poll and sent only when it changed. No parallel pipeline.
const crypto = require('crypto');
const db = require('./db');
const { httpError } = require('./errors');

// Batch 18: renderer cursor queries are (channel_id, id > cursor) on
// every long-poll wake. db.js only had (channel_id, type, created_at) /
// (channel_id, created_at) / (channel_id, status, redeemed_at) and
// nothing on donations, so add the cursor indexes here (db.js is not
// edited in this batch; IF NOT EXISTS makes this a no-op once present).
db.exec(`
  CREATE INDEX IF NOT EXISTS widgets_events_channel_id ON events(channel_id, id);
  CREATE INDEX IF NOT EXISTS widgets_donations_channel_id ON donations(channel_id, id);
  CREATE INDEX IF NOT EXISTS widgets_chat_channel_id ON chat_messages(channel_id, id);
  CREATE INDEX IF NOT EXISTS widgets_redemptions_channel_id ON channel_point_redemptions(channel_id, id);
`);

// Batch 18 long-poll: renderers hold one request open instead of
// polling every 2s. realtime.publish() calls notify() (lazy require
// there, so no require cycle: widgets never requires realtime), and
// every waiter for that channel wakes and rechecks its cursor once.
// Waiters are capped per channel so a leaked OBS link cannot pin an
// unbounded number of held requests; over the cap the caller just
// gets the immediate (possibly empty) answer and retries.
const MAX_WAITERS_PER_CHANNEL = 50;
const waiters = new Map(); // channelId -> Set<resolve>

function notify(channelId) {
  const set = waiters.get(channelId);
  if (!set || set.size === 0) return 0;
  const pending = [...set];
  set.clear();
  waiters.delete(channelId);
  for (const resolve of pending) resolve();
  return pending.length;
}

function waiterCount(channelId) {
  return waiters.get(channelId)?.size || 0;
}

// Registers a waiter BEFORE the caller collects, so an event landing
// between the collect and the wait can never be missed (its notify
// resolves this waiter and the recheck sees the row). Returns null
// over the cap; promise resolves true when notified, false on timeout.
function registerWaiter(channelId, waitMs) {
  if (!(waitMs > 0)) return null;
  let set = waiters.get(channelId);
  if (!set) { set = new Set(); waiters.set(channelId, set); }
  if (set.size >= MAX_WAITERS_PER_CHANNEL) return null;
  let entry;
  let timer;
  const cleanup = () => {
    clearTimeout(timer);
    set.delete(entry);
    if (set.size === 0 && waiters.get(channelId) === set) waiters.delete(channelId);
  };
  const promise = new Promise((resolve) => {
    entry = () => { cleanup(); resolve(true); };
    timer = setTimeout(() => { cleanup(); resolve(false); }, waitMs);
    if (typeof timer.unref === 'function') timer.unref();
    set.add(entry);
  });
  return { promise, cancel: cleanup };
}

// The 29 Studio widget types (widgets-src/src/contract/catalog.ts).
const TYPES = [
  'alerts', 'chat', 'donation-goal', 'follower-goal', 'subscriber-goal',
  'kicks-goal', 'event-labels', 'activity-feed', 'emote-wall', 'emote-combo',
  'now-playing', 'poll', 'shoutout', 'viewer-counter', 'end-credits',
  'the-cup', 'wheel-of-fortune', 'hype-train', 'subathon-timer',
  'pinned-message', 'top-donators', 'top-chatters',
  'points-streak-leaderboard', 'countdown', 'clock', 'ticker',
  'recent-donations-marquee', 'redeem-alert', 'giveaway-winner',
];
const TYPE_SET = new Set(TYPES);
const MAX_CONFIG_BYTES = 128 * 1024;
const MAX_INSTANCES_PER_CHANNEL = 100;
const FRESH_MS = 15 * 60e3; // alerts only for genuinely fresh rows (overlay.js rule)

const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');
const newToken = () => crypto.randomBytes(32).toString('base64url'); // 43 chars, like overlay tokens
const newId = () => `w_${crypto.randomBytes(9).toString('base64url')}`;
const isPlainObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

function validateConfig(raw, expectedType = null) {
  if (!isPlainObject(raw)) throw httpError(400, 'کانفیگ ویجت باید یک شیء JSON باشد');
  let json;
  try { json = JSON.stringify(raw); } catch { throw httpError(400, 'کانفیگ ویجت JSON معتبر نیست'); }
  if (Buffer.byteLength(json, 'utf8') > MAX_CONFIG_BYTES) {
    throw httpError(413, `کانفیگ ویجت بزرگ‌تر از سقف ${MAX_CONFIG_BYTES / 1024} کیلوبایت است`);
  }
  if (raw.schemaVersion !== 1) throw httpError(400, 'نسخه اسکیمای کانفیگ پشتیبانی نمی‌شود (schemaVersion باید ۱ باشد)');
  if (!TYPE_SET.has(raw.type)) throw httpError(400, 'نوع ویجت ناشناخته است');
  if (expectedType && raw.type !== expectedType) throw httpError(400, 'نوع ویجت بعد از ساخت قابل تغییر نیست');
  const name = String(raw.name ?? '').trim();
  if (!name || name.length > 80) throw httpError(400, 'نام ویجت باید بین ۱ تا ۸۰ نویسه باشد');
  for (const key of ['scene', 'position', 'design', 'settings']) {
    if (!isPlainObject(raw[key])) throw httpError(400, `بخش «${key}» کانفیگ ویجت کامل نیست`);
  }
  if (typeof raw.design.customCss === 'string' && raw.design.customCss.length > 20000) {
    throw httpError(400, 'CSS سفارشی ویجت بیش از اندازه بلند است');
  }
  // The token never lives inside the stored config; the hash column is
  // the only credential. Strip whatever the client sent.
  const config = { ...raw, name, enabled: raw.enabled !== false, token: '' };
  return config;
}

function rowOf(channelId, id) {
  return db.prepare('SELECT * FROM widget_instances WHERE channel_id = ? AND id = ?').get(channelId, String(id || '')) || null;
}

function view(row, rawToken = null) {
  let config = {};
  try { config = JSON.parse(row.config); } catch { config = {}; }
  return {
    ...config,
    id: row.id,
    type: row.type,
    name: row.name,
    enabled: Boolean(row.enabled),
    token: rawToken || `••••••••${row.token_hint || ''}`,
    token_masked: !rawToken,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function list(channelId) {
  return db.prepare('SELECT * FROM widget_instances WHERE channel_id = ? ORDER BY updated_at DESC, created_at DESC')
    .all(channelId).map((r) => view(r));
}

function create(channelId, rawConfig) {
  const count = db.prepare('SELECT COUNT(*) AS n FROM widget_instances WHERE channel_id = ?').get(channelId).n;
  if (count >= MAX_INSTANCES_PER_CHANNEL) throw httpError(409, `سقف ${MAX_INSTANCES_PER_CHANNEL} ویجت برای هر کانال پر شده است`);
  const config = validateConfig(rawConfig);
  const id = newId();
  const token = newToken();
  const now = Date.now();
  const stored = { ...config, id, createdAt: new Date(now).toISOString(), updatedAt: new Date(now).toISOString() };
  db.prepare(`INSERT INTO widget_instances (id, channel_id, type, name, config, token_hash, token_hint, enabled, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(id, channelId, config.type, config.name, JSON.stringify(stored), hashToken(token), token.slice(-4), config.enabled ? 1 : 0, now, now);
  return { widget: view(rowOf(channelId, id), token), token, url: `/widget/${config.type}?token=${token}` };
}

function get(channelId, id) {
  const row = rowOf(channelId, id);
  if (!row) throw httpError(404, 'ویجت پیدا نشد');
  return view(row);
}

function update(channelId, id, body) {
  const row = rowOf(channelId, id);
  if (!row) throw httpError(404, 'ویجت پیدا نشد');
  const patch = isPlainObject(body) ? body : {};
  let config;
  if (isPlainObject(patch.config)) {
    config = validateConfig(patch.config, row.type);
  } else if (isPlainObject(patch) && patch.type) {
    config = validateConfig(patch, row.type);
  } else {
    // Partial patch (rename / enable toggle from the gallery).
    config = JSON.parse(row.config);
    if (patch.name !== undefined) config.name = String(patch.name).trim();
    if (patch.enabled !== undefined) config.enabled = patch.enabled !== false;
    config = validateConfig(config, row.type);
  }
  const now = Date.now();
  const stored = { ...config, id: row.id, createdAt: new Date(row.created_at).toISOString(), updatedAt: new Date(now).toISOString() };
  db.prepare('UPDATE widget_instances SET name = ?, config = ?, enabled = ?, updated_at = ? WHERE channel_id = ? AND id = ?')
    .run(config.name, JSON.stringify(stored), config.enabled ? 1 : 0, now, channelId, row.id);
  notify(channelId); // wake long-polling renderers: config_version changed
  return view(rowOf(channelId, row.id));
}

function remove(channelId, id) {
  const info = db.prepare('DELETE FROM widget_instances WHERE channel_id = ? AND id = ?').run(channelId, String(id || ''));
  if (!info.changes) throw httpError(404, 'ویجت پیدا نشد');
  db.prepare('DELETE FROM widget_test_events WHERE channel_id = ? AND widget_id = ?').run(channelId, String(id || ''));
  notify(channelId);
  return { ok: true };
}

function duplicate(channelId, id) {
  const row = rowOf(channelId, id);
  if (!row) throw httpError(404, 'ویجت پیدا نشد');
  const config = JSON.parse(row.config);
  config.name = `${row.name} (کپی)`.slice(0, 80);
  return create(channelId, config);
}

function rotate(channelId, id) {
  const row = rowOf(channelId, id);
  if (!row) throw httpError(404, 'ویجت پیدا نشد');
  const token = newToken();
  db.prepare('UPDATE widget_instances SET token_hash = ?, token_hint = ?, updated_at = ? WHERE channel_id = ? AND id = ?')
    .run(hashToken(token), token.slice(-4), Date.now(), channelId, row.id);
  notify(channelId); // old-token renderers wake, recheck, and get 401
  return { widget: view(rowOf(channelId, row.id), token), token, url: `/widget/${row.type}?token=${token}` };
}

// ---------- event mapping (existing tables -> Studio WidgetEvent) ----------

function channelInfo(channelId) {
  const row = db.prepare('SELECT slug, username FROM channels WHERE id = ?').get(channelId) || {};
  return { slug: row.slug || '', displayName: row.username || row.slug || '' };
}

const actorOf = (username, extra = {}) => ({
  username: String(username || 'ناشناس'),
  displayName: String(username || 'ناشناس'),
  badges: [],
  ...extra,
});

function baseEvent(channel, id, type, atMs, actor, data) {
  return { id, type, at: new Date(atMs || Date.now()).toISOString(), channel, actor, data };
}

// events table (webhooks.js): follow/sub/renew/gift/raid/kicks.
// NOTE: no webhook currently inserts 'raid' rows — the mapping is ready
// for when Kick raid delivery is wired, it is not live data today.
function mapEventRow(channel, row) {
  const actor = actorOf(row.username);
  const id = `ev_${row.id}`;
  switch (row.type) {
    case 'follow': return baseEvent(channel, id, 'follow', row.created_at, actor, {});
    case 'sub': return baseEvent(channel, id, 'subscribe', row.created_at, actor, { months: Number(row.amount) || 1, tier: '1' });
    case 'renew': return baseEvent(channel, id, 'subscribe', row.created_at, actor, { months: 1, tier: '1', renewal: true });
    case 'gift': return baseEvent(channel, id, 'gift_sub', row.created_at, actor, { count: Math.max(1, Number(row.amount) || 1), recipients: [] });
    case 'raid': return baseEvent(channel, id, 'raid', row.created_at, actor, { viewers: Number(row.amount) || 0 });
    case 'kicks': return baseEvent(channel, id, 'kicks', row.created_at, actor, { count: Number(row.amount) || 0, message: '' });
    // Batch 19: !so now records a real shoutout event (bot.js).
    case 'shoutout': return baseEvent(channel, id, 'shoutout', row.created_at, actor, { category: '', followers: 0 });
    default: return null; // ban / reward rows are not widget alerts
  }
}

function mapDonationRow(channel, row) {
  return baseEvent(channel, `dn_${row.id}`, 'donation', row.created_at, actorOf(row.donor), {
    amount: Number(row.amount) || 0,
    currency: 'IRT',
    message: row.message || '',
    source: row.source === 'reymit' ? 'reymit' : 'donofa',
  });
}

const EMOTE_RE = /\[emote:(\d{1,20}):([^\[\]:\s]{1,100})\]/g;
function emotesOf(text) {
  const out = [];
  for (const m of String(text || '').matchAll(EMOTE_RE)) {
    out.push({ id: m[1], name: m[2], url: `https://files.kick.com/emotes/${m[1]}/fullsize`, start: m.index, end: m.index + m[0].length });
  }
  return out;
}

function badgesOf(raw) {
  try {
    const arr = JSON.parse(raw || '[]');
    if (!Array.isArray(arr)) return [];
    return arr.map((b) => (typeof b === 'string' ? b : String(b?.type || ''))).filter(Boolean);
  } catch { return []; }
}

function mapChatRow(channel, row) {
  const emotes = emotesOf(row.content);
  const actor = actorOf(row.username, { badges: badgesOf(row.badges), ...(row.color ? { color: row.color } : {}) });
  const events = [baseEvent(channel, `chat_${row.id}`, 'chat_message', row.created_at, actor, {
    id: String(row.id),
    text: String(row.content || ''),
    emotes,
    isCommand: Boolean(row.is_command),
    ...(row.reply_to_username ? { replyTo: { author: row.reply_to_username, snippet: row.reply_to_content || '' } } : {}),
  })];
  for (const em of emotes) {
    events.push(baseEvent(channel, `emote_${row.id}_${em.id}`, 'emote', row.created_at, actor, {
      emoteId: em.id, name: em.name, url: em.url,
    }));
  }
  return events;
}

function mapRedeemRow(channel, row) {
  return baseEvent(channel, `rd_${row.id}`, 'redeem', row.redeemed_at, actorOf(row.username), {
    rewardId: String(row.reward_id || ''),
    rewardTitle: String(row.reward_title || ''),
    // Kick redemption rows do not store the reward cost; 0 = unknown,
    // never invented.
    cost: 0,
    message: String(row.input || ''),
  });
}

// ---------- state snapshot (rebuilt from live tables each poll) ----------

function goalState(channelId, type) {
  if (type === 'donation-goal') {
    // donofa.goalFor already merges Donofa goal / public fallback /
    // local sums and the streamer's custom title+target override.
    const goal = require('./donofa').goalFor(channelId);
    return { current: Number(goal.current) || 0, target: Number(goal.target) || 0, title: goal.title || '', source: goal.source || '' };
  }
  if (type === 'follower-goal') {
    const row = db.prepare('SELECT followers_count, followers_updated_at FROM channels WHERE id = ?').get(channelId) || {};
    // null current = Kick follower count not fetched yet; the renderer
    // keeps the config value instead of showing an invented zero.
    return { current: row.followers_updated_at ? Number(row.followers_count) || 0 : null };
  }
  if (type === 'subscriber-goal') {
    const row = db.prepare(`SELECT COALESCE(SUM(CASE WHEN type = 'gift' THEN amount ELSE 1 END), 0) AS n
      FROM events WHERE channel_id = ? AND type IN ('sub', 'renew', 'gift')`).get(channelId);
    return { current: Number(row.n) || 0 };
  }
  if (type === 'kicks-goal') {
    const row = db.prepare("SELECT COALESCE(SUM(amount), 0) AS n FROM events WHERE channel_id = ? AND type = 'kicks'").get(channelId);
    return { current: Number(row.n) || 0 };
  }
  return null;
}

function pollState(channelId) {
  const poll = require('./raffles-polls').activePoll(channelId);
  if (!poll) return { poll: null };
  return {
    poll: {
      id: poll.id,
      question: poll.question,
      finished: poll.status !== 'open',
      totalVotes: poll.total_votes,
      options: poll.options.map((o) => ({ id: `opt${o.index}`, label: o.label, votes: o.votes })),
    },
  };
}

function songState(channelId) {
  const viewSongs = require('./songs').view(channelId);
  const cur = viewSongs.current;
  if (!cur) return { empty: true };
  const elapsedSec = cur.played_at ? Math.max(0, Math.floor((Date.now() - cur.played_at) / 1000)) : 0;
  return {
    title: cur.title || '',
    artist: cur.channel_title || '',
    requester: cur.requested_by || '',
    durationSec: Number(cur.duration_sec) || 0,
    elapsedSec,
    nextTitle: viewSongs.queue?.[0]?.title || '',
    cover: cur.thumbnail || '',
    paused: Boolean(viewSongs.paused),
  };
}

function collapsedDonations(channelId, limit = null) {
  const rows = db.prepare(`SELECT donor, amount, message, created_at, time_known, source, id
    FROM donations WHERE channel_id = ? ORDER BY id DESC ${limit ? 'LIMIT ?' : ''}`)
    .all(...(limit ? [channelId, limit] : [channelId]));
  return require('./donofa').collapseDonations(rows);
}
function topDonatorRows(channelId, limit) {
  const by = new Map();
  for (const r of collapsedDonations(channelId)) {
    const k = require('./donofa').donorKey(r.donor);
    const cur = by.get(k) || { name: r.donor, amount: 0 };
    cur.amount += Number(r.amount) || 0;
    by.set(k, cur);
  }
  return [...by.values()].sort((a, b) => b.amount - a.amount).slice(0, limit);
}

function leaderboardState(channelId) {
  const donators = topDonatorRows(channelId, 10);
  const chatters = db.prepare(`SELECT u.username AS name, u.points, u.streak_days AS streakDays,
      (SELECT COUNT(*) FROM chat_messages m WHERE m.channel_id = u.channel_id AND m.sender_id = u.kick_user_id) AS messages
    FROM users u WHERE u.channel_id = ?
      AND u.kick_user_id != COALESCE((SELECT kick_user_id FROM bot_account WHERE id = 1), -1)
    ORDER BY u.points DESC LIMIT 10`).all(channelId)
    .map((r) => ({ name: r.name, points: Number(r.points) || 0, streakDays: Number(r.streakDays) || 0, messages: Number(r.messages) || 0 }));
  return { donators, chatters };
}

function creditsState(channelId) {
  const names = (sql, ...args) => db.prepare(sql).all(channelId, ...args).map((r) => r.name).filter(Boolean);
  return {
    sections: {
      donations: topDonatorRows(channelId, 5)
        .map((r) => `${r.name} · ${Number(r.amount).toLocaleString('fa-IR')} تومان`),
      subs: names("SELECT DISTINCT username AS name FROM events WHERE channel_id = ? AND type IN ('sub', 'renew', 'gift') ORDER BY id DESC LIMIT 8"),
      followers: names("SELECT DISTINCT username AS name FROM events WHERE channel_id = ? AND type = 'follow' ORDER BY id DESC LIMIT 8"),
      raids: db.prepare("SELECT username, amount FROM events WHERE channel_id = ? AND type = 'raid' ORDER BY id DESC LIMIT 5")
        .all(channelId).map((r) => `${r.username} (${Number(r.amount) || 0} نفر)`),
    },
  };
}

async function tickerState(config) {
  const itemsWanted = Array.isArray(config?.settings?.items) ? config.settings.items : [];
  const out = { items: [], weather: null, live: false };
  try {
    const fetched = await require('./rates').fetchRateItems({ timeoutMs: 4000 });
    if (fetched?.items) {
      const keyMap = { usd: 'usd', usdt: 'usdt', gold18: 'gold-18k', coin: 'coin-emami', btc: 'btc' };
      const labels = { usd: 'دلار آزاد', usdt: 'تتر (USDT)', gold18: 'طلای ۱۸ عیار', coin: 'سکه امامی', btc: 'بیت‌کوین' };
      for (const key of itemsWanted) {
        const src = keyMap[key];
        const item = src ? fetched.items[src] : null;
        if (!item || item.toman == null) continue;
        const change = typeof item.change_pct === 'number' ? item.change_pct : null;
        out.items.push({
          key,
          label: labels[key] || key,
          value: `${Number(item.toman).toLocaleString('fa-IR')} تومان`,
          delta: change === null ? '' : `${change > 0 ? '+' : ''}${change.toLocaleString('fa-IR', { maximumFractionDigits: 1 })}٪`,
          up: change === null ? true : change >= 0,
        });
      }
      out.live = out.items.length > 0;
    }
  } catch { /* rates source down: empty items, renderer says so */ }
  if (itemsWanted.includes('weather')) {
    try {
      const city = String(config?.settings?.weatherCity || 'تهران');
      const w = await require('./weather').fetchWeather(city, { timeoutMs: 4000 });
      if (w && !w.notFound) out.weather = { temp: `${Number(w.tempC).toLocaleString('fa-IR')}°`, cond: w.condition || '' };
    } catch { /* weather down: omitted, never faked */ }
  }
  return out;
}

// State events tailored to the instance type, so an alerts widget is
// never spammed with leaderboard snapshots it cannot use.
async function stateEvents(channelId, row, config) {
  const channel = channelInfo(channelId);
  const now = Date.now();
  const actor = actorOf(channel.displayName);
  const ev = (type, data) => baseEvent(channel, `state_${type}_${now}`, type, now, actor, { ...data, snapshot: true });
  const out = [];
  switch (row.type) {
    case 'donation-goal':
    case 'follower-goal':
    case 'subscriber-goal':
    case 'kicks-goal':
      out.push(ev('goal_update', goalState(channelId, row.type)));
      break;
    case 'poll':
      out.push(ev('poll_update', pollState(channelId)));
      break;
    case 'now-playing':
      out.push(ev('song_update', songState(channelId)));
      break;
    case 'viewer-counter': {
      const live = db.prepare('SELECT viewers, is_live FROM live_state WHERE channel_id = ?').get(channelId) || {};
      out.push(ev('viewer_count', { count: Number(live.viewers) || 0, live: Boolean(live.is_live) }));
      break;
    }
    case 'top-donators':
    case 'top-chatters':
    case 'points-streak-leaderboard':
      out.push(ev('control_signal', { action: 'leaderboard_snapshot', ...leaderboardState(channelId) }));
      break;
    case 'end-credits':
      out.push(ev('control_signal', { action: 'credits_snapshot', ...creditsState(channelId) }));
      break;
    case 'pinned-message': {
      const pinned = db.prepare('SELECT username, content FROM chat_messages WHERE channel_id = ? AND pinned = 1 AND deleted = 0 ORDER BY created_at DESC LIMIT 1').get(channelId);
      // Always send the snapshot: text:null clears the renderer's
      // config sample instead of leaving it posing as a real pin.
      out.push(ev('pinned_message', pinned
        ? { text: pinned.content, senderName: pinned.username }
        : { text: null, senderName: null }));
      break;
    }
    case 'ticker':
      out.push(ev('control_signal', { action: 'ticker_snapshot', ...(await tickerState(config)) }));
      break;
    default:
      break;
  }
  return out;
}

// History replay for widgets whose whole job is showing recent items.
// Only on first poll (no cursor), tailored per type, so alerts widgets
// never replay old donations as fresh popups.
function historyEvents(channelId, row) {
  const channel = channelInfo(channelId);
  const out = [];
  if (row.type === 'chat') {
    const rows = db.prepare(`SELECT * FROM chat_messages WHERE channel_id = ? AND deleted = 0 AND flagged=0 AND widget_chat_public>=0
      ORDER BY created_at DESC,rowid DESC LIMIT 20`).all(channelId).reverse();
    for (const r of rows) out.push(...mapChatRow(channel, r).slice(0, 1));
  } else if (row.type === 'activity-feed' || row.type === 'event-labels') {
    const rows = db.prepare(`SELECT * FROM events WHERE channel_id = ? AND type IN ('follow', 'sub', 'renew', 'gift', 'raid', 'kicks')
      ORDER BY id DESC LIMIT 12`).all(channelId).reverse();
    for (const r of rows) { const e = mapEventRow(channel, r); if (e) out.push(e); }
    const don = collapsedDonations(channelId, 30).slice(0, 3).reverse();
    for (const r of don) out.push(mapDonationRow(channel, r));
    const red = db.prepare('SELECT * FROM channel_point_redemptions WHERE channel_id = ? ORDER BY id DESC LIMIT 3').all(channelId).reverse();
    for (const r of red) out.push(mapRedeemRow(channel, r));
    out.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  } else if (row.type === 'recent-donations-marquee') {
    const rows = collapsedDonations(channelId, 60).slice(0, 10).reverse();
    for (const r of rows) out.push(mapDonationRow(channel, r));
  }
  return out;
}

// ---------- renderer (public, token only) ----------

function rowOfToken(token, type) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const row = db.prepare('SELECT * FROM widget_instances WHERE token_hash = ?').get(hashToken(token));
  if (!row) return null;
  if (type && row.type !== type) return null;
  return row;
}

function renderConfig(token, type) {
  const row = rowOfToken(token, type);
  if (!row) return null;
  // The renderer needs the config, not the credential: token stays masked.
  return { widget: view(row), config_version: row.updated_at };
}

const maxId = (table, channelId, col = 'id') =>
  db.prepare(`SELECT COALESCE(MAX(${col}), 0) AS id FROM ${table} WHERE channel_id = ?`).get(channelId).id;

// Batch 19: cursors are HMAC-signed with the widget's token hash — a
// forged cursor (e.g. c:0 to page the channel's whole chat history)
// fails verification and is treated as a first poll.
function encodeCursor(c, secret) {
  const body = Buffer.from(JSON.stringify(c), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', String(secret || '')).update(body).digest('base64url').slice(0, 22);
  return `${body}.${sig}`;
}
function decodeCursor(raw, secret) {
  if (!raw || typeof raw !== 'string' || raw.length > 2000) return null;
  try {
    const [body, sig] = raw.split('.');
    if (!body || !sig) return null;
    const expect = crypto.createHmac('sha256', String(secret || '')).update(body).digest('base64url').slice(0, 22);
    if (sig.length !== expect.length
      || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) return null;
    const c = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!isPlainObject(c)) return null;
    const num = (v) => (Number.isSafeInteger(v) && v >= 0 ? v : 0);
    return {
      e: num(c.e), d: num(c.d), c: num(c.c), r: num(c.r), t: num(c.t),
      s: typeof c.s === 'string' ? c.s.slice(0, 64) : '',
      raffle: num(c.raffle),
    };
  } catch { return null; }
}

async function collectRenderEvents(token, type, cursorRaw) {
  const row = rowOfToken(token, type);
  if (!row) return null;
  const channelId = row.channel_id;
  const channel = channelInfo(channelId);
  let config = {};
  try { config = JSON.parse(row.config); } catch { config = {}; }
  const cursor = decodeCursor(cursorRaw, row.token_hash);
  const now = Date.now();
  const freshSince = now - FRESH_MS;

  const maxima = {
    e: maxId('events', channelId),
    d: maxId('donations', channelId),
    // chat_messages.id is Kick's text id; rowid is the monotonic cursor.
    c: db.prepare('SELECT COALESCE(MAX(rowid), 0) AS id FROM chat_messages WHERE channel_id = ?').get(channelId).id,
    r: maxId('channel_point_redemptions', channelId),
    t: maxId('widget_test_events', channelId),
  };
  const lastDrawn = db.prepare("SELECT id, winner_username, entries_count FROM (SELECT r.id, r.winner_username, (SELECT COUNT(*) FROM raffle_entries e WHERE e.raffle_id = r.id) AS entries_count FROM raffles r WHERE r.channel_id = ? AND r.status = 'drawn' ORDER BY r.id DESC LIMIT 1)").get(channelId) || null;

  // Batch 19: each widget type receives only the streams it renders.
  // A clock/countdown/ticker token no longer yields the channel's full
  // live chat/event stream through the API.
  const STREAMS = {
    alerts: ['events', 'donations', 'redeems', 'chat'],
    chat: ['chat'],
    'donation-goal': ['donations'],
    'follower-goal': ['events'],
    'subscriber-goal': ['events'],
    'kicks-goal': ['events'],
    'event-labels': ['events', 'donations', 'redeems'],
    'activity-feed': ['events', 'donations', 'redeems'],
    'emote-wall': ['chat'],
    'emote-combo': ['chat'],
    'the-cup': ['events', 'donations', 'redeems'],
    'hype-train': ['events', 'donations'],
    'subathon-timer': ['events', 'donations'],
    'recent-donations-marquee': ['donations'],
    'redeem-alert': ['redeems'],
    shoutout: ['events'],
  };
  const streams = new Set(STREAMS[row.type] || []);
  const events = [];
  if (!cursor) {
    // First poll: tailored history + state snapshot, cursors jump to the
    // maxima so nothing old replays as a fresh alert.
    events.push(...historyEvents(channelId, row));
  } else {
    const evRows = streams.has('events')
      ? db.prepare('SELECT * FROM events WHERE channel_id = ? AND id > ? ORDER BY id LIMIT 50').all(channelId, cursor.e) : [];
    if (evRows.length === 50) maxima.e = evRows.at(-1).id;
    for (const r of evRows) {
      if (r.created_at < freshSince) continue;
      const e = mapEventRow(channel, r);
      if (e) events.push(e);
    }
    const donRows = streams.has('donations')
      ? db.prepare('SELECT * FROM donations WHERE channel_id = ? AND id > ? ORDER BY id LIMIT 50').all(channelId, cursor.d) : [];
    if (donRows.length === 50) maxima.d = donRows.at(-1).id;
    for (const r of donRows) {
      // Backfilled old donations must never pop as new (overlay rule).
      if (!r.time_known || r.created_at < freshSince) continue;
      events.push(mapDonationRow(channel, r));
    }
    const chatRows = streams.has('chat')
      ? db.prepare('SELECT rowid AS _rowid, * FROM chat_messages WHERE channel_id = ? AND rowid > ? AND deleted = 0 AND flagged=0 AND widget_chat_public>=0 ORDER BY rowid LIMIT 50').all(channelId, cursor.c) : [];
    if (chatRows.length === 50) maxima.c = chatRows.at(-1)._rowid;
    for (const r of chatRows) events.push(...mapChatRow(channel, r));
    const redRows = streams.has('redeems')
      ? db.prepare('SELECT * FROM channel_point_redemptions WHERE channel_id = ? AND id > ? ORDER BY id LIMIT 50').all(channelId, cursor.r) : [];
    if (redRows.length === 50) maxima.r = redRows.at(-1).id;
    for (const r of redRows) {
      if (r.redeemed_at < freshSince) continue;
      events.push(mapRedeemRow(channel, r));
    }
    const testRows = db.prepare(`SELECT * FROM widget_test_events WHERE channel_id = ? AND id > ?
      AND (widget_id IS NULL OR widget_id = ?) ORDER BY id LIMIT 20`).all(channelId, cursor.t, row.id);
    if (testRows.length === 20) maxima.t = testRows.at(-1).id;
    for (const r of testRows) {
      try { events.push(JSON.parse(r.event_json)); } catch { /* skip corrupt test row */ }
    }
    // A raffle drawn since the last poll is a live giveaway_winner.
    if (lastDrawn && lastDrawn.id > (cursor.raffle || 0) && row.type === 'giveaway-winner') {
      events.push(baseEvent(channel, `raffle_${lastDrawn.id}`, 'giveaway_winner', now,
        actorOf(lastDrawn.winner_username), { participantsCount: Number(lastDrawn.entries_count) || 0 }));
    }
  }

  // State snapshot: sent on first poll and whenever it changed since.
  const state = row.enabled ? await stateEvents(channelId, row, config) : [];
  // elapsedSec ticks every second and the renderer counts locally, so
  // it must not change the hash — otherwise now-playing would return a
  // "changed" snapshot on every collect and the long-poll could never
  // actually hold (busy loop instead of a held request).
  const stateHash = crypto.createHash('sha256')
    .update(String(row.updated_at))
    .update(JSON.stringify(state.map((e) => {
      const { elapsedSec, ...rest } = e.data || {};
      return [e.type, rest];
    }))).digest('hex').slice(0, 32);
  if (!cursor || cursor.s !== stateHash) events.push(...state);

  events.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return {
    enabled: Boolean(row.enabled),
    config_version: row.updated_at,
    events: row.enabled ? require('./assistant/protect').events(channelId,events) : [],
    cursor: encodeCursor({ ...maxima, s: stateHash, raffle: lastDrawn?.id || 0 }, row.token_hash),
  };
}

// Long-poll entry point. With waitMs > 0 and a real cursor, an empty
// answer is held until notify(channelId) (any realtime.publish for the
// channel, a widget edit, or a test event) or the wait expires, then
// rechecked exactly once. First poll (no cursor) never waits: history
// + snapshot must reach OBS immediately. A disabled widget also never
// waits — but its config_version still rides the answer, and the
// client backs off on instant empty answers instead of spinning.
async function renderEvents(token, type, cursorRaw, waitMs = 0) {
  const row = waitMs > 0 ? rowOfToken(token, type) : null;
  const canWait = Boolean(row && decodeCursor(cursorRaw, row.token_hash));
  const waiter = canWait ? registerWaiter(row.channel_id, Math.min(Number(waitMs) || 0, 30000)) : null;
  try {
    const first = await collectRenderEvents(token, type, cursorRaw);
    if (!first || !waiter || !first.enabled || first.events.length > 0) return first;
    await waiter.promise;
    const second = await collectRenderEvents(token, type, cursorRaw);
    return second;
  } finally {
    if (waiter) waiter.cancel();
  }
}

// ---------- test events (session-auth, own channel only) ----------

const TEST_EVENT_BY_WIDGET = {
  alerts: 'donation', chat: 'chat_message', 'donation-goal': 'donation',
  'follower-goal': 'follow', 'subscriber-goal': 'subscribe', 'kicks-goal': 'kicks',
  'event-labels': 'follow', 'activity-feed': 'donation', 'emote-wall': 'emote',
  'emote-combo': 'emote', 'now-playing': 'song_update', poll: 'poll_update',
  shoutout: 'shoutout', 'viewer-counter': 'viewer_count', 'end-credits': 'control_signal',
  'the-cup': 'donation', 'wheel-of-fortune': 'wheel_spin', 'hype-train': 'donation',
  'subathon-timer': 'subscribe', 'pinned-message': 'pinned_message',
  'top-donators': 'donation', 'top-chatters': 'chat_message',
  'points-streak-leaderboard': 'chat_message', countdown: 'control_signal',
  clock: 'control_signal', ticker: 'control_signal',
  'recent-donations-marquee': 'donation', 'redeem-alert': 'redeem',
  'giveaway-winner': 'giveaway_winner',
};

function buildTestEvent(channelId, widgetType, requestedType) {
  const channel = channelInfo(channelId);
  const type = requestedType && Object.values(TEST_EVENT_BY_WIDGET).includes(requestedType)
    ? requestedType
    : TEST_EVENT_BY_WIDGET[widgetType] || 'donation';
  const actor = actorOf('کاربر تست', { username: 'test_user', badges: ['sub'] });
  const now = Date.now();
  const dataByType = {
    follow: {},
    subscribe: { months: 3, tier: '1' },
    gift_sub: { count: 5, recipients: [] },
    raid: { viewers: 42 },
    donation: { amount: 150000, currency: 'IRT', message: 'پیام تست دونیت', source: 'donofa' },
    redeem: { rewardId: 'test', rewardTitle: 'جایزه تست', cost: 500, message: 'پیام تست' },
    kicks: { count: 500, message: '' },
    chat_message: { id: `test_${now}`, text: 'پیام تست چت [emote:37228:PogU]', emotes: emotesOf('[emote:37228:PogU]'), isCommand: false },
    emote: { emoteId: '37228', name: 'PogU', url: 'https://files.kick.com/emotes/37228/fullsize' },
    poll_update: { poll: { question: 'نظرسنجی تست', finished: false, totalVotes: 3, options: [{ id: 'opt1', label: 'گزینه یک', votes: 2 }, { id: 'opt2', label: 'گزینه دو', votes: 1 }] } },
    song_update: { title: 'آهنگ تست', artist: 'خواننده تست', requester: 'کاربر تست', durationSec: 200, elapsedSec: 10, nextTitle: '' },
    viewer_count: { count: 123, live: true },
    shoutout: { category: '', followers: 0 },
    pinned_message: { text: 'پیام سنجاق‌شده تست', senderName: 'کاربر تست' },
    giveaway_winner: { participantsCount: 25 },
    wheel_spin: {},
    control_signal: { action: widgetType === 'end-credits' ? 'restart_credits' : 'test_ping' },
  };
  return baseEvent(channel, `test_${now}_${crypto.randomBytes(3).toString('hex')}`, type, now, actor,
    { ...(dataByType[type] || {}), test: true });
}

function testEvent(channelId, id, requestedType) {
  const row = rowOf(channelId, id);
  if (!row) throw httpError(404, 'ویجت پیدا نشد');
  const event = buildTestEvent(channelId, row.type, requestedType);
  const now = Date.now();
  db.prepare('INSERT INTO widget_test_events (channel_id, widget_id, event_json, created_at) VALUES (?, ?, ?, ?)')
    .run(channelId, row.id, JSON.stringify(event), now);
  // Prune test rows older than a day so the table never grows unbounded.
  db.prepare('DELETE FROM widget_test_events WHERE channel_id = ? AND created_at < ?').run(channelId, now - 86400e3);
  notify(channelId); // test event reaches OBS at once, not on next poll
  return { ok: true, event };
}

module.exports = {
  TYPES, MAX_CONFIG_BYTES, validateConfig, list, create, get, update, remove,
  duplicate, rotate, testEvent, renderConfig, renderEvents,
  mapEventRow, mapDonationRow, mapChatRow, mapRedeemRow, emotesOf, hashToken,
  notify, waiterCount, MAX_WAITERS_PER_CHANNEL,
};
