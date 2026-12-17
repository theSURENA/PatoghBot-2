// Kick native channel points (channel:rewards:read/write) — NOT Patogh's
// own points shop (server/rewards.js). Rewards live on Kick; this module
// is a defensive client over kick.api with the channel's own token, plus
// local history (webhook-fed), sound mapping and stats.
//
// Kick OpenAPI (api.kick.com/swagger/doc.yaml, checked 2026-12-11):
//   GET    /public/v1/channels/rewards                     -> { data: [ChannelReward] }
//   POST   /public/v1/channels/rewards                     -> { data: ChannelReward }
//   PATCH  /public/v1/channels/rewards/{id}                -> { data: ChannelReward }
//   DELETE /public/v1/channels/rewards/{id}                -> 204
//   GET    /public/v1/channels/rewards/redemptions?status= -> { data: [{ reward, redemptions[] }] }
//   POST   /public/v1/channels/rewards/redemptions/accept  body { ids: [...] }
//   POST   /public/v1/channels/rewards/redemptions/reject  body { ids: [...] }
// Accept/reject return ONLY the failures: { data: [{ id, reason }] } with
// reason UNKNOWN|NOT_PENDING|NOT_FOUND|NOT_OWNED. Only the app that
// created a reward can update/delete it or accept/reject its redemptions
// (can_manage on the minimal reward says so) — rewards made in Kick's own
// dashboard are visible but may refuse edits; that error is surfaced
// honestly, never hidden.
// ChannelReward: id, title (<=50), description (<=200), cost (>=1),
// background_color (#rrggbb), is_enabled, is_paused,
// is_user_input_required, should_redemptions_skip_request_queue.
// Redemption: id, status pending|accepted|rejected, user_input,
// redeemed_at, redeemer { user_id } — note: NO username in the API shape,
// so names resolve from our own users table when known.
const db = require('./db');
const kick = require('./kick');
const { httpError } = require('./errors');
const { parseKickTime, dayStart, DAY } = require('./channels');
const redeemActions = require('./redeem-actions');

const READ_SCOPE = 'channel:rewards:read';
const WRITE_SCOPE = 'channel:rewards:write';
const BASE = '/public/v1/channels/rewards';

// Injectable for tests; production always uses kick.api (channel token).
let apiImpl = (path, opts) => kick.api(path, opts);
function _setApiForTest(fn) { apiImpl = fn || ((path, opts) => kick.api(path, opts)); }

function scopesOf(channelId) {
  const row = db.prepare('SELECT scopes FROM channels WHERE id = ?').get(channelId);
  return typeof row?.scopes === 'string' ? row.scopes.split(/\s+/).filter(Boolean) : [];
}
function scopeState(channelId) {
  const scopes = scopesOf(channelId);
  const read = scopes.includes(READ_SCOPE) || scopes.includes(WRITE_SCOPE);
  const write = scopes.includes(WRITE_SCOPE);
  return { read, write, ok: read && write, scopes };
}

const SCOPE_GUIDANCE = 'برای مدیریت چنل‌پوینت‌ها، دسترسی channel:rewards:read و channel:rewards:write باید در پنل توسعه‌دهنده‌ی سرویس پخش (Developer Portal) برای اپ فعال شود و بعد استریمر یک‌بار دوباره با حساب استریم وارد شود تا دسترسی تازه گرفته شود.';

function boolOr(v, fallback) { return typeof v === 'boolean' ? v : fallback; }

const ICON_KEYS = ['flame', 'music', 'sparkles', 'mic', 'zap'];

