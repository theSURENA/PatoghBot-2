const kick = require('./kick');
const { httpError } = require('./errors');
const { log } = require('./log');

const MAX_TIMEOUT_MINUTES = 10080;
const SCOPE_ERROR = 'اجازه‌ی بن و تایم‌اوت وجود ندارد؛ scope «moderation:ban» را در اپ سرویس پخش فعال کنید و دوباره با حساب استریمر وارد شوید.';

function userId(value) {
  if (!Number.isSafeInteger(value) || value < 1) throw httpError(400, 'شناسه‌ی کاربر معتبر نیست');
  return value;
}

function reasonText(value) {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value !== 'string') throw httpError(400, 'دلیل باید متن باشد');
  const reason = value.trim().replace(/\s+/g, ' ');
  if (reason.length > 100) throw httpError(400, 'دلیل حداکثر ۱۰۰ نویسه باشد');
  return reason;
}

// Round-4 §5: a ban/timeout runs with the ACTING user's own token — the
// streamer's token for the owner, the logged-in moderator's own token for
// a moderator — never with another account's token.
async function call(channelId, method, body, { as = 'channel', moderatorId = null } = {}) {
  try {
    if (as === 'moderator') {
      const token = await kick.moderatorToken(channelId, moderatorId);
      return await kick.requestWithToken(token, '/public/v1/moderation/bans', { method, body });
    }
    return await kick.api('/public/v1/moderation/bans', { channelId, method, body });
  } catch (e) {
    if (e.upstreamStatus === 401) throw httpError(409, 'توکن سرویس پخش این اقدام را نپذیرفت؛ با حساب استریمر دوباره احراز هویت کنید.');
    if (e.upstreamStatus === 403) throw httpError(403, SCOPE_ERROR);
    throw e;
  }
}

async function ban(channelId, targetId, { duration, reason } = {}, opts = {}) {
  const broadcasterId = userId(channelId);
  const target = userId(targetId);
  if (target === broadcasterId) throw httpError(400, 'نمی‌توانید کانال خودتان را بن یا تایم‌اوت کنید');

  const body = { broadcaster_user_id: broadcasterId, user_id: target };
  if (duration !== undefined) {
    if (!Number.isInteger(duration) || duration < 1 || duration > MAX_TIMEOUT_MINUTES) {
      throw httpError(400, `مدت تایم‌اوت باید بین ۱ تا ${MAX_TIMEOUT_MINUTES} دقیقه باشد`);
    }
    body.duration = duration;
  }
  const reasonValue = reasonText(reason);
  if (reasonValue) body.reason = reasonValue;

  await call(broadcasterId, 'POST', body, opts);
  log('info', 'moderation', `${duration === undefined ? 'ban' : `timeout duration=${duration}m`} user_id=${target}${reasonValue ? ` reason=${reasonValue}` : ''}`, broadcasterId);
}

async function unban(channelId, targetId, opts = {}) {
  const broadcasterId = userId(channelId);
  const target = userId(targetId);
  if (target === broadcasterId) throw httpError(400, 'نمی‌توانید محدودیت کانال خودتان را تغییر دهید');

  await call(broadcasterId, 'DELETE', { broadcaster_user_id: broadcasterId, user_id: target }, opts);
  log('info', 'moderation', `unban user_id=${target}`, broadcasterId);
}

module.exports = { ban, unban };
