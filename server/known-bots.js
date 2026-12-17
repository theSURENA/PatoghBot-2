// Owner order 2026-12-14: aghayekhamseh (the owner's own Khamseh bot
// account) is a known bot everywhere — bot badge, never a streamer/
// guest-streamer badge, no points/commands/welcome treatment.
const KNOWN_BOT_NAMES = new Set(['botrix', 'kickbot', 'patoghbot', 'patoghkickbot', 'aghayekhamseh']);

// The ONLY usernames the PATOGHbot Kick account may have. The OAuth
// callback stores whichever account the user logs in with, so no code
// may trust the bot_account row's username (or id) without this check:
// a streamer who logs in with their own account as the "bot account"
// would otherwise send bot replies as themselves, and their own chat
// messages would be dropped as "the bot's own".
const BOT_ACCOUNT_USERNAMES = new Set(['patoghbot', 'patoghkickbot']);

function isBotAccountUsername(username) {
  return BOT_ACCOUNT_USERNAMES.has(normalizeBotName(username));
}

// Returns the bot_account row only when it really is the bot account;
// null when there is no row or the stored account is somebody else's
// (e.g. the streamer logged in as the "bot account"). Callers must
// treat null as "no bot account", never fall back to the raw row.
function validBotRow(botRow) {
  if (!botRow) return null;
  if (!isBotAccountUsername(botRow.username)) return null;
  return botRow;
}

// validBotRow + the stored account must not be the streamer of this
// channel (a bot account can never be the channel owner).
function validBotRowForChannel(botRow, channelId) {
  const row = validBotRow(botRow);
  if (!row) return null;
  if (channelId !== null && channelId !== undefined && Number(row.kick_user_id) === Number(channelId)) return null;
  return row;
}

// Short machine-readable reason the stored bot account cannot be used
// for bot sends, or null when it is fine. 'not_connected' covers a
// missing row/token; 'wrong_account' a stored account that is not
// PATOGHbot; 'is_streamer' the bot account being the channel owner.
function botIdentityProblem(botRow, channelId = null) {
  if (!botRow || !botRow.access_token) return 'not_connected';
  if (!isBotAccountUsername(botRow.username)) return 'wrong_account';
  if (channelId !== null && channelId !== undefined && Number(botRow.kick_user_id) === Number(channelId)) return 'is_streamer';
  return null;
}

const BADGE_LABELS = {
  broadcaster: 'استریمر',
  top_chatter: 'تاپ چتر',
  moderator: 'مادریشن',
  vip: 'VIP',
  subscriber: 'ساب',
  sub_gifter: 'اهداکننده ساب',
  founder: 'بنیان‌گذار',
  og: 'OG',
  verified: 'تاییدشده',
  staff: 'تیم پلتفرم',
  bot: 'ربات',
  level: 'لول',
};

function normalizeBotName(username) {
  return String(username || '').trim().toLowerCase().replace(/^@/, '');
}

function isKnownBotUsername(username) {
  return KNOWN_BOT_NAMES.has(normalizeBotName(username));
}

function badgeTypeOf(badge) {
  return String(typeof badge === 'string' ? badge : badge?.type || '').trim().toLowerCase();
}

function isKnownBot(username, senderId, botRow = null, rawBadges = []) {
  if (botRow && senderId !== undefined && senderId !== null && Number(senderId) === Number(botRow.kick_user_id)) {
    return true;
  }
  if (isKnownBotUsername(username)) return true;
  if (Array.isArray(rawBadges) && rawBadges.some((b) => badgeTypeOf(b) === 'bot')) return true;
  return false;
}

// A level belongs to the badge on this individual Kick message. Never
// infer it from channel experience, subscriber months or earlier messages.
function levelType(type) {
  return /^(?:(?:global|user|kick)[_-])?level(?:[_-]badge)?(?:[_-]\d+)?$/.test(type);
}
function kickBadge(raw) {
  const levels=new Set();
  for(const b of raw) {
    const type=badgeTypeOf(b);
    if(!levelType(type) || b?.enabled===false || b?.visible===false)continue;
    const match=String(b?.text || '').trim().match(/^(?:(?:kick\s+)?(?:level|lvl)\.?\s*[:#-]?\s*)?(\d+)$/i);
    const fields=[b?.level,b?.metadata?.level,b?.count,match?.[1],type.match(/[_-](\d+)$/)?.[1]];
    for(const n of fields) {
      if(n==null || n==='')continue;
      if(!['number','string'].includes(typeof n) || !/^\d+$/.test(String(n)) || !Number.isSafeInteger(+n))return null;
      if(+n>0)levels.add(+n);
    }
  }
  if(levels.size!==1)return null;
  const count=[...levels][0];
  return {type:'level',text:'لول '+count,count};
}
function kickLevelFields(badges) {
  const level=badges.find(b=>b.type==='level')?.count ?? null;
  return {level,kick_level:level};
}

function normalizeBadges(rawBadges, {
  channelId,
  senderId,
  username,
  streamerUsernames = [],
  knownStreamer = false,
  isTopChatter = false,
  botRow = null,
} = {}) {
  const seen = new Set();
  const list = [];
  for (const b of Array.isArray(rawBadges) ? rawBadges : []) {
    const type = badgeTypeOf(b);
    if (!type || levelType(type) || seen.has(type)) continue;
    seen.add(type);
    const count = typeof b === 'object' && b && Number(b.count) > 1 ? Number(b.count) : undefined;
    const text = (typeof b === 'object' && b?.text ? String(b.text) : BADGE_LABELS[type] || type);
    list.push(count ? { type, text, count } : { type, text });
  }

  const level=kickBadge(Array.isArray(rawBadges)?rawBadges:[]);
  if(level)list.push(level);
  const bot = isKnownBot(username, senderId, botRow, list);
  if (bot) {
    // A bot never carries the streamer (broadcaster) badge, even if Kick
    // sent one — the bot badge replaces it.
    const cleaned = list.filter((b) => b.type !== 'broadcaster');
    if (!seen.has('bot')) cleaned.unshift({ type: 'bot', text: BADGE_LABELS.bot });
    return cleaned;
  }

  if (!seen.has('broadcaster') && Number(senderId) > 0) {
    const isOwner = Number(senderId) === Number(channelId);
    const manual = (streamerUsernames || []).some((u) => String(u).trim().toLowerCase() === normalizeBotName(username));
    if (isOwner || manual || knownStreamer) {
      list.unshift({ type: 'broadcaster', text: BADGE_LABELS.broadcaster });
      seen.add('broadcaster');
    }
  }

  if (isTopChatter && !seen.has('top_chatter')) {
    list.push({ type: 'top_chatter', text: BADGE_LABELS.top_chatter });
  }

  return list;
}

// SQL fragment + params excluding known-bot usernames from a users query
// (leaderboards/rank counts): `AND LOWER(username) NOT IN (?,…)`.
function knownBotExclusionSql(column = 'username') {
  const names = [...KNOWN_BOT_NAMES];
  return { sql: `LOWER(${column}) NOT IN (${names.map(() => '?').join(', ')})`, params: names };
}

module.exports = { kickLevelFields, KNOWN_BOT_NAMES, knownBotExclusionSql, BADGE_LABELS, isKnownBotUsername, isKnownBot, normalizeBadges, normalizeBotName, badgeTypeOf, BOT_ACCOUNT_USERNAMES, isBotAccountUsername, validBotRow, validBotRowForChannel, botIdentityProblem };