function normalizeReward(raw, sounds = {}, icons = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id ?? '').trim();
  if (!id) return null;
  const color = typeof raw.background_color === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.background_color)
    ? raw.background_color : null;
  return {
    id,
    title: String(raw.title ?? '').slice(0, 120),
    description: String(raw.description ?? '').slice(0, 400),
    cost: Number.isFinite(Number(raw.cost)) ? Number(raw.cost) : null,
    enabled: boolOr(raw.is_enabled, boolOr(raw.enabled, true)),
    is_paused: boolOr(raw.is_paused, false),
    background_color: color,
    is_user_input_required: boolOr(raw.is_user_input_required, false),
    should_redemptions_skip_request_queue: boolOr(raw.should_redemptions_skip_request_queue, false),
    // Present on the minimal reward inside redemption groups; null = unknown.
    can_manage: typeof raw.can_manage === 'boolean' ? raw.can_manage : null,
    // Defensive: cooldown/limits are not in the current OpenAPI reward,
    // but pass them through if Kick ever sends them.
    cooldown_sec: Number.isFinite(Number(raw.cooldown_sec ?? raw.cooldown)) && (raw.cooldown_sec ?? raw.cooldown) != null
      ? Number(raw.cooldown_sec ?? raw.cooldown) : null,
    max_per_stream: Number.isFinite(Number(raw.max_per_stream)) && raw.max_per_stream != null
      ? Number(raw.max_per_stream) : null,
    sound: sounds[id] || null,
    // Card icon is Patogh-local (Kick has no such field); persisted in
    // channel_points_icons so an icon change survives refresh instead of
    // silently resetting — one of the «اعمال نمیشه» reports (batch 34).
    icon_key: ICON_KEYS.includes(icons[id]) ? icons[id] : (ICON_KEYS.includes(raw.icon_key) ? raw.icon_key : 'sparkles'),
  };
}

function rewardInput(body, { partial = false } = {}) {
  const b = body || {};
  const out = {};
  if (!partial || b.title !== undefined) {
    const title = String(b.title ?? '').trim();
    if (!title) throw httpError(400, 'عنوان جایزه لازم است (حداکثر ۵۰ حرف)');
    // Honest error instead of silent truncation: a cut title read back
    // different from what was typed and looked like «اعمال نشد».
    if (title.length > 50) throw httpError(400, 'عنوان جایزه حداکثر ۵۰ حرف می‌تواند باشد');
    out.title = title;
  }
  if (!partial || b.cost !== undefined) {
    const cost = Number(b.cost);
    if (!Number.isSafeInteger(cost) || cost < 1) throw httpError(400, 'هزینه‌ی جایزه باید عدد صحیح ۱ یا بیشتر باشد');
    out.cost = cost;
  }
  if (b.description !== undefined) {
    const description = String(b.description ?? '').trim();
    if (description.length > 200) throw httpError(400, 'توضیح جایزه حداکثر ۲۰۰ حرف می‌تواند باشد');
    out.description = description;
  } else if (!partial) out.description = '';
  if (b.background_color !== undefined && b.background_color !== null && b.background_color !== '') {
    const color = String(b.background_color).trim();
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) throw httpError(400, 'رنگ جایزه باید به شکل #rrggbb باشد');
    out.background_color = color;
  }
  for (const key of ['is_enabled', 'is_paused', 'is_user_input_required', 'should_redemptions_skip_request_queue']) {
    if (typeof b[key] === 'boolean') out[key] = b[key];
  }
  // UI speaks `enabled`; Kick speaks `is_enabled`.
  if (typeof b.enabled === 'boolean' && out.is_enabled === undefined) out.is_enabled = b.enabled;
  if (partial && !Object.keys(out).length) throw httpError(400, 'چیزی برای ویرایش فرستاده نشده است');
  return out;
}

