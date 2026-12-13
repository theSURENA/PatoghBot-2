const crypto = require('crypto');
const db = require('./db');
const { getChannel } = require('./channels');

const DEFAULT_MAX_AUTH_AGE_SEC = 86400; // 24h freshness window
const CLOCK_SKEW_SEC = 60;

/**
 * Validates Telegram WebApp initData per Telegram Mini Apps docs:
 *   secret_key = HMAC-SHA256("WebAppData", bot_token)
 *   hash       = hex(HMAC-SHA256(secret_key, sorted_data_check_string))
 * Plus strict auth_date freshness and Telegram user id validation.
 */
function verifyInitData(initDataRaw, botToken, opts = {}) {
  if (!botToken || typeof botToken !== 'string') {
    return { ok: false, error: 'telegram_not_configured', message: 'توکن ربات تلگرام روی سرور تنظیم نشده است' };
  }
  if (!initDataRaw || typeof initDataRaw !== 'string' || initDataRaw.length > 8192) {
    return { ok: false, error: 'telegram_auth_required', message: 'این اتاق کنترل فقط از داخل تلگرام باز می‌شود' };
  }

  let params;
  try {
    params = new URLSearchParams(initDataRaw);
  } catch {
    return { ok: false, error: 'telegram_auth_required', message: 'این اتاق کنترل فقط از داخل تلگرام باز می‌شود' };
  }

  const hash = String(params.get('hash') || '').trim();
  if (!/^[a-f0-9]{64}$/i.test(hash)) {
    return { ok: false, error: 'invalid_init_data', message: 'این اتاق کنترل فقط از داخل تلگرام باز می‌شود' };
  }

  const pairs = [];
  for (const [k, v] of params.entries()) {
    if (k === 'hash') continue;
    pairs.push([k, v]);
  }
  if (!pairs.length) {
    return { ok: false, error: 'invalid_init_data', message: 'این اتاق کنترل فقط از داخل تلگرام باز می‌شود' };
  }
  pairs.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const dataCheckString = pairs.map(([k, v]) => `${k}=${v}`).join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expected = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest();
  const actual = Buffer.from(hash, 'hex');
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    return { ok: false, error: 'invalid_init_data', message: 'این اتاق کنترل فقط از داخل تلگرام باز می‌شود' };
  }

  const authDate = Number(params.get('auth_date'));
  const nowSec = Number.isFinite(opts.nowSec) ? Number(opts.nowSec) : Math.floor(Date.now() / 1000);
  const maxAgeSec = Number.isFinite(opts.maxAgeSec) ? Number(opts.maxAgeSec) : DEFAULT_MAX_AUTH_AGE_SEC;
  if (!Number.isInteger(authDate) || authDate <= 0 || authDate > nowSec + CLOCK_SKEW_SEC || nowSec - authDate > maxAgeSec) {
    return { ok: false, error: 'expired_init_data', message: 'نشست تلگرام منقضی شده است؛ مینی‌اپ را دوباره باز کنید' };
  }

  let user;
  try {
    user = JSON.parse(params.get('user') || '');
  } catch {
    user = null;
  }
  const uid = Number(user?.id);
  if (!user || typeof user !== 'object' || !Number.isSafeInteger(uid) || uid <= 0) {
    return { ok: false, error: 'invalid_user', message: 'شناسه کاربر تلگرام معتبر نیست' };
  }

  return {
    ok: true,
    tgUserId: String(uid),
    user: {
      id: uid,
      first_name: String(user.first_name || '').slice(0, 80),
      last_name: String(user.last_name || '').slice(0, 80),
      username: user.username ? String(user.username).slice(0, 40) : null,
      language_code: user.language_code ? String(user.language_code).slice(0, 12) : null,
    },
    authDate,
    queryId: params.get('query_id') ? String(params.get('query_id')).slice(0, 128) : null,
  };
}

/**
 * Resolves a verified Telegram user ID to either:
 *   - Owner channel via telegram_links (owner_tg_user_id or positive private chat_id)
 *   - Linked moderator channels via moderators.telegram_user_id
 */
function resolveTelegramAccess(tgUserId, requestedChannelId = null) {
  const uid = String(tgUserId || '').trim();
  if (!uid) return { ok: false, error: 'not_linked', message: 'حساب تلگرام به هیچ کانالی متصل نیست' };

  const ownerRow = db.prepare(`
    SELECT c.id AS channel_id, c.slug, c.username
    FROM telegram_links tl
    JOIN channels c ON c.id = tl.channel_id
    WHERE tl.owner_tg_user_id = ?
       OR (tl.owner_tg_user_id IS NULL AND tl.chat_id = ? AND tl.chat_id NOT LIKE '-%')
    LIMIT 1
  `).get(uid, uid);

  const modRows = db.prepare(`
    SELECT m.channel_id, m.kick_user_id, c.slug, c.username
    FROM moderators m
    JOIN channels c ON c.id = m.channel_id
    WHERE m.telegram_user_id = ?
    ORDER BY m.added_at ASC
  `).all(uid);

  const available = [];
  if (ownerRow) {
    available.push({
      channel_id: ownerRow.channel_id,
      slug: ownerRow.slug,
      username: ownerRow.username,
      role: 'owner',
      moderator_id: null,
    });
  }
  for (const m of modRows) {
    if (ownerRow && m.channel_id === ownerRow.channel_id) continue;
    available.push({
      channel_id: m.channel_id,
      slug: m.slug,
      username: m.username,
      role: 'moderator',
      moderator_id: m.kick_user_id,
    });
  }

  if (!available.length) {
    return {
      ok: false,
      error: 'not_linked',
      message: 'این حساب تلگرام هنوز به هیچ کانالی لینک نشده است. ابتدا از بخش اتصال‌های PatoghBot حساب خود را به ربات تلگرام لینک کنید.',
    };
  }

  const reqId = Number(requestedChannelId);
  let selected = available[0];
  if (Number.isSafeInteger(reqId) && reqId > 0) {
    const match = available.find((c) => c.channel_id === reqId);
    if (!match) {
      return {
        ok: false,
        error: 'forbidden',
        message: 'شما به این کانال دسترسی ندارید',
      };
    }
    selected = match;
  }

  const channel = getChannel(selected.channel_id);
  if (!channel) {
    return { ok: false, error: 'not_linked', message: 'کانال لینک‌شده پیدا نشد' };
  }

  return {
    ok: true,
    channel,
    role: selected.role,
    moderatorId: selected.moderator_id,
    channels: available.map(({ channel_id, slug, username, role }) => ({ channel_id, slug, username, role })),
  };
}

module.exports = { verifyInitData, resolveTelegramAccess, DEFAULT_MAX_AUTH_AGE_SEC };
