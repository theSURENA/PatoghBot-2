const db = require('./db');

// Pro and Ultra prices remain unset until confirmed by the product owner.
const DEFAULT_PLANS = {
  free: {
    id: 'free',
    name: 'رایگان',
    priceToman: 0,
    botMessagesPerDay: 100,
    commands: 5,
    timers: 1,
    features: ['kick_chat_bot', 'telegram_bot', 'live_rates', 'greeting', 'filters', 'timers', 'loyalty', 'raffles_polls', 'donofa_thanks'],
    description: 'برای شروع استریم با امکانات اصلی چت، دستورات داخلی و تلگرام',
  },
  pro: {
    id: 'pro',
    name: 'پرو',
    priceToman: null,
    botMessagesPerDay: 1000,
    commands: 50,
    timers: 10,
    features: ['kick_chat_bot', 'telegram_bot', 'song_queue', 'live_rates', 'greeting', 'filters', 'timers', 'loyalty', 'raffles_polls', 'donofa_thanks', 'ai_support'],
    description: 'برای استریمرهای فعال با سقف بالای دستورها، تایمرها و صف آهنگ',
  },
  ultra: {
    id: 'ultra',
    name: 'الترا',
    priceToman: null,
    botMessagesPerDay: 10000,
    max_commands: 500,
    commands: 500,
    timers: 50,
    features: ['kick_chat_bot', 'telegram_bot', 'song_queue', 'tts', 'live_rates', 'greeting', 'filters', 'timers', 'loyalty', 'raffles_polls', 'donofa_thanks', 'ai_support'],
    description: 'بالاترین ظرفیت برای کانال‌های بزرگ',
  },
};

const planOf = (id) => {
  const key = DEFAULT_PLANS[id] ? id : 'free';
  try {
    const row = db.prepare('SELECT * FROM plan_configs WHERE id = ?').get(key);
    if (row) {
      let features = [];
      try { features = JSON.parse(row.features || '[]'); } catch { features = []; }
      return {
        id: row.id,
        name: row.name,
        priceToman: row.price_toman === null || row.price_toman === undefined ? null : Number(row.price_toman),
        botMessagesPerDay: Number(row.bot_messages_per_day),
        commands: Number(row.max_commands),
        timers: Number(row.max_timers),
        features: Array.isArray(features) ? features : [],
        description: row.description || '',
      };
    }
  } catch {}
  return DEFAULT_PLANS[key];
};

const PLANS = new Proxy(DEFAULT_PLANS, {
  get(target, prop) {
    if (typeof prop === 'string' && Object.hasOwn(target, prop)) {
      return planOf(prop);
    }
    return Reflect.get(target, prop);
  },
});


// ---------- batch 7 item 5: plan expiry, verified-streamer free month ----------
// Prices are NOT final and no payment exists. The plan is recorded and
// displayed; the only pre-existing limits (bot messages / custom commands /
// timers from planOf) keep working exactly as before — no new feature
// gating is added here. An expired paid plan is effectively Free.
const { httpError } = require('./errors');
const DAY_MS = 86400e3;
const PRO_CLAIM_DAYS = 30;

const storedPlanId = (channel) => (DEFAULT_PLANS[channel?.plan] ? channel.plan : 'free');
const expiryOf = (channel) => {
  const n = Number(channel?.plan_expires_at);
  return Number.isFinite(n) && n > 0 ? n : null;
};

function effectivePlanId(channel, now = Date.now()) {
  const plan = storedPlanId(channel);
  const expiresAt = expiryOf(channel);
  if (plan !== 'free' && expiresAt !== null && expiresAt <= now) return 'free';
  return plan;
}

// Plan config for a channel row, honouring expiry (expired Pro = Free).
const planOfChannel = (channel, now = Date.now()) => planOf(effectivePlanId(channel, now));

// «Verified streamer» for the one-time free Pro month: the registered
// channel's slug is in the streamer directory WITH a known Kick slug
// (kick_url), and there is real evidence it streamed (a recorded stream
// session or a live/started live_state). Directory presence alone is not
// streaming evidence.
function claimEligibility(channel) {
  if (!channel) return { eligible: false, reason: 'no_channel' };
  if (channel.pro_claimed_at) return { eligible: false, reason: 'already_claimed', claimed_at: Number(channel.pro_claimed_at) };
  const slug = String(channel.slug || '').trim().toLowerCase();
  const dir = slug
    ? db.prepare('SELECT slug FROM directory_streamers WHERE slug = ? AND kick_url IS NOT NULL').get(slug)
    : null;
  if (!dir) return { eligible: false, reason: 'not_verified' };
  const streamed = db.prepare(`SELECT 1 AS ok WHERE
    EXISTS (SELECT 1 FROM stream_sessions WHERE channel_id = ?)
    OR EXISTS (SELECT 1 FROM live_state WHERE channel_id = ? AND (is_live = 1 OR started_at IS NOT NULL))`)
    .get(channel.id, channel.id);
  if (!streamed) return { eligible: false, reason: 'not_streamed' };
  return { eligible: true, reason: 'eligible' };
}