// Map an upstream Kick failure to an honest, actionable Persian error.
// kick.request wraps failures as httpError(502) with upstreamStatus set.
function mapKickError(err, action) {
  const status = err?.upstreamStatus || err?.status || null;
  if (status === 401 || status === 403) {
    const e = httpError(403, `سرویس پخش دسترسی چنل‌پوینت را نداد (${action}). ${SCOPE_GUIDANCE}`);
    e.code = 'scope_missing';
    e.upstreamStatus = status;
    return e;
  }
  if (status === 404) return httpError(404, 'این جایزه یا درخواست در سرویس پخش پیدا نشد؛ شاید حذف شده باشد. فهرست را تازه‌سازی کنید.');
  if (status === 429) return httpError(429, 'سرویس پخش موقتاً درخواست‌ها را محدود کرده است؛ کمی بعد دوباره تلاش کنید.');
  if (status === 400) return httpError(400, `سرویس پخش این درخواست را نپذیرفت (${action}): ${err.message || 'ورودی نامعتبر'}`);
  const e = httpError(502, `ارتباط با سرویس پخش برای ${action} ناموفق بود${err?.message ? `: ${err.message}` : ''}`);
  e.upstreamStatus = status;
  return e;
}

async function call(channelId, path, opts, action) {
  try {
    return await apiImpl(path, { channelId, ...opts });
  } catch (err) {
    throw mapKickError(err, action);
  }
}

// ---------- local storage: history + sounds ----------

function soundsOf(channelId) {
  const out = {};
  for (const row of db.prepare('SELECT reward_id, sound_key FROM channel_points_sounds WHERE channel_id = ?').all(channelId)) {
    out[row.reward_id] = row.sound_key;
  }
  return out;
}

function iconsOf(channelId) {
  const out = {};
  for (const row of db.prepare('SELECT reward_id, icon_key FROM channel_points_icons WHERE channel_id = ?').all(channelId)) {
    out[row.reward_id] = row.icon_key;
  }
  return out;
}

function setIcon(channelId, rewardId, iconKey) {
  const rid = String(rewardId || '').trim().slice(0, 80);
  if (!rid) throw httpError(400, 'شناسه‌ی جایزه لازم است');
  if (!ICON_KEYS.includes(iconKey)) throw httpError(400, 'آیکون جایزه معتبر نیست');
  db.prepare(`INSERT INTO channel_points_icons (channel_id, reward_id, icon_key, updated_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(channel_id, reward_id) DO UPDATE SET icon_key = excluded.icon_key, updated_at = excluded.updated_at`)
    .run(channelId, rid, iconKey, Date.now());
  return iconKey;
}

// Free-text sound key: PatoghBot has no redeem-sound player of its own yet
// (no sound system in this repo), so the mapping is stored ready for the
// overlay/TTS layer and labeled as such in the UI. Empty key clears it.
function setSound(channelId, rewardId, soundKey) {
  const rid = String(rewardId || '').trim().slice(0, 80);
  if (!rid) throw httpError(400, 'شناسه‌ی جایزه لازم است');
  const key = String(soundKey ?? '').trim().slice(0, 80);
  if (!key) {
    db.prepare('DELETE FROM channel_points_sounds WHERE channel_id = ? AND reward_id = ?').run(channelId, rid);
    return null;
  }
  if (!/^[\p{L}\p{N}_\- ]+$/u.test(key)) throw httpError(400, 'نام صدا فقط می‌تواند حرف، عدد، فاصله، خط تیره و زیرخط باشد');
  db.prepare(`INSERT INTO channel_points_sounds (channel_id, reward_id, sound_key, updated_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(channel_id, reward_id) DO UPDATE SET sound_key = excluded.sound_key, updated_at = excluded.updated_at`)
    .run(channelId, rid, key, Date.now());
  return key;
}

const STATUSES = ['pending', 'accepted', 'rejected'];
function normStatus(v) {
  const s = String(v || '').trim().toLowerCase();
  if (STATUSES.includes(s)) return s;
  if (s === 'fulfilled' || s === 'completed' || s === 'complete') return 'accepted';
  if (s === 'cancelled' || s === 'canceled' || s === 'refunded') return 'rejected';
  return 'pending';
}

