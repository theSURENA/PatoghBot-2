const db = require('./db');
const { httpError } = require('./errors');

// ---------------------------------------------------------------------------
// Custom chat commands (per channel), stored in SQLite.
//
// The commands agent calls this module with this exact API:
//   match(text)                    -> response string | null
//   list(channelId)                -> [{ trigger, response, created_by, created_at }]
//   add(channelId, trigger, response, by)
//   remove(channelId, trigger)     -> true when a command was deleted
//
// match() takes only the text on purpose: the bot has already stripped its
// prefix, so the text here is the bare command name (plus optional args).
// It searches every channel's custom commands; when the same trigger exists
// in several channels the earliest-created one wins. Callers that know the
// channel should use match(text, channelId) instead — the two-argument
// form scopes the lookup to that channel and is unambiguous.
// Triggers are stored lowercase without a leading '!'.
// ---------------------------------------------------------------------------

db.exec(`
CREATE TABLE IF NOT EXISTS custom_commands (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id INTEGER NOT NULL,
  trigger TEXT NOT NULL,
  response TEXT NOT NULL,
  created_by TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  UNIQUE (channel_id, trigger)
);
CREATE INDEX IF NOT EXISTS custom_commands_trigger ON custom_commands(trigger);
`);

const MAX_TRIGGER_LEN = 50;
const MAX_RESPONSE_LEN = 500;

function normalizeTrigger(raw) {
  return String(raw || '').trim().replace(/^!+/, '').trim().toLowerCase().slice(0, MAX_TRIGGER_LEN);
}

function normalizeResponse(raw) {
  const text = String(raw || '').trim().slice(0, MAX_RESPONSE_LEN);
  if (!text) throw httpError(400, 'متن پاسخ دستور کاستوم لازم است');
  return text;
}

// match(text) or match(text, channelId). Returns the response string, or
// null when nothing matches. Exact full-text match first, then a match on
// the first word (so "!hello there" still fires a "!hello" command).
function match(text, channelId) {
  const clean = String(text || '').trim().replace(/^!+/, '').trim().toLowerCase();
  if (!clean) return null;
  const firstWord = clean.split(/\s+/)[0];
  const scope = channelId !== undefined && channelId !== null
    ? 'AND channel_id = ?'
    : '';
  const args = channelId !== undefined && channelId !== null ? [channelId] : [];
  const byTrigger = (trigger) => db.prepare(
    `SELECT response FROM custom_commands WHERE trigger = ? ${scope} ORDER BY id ASC LIMIT 1`,
  ).get(trigger, ...args);
  const exact = byTrigger(clean);
  if (exact) return exact.response;
  if (firstWord !== clean) {
    const word = byTrigger(firstWord);
    if (word) return word.response;
  }
  return null;
}

function list(channelId) {
  return db.prepare('SELECT trigger, response, created_by, created_at FROM custom_commands WHERE channel_id = ? ORDER BY trigger ASC')
    .all(channelId);
}

function add(channelId, trigger, response, by) {
  const cleanTrigger = normalizeTrigger(trigger);
  if (!cleanTrigger) throw httpError(400, 'تریگر دستور کاستوم لازم است');
  if (/\s/.test(cleanTrigger) && cleanTrigger.split(/\s+/).length > 3) {
    throw httpError(400, 'تریگر دستور کاستوم حداکثر ۳ کلمه است');
  }
  const cleanResponse = normalizeResponse(response);
  const now = Date.now();
  db.prepare(`INSERT INTO custom_commands (channel_id, trigger, response, created_by, created_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(channel_id, trigger) DO UPDATE SET response = excluded.response, created_by = excluded.created_by, created_at = excluded.created_at`)
    .run(channelId, cleanTrigger, cleanResponse, String(by || '').slice(0, 30), now);
  return { trigger: cleanTrigger, response: cleanResponse };
}

function remove(channelId, trigger) {
  const cleanTrigger = normalizeTrigger(trigger);
  if (!cleanTrigger) return false;
  const result = db.prepare('DELETE FROM custom_commands WHERE channel_id = ? AND trigger = ?')
    .run(channelId, cleanTrigger);
  return result.changes > 0;
}

module.exports = { match, list, add, remove };