function planStateOf(channel, now = Date.now()) {
  const plan = storedPlanId(channel);
  const effective = effectivePlanId(channel, now);
  const expiresAt = plan === 'free' ? null : expiryOf(channel);
  const expired = plan !== 'free' && effective === 'free';
  return {
    plan,
    plan_name: planOf(plan).name,
    effective_plan: effective,
    effective_plan_name: planOf(effective).name,
    expired,
    expires_at: expiresAt,
    // Whole days left, rounding up so «۱ روز مانده» shows until the last day ends.
    days_remaining: expiresAt !== null && expiresAt > now ? Math.ceil((expiresAt - now) / DAY_MS) : (expired ? 0 : null),
    pro_claimed_at: channel?.pro_claimed_at ? Number(channel.pro_claimed_at) : null,
    claim: claimEligibility(channel),
  };
}

const freshChannel = (id) => db.prepare('SELECT * FROM channels WHERE id = ?').get(id) || null;

// One-time claim: 30 days of Pro, once per channel, ever. The guarded
// UPDATE (pro_claimed_at IS NULL) makes a double-click / race harmless.
function claimPro(channelId, now = Date.now()) {
  const channel = freshChannel(channelId);
  if (!channel) throw httpError(404, 'کانال پیدا نشد');
  const elig = claimEligibility(channel);
  if (!elig.eligible) {
    const messages = {
      already_claimed: 'ماه رایگان پرو قبلاً برای این کانال فعال شده است.',
      not_verified: 'این کانال هنوز در فهرست استریمرهای تاییدشده نیست؛ پس از تایید استریم، ماه رایگان پرو فعال می‌شود.',
      not_streamed: 'برای دریافت ماه رایگان پرو باید اول استریم این کانال تایید شود (هنوز استریمی برای این کانال ثبت نشده است).',
    };
    throw httpError(409, messages[elig.reason] || 'دریافت ماه رایگان پرو برای این کانال ممکن نیست.');
  }
  const expiresAt = now + PRO_CLAIM_DAYS * DAY_MS;
  const r = db.prepare(`UPDATE channels SET plan = 'pro', plan_expires_at = ?, pro_claimed_at = ?
    WHERE id = ? AND pro_claimed_at IS NULL`).run(expiresAt, now, channelId);
  if (!r.changes) throw httpError(409, 'ماه رایگان پرو قبلاً برای این کانال فعال شده است.');
  return planStateOf(freshChannel(channelId), now);
}

// Admin grant: Pro for `days` (default 30). Granting to a channel whose Pro
// is still running extends from its current expiry, never shortens it.
function grantPro(channelId, days = PRO_CLAIM_DAYS, now = Date.now()) {
  const n = Number(days);
  if (!Number.isSafeInteger(n) || n < 1 || n > 3650) throw httpError(400, 'تعداد روز باید عددی بین ۱ تا ۳۶۵۰ باشد');
  const channel = freshChannel(channelId);
  if (!channel) throw httpError(404, 'استریمر پیدا نشد');
  const currentExpiry = storedPlanId(channel) === 'pro' ? expiryOf(channel) : null;
  const base = currentExpiry !== null && currentExpiry > now ? currentExpiry : now;
  const expiresAt = base + n * DAY_MS;
  db.prepare("UPDATE channels SET plan = 'pro', plan_expires_at = ? WHERE id = ?").run(expiresAt, channelId);
  return planStateOf(freshChannel(channelId), now);
}

// Admin revoke / set Free: clears expiry. pro_claimed_at is kept — the free
// month is once per channel even if an admin later revokes the plan.
function revokeToFree(channelId, now = Date.now()) {
  const channel = freshChannel(channelId);
  if (!channel) throw httpError(404, 'استریمر پیدا نشد');
  db.prepare("UPDATE channels SET plan = 'free', plan_expires_at = NULL WHERE id = ?").run(channelId);
  return planStateOf(freshChannel(channelId), now);
}

module.exports = { PLANS, DEFAULT_PLANS, planOf, DAY_MS, PRO_CLAIM_DAYS, effectivePlanId, planOfChannel, claimEligibility, planStateOf, claimPro, grantPro, revokeToFree };