function usernameFor(channelId, userId, fallback) {
  if (fallback) return String(fallback).slice(0, 60);
  if (userId) {
    const row = db.prepare('SELECT username FROM users WHERE channel_id = ? AND kick_user_id = ?').get(channelId, userId);
    if (row?.username) return row.username;
    return `کاربر #${userId}`;
  }
  return 'ناشناس';
}

// Idempotent upsert of one redemption (webhook, API list, or our own
// accept/reject). Later updates win on status; known fields are never
// erased by a thinner later payload.
function storeRedemption(channelId, r) {
  const kickId = String(r.kick_redemption_id || r.id || '').trim().slice(0, 80);
  if (!kickId) return null;
  const now = Date.now();
  const redeemedAt = Number.isFinite(r.redeemed_at) && r.redeemed_at > 0 ? r.redeemed_at : now;
  db.prepare(`INSERT INTO channel_point_redemptions
      (channel_id, kick_redemption_id, reward_id, reward_title, username, user_id, input, status, redeemed_at, updated_at)
    VALUES (@channel_id, @kick_id, @reward_id, @reward_title, @username, @user_id, @input, @status, @redeemed_at, @now)
    ON CONFLICT(channel_id, kick_redemption_id) DO UPDATE SET
      reward_id = COALESCE(NULLIF(excluded.reward_id, ''), channel_point_redemptions.reward_id),
      reward_title = COALESCE(NULLIF(excluded.reward_title, ''), channel_point_redemptions.reward_title),
      username = COALESCE(NULLIF(excluded.username, ''), channel_point_redemptions.username),
      user_id = COALESCE(excluded.user_id, channel_point_redemptions.user_id),
      input = COALESCE(NULLIF(excluded.input, ''), channel_point_redemptions.input),
      status = excluded.status,
      updated_at = excluded.updated_at`).run({
    channel_id: channelId,
    kick_id: kickId,
    reward_id: String(r.reward_id || '').slice(0, 80),
    reward_title: String(r.reward_title || '').slice(0, 120),
    username: String(r.username || '').slice(0, 60),
    user_id: Number.isSafeInteger(Number(r.user_id)) && Number(r.user_id) > 0 ? Number(r.user_id) : null,
    input: String(r.input ?? r.user_input ?? '').slice(0, 500),
    status: normStatus(r.status),
    redeemed_at: redeemedAt,
    now,
  });
  return kickId;
}

function rowToRedemption(row) {
  return {
    id: row.kick_redemption_id,
    reward_id: row.reward_id || null,
    reward_title: row.reward_title || '',
    username: row.username || 'ناشناس',
    user_id: row.user_id || null,
    input: row.input || '',
    status: row.status,
    redeemed_at: row.redeemed_at,
    updated_at: row.updated_at,
  };
}

function storedRedemptions(channelId, { status = null, limit = 50 } = {}) {
  const rows = status
    ? db.prepare('SELECT * FROM channel_point_redemptions WHERE channel_id = ? AND status = ? ORDER BY redeemed_at DESC, id DESC LIMIT ?').all(channelId, status, limit)
    : db.prepare('SELECT * FROM channel_point_redemptions WHERE channel_id = ? ORDER BY redeemed_at DESC, id DESC LIMIT ?').all(channelId, limit);
  return rows.map(rowToRedemption);
}

// Flatten Kick's grouped redemptions response defensively (grouped by
// reward per OpenAPI; tolerate a flat array too).
function flattenKickRedemptions(data) {
  const list = Array.isArray(data) ? data : (Array.isArray(data?.data) ? data.data : []);
  const out = [];
  for (const item of list) {
    if (item && Array.isArray(item.redemptions)) {
      for (const r of item.redemptions) out.push({ ...r, reward: item.reward || r.reward });
    } else if (item && typeof item === 'object') {
      out.push(item);
    }
  }
  return out;
}

