const crypto = require('crypto');
const { getSettings, updateSettings } = require('./channels');
const realtime = require('./realtime');
const { log } = require('./log');

// Pairing code (§1 v2): a short one-time code the connections page shows and the
// streamer (or one of their moderators) types into Kick chat. The bot watches
// chat for it and marks the channel verified. This does NOT trust Kick's
// moderator list or the sender's badge the way the API/badge checks do — the
// proof is that a privileged person typed a secret only the site knew.
// The API check (mod-verify.js) and the badge self-detection (webhooks.js)
// stay in place as fallbacks; this is a third, independent path.

// 10 minutes: long enough to switch to Kick chat and type, short enough that
// a leaked code is useless quickly.
const CODE_TTL_MS = 10 * 60 * 1000;

function generateCode() {
  // 6 digits, never starting with 0 so it is always exactly 6 characters.
  return String(crypto.randomInt(100000, 1000000));
}

// The code typed alone, or as its own word among other words ("سلام 123456").
function extractCode(content) {
  const m = String(content || '').match(/(?:^|\s)(\d{6})(?:\s|$)/);
  return m ? m[1] : null;
}

// Sender shapes differ by path: webhooks/Pusher give { user_id, identity: { badges } },
// bot.runCommand gives { id, badges: [{ type }] }. Accept both.
function senderBadges(sender) {
  const raw = sender?.badges ?? sender?.identity?.badges ?? [];
  if (!Array.isArray(raw)) return [];
  return raw.map((b) => String(typeof b === 'string' ? b : b?.type || '').toLowerCase());
}

function isPrivilegedSender(channelId, sender) {
  if (!sender) return false;
  if (Number(sender.id ?? sender.user_id) === Number(channelId)) return true;
  const badges = senderBadges(sender);
  return badges.includes('broadcaster') || badges.includes('moderator');
}

// The stored entry, or { code: null } when there is none / it expired.
// Expired codes are reported as expired so the UI can say so instead of
// pretending nothing was ever created.
function getModPairCode(channelId) {
  const entry = getSettings(channelId)?.mod_pair_code;
  if (!entry || typeof entry !== 'object') return { code: null, expires_at: null, expired: false };
  const expiresAt = Number(entry.expires_at || 0);
  if (!entry.code || !Number.isSafeInteger(expiresAt)) return { code: null, expires_at: null, expired: false };
  if (Date.now() > expiresAt) return { code: null, expires_at: expiresAt, expired: true };
  return { code: String(entry.code), expires_at: expiresAt, expired: false };
}

// Owner-only: make (or replace) the active code. Only one code is live at a
// time per channel; creating a new one invalidates the previous one.
function createModPairCode(channelId) {
  const code = generateCode();
  const now = Date.now();
  updateSettings(channelId, { mod_pair_code: { code, created_at: now, expires_at: now + CODE_TTL_MS } });
  return { code, expires_at: now + CODE_TTL_MS, expired: false };
}

// Called for every chat message (webhook + Pusher, via webhooks.onChat).
// Returns { matched: true } only when a live code was typed by the broadcaster
// or a moderator — that consumes the code and marks the channel verified.
// Everything else is silently ignored: a wrong or expired code, or the right
// code from an ordinary chatter, never consumes the code and never gets a
// chat reply — the pairing state is only visible on the site.
function tryVerifyWithCode(channelId, content, sender) {
  const typed = extractCode(content);
  if (!typed) return { matched: false };
  const current = getModPairCode(channelId);
  if (!current.code) return { matched: false, reason: current.expired ? 'expired' : 'no_code' };
  if (current.code !== typed) return { matched: false, reason: 'wrong_code' };
  if (!isPrivilegedSender(channelId, sender)) return { matched: false, reason: 'not_privileged' };
  const updated = updateSettings(channelId, {
    bot_mod_status: 'verified',
    bot_verified_at: Date.now(),
    bot_mod_method: 'code',
    mod_pair_code: null,
  });
  realtime.publish(channelId, 'settings', updated);
  log('info', 'connection', 'مادریتور با کد جفت‌سازی تایید شد', channelId);
  return { matched: true, verified: true };
}

module.exports = {
  CODE_TTL_MS,
  generateCode,
  extractCode,
  isPrivilegedSender,
  getModPairCode,
  createModPairCode,
  tryVerifyWithCode,
};
