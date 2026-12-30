// Donation GIF alerts (batch 18): per-amount-range alert rules the
// streamer builds — GIF/image/video + sound + text + TTS (+ chat /
// webhook steps) — played on the same redeem overlay as channel-points
// actions when a live Donofa/Reymit donation lands. A rule's config is
// exactly the redeem-actions validateConfig shape (steps with
// position/size/animation/duration/volume/template); templates may use
// {name} {amount} {message} {user}. Matching uses the shared engine for
// amount, source, message, explicit priority, and optional fallback.
// Legacy rules retain highest min_amount / oldest ID priority. Runs queue into redeem_action_runs (reward_title
// «گیف دونیت») via redeem-actions.queueRun, deduped by
// redemption_id = 'donation:<externalId>' and skipped while the bot is
// paused — identical semantics to redeem actions.
const crypto = require('crypto');
const db = require('./db');
const { httpError } = require('./errors');
const redeemActions = require('./redeem-actions');
const { MAX_DONATION_AMOUNT, modes, providers, messageModes, legacyCriteria, normalizedMessage, evaluateRules } = require('../public/js/donation-rule.mjs');

db.exec(`
CREATE TABLE IF NOT EXISTS donation_gif_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id INTEGER NOT NULL,
  min_amount INTEGER NOT NULL DEFAULT 0,
  max_amount INTEGER,
  enabled INTEGER NOT NULL DEFAULT 1,
  config_json TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS donation_gif_rules_channel ON donation_gif_rules(channel_id, min_amount);
`);

const MAX_RULES = 30;
const MAX_AMOUNT = MAX_DONATION_AMOUNT;

function parseAmountField(value, label, { allowNull = false } = {}) {
  if (value === null || value === undefined || value === '') {
    if (allowNull) return null;
    throw httpError(400, `${label} لازم است`);
  }
  const n = Number(value);
  if (!['number','string'].includes(typeof value) || (typeof value === 'string' && !/^\d+$/.test(value.trim())) || !Number.isSafeInteger(n) || n < 0 || n > MAX_AMOUNT) {
    throw httpError(400, `${label} باید عددی بین صفر و ${MAX_AMOUNT.toLocaleString('en-US')} باشد`);
  }
  return n;
}

// Validate a create body, or a PATCH merged over the existing rule.
// Accepts { min_amount, max_amount, enabled, config } and also a flat
// { steps, gap_ms } config for convenience.
function validateRuleInput(body, existing = null) {
  const b = body && typeof body === 'object' ? body : {};
  const min = b.min_amount !== undefined
    ? parseAmountField(b.min_amount, 'حداقل مبلغ')
    : (existing ? existing.min_amount : 0);
  const max = b.max_amount !== undefined
    ? parseAmountField(b.max_amount, 'حداکثر مبلغ', { allowNull: true })
    : (existing ? existing.max_amount : null);
  if (max !== null && max < min) {
    throw httpError(400, 'حداکثر مبلغ نباید از حداقل مبلغ کمتر باشد');
  }
  // Existing rules derive their mode from legacy bounds. Persist only the
  // matching metadata alongside config (no schema migration or URL change).
  const supplied = b.criteria;
  if (supplied !== undefined && (!supplied || typeof supplied !== 'object' || Array.isArray(supplied))) throw httpError(400,'شرط قانون معتبر نیست');
  const criteria = { ...legacyCriteria(min,max), ...existing?.criteria, ...supplied };
  if (!existing || min !== existing.min_amount || max !== existing.max_amount) {
    if (supplied?.mode === undefined) criteria.mode = legacyCriteria(min,max).mode;
  }
  if (!modes.includes(criteria.mode) || !providers.includes(criteria.provider) || !messageModes.includes(criteria.messageMode) ||
      !Number.isSafeInteger(criteria.priority) || criteria.priority < -1000 || criteria.priority > 1000 ||
      typeof criteria.messageText !== 'string' || criteria.messageText.length > 100 ||
      (criteria.messageMode === 'contains' && !normalizedMessage(criteria.messageText))) throw httpError(400,'نوع شرط، اولویت یا متن شرط معتبر نیست');
  const validMode = criteria.mode === 'exact' ? min > 0 && min === max
    : criteria.mode === 'between' ? max !== null && max >= min && max > 0
    : criteria.mode === 'minimum' ? max === null && min > 0
    : criteria.mode === 'maximum' ? min === 0 && max !== null && max > 0
    : min === 0 && max === null;
  if (!validMode) throw httpError(400,'محدوده مبلغ با نوع شرط سازگار نیست');
  if (criteria.mode === 'fallback' && (criteria.provider !== 'any' || criteria.messageMode !== 'any')) throw httpError(400,'قانون پیش‌فرض نباید شرط اضافی داشته باشد');
  const cleanCriteria = {mode:criteria.mode,priority:criteria.priority,provider:criteria.provider,messageMode:criteria.messageMode,
    messageText:criteria.messageMode==='contains'?criteria.messageText.trim():''};
  const enabled = b.enabled !== undefined ? !!b.enabled : (existing ? !!existing.enabled : true);
  let config;
  if (b.config !== undefined || b.steps !== undefined) {
    config = redeemActions.validateConfig(b.config !== undefined ? b.config : { ...existing?.config, steps: b.steps, gap_ms: b.gap_ms ?? existing?.config.gap_ms });
    if (!config.steps.length) throw httpError(400, 'حداقل یک اکشن برای قانون گیف دونیت لازم است');
  } else if (existing) {
    config = existing.config;
  } else {
    throw httpError(400, 'حداقل یک اکشن برای قانون گیف دونیت لازم است');
  }
  const title = b.title === undefined ? existing?.title || '' : String(b.title).trim();
  if (title.length > 100) throw httpError(400, 'عنوان قانون حداکثر ۱۰۰ نویسه است');
  if (title) config.title = title;
  return { min_amount: min, max_amount: max, enabled, config, criteria: cleanCriteria };
}