function normalizeKickRedemption(channelId, raw) {
  const reward = raw.reward || {};
  const redeemer = raw.redeemer || raw.user || {};
  const userId = Number(redeemer.user_id ?? redeemer.id ?? raw.user_id) || null;
  const at = parseKickTime(raw.redeemed_at ?? raw.created_at);
  return {
    id: String(raw.id ?? raw.redemption_id ?? ''),
    reward_id: String(reward.id ?? raw.reward_id ?? ''),
    reward_title: String(reward.title ?? raw.reward_title ?? ''),
    username: usernameFor(channelId, userId, redeemer.username || raw.username),
    user_id: userId,
    input: String(raw.user_input ?? raw.input ?? ''),
    status: normStatus(raw.status),
    redeemed_at: Number.isFinite(at) && at > 0 ? at : Date.now(),
    can_manage: typeof reward.can_manage === 'boolean' ? reward.can_manage : null,
  };
}

// Webhook payload (channel.reward.redemption.updated), parsed defensively:
// documented fields are broadcaster, redeemer, reward {id,title,cost},
// status, user_input, redeemed_at; the redemption id may arrive as id or
// redemption_id. Returns the stored id or null when unusable.
function storeWebhookRedemption(channelId, p) {
  if (!p || typeof p !== 'object') return null;
  const r = normalizeKickRedemption(channelId, p);
  if (!r.id) return null;
  return storeRedemption(channelId, { ...r, kick_redemption_id: r.id });
}

function statsOf(channelId, now = Date.now()) {
  const todayStart = dayStart(now);
  const weekStart = todayStart - 6 * DAY;
  const count = (from) => db.prepare(
    'SELECT COUNT(*) AS n FROM channel_point_redemptions WHERE channel_id = ? AND redeemed_at >= ?',
  ).get(channelId, from).n;
  const topRewards = db.prepare(`SELECT reward_title AS title, COUNT(*) AS n
    FROM channel_point_redemptions WHERE channel_id = ? AND redeemed_at >= ? AND reward_title != ''
    GROUP BY reward_title ORDER BY n DESC, title LIMIT 5`).all(channelId, weekStart);
  const topRedeemers = db.prepare(`SELECT username, COUNT(*) AS n
    FROM channel_point_redemptions WHERE channel_id = ? AND redeemed_at >= ? AND username != ''
    GROUP BY username ORDER BY n DESC, username LIMIT 5`).all(channelId, weekStart);
  const pending = db.prepare(
    "SELECT COUNT(*) AS n FROM channel_point_redemptions WHERE channel_id = ? AND status = 'pending'",
  ).get(channelId).n;
  return {
    today: count(todayStart),
    week: count(weekStart),
    pending_stored: pending,
    top_rewards: topRewards,
    top_redeemers: topRedeemers,
  };
}

// ---------- Kick-backed operations ----------

async function listRewards(channelId) {
  const data = await call(channelId, BASE, {}, 'گرفتن فهرست جایزه‌ها');
  const list = Array.isArray(data) ? data : (Array.isArray(data?.data) ? data.data : null);
  if (!list || list.some(row => !String(row?.id ?? "").trim())) throw httpError(502, "فهرست پاداش‌های کیک ناقص است.");
  const sounds = soundsOf(channelId);
  const icons = iconsOf(channelId);
  return list.map((r) => normalizeReward(r, sounds, icons)).filter(Boolean);
}

async function confirmedReward(channelId, id, input) {
  const row = (await listRewards(channelId)).find(r => r.id === id);
  if (!row || Object.entries(input).some(([key, value]) => {
    const actual = row[key === 'is_enabled' ? 'enabled' : key];
    return key === 'background_color' ? actual?.toLowerCase() !== value.toLowerCase() : actual !== value;
  })) throw httpError(502, 'تغییر پاداش در کیک تأیید نشد. قبل از تکرار، فهرست را تازه کنید.');
  return row;
}
function validateIcon(body) {
  if (body?.icon_key !== undefined && !ICON_KEYS.includes(body.icon_key)) throw httpError(400, 'آیکون جایزه معتبر نیست');
}
async function createReward(channelId, body) {
  validateIcon(body);
  const input = rewardInput(body);
  const data = await call(channelId, BASE, { method: 'POST', body: input }, 'ساخت جایزه');
  const id = normalizeReward(data?.data || data)?.id;
  if (!id) throw httpError(502, 'شناسه پاداش دریافت نشد. فهرست را تازه کنید.');
  const reward = await confirmedReward(channelId, id, input);
  if (body.icon_key !== undefined) reward.icon_key = setIcon(channelId, id, body.icon_key);
  return reward;
}

