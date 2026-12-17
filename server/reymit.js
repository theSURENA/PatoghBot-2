const crypto = require('crypto');
const db = require('./db');
const realtime = require('./realtime');
const secrets = require('./secrets');
const { log } = require('./log');
const { httpError } = require('./errors');
const { isFeatureEnabled, getSettings: getChannelSettings } = require('./channels');

// ---------------------------------------------------------------------------
// Reymit (reymit.ir) — second donation platform beside Donofa (batch 14).
//
// Verified 2026-12-12 against https://reymit.ir/APIs (official docs page):
// Reymit DOES have an official API. The streamer copies their API Token
// from پنل کاربری → تنظیمات → متفرقه and every endpoint is a GET with the
// token in the path:
//   GET https://api.reymit.ir/user/{token}                       user info
//   GET https://api.reymit.ir/user/{token}/goal                  current goal
//   GET https://api.reymit.ir/user/{token}/donates/last-donates  last 50
//   .../donates/top-donates | top-donators | regular-donators | totals
// A bad token answers HTTP 400 {"ok":false,"error_code":"invalid_user_token"}
// (probed live). There is no webhook/socket in the docs, so we poll
// last-donates every 20s (batch 18: was 60s, same cadence as the Donofa
// fallback poll), backing off per channel after failures (skip ticks,
// doubling, capped at 5 minutes) so a dead token/API is never hammered.
// The token is a credential: sealed at rest with ENCRYPTION_KEY exactly
// like the Donofa key, never logged, never sent anywhere but api.reymit.ir.
// Donations land in the shared donations table with source='reymit' and
// external_id prefixed 'reymit:' so goals/top-donators/alerts/thanks all
// work unchanged. Nothing is ever fabricated: only rows Reymit returns.
// ---------------------------------------------------------------------------

const API_BASE = String(process.env.REYMIT_API_BASE || 'https://api.reymit.ir').replace(/\/$/, '');
const POLL_MS = 20e3;
const BACKOFF_MAX_MS = 5 * 60e3;
// After n consecutive failures the channel is skipped until
// POLL_MS * 2^n has passed since the last failure, capped at 5m.
const backoffMs = (failures) => Math.min(BACKOFF_MAX_MS, POLL_MS * (2 ** Math.max(0, failures)));
const state = new Map();
const stateOf = (channelId) => {
  let s = state.get(channelId);
  if (!s) {
    s = { goal: null, goalAt: 0, lastSyncAt: 0, error: null, slug: null, primed: false, failures: 0, nextRetryAt: 0 };
    state.set(channelId, s);
  }
  return s;
};

function normalizeToken(raw) {
  return String(raw || '').trim().replace(/\s+/g, '');
}

function tokenOf(channelId) {
  const row = db.prepare('SELECT api_token FROM reymit_keys WHERE channel_id = ?').get(channelId);
  if (!row) return null;
  try { return secrets.open(row.api_token) || null; } catch { return null; }
}
const hasToken = (channelId) => !!tokenOf(channelId);

async function call(token, path, fetchImpl = globalThis.fetch) {
  const res = await fetchImpl(`${API_BASE}/user/${encodeURIComponent(token)}${path}`, {
    headers: { Accept: 'application/json', 'User-Agent': 'PatoghBot/1.0' },
    signal: AbortSignal.timeout(15000),
  });
  let data = null;
  try { data = await res.json(); } catch { /* non-JSON body */ }
  if (!res.ok || (data && data.ok === false)) {
    const code = data?.error_code || `http_${res.status}`;
    const err = new Error(code === 'invalid_user_token'
      ? 'توکن ریمیت معتبر نیست — از تنظیمات پنل ریمیت، بخش متفرقه، توکن درست را کپی کن'
      : `ریمیت جواب نداد (${code})`);
    err.code = code;
    err.status = res.status;
    throw err;
  }
  return data;
}

// Verify before saving: the user endpoint must accept the token.
async function verifyToken(token, fetchImpl) {
  const clean = normalizeToken(token);
  if (clean.length < 8 || clean.length > 512) throw httpError(400, 'توکن ریمیت نامعتبر است');
  const data = await call(clean, '', fetchImpl);
  const user = data?.user || data?.data || data || {};
  const slug = user.username || user.slug || user.name || user.page || null;
  return { ok: true, slug: slug ? String(slug).slice(0, 60) : null };
}

function saveToken(channelId, token, slug = null) {
  const clean = normalizeToken(token);
  db.prepare(`INSERT INTO reymit_keys (channel_id, api_token, slug, updated_at, last_sync_at)
    VALUES (?, ?, ?, ?, 0)
    ON CONFLICT(channel_id) DO UPDATE SET api_token = excluded.api_token,
      slug = excluded.slug, updated_at = excluded.updated_at, last_sync_at = 0`)
    .run(channelId, secrets.seal(clean), slug, Date.now());
  const s = stateOf(channelId);
  s.primed = false; s.error = null; s.slug = slug; s.failures = 0; s.nextRetryAt = 0;
}

