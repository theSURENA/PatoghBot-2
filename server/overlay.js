const crypto = require('crypto');
const db = require('./db');
const donofa = require('./donofa');
const redeemActions = require('./redeem-actions');

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function rotate(channelId) {
  const token = crypto.randomBytes(32).toString('base64url');
  db.prepare(`INSERT INTO overlay_tokens (channel_id, token_hash, updated_at) VALUES (?, ?, ?)
    ON CONFLICT(channel_id) DO UPDATE SET token_hash = excluded.token_hash, updated_at = excluded.updated_at`)
    .run(channelId, hashToken(token), Date.now());
  return token;
}

function status(channelId) {
  const row = db.prepare('SELECT updated_at FROM overlay_tokens WHERE channel_id = ?').get(channelId);
  return { enabled: !!row, updated_at: row?.updated_at || null };
}

function revoke(channelId) {
  db.prepare('DELETE FROM overlay_tokens WHERE channel_id = ?').run(channelId);
}

function cursor(value) {
  if (value === undefined || value === null || value === '') return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

async function data(token, eventCursorValue, donationCursorValue, redeemCursorValue) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const channelId = db.prepare('SELECT channel_id FROM overlay_tokens WHERE token_hash = ?').get(hashToken(token))?.channel_id;
  if (!channelId) return null;

  const assistant=require('./assistant/store'),{state,prefs}=assistant.read(channelId);
  const protect=d=>({...d,donor:prefs.privacy?assistant.clean(d.donor):d.donor,message:prefs.review?'':prefs.privacy?assistant.clean(d.message):d.message});
  const eventCursor = cursor(eventCursorValue);
  const donationCursor = cursor(donationCursorValue);
  const eventMax = db.prepare('SELECT COALESCE(MAX(id), 0) AS id FROM events WHERE channel_id = ?').get(channelId).id;
  const donationMax = db.prepare('SELECT COALESCE(MAX(id), 0) AS id FROM donations WHERE channel_id = ?').get(channelId).id;
  // Alerts fire only for genuinely fresh rows: a backfill/connect ingest
  // inserts OLD donations under new ids, and those must never pop as
  // «new donation» alerts. Scan past them (cursor still advances).
  const freshSince = Date.now() - 15 * 60e3;
  const eventScan = eventCursor === null ? [] : db.prepare('SELECT id, type, username, amount, created_at FROM events WHERE channel_id = ? AND id > ? ORDER BY id LIMIT 50').all(channelId, eventCursor);
  const events = eventScan.filter((e) => ['follow', 'sub', 'renew', 'gift', 'raid', 'kicks'].includes(e.type)
    && e.created_at >= freshSince).slice(0, 10);
  const donationScan = donationCursor === null ? [] : db.prepare('SELECT id, donor, amount, message, created_at, time_known, original_amount, currency, rate_toman, rate_source, rate_at, source FROM donations WHERE channel_id = ? AND id > ? ORDER BY id LIMIT 50').all(channelId, donationCursor);
  const donations = donationScan.filter((d) => d.time_known && d.created_at >= freshSince).slice(0, 10);
  // Goal + recent list on the overlay too (batch 7): with a key from the
  // stored rows, without a key from the labeled public-page fallback
  // (never ingested, and it never fires alerts — alerts stay key-only,
  // since the public slice cannot prove a donation is new).
  const redeemSlice = redeemActions.runsAfter(channelId, cursor(redeemCursorValue), freshSince);
  const stored = donofa.hasKey(channelId) || require('./foreign').has(channelId) || require('./reymit').hasToken(channelId);
  const pub = stored ? null : await donofa.publicDonations(channelId).catch(() => null);
  const goal = donofa.goalFor(channelId);
  const donofaStatus = donofa.statusOf(channelId);
  const recentDonations = stored
    ? db.prepare('SELECT donor, amount, message, created_at, time_known, original_amount, currency, rate_toman, rate_source, rate_at, goal_id FROM donations WHERE channel_id = ? ORDER BY time_known DESC, created_at DESC, id DESC LIMIT 5').all(channelId)
    : (pub?.donations || []).slice(0, 5);
  return {
    // Explicit unconfigured state: without a Donofa key there will never
    // be donation alerts, and the overlay page says so instead of silence.
    donofa_status: { configured: donofaStatus.configured, status: donofaStatus.status },
    donations_source: require('./foreign').has(channelId) ? 'mixed' : donofa.hasKey(channelId) ? 'donofa' : (pub ? 'public' : 'unconfigured'),
    donofa_public: pub ? { label: pub.label, fetched_at: pub.fetched_at, stale: pub.stale } : null,
    goal: {
      title: goal.title, target: goal.target, current: goal.current, approximate:goal.approximate,
      source: goal.source, configured: goal.configured, custom: goal.custom,
      fetched_at: goal.fetched_at, stale: goal.stale,
    },
    recent_donations: state.panic?[]:recentDonations.map(protect),
    events:state.panic?[]:events,
    donations:state.panic?[]:donations.map(protect),
    redeem_runs: state.panic?[]:redeemSlice.runs,
    redeem_cursor: redeemSlice.cursor,
    event_cursor: eventScan.at(-1)?.id ?? (eventCursor === null ? eventMax : eventCursor),
    donation_cursor: (donations.length===10 ? donations.at(-1).id : donationScan.at(-1)?.id) ?? (donationCursor === null ? donationMax : donationCursor),
  };
}

function channelIdOfToken(token) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  return db.prepare('SELECT channel_id FROM overlay_tokens WHERE token_hash = ?').get(hashToken(token))?.channel_id || null;
}

module.exports = { rotate, status, revoke, data, channelIdOfToken };