async function updateReward(channelId, rewardId, body) {
  const id = String(rewardId || '').trim();
  if (!id) throw httpError(400, 'شناسه‌ی جایزه لازم است');
  const b = body || {};
  validateIcon(b);
  let reward = null;
  if (Object.keys(b).some(k => k !== 'icon_key')) {
    const input = rewardInput(b, { partial: true });
    await call(channelId, `${BASE}/${encodeURIComponent(id)}`, { method: 'PATCH', body: input }, 'ویرایش جایزه');
    reward = await confirmedReward(channelId, id, input);
  }
  if (b.icon_key !== undefined) reward = { ...(reward || { id }), icon_key: setIcon(channelId, id, b.icon_key) };
  if (!reward) throw httpError(400, 'چیزی برای ویرایش فرستاده نشده است');
  return reward;
}

async function deleteReward(channelId, rewardId) {
  const id = String(rewardId || '').trim();
  if (!id) throw httpError(400, 'شناسه‌ی جایزه لازم است');
  await call(channelId, `${BASE}/${encodeURIComponent(id)}`, { method: 'DELETE' }, 'حذف جایزه');
  if ((await listRewards(channelId)).some(r => r.id === id)) throw httpError(502, 'حذف در کیک تأیید نشد.');
  db.transaction(() => {
    db.prepare('DELETE FROM channel_points_sounds WHERE channel_id = ? AND reward_id = ?').run(channelId, id);
    db.prepare('DELETE FROM channel_points_icons WHERE channel_id = ? AND reward_id = ?').run(channelId, id);
    redeemActions.deleteAction(channelId, id);
  })();
  return { ok: true, id };
}

async function fetchKickRedemptions(channelId, status = 'pending') {
  const data = await call(channelId, `${BASE}/redemptions`, { query: { status } }, 'گرفتن درخواست‌های چنل‌پوینت');
  return flattenKickRedemptions(data).map((r) => normalizeKickRedemption(channelId, r)).filter((r) => r.id);
}

const FAIL_REASONS = {
  NOT_PENDING: 'این درخواست دیگر در صف انتظار نیست؛ شاید قبلاً تعیین تکلیف شده باشد.',
  NOT_FOUND: 'این درخواست در سرویس پخش پیدا نشد.',
  NOT_OWNED: 'این جایزه را اپ دیگری ساخته است و PatoghBot نمی‌تواند درخواستش را تعیین تکلیف کند؛ از داشبورد خود سرویس پخش اقدام کنید.',
  UNKNOWN: 'سرویس پخش دلیل مشخصی برای ناموفق‌بودن نداد.',
};

