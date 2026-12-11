const crypto = require('crypto');
const db = require('./db');
const donofa = require('./donofa');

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

function data(token, eventCursorValue, donationCursorValue) {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const channelId = db.prepare('SELECT channel_id FROM overlay_tokens WHERE token_hash = ?').get(hashToken(token))?.channel_id;
  if (!channelId) return null;

  const eventCursor = cursor(eventCursorValue);
  const donationCursor = cursor(donationCursorValue);
  const eventMax = db.prepare('SELECT COALESCE(MAX(id), 0) AS id FROM events WHERE channel_id = ?').get(channelId).id;
  const donationMax = db.prepare('SELECT COALESCE(MAX(id), 0) AS id FROM donations WHERE channel_id = ?').get(channelId).id;
  const events = eventCursor === null ? [] : db.prepare('SELECT id, type, username, amount, created_at FROM events WHERE channel_id = ? AND id > ? ORDER BY id LIMIT 10').all(channelId, eventCursor);
  const donations = donationCursor === null ? [] : db.prepare('SELECT id, donor, amount, message, created_at FROM donations WHERE channel_id = ? AND id > ? ORDER BY id LIMIT 10').all(channelId, donationCursor);
  const donofaStatus = donofa.statusOf(channelId);
  return {
    // Explicit unconfigured state: without a Donofa key there will never
    // be donation alerts, and the overlay page says so instead of silence.
    donofa_status: { configured: donofaStatus.configured, status: donofaStatus.status },
    events,
    donations,
    event_cursor: events.at(-1)?.id ?? (eventCursor === null ? eventMax : eventCursor),
    donation_cursor: donations.at(-1)?.id ?? (donationCursor === null ? donationMax : donationCursor),
  };
}

module.exports = { rotate, status, revoke, data };
