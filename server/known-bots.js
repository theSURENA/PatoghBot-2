const KNOWN_BOT_NAMES = new Set(['botrix', 'kickbot', 'patoghbot', 'patoghkickbot']);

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
  staff: 'تیم Kick',
  bot: 'ربات',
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
    if (!type || seen.has(type)) continue;
    seen.add(type);
    const count = typeof b === 'object' && b && Number(b.count) > 1 ? Number(b.count) : undefined;
    const text = (typeof b === 'object' && b?.text ? String(b.text) : BADGE_LABELS[type] || type);
    list.push(count ? { type, text, count } : { type, text });
  }

  const bot = isKnownBot(username, senderId, botRow, list);
  if (bot) {
    if (!seen.has('bot')) list.unshift({ type: 'bot', text: BADGE_LABELS.bot });
    return list;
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

module.exports = { KNOWN_BOT_NAMES, BADGE_LABELS, isKnownBotUsername, isKnownBot, normalizeBadges, normalizeBotName, badgeTypeOf };