async function decideRedemption(channelId, redemptionId, decision) {
  const id = String(redemptionId || '').trim();
  if (!id) throw httpError(400, 'شناسه‌ی درخواست لازم است');
  if (!['accept', 'reject'].includes(decision)) throw httpError(400, 'تصمیم معتبر نیست');
  const data = await call(
    channelId,
    `${BASE}/redemptions/${decision}`,
    { method: 'POST', body: { ids: [id] } },
    decision === 'accept' ? 'تأیید درخواست' : 'رد درخواست',
  );
  const failures = Array.isArray(data?.data) ? data.data : (Array.isArray(data) ? data : []);
  const failed = failures.find((f) => String(f?.id) === id) || failures[0];
  if (failed) {
    const reason = String(failed.reason || 'UNKNOWN').toUpperCase();
    const e = httpError(reason === 'NOT_FOUND' ? 404 : 409, FAIL_REASONS[reason] || FAIL_REASONS.UNKNOWN);
    e.code = `redemption_${reason.toLowerCase()}`;
    throw e;
  }
  const status = decision === 'accept' ? 'accepted' : 'rejected';
  if (decision === 'accept') {
    const row = db.prepare('SELECT * FROM channel_point_redemptions WHERE channel_id = ? AND kick_redemption_id = ?').get(channelId, id);
    if (row) {
      try {
        redeemActions.runForRedemption(channelId, {
          id, reward_id: row.reward_id, reward_title: row.reward_title,
          username: row.username, input: row.input, status,
        }, 'accept');
      } catch (e) { /* action failure never blocks the decision */ }
    }
  }
  // Reflect locally at once; the webhook will confirm the same state.
  const existing = db.prepare('SELECT * FROM channel_point_redemptions WHERE channel_id = ? AND kick_redemption_id = ?').get(channelId, id);
  if (existing) {
    db.prepare('UPDATE channel_point_redemptions SET status = ?, updated_at = ? WHERE channel_id = ? AND kick_redemption_id = ?')
      .run(status, Date.now(), channelId, id);
  } else {
    storeRedemption(channelId, { kick_redemption_id: id, status, username: '' });
  }
  return { ok: true, id, status };
}

// One payload for dashboard + cockpit. Scope missing is a 200 honest
// state (never fake rewards); stored history/stats still show because
// webhooks may have recorded redemptions before scopes were granted.
async function overview(channelId) {
  const scope = scopeState(channelId);
  const base = {
    scope_ok: scope.ok,
    scope_read: scope.read,
    scope_write: scope.write,
    required_scopes: [READ_SCOPE, WRITE_SCOPE],
    guidance: scope.ok ? null : SCOPE_GUIDANCE,
    rewards: [],
    pending: storedRedemptions(channelId, { status: 'pending', limit: 50 }),
    recent: storedRedemptions(channelId, { limit: 20 }),
    stats: statsOf(channelId),
    sounds: soundsOf(channelId),
    actions: redeemActions.actionsOf(channelId),
    action_runs: redeemActions.recentRuns(channelId),
    fetched_at: Date.now(),
    error: null,
  };
  if (!scope.read) return base;
  try {
    base.rewards = await listRewards(channelId);
  } catch (err) {
    if (err.code === 'scope_missing') {
      return { ...base, scope_ok: false, scope_read: false, guidance: SCOPE_GUIDANCE, error: err.message };
    }
    base.error = err.message;
    return base;
  }
  try {
    const kickPending = await fetchKickRedemptions(channelId, 'pending');
    for (const r of kickPending) storeRedemption(channelId, { ...r, kick_redemption_id: r.id });
    // Kick's pending list is the queue of record; merge stored rows Kick
    // did not return (e.g. older than its page) without duplicates.
    const seen = new Set(kickPending.map((r) => r.id));
    const extra = base.pending.filter((r) => !seen.has(r.id));
    base.pending = [...kickPending, ...extra]
      .sort((a, b) => (a.redeemed_at || 0) - (b.redeemed_at || 0));
    base.recent = storedRedemptions(channelId, { limit: 20 });
    base.stats = statsOf(channelId);
  } catch (err) {
    if (err.code === 'scope_missing') {
      return { ...base, scope_ok: false, scope_read: false, guidance: SCOPE_GUIDANCE, error: err.message };
    }
    base.error = err.message;
  }
  return base;
}