function rowToRule(row) {
  if (!row) return null;
  let config;
  let title = '';
  let criteria = legacyCriteria(row.min_amount,row.max_amount);
  try {
    const raw = JSON.parse(row.config_json);
    title = raw.title || '';
    if (raw.rule_match && typeof raw.rule_match === 'object') criteria = {...criteria,...raw.rule_match};
    config = redeemActions.validateConfig(raw);
  }
  catch { config = { version: 1, trigger: 'arrival', gap_ms: 800, steps: [] }; }
  return {
    id: row.id, title,
    channel_id: row.channel_id,
    min_amount: row.min_amount,
    max_amount: row.max_amount,
    enabled: !!row.enabled,
    config, criteria,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function list(channelId) {
  return db.prepare(
    'SELECT * FROM donation_gif_rules WHERE channel_id = ? ORDER BY min_amount ASC, id ASC',
  ).all(channelId).map(rowToRule);
}

function get(channelId, id) {
  const row = db.prepare('SELECT * FROM donation_gif_rules WHERE channel_id = ? AND id = ?')
    .get(channelId, Number(id) || 0);
  return rowToRule(row);
}

function create(channelId, body) {
  const rule = validateRuleInput(body);
  redeemActions.assertOwnedMedia(channelId, rule.config);
  const count = db.prepare('SELECT COUNT(*) AS n FROM donation_gif_rules WHERE channel_id = ?')
    .get(channelId).n;
  if (rule.criteria.mode === 'fallback' && list(channelId).some(r => r.criteria.mode === 'fallback')) throw httpError(409,'فقط یک قانون پیش‌فرض مجاز است');
  if (count >= MAX_RULES) throw httpError(400, `حداکثر ${MAX_RULES} قانون گیف دونیت می‌شود ساخت`);
  const now = Date.now();
  const info = db.prepare(`INSERT INTO donation_gif_rules
      (channel_id, min_amount, max_amount, enabled, config_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(channelId, rule.min_amount, rule.max_amount, rule.enabled ? 1 : 0,
      JSON.stringify({...rule.config,rule_match:rule.criteria}), now, now);
  return get(channelId, Number(info.lastInsertRowid));
}

function update(channelId, id, body) {
  const existing = get(channelId, id);
  if (!existing) throw httpError(404, 'قانون گیف دونیت پیدا نشد');
  const rule = validateRuleInput(body, existing);
  if (rule.criteria.mode === 'fallback' && list(channelId).some(r => r.id !== existing.id && r.criteria.mode === 'fallback')) throw httpError(409,'فقط یک قانون پیش‌فرض مجاز است');
  if (body.steps !== undefined || body.config !== undefined) redeemActions.assertOwnedMedia(channelId, rule.config);
  db.prepare(`UPDATE donation_gif_rules
    SET min_amount = ?, max_amount = ?, enabled = ?, config_json = ?, updated_at = ?
    WHERE channel_id = ? AND id = ?`)
    .run(rule.min_amount, rule.max_amount, rule.enabled ? 1 : 0,
      JSON.stringify({...rule.config,rule_match:rule.criteria}), Date.now(), channelId, existing.id);
  return get(channelId, existing.id);
}

function remove(channelId, id) {
  const info = db.prepare('DELETE FROM donation_gif_rules WHERE channel_id = ? AND id = ?')
    .run(channelId, Number(id) || 0);
  if (!info.changes) throw httpError(404, 'قانون گیف دونیت پیدا نشد');
  return { ok: true };
}

// One shared matcher for the provider event and dashboard simulation.
function matchRule(channelId, donation) {
  const event = typeof donation === 'number' ? {amount: donation} : donation || {};
  return evaluateRules(list(channelId),event).winner;
}

function queueRule(channelId, rule, { donor, amount, message, source, externalId }) {
  const name = String(donor || 'ناشناس').slice(0, 100);
  const ctx = {
    user: name,
    name,
    amount: Math.round(Number(amount) || 0),
    message: message ? String(message).slice(0, 300) : '',
    input: message ? String(message).slice(0, 300) : '',
    reward: 'گیف دونیت',
    reward_id: `donation-gif:${rule.id}`,
    cost: null,
    source: source || '',
    event: 'donation.gif',
  };
  const run = redeemActions.queueRun(channelId, {
    config: rule.config,
    ctx,
    redemptionId: externalId ? `donation:${externalId}` : '',
    rewardId: `donation-gif:${rule.id}`,
    rewardTitle: 'گیف دونیت',
    username: name,
  });
  return run ? { ...run, rule_id: rule.id } : null;
}

// Live donation entry point (donofa/reymit ingest, inserted && live).
// Returns the queued run summary, or null when no rule matches, the
// rule has no enabled steps, or this donation already fired.
function runForDonation(channelId, donation = {}) {
  const amount = donation.amount;
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > MAX_AMOUNT) return null;
  const rule = matchRule(channelId, donation);
  if (!rule || !rule.config.steps.some((s) => s.enabled)) return null;
  return queueRule(channelId, rule, { ...donation, amount });
}

function testRun(channelId, ruleId, sample = {}) {
  const rule = get(channelId, ruleId);
  if (!rule) throw httpError(404, 'قانون گیف دونیت پیدا نشد');
  // A test is a preview, never a real chat message or webhook.
  const safeSteps = rule.config.steps.filter(s => !['chat','webhook'].includes(s.type));
  if (!safeSteps.some((s) => s.enabled)) {
    throw httpError(400, 'این قانون اکشن فعالی ندارد؛ اول اکشن‌ها را ذخیره کنید');
  }
  const amount = sample.amount !== undefined ? parseAmountField(sample.amount,'مبلغ آزمون') : rule.min_amount > 0 ? rule.min_amount
    : (rule.max_amount ? Math.min(rule.max_amount, 50000) : 50000);
  if (amount <= 0) throw httpError(400,'مبلغ آزمون باید مثبت باشد');
  if (sample.verify_match === true) {
    if (!providers.includes(sample.source) || sample.source==='any') throw httpError(400,'منبع آزمون معتبر نیست');
    const actual = matchRule(channelId,{amount,source:sample.source,message:sample.message});
    if (actual?.id !== rule.id) throw httpError(409,'قانون منطبق روی سرور تغییر کرده است؛ فهرست را تازه کنید.');
  }
  return queueRule(channelId, {...rule,config:{...rule.config,steps:safeSteps}}, {
    donor: 'حامی نمونه',
    amount,
    message: typeof sample.message === 'string' ? sample.message.slice(0,300) : 'پیام نمونه‌ی دونیت',
    source: 'test',
    externalId: `test-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
  });
}

module.exports = {
  MAX_RULES,
  list, create, update, remove, get,
  listRules: list, createRule: create, updateRule: update,
  deleteRule: remove, getRule: get,
  validateRuleInput, matchRule, runForDonation, testRun,
};
