const db = require('./db');
const { DEFAULT_FILTERS, parseFilters } = require('./moderation-filter');

const DAY = 86400e3;
const DEFAULT_SETTINGS = { prefix: '!', bot_name: 'PatoghBot', greeting: '', banned_words: [], muted: false, stream_safe: false, streamer_usernames: [], cockpit_layout: { hidden: [], chat_wide: false }, moderation_filters: DEFAULT_FILTERS };
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' });

// Days are counted in Tehran time (UTC+03:30, no DST).
const dayKey = (ts = Date.now()) => dayFormat.format(new Date(ts));
const dayStart = (ts = Date.now()) => Date.parse(`${dayKey(ts)}T00:00:00+03:30`);

function getChannel(id) {
  return db.prepare('SELECT * FROM channels WHERE id = ?').get(id) || null;
}

function publicChannel(row) {
  return { id: row.id, slug: row.slug, username: row.username, plan: row.plan };
}

function getSettings(id) {
  const row = db.prepare('SELECT settings FROM channels WHERE id = ?').get(id);
  const stored = JSON.parse(row?.settings || '{}');
  return { ...DEFAULT_SETTINGS, ...stored, moderation_filters: parseFilters(stored.moderation_filters) };
}

function updateSettings(id, patch) {
  const next = { ...getSettings(id), ...patch };
  db.prepare('UPDATE channels SET settings = ? WHERE id = ?').run(JSON.stringify(next), id);
  return next;
}

module.exports = { DAY, dayKey, dayStart, getChannel, publicChannel, getSettings, updateSettings };
