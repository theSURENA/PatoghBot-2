// server/watchtime.js — public watch-time leaderboard endpoint.
//
// GET /api/watch/:channel  ->  { channel, is_live, top: [{ username, minutes, points, streak }] }
// Public, no login: the link is meant to be shared like BotRix's public
// watch-time page (e.g. /watch.html?channel=sample_channel). Only aggregate
// totals are exposed — no per-minute rows, no tokens, no settings.

const db = require('./db');
const presence = require('./presence');
const stream = require('./stream');

function resolveChannel(raw) {
  const slug = String(raw || '').trim().toLowerCase();
  if (!slug || slug.length > 100) return null;
  return db.prepare(
    'SELECT id, slug, username FROM channels WHERE LOWER(slug) = ? OR LOWER(username) = ?',
  ).get(slug, slug) || null;
}

function handler(req, res) {
  const channel = resolveChannel(req.params?.channel);
  if (!channel) {
    return res.status(404).json({ error: 'not_found', message: 'کانال پیدا نشد' });
  }
  let limit = Number(req.query?.limit);
  if (!Number.isFinite(limit)) limit = 10;
  limit = Math.max(1, Math.min(100, Math.floor(limit)));
  let isLive = false;
  try {
    isLive = !!stream.snapshot(channel.id).is_live;
  } catch {
    isLive = false;
  }
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    channel: channel.slug,
    is_live: isLive,
    top: presence.publicBoard(channel.id,limit),
  });
}

module.exports = { handler, resolveChannel };
