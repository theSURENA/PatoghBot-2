const db = require('./db');
const kick = require('./kick');
const realtime = require('./realtime');
const { log } = require('./log');
const { getChannel, getSettings, updateSettings } = require('./channels');

const KICK_HEADERS = {
  Accept: 'application/json',
  'Accept-Language': 'en-US,en;q=0.9',
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Referer: 'https://kick.com/',
};

function candidateBotNames(botRow) {
  return [...new Set(['patoghbot', botRow?.username].filter(Boolean).map((u) => String(u).trim().toLowerCase()))];
}

function moderatorNameMatches(entry, candidates, botKickId) {
  if (!entry) return false;
  if (typeof entry === 'string') return candidates.includes(entry.trim().toLowerCase());
  if (typeof entry !== 'object') return false;
  const uid = Number(entry.user_id ?? entry.id ?? entry.user?.id ?? entry.user?.user_id);
  if (botKickId && Number.isSafeInteger(uid) && uid === Number(botKickId)) return true;
  const names = [entry.username, entry.slug, entry.user?.username, entry.user?.slug]
    .filter(Boolean)
    .map((n) => String(n).trim().toLowerCase());
  return names.some((n) => candidates.includes(n));
}

function inspectModeratorsPayload(payload, candidates, botKickId) {
  const lists = [
    payload?.chatroom?.moderators,
    payload?.moderators,
    Array.isArray(payload?.data) ? payload.data : null,
    payload?.data?.moderators,
  ].filter(Array.isArray);
  if (!lists.length) return null;
  for (const list of lists) {
    if (list.some((entry) => moderatorNameMatches(entry, candidates, botKickId))) return 'verified';
  }
  return 'not_mod';
}

function checkLocalBotMessages(channelId, candidates, botKickId) {
  const rows = db.prepare(`SELECT sender_id, username, badges FROM chat_messages
    WHERE channel_id = ? AND deleted = 0 ORDER BY created_at DESC LIMIT 250`).all(channelId);
  for (const r of rows) {
    const uname = String(r.username || '').trim().toLowerCase();
    const isBot = (botKickId && Number(r.sender_id) === Number(botKickId)) || candidates.includes(uname);
    if (!isBot) continue;
    let badges = [];
    try { badges = JSON.parse(r.badges || '[]'); } catch { badges = []; }
    if (Array.isArray(badges) && badges.some((b) => String(b?.type || b || '').toLowerCase() === 'moderator')) {
      return 'verified';
    }
  }
  return null;
}

function persistChatroomId(channelId, rawId) {
  const cid = Number(rawId);
  if (Number.isSafeInteger(cid) && cid > 0) {
    db.prepare('UPDATE channels SET chatroom_id = ? WHERE id = ?').run(cid, channelId);
    return cid;
  }
  return null;
}

async function fetchKickJson(url) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(8000),
    headers: KICK_HEADERS,
  });
  if (!res.ok) return null;
  return res.json().catch(() => null);
}

async function resolveChatroomId(channelId, slugHint = null) {
  const ch = getChannel(channelId);
  if (!ch) return null;
  if (ch.chatroom_id && Number(ch.chatroom_id) > 0) return Number(ch.chatroom_id);
  const slug = String(slugHint || ch.slug || '').trim();
  if (!slug) return null;

  try {
    const data = await fetchKickJson(`https://kick.com/api/v2/channels/${encodeURIComponent(slug)}`);
    const cid = persistChatroomId(channelId, data?.chatroom?.id ?? data?.chatroom_id);
    if (cid) return cid;
  } catch {}

  try {
    const data = await fetchKickJson(`https://kick.com/api/v2/channels/${encodeURIComponent(slug)}/chatroom`);
    const cid = persistChatroomId(channelId, data?.id ?? data?.chatroom_id ?? data?.data?.id);
    if (cid) return cid;
  } catch {}

  return null;
}