function deleteToken(channelId) {
  // Like Donofa key removal: the credential and its ingested rows go, so a
  // different account's donations never mix into this channel's list.
  const tx = db.transaction(() => {
    db.prepare('DELETE FROM reymit_keys WHERE channel_id = ?').run(channelId);
    db.prepare("DELETE FROM donations WHERE channel_id = ? AND source = 'reymit'").run(channelId);
  });
  tx();
  state.delete(channelId);
}

// --- normalization: field names are not documented beyond the endpoints,
// so accept the plausible shapes (same defensive approach as Donofa). ---
function parseAmount(v) {
  if (v === null || v === undefined) return 0;
  const n = Number(String(v).replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

function parseTime(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return v > 1e12 ? v : v * 1000;
  const t = Date.parse(String(v).replace(' ', 'T'));
  return Number.isFinite(t) ? t : null;
}

function normalizeDonation(raw) {
  const d = raw?.donate || raw?.donation || raw || {};
  const amount = parseAmount(d.amount ?? d.price ?? d.value ?? d.total ?? d.toman);
  if (!(amount > 0)) return null;
  const donorRaw = d.donor_name ?? d.donorName ?? d.name ?? d.username
    ?? (typeof d.donor === 'string' ? d.donor : d.donor?.name ?? d.donor?.username)
    ?? d.user?.name ?? d.payer_name ?? 'ناشناس';
  const donor = String(donorRaw || 'ناشناس').slice(0, 100);
  const message = d.message ?? d.text ?? d.comment ?? d.description ?? d.note ?? null;
  const at = parseTime(d.created_at ?? d.createdAt ?? d.date ?? d.time ?? d.timestamp ?? d.paid_at);
  const idRaw = d.id ?? d.uuid ?? d.donate_id ?? d.transaction_id ?? d.ref ?? d.code;
  const externalId = idRaw !== undefined && idRaw !== null && idRaw !== ''
    ? `reymit:${idRaw}`
    : `reymit:h:${crypto.createHash('sha256').update(`${donor}|${amount}|${message || ''}|${at || ''}`).digest('hex')}`;
  return { donor, amount, message: message ? String(message).slice(0, 300) : null, at, externalId };
}

const items = (d) => (Array.isArray(d) ? d
  : Array.isArray(d?.donates) ? d.donates
    : Array.isArray(d?.data) ? d.data
      : Array.isArray(d?.data?.donates) ? d.data.donates
        : Array.isArray(d?.last_donates) ? d.last_donates
          : Array.isArray(d?.result) ? d.result : []);

// Insert one Reymit donation. live=true only for rows that appear after
// the first (priming) sync, so connecting an account never replays old
// donations as fresh alerts/thanks.
function ingest(channelId, raw, live) {
  const n = normalizeDonation(raw);
  if (!n) return { skipped: true };
  const knownAt = n.at || (live ? Date.now() : null);
  const exact = db.prepare('SELECT id FROM donations WHERE channel_id = ? AND external_id = ?')
    .get(channelId, n.externalId);
  if (exact) return { duplicate: true };
  // Batch 19: alias of a merged-away duplicate, and the exact-signature
  // twin (same donor+amount, same true time, exactly one message) even
  // when both copies carry different real ids — mirror of Donofa.
  try {
    const alias = db.prepare('SELECT donation_id FROM donation_aliases WHERE channel_id = ? AND external_id = ?')
      .get(channelId, n.externalId);
    if (alias) return { duplicate: true };
  } catch { /* pre-batch19 db */ }
  const donofa = require('./donofa');
  const twins = db.prepare("SELECT * FROM donations WHERE channel_id = ? AND source = 'reymit' AND amount = ?")
    .all(channelId, n.amount);
  const twin = twins.find((c) => donofa.exactSignature(c.donor, c.amount, c.message,
    c.time_known ? c.created_at : 0, n.donor, n.amount, n.message, knownAt || 0)
    || (n.externalId.startsWith('reymit:h:')
      && donofa.donorKey(c.donor) === donofa.donorKey(n.donor)
      && String(c.message || '') === String(n.message || '')
      && c.created_at === (knownAt || 0)));
  if (twin) {
    // Enrich the kept row with the message if it lacked one; alias the
    // incoming id so its path never re-inserts.
    if (!String(twin.message || '').trim() && n.message) {
      db.prepare('UPDATE donations SET message = ? WHERE id = ?').run(n.message, twin.id);
    }
    donofa.recordAlias(channelId, n.externalId, twin.id);
    return { duplicate: true };
  }
  const donationRow = db.prepare(`INSERT INTO donations (channel_id, external_id, donor, amount, message, created_at, goal_id, time_known, source)
    VALUES (?, ?, ?, ?, ?, ?, NULL, ?, 'reymit')`)
    .run(channelId, n.externalId, n.donor, n.amount, n.message, knownAt || 0, knownAt ? 1 : 0);
  if (live) require('./flows/triggers').emit(channelId,'donation',donationRow.lastInsertRowid,{provider:'reymit',name:n.donor,message:n.message,amount:n.amount});
  if (live) {
    require('./telegram').notifyChannel(channelId, n).catch((e) => log('warn', 'telegram', e.message, channelId));
    realtime.publish(channelId, 'donation', {
      donor: n.donor, amount: n.amount, message: n.message,
      at: knownAt, created_at: knownAt, time_known: knownAt ? 1 : 0, source: 'reymit',
    });
    realtime.publish(channelId, 'counters', {});
    const donofa = require('./donofa');
    const ds = donofa.getSettings(channelId);
    if (isFeatureEnabled(getChannelSettings(channelId), 'donofa_thanks')
      && ds.thanks_text && n.amount >= ds.min_alert_amount) {
      const text = ds.thanks_text.replaceAll('{donor}', n.donor).replaceAll('{amount}', String(n.amount));
      require('./bot').say(channelId, text)
        .catch((e) => log('warn', 'reymit', `تشکر خودکار: ${e.message}`, channelId));
    }
    // Donation GIF (batch 18): inserted && live only, same as Donofa.
    try {
      require('./donation-gif').runForDonation(channelId, {
        donor: n.donor, amount: n.amount, message: n.message,
        source: 'reymit', externalId: n.externalId,
      });
    } catch (e) { log('warn', 'reymit', `گیف دونیت: ${e.message}`, channelId); }
  }
  return { inserted: true };
}

function normGoal(data) {
  const g = data?.goal || data?.data || data || {};
  const target = parseAmount(g.target ?? g.amount ?? g.goal_amount ?? g.total ?? g.price);
  const current = parseAmount(g.current ?? g.collected ?? g.raised ?? g.done ?? g.progress_amount);
  if (!target && !current) return null;
  return {
    title: String(g.title || g.name || 'هدف دونیت ریمیت').slice(0, 100),
    target, current, source: 'reymit',
  };
}

async function sync(channelId, fetchImpl) {
  const token = tokenOf(channelId);
  if (!token) return { configured: false };
  const s = stateOf(channelId);
  try {
    const [donates, goal] = await Promise.all([
      call(token, '/donates/last-donates', fetchImpl),
      call(token, '/goal', fetchImpl).catch(() => null),
    ]);
    const live = s.primed;
    let inserted = 0;
    for (const raw of items(donates)) {
      if (ingest(channelId, raw, live).inserted) inserted += 1;
    }
    s.primed = true;
    s.lastSyncAt = Date.now();
    s.error = null;
    s.failures = 0;
    s.nextRetryAt = 0;
    const g = goal ? normGoal(goal) : null;
    if (g) { s.goal = g; s.goalAt = Date.now(); }
    db.prepare('UPDATE reymit_keys SET last_sync_at = ? WHERE channel_id = ?').run(s.lastSyncAt, channelId);
    if (inserted) realtime.publish(channelId, 'counters', {});
    return { configured: true, inserted, goal: s.goal };
  } catch (e) {
    s.error = e.message;
    s.failures += 1;
    s.nextRetryAt = Date.now() + backoffMs(s.failures);
    throw e;
  }
}

function platformOf(channelId) {
  const row = db.prepare('SELECT platform FROM donation_settings WHERE channel_id = ?').get(channelId);
  return ['donofa', 'reymit', 'both'].includes(row?.platform) ? row.platform : 'donofa';
}

function statusOf(channelId) {
  const s = stateOf(channelId);
  const row = db.prepare('SELECT slug, last_sync_at FROM reymit_keys WHERE channel_id = ?').get(channelId);
  return {
    configured: hasToken(channelId),
    slug: row?.slug || s.slug || null,
    last_sync_at: s.lastSyncAt || row?.last_sync_at || 0,
    error: s.error,
    goal: s.goal ? { ...s.goal, fetched_at: s.goalAt } : null,
    platform: platformOf(channelId),
  };
}

function start() {
  const tick = () => {
    for (const { channel_id: id } of db.prepare('SELECT channel_id FROM reymit_keys').all()) {
      if (platformOf(id) === 'donofa') continue;
      // Error backoff: skip ticks until nextRetryAt (manual sync from
      // the dashboard still runs immediately — it does not go via tick).
      if (Date.now() < stateOf(id).nextRetryAt) continue;
      sync(id).catch((e) => log('warn', 'reymit', e.message, id));
    }
  };
  tick();
  setInterval(tick, POLL_MS).unref();
}

module.exports = {
  start, sync, ingest, normalizeDonation, normGoal, items,
  verifyToken, saveToken, deleteToken, hasToken, statusOf, platformOf, normalizeToken,
  POLL_MS, BACKOFF_MAX_MS, backoffMs,
};