// Fictional demo data — labeled demo everywhere it is shown, never mixed
// into a real channel payload.
function demoData(now = Date.now()) {
  const rewards = [
    { id: 'demo-reward-1', title: 'هایدریت (نمایشی)', description: 'یک لیوان آب بخور', cost: 500, enabled: true, is_paused: false, background_color: '#B5F23D', is_user_input_required: false, should_redemptions_skip_request_queue: false, can_manage: true, cooldown_sec: null, max_per_stream: null, sound: 'ding' },
    { id: 'demo-reward-2', title: 'انتخاب آهنگ بعدی (نمایشی)', description: 'نام آهنگ را بنویس', cost: 2500, enabled: true, is_paused: false, background_color: '#60A5FA', is_user_input_required: true, should_redemptions_skip_request_queue: false, can_manage: true, cooldown_sec: null, max_per_stream: null, sound: null },
    { id: 'demo-reward-3', title: 'هایلایت لحظه (نمایشی)', description: '', cost: 10000, enabled: false, is_paused: false, background_color: '#C084FC', is_user_input_required: false, should_redemptions_skip_request_queue: true, can_manage: true, cooldown_sec: null, max_per_stream: null, sound: null },
  ];
  const pending = [
    { id: 'demo-redemption-1', reward_id: 'demo-reward-2', reward_title: 'انتخاب آهنگ بعدی (نمایشی)', username: 'DemoViewer', user_id: null, input: 'آهنگ نمونه‌ی نمایشی', status: 'pending', redeemed_at: now - 4 * 60e3, can_manage: true },
    { id: 'demo-redemption-2', reward_id: 'demo-reward-1', reward_title: 'هایدریت (نمایشی)', username: 'SampleFan', user_id: null, input: '', status: 'pending', redeemed_at: now - 12 * 60e3, can_manage: true },
  ];
  return {
    demo: true,
    scope_ok: true,
    scope_read: true,
    scope_write: true,
    required_scopes: [READ_SCOPE, WRITE_SCOPE],
    guidance: null,
    rewards,
    pending,
    recent: pending,
    stats: {
      today: 7,
      week: 23,
      pending_stored: pending.length,
      top_rewards: [{ title: 'هایدریت (نمایشی)', n: 11 }, { title: 'انتخاب آهنگ بعدی (نمایشی)', n: 8 }],
      top_redeemers: [{ username: 'DemoViewer', n: 5 }, { username: 'SampleFan', n: 4 }],
    },
    sounds: { 'demo-reward-1': 'ding' },
    actions: {
      'demo-reward-1': { version: 1, trigger: 'arrival', gap_ms: 800, steps: [
        { id: 's1', type: 'sound', enabled: true, delay_ms: 0, duration_ms: 3000, volume: 0.9, position: 'center', size: 'md', animation_in: 'pop', animation_out: 'fade', source: { kind: 'builtin', value: 'ding' }, template: '', style: { font_size: 40, color: '#FFFFFF', outline_color: '#0B0D10', outline_width: 3, bg: '#0B0D10' }, url: '' },
        { id: 's2', type: 'text', enabled: true, delay_ms: 200, duration_ms: 5000, volume: 0.9, position: 'center', size: 'md', animation_in: 'pop', animation_out: 'fade', source: null, template: '{user} جایزه‌ی {reward} را گرفت!', style: { font_size: 44, color: '#B5F23D', outline_color: '#0B0D10', outline_width: 4, bg: '#0B0D10' }, url: '' },
      ] },
    },
    action_runs: [],
    fetched_at: now,
    error: null,
  };
}

module.exports = {
  READ_SCOPE,
  WRITE_SCOPE,
  SCOPE_GUIDANCE,
  scopeState,
  normalizeReward,
  rewardInput,
  mapKickError,
  overview,
  listRewards,
  createReward,
  updateReward,
  deleteReward,
  decideRedemption,
  fetchKickRedemptions,
  flattenKickRedemptions,
  storeRedemption,
  storeWebhookRedemption,
  storedRedemptions,
  statsOf,
  soundsOf,
  setSound,
  iconsOf,
  setIcon,
  ICON_KEYS,
  demoData,
  _setApiForTest,
};