async function verifyModerator(channelId, { force = false } = {}) {
  const channel = getChannel(channelId);
  if (!channel) {
    return {
      ok: false,
      bot_connected: false,
      bot_username: 'PATOGHbot',
      target_bot: 'PATOGHbot',
      subscriptions_ok: false,
      mod_status: 'unknown',
      checked_at: Date.now(),
    };
  }

  const botRow = db.prepare('SELECT kick_user_id, username, access_token FROM bot_account WHERE id = 1').get();
  const botConnected = !!(botRow?.access_token);
  const candidates = candidateBotNames(botRow);
  const botKickId = botRow?.kick_user_id || null;

  let subscriptionsOk = false;
  try {
    const existing = await kick.api('/public/v1/events/subscriptions', { channelId, query: { broadcaster_user_id: channelId } });
    const have = new Set((existing.data || []).map((s) => s.event));
    subscriptionsOk = kick.EVENTS.every((e) => have.has(e));
  } catch (e) {
    log('warn', 'connection', `بررسی اشتراک وب‌هوک: ${e.message}`, channelId);
  }

  let modStatus = 'unknown';
  let chatroomId = channel.chatroom_id ? Number(channel.chatroom_id) : null;

  try {
    const v2 = await fetchKickJson(`https://kick.com/api/v2/channels/${encodeURIComponent(channel.slug)}`);
    if (v2) {
      chatroomId = persistChatroomId(channelId, v2?.chatroom?.id ?? v2?.chatroom_id) || chatroomId;
      const detected = inspectModeratorsPayload(v2, candidates, botKickId);
      if (detected) modStatus = detected;
    }
  } catch (e) {
    log('warn', 'connection', `بررسی ماد از Kick (channels): ${e.message}`, channelId);
  }

  if (modStatus === 'unknown') {
    try {
      const room = await fetchKickJson(`https://kick.com/api/v2/channels/${encodeURIComponent(channel.slug)}/chatroom`);
      if (room) {
        chatroomId = persistChatroomId(channelId, room?.id ?? room?.chatroom_id ?? room?.data?.id) || chatroomId;
        const detected = inspectModeratorsPayload(room, candidates, botKickId);
        if (detected) modStatus = detected;
      }
    } catch {}
  }

  if (modStatus === 'unknown' && chatroomId) {
    try {
      const mods = await fetchKickJson(`https://kick.com/api/v2/chatrooms/${chatroomId}/moderators`);
      if (mods) {
        const detected = inspectModeratorsPayload(mods, candidates, botKickId);
        if (detected) modStatus = detected;
      }
    } catch {}
  }

  if (modStatus === 'unknown') {
    const localMatch = checkLocalBotMessages(channelId, candidates, botKickId);
    if (localMatch) modStatus = localMatch;
  }

  const prev = getSettings(channelId);
  if (modStatus === 'unknown' && prev.bot_mod_status === 'verified') {
    modStatus = 'verified';
  }

  const checkedAt = Date.now();
  const updated = updateSettings(channelId, { bot_mod_status: modStatus, bot_verified_at: checkedAt });
  realtime.publish(channelId, 'settings', updated);

  return {
    ok: true,
    bot_connected: botConnected,
    bot_username: botRow?.username || 'PATOGHbot',
    target_bot: 'PATOGHbot',
    subscriptions_ok: subscriptionsOk,
    mod_status: modStatus,
    chatroom_id: chatroomId,
    checked_at: checkedAt,
  };
}

// §1: re-check every connected channel (server start + periodic). One slow or
// failing channel never blocks the others; a transient failure never demotes a
// channel that was verified before (verifyModerator keeps 'verified' on 'unknown').
async function verifyAllModerators() {
  const rows = db.prepare('SELECT id FROM channels WHERE access_token IS NOT NULL').all();
  const results = [];
  for (const { id } of rows) {
    try {
      results.push(await verifyModerator(id));
    } catch (e) {
      log('warn', 'connection', `بررسی مادریتور هنگام استارت: ${e.message}`, id);
      results.push({ ok: false, channel_id: id, mod_status: 'unknown', error: e.message });
    }
  }
  return results;
}

module.exports = {
  verifyModerator,
  verifyAllModerators,
  resolveChatroomId,
  inspectModeratorsPayload,
  candidateBotNames,
};
