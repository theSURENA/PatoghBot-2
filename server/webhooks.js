const crypto = require('crypto');
const db = require('./db');
const kick = require('./kick');
const realtime = require('./realtime');
const stream = require('./stream');
const bot = require('./bot');
const modPairCode = require('./mod-pair-code');
const telegram = require('./telegram');
const knownBots = require('./known-bots');
const channelPoints = require('./channel-points');
const redeemActions = require('./redeem-actions');
const { log } = require('./log');
const { normalize } = require('./persian');
const { moderationReasons } = require('./moderation-filter');
const { DAY, dayKey, dayStart, parseKickTime, getChannel, getSettings, updateSettings, isFeatureEnabled, recordKnownStreamer, isKnownStreamer } = require('./channels');

const WEEK = 7 * DAY;
// Presence coins are streamer-configurable: 5/10 coins every 5/10 minutes
// of live-chat presence (see settings.presence_*); gated by the last
// 'presence' transaction so changing the interval never double-pays.


// Throttle for the misconfigured-bot-account error in onChat (per
// channel, 10 minutes): the condition is persistent, the log must not
// fire on every single chat message.
const botIdentityWarnedAt = new Map();

// Kick signs each delivery with its RSA key (RSASSA-PKCS1-v1_5 over SHA-256 of "id.timestamp.body").
// The key is fetched from the API and refreshed once if a signature does not match.
let keyCache = null;
async function publicKey(fresh = false) {
  if (fresh || !keyCache || Date.now() - keyCache.at > 3600e3) {
    keyCache = { pem: await kick.fetchPublicKey(), at: Date.now() };
  }
  return keyCache.pem;
}

// Exported for tests: the signature check on its own, with the key passed in.
function verifyWithPem(pem, id, ts, body, sig) {
  try {
    const payload = Buffer.concat([Buffer.from(`${id}.${ts}.`), body]);
    return crypto.verify('sha256', payload, pem, Buffer.from(sig, 'base64'));
  } catch {
    return false;
  }
}

async function verifySignature(id, ts, body, sig) {
  for (const fresh of [false, true]) {
    try {
      if (verifyWithPem(await publicKey(fresh), id, ts, body, sig)) return true;
    } catch (e) {
      log('warn', 'webhook', `کلید عمومی Kick: ${e.message}`);
    }
  }
  return false;
}

async function handle(req, res) {
  const id = req.get('Kick-Event-Message-Id');
  const ts = req.get('Kick-Event-Message-Timestamp');
  const sig = req.get('Kick-Event-Signature');
  const type = req.get('Kick-Event-Type');
  const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  if (!id || !ts || !sig || !type) return res.status(401).end();
  if (!(Math.abs(Date.now() - Date.parse(ts)) <= 5 * 60e3)) return res.status(401).end();
  if (db.prepare('SELECT 1 FROM processed_webhooks WHERE message_id = ?').get(id)) return res.status(204).end();
  if (!(await verifySignature(id, ts, body, sig))) {
    log('warn', 'webhook', `امضای نامعتبر برای ${type}`);
    return res.status(401).end();
  }

  let payload;
  try {
    payload = JSON.parse(body.toString('utf8'));
  } catch {
    return res.status(400).end();
  }

  // Acknowledge first; Kick retries slowly when a delivery is slow. PROCESSED_BEFORE_PARSE keeps
  // the id reserved now, so a repeat delivered while this one is still running is ignored.
  if (!db.prepare('INSERT OR IGNORE INTO processed_webhooks (message_id, created_at) VALUES (?, ?)').run(id, Date.now()).changes) return res.status(204).end();
  res.status(204).end();

  try {
    await dispatch(type, payload, id);
  } catch (e) {
    // Repo-3 §7: a failed dispatch releases its id so Kick's retry is
    // processed instead of being swallowed by the dedupe guard.
    try { db.prepare('DELETE FROM processed_webhooks WHERE message_id = ?').run(id); } catch { /* keep original error */ }
    log('error', 'webhook', `${type}: ${e.message}`);
  }
}

async function dispatch(type, p, delivery) {
  const broadcaster = p.broadcaster?.user_id;
  if (!broadcaster) return;
  const channel = getChannel(broadcaster);
  if (!channel) return;
  switch (type) {
    case 'chat.message.sent': return onChat(channel, p);
    case 'channel.followed': return addEvent(channel.id,'follow',p.follower?.username || 'ناشناس',0,p.follower,delivery);
    case 'channel.subscription.new':
    case 'channel.subscription.renewal':
      return addEvent(channel.id,type.endsWith('.new')?'sub':'renew',p.subscriber?.username || 'ناشناس',Number(p.duration)||1,p.subscriber,delivery);
    case 'channel.subscription.gifts': {
      const n = Array.isArray(p.giftees) ? p.giftees.length : 1;
      const user=p.gifter?.is_anonymous ? null : p.gifter;
      return addEvent(channel.id,'gift',user?.username || 'ناشناس',n,user,delivery);
    }
    case 'channel.reward.redemption.updated': return onRewardRedemption(channel, p);
    case 'moderation.banned': return addEvent(channel.id, 'ban', p.banned_user?.username || 'ناشناس');
    case 'kicks.gifted': {
      const user=p.sender?.is_anonymous || p.is_anonymous || p.gift?.is_anonymous ? null : p.sender;
      return addEvent(channel.id,'kicks',user?.username || 'ناشناس',Number(p.gift?.amount)||0,user,delivery);
    }
    case 'livestream.status.updated': return onStatus(channel, p);
    case 'livestream.metadata.updated': return onMetadata(channel, p);
    default: return undefined;
  }
}

// Kick channel-point redemption: store the full history row (idempotent
// upsert — the same redemption fires pending, then accepted/rejected)
// and keep the lightweight event feed row. A payload without a
// redemption id still feeds the event, it just cannot be queued.
function onRewardRedemption(channel, p) {
  try {
    channelPoints.storeWebhookRedemption(channel.id, p);
  } catch (e) {
    log('warn', 'webhook', `ذخیره درخواست چنل‌پوینت ناموفق بود: ${e.message}`, channel.id);
  }
  // Redeem action chain (batch 11): arrival trigger plays now; accept
  // trigger plays when the status arrives accepted (skip-queue rewards)
  // or later via decideRedemption. Dedupe inside runForRedemption.
  try {
    const status = String(p.status || 'pending').toLowerCase();
    const reward = p.reward || {};
    redeemActions.runForRedemption(channel.id, {
      id: String(p.id ?? p.redemption_id ?? ''),
      reward_id: String(reward.id ?? ''),
      reward_title: String(reward.title ?? ''),
      username: p.redeemer?.username || 'ناشناس',
      input: String(p.user_input ?? ''),
      cost: Number.isFinite(Number(reward.cost)) ? Number(reward.cost) : null,
      status,
    }, status === 'accepted' || status === 'fulfilled' ? 'accept' : 'arrival');
  } catch (e) {
    log('warn', 'webhook', `اجرای اکشن چنل‌پوینت ناموفق بود: ${e.message}`, channel.id);
  }
  const eventId = p.id ?? p.redemption_id;
  if (eventId && !['rejected','cancelled'].includes(String(p.status).toLowerCase()))
    require('./flows/triggers').emit(channel.id,'redeem',eventId,{name:p.redeemer?.username,uid:Number(p.redeemer?.user_id)||null,rewardId:String(p.reward?.id||''),reward:p.reward?.title,message:p.user_input,amount:Number(p.reward?.cost)||0});
  addEvent(channel.id, 'reward', p.redeemer?.username || 'ناشناس');
  realtime.publish(channel.id, 'channel_points', { at: Date.now() });
}

function addEvent(channelId, type, username, amount = 0, user, delivery) {
  const at = Date.now();
  // Exact repeat within 10s = a redelivery the message-id guard missed,
  // not two events. (Processed-webhook ids already dedupe the normal path.)
  const dup = db.prepare('SELECT 1 FROM events WHERE channel_id = ? AND type = ? AND username = ? AND amount = ? AND created_at >= ?')
    .get(channelId, type, username, amount, at - 10e3);
  // Keep the compact feed's de-duplication, but never merge two distinct signed deliveries in flows.
  if (['follow','sub','renew','gift','kicks'].includes(type) && (delivery || !dup)) {
    const uid=Number(user?.user_id);
    require('./flows/triggers').emit(channelId,type,delivery || at+':'+username,{
      name:username,amount,uid:Number.isSafeInteger(uid)&&uid>0?uid:null,
      badges:['sub','renew'].includes(type)?['subscriber']:[],
    });
  }
  if (dup) return;
  db.prepare('INSERT INTO events (channel_id, type, username, amount, created_at) VALUES (?, ?, ?, ?, ?)').run(channelId, type, username, amount, at);
  realtime.publish(channelId, 'event', { type, username, amount, at });
}

function upsertUser(channelId, kickId, username, color, now) {
  db.prepare(`INSERT INTO users (channel_id, kick_user_id, username, color, first_seen, last_seen) VALUES (?, ?, ?, ?, ?, 0)
    ON CONFLICT(channel_id, kick_user_id) DO NOTHING`).run(channelId, kickId, username, color, now);
  return db.prepare('SELECT * FROM users WHERE channel_id = ? AND kick_user_id = ?').get(channelId, kickId);
}

async function onChat(channel, p, sourceRoom = null) {
  const s = p.sender || {};
  const botRowRaw = db.prepare('SELECT kick_user_id, username, access_token FROM bot_account WHERE id = 1').get();
  // Only a genuine PATOGHbot account counts as "the bot". When the
  // stored account is the streamer's own account (or any other account),
  // the streamer's messages must NOT be dropped as "the bot's own" —
  // that swallowed the streamer's own !commands entirely — and the
  // streamer must never be badged as the bot.
  const botRow = knownBots.validBotRowForChannel(botRowRaw, channel.id);
  if (botRowRaw && !botRow) {
    const key = `bot_identity:${channel.id}`;
    const now = Date.now();
    if (now - (botIdentityWarnedAt.get(key) || 0) >= 10 * 60e3) {
      botIdentityWarnedAt.set(key, now);
      const problem = knownBots.botIdentityProblem(botRowRaw, channel.id);
      log('error', 'bot', problem === 'is_streamer'
        ? 'حساب ربات همان حساب استریمر است — پیام‌های استریمر دیگر به‌عنوان پیام ربات نادیده گرفته نمی‌شوند، اما جواب دستورها تا اتصال دوباره‌ی حساب PATOGHbot فرستاده نمی‌شود'
        : `حساب ربات «${botRowRaw.username || '؟'}» است، نه PATOGHbot — پیام‌های استریمر دیگر به‌عنوان پیام ربات نادیده گرفته نمی‌شوند، اما جواب دستورها تا اتصال دوباره‌ی حساب PATOGHbot فرستاده نمی‌شود`, channel.id);
    }
  }
  const rawBadges = Array.isArray(s.identity?.badges) ? s.identity.badges.filter(Boolean) : [];
  const isPatoghBot = botRow?.access_token && Number(s.user_id) === Number(botRow.kick_user_id);
  if (isPatoghBot && rawBadges.some((b) => String(b.type || '').toLowerCase() === 'moderator')) {
    const cur = getSettings(channel.id);
    const at = Date.parse(p.created_at) || Date.now();
    const channelConfirmed = sourceRoom === null || (sourceRoom === cur.bot_confirmed_room && sourceRoom === channel.chatroom_id);
    if (channelConfirmed && at >= Date.now()-120000 && at <= Date.now()+30000 && at >= (cur.bot_verified_at || 0)
      && (cur.bot_mod_status !== 'verified' || cur.bot_mod_id !== Number(s.user_id) || cur.bot_mod_method !== 'badge')) {
      updateSettings(channel.id, { bot_mod_status: 'verified', bot_verified_at: at, bot_mod_id: Number(s.user_id), bot_setup_pending:false, bot_mod_method:'badge' });
      realtime.publish(channel.id, 'mod_state', { status: 'verified', source: 'webhook_chat', at });
    }
  }
  if (botRow && s.user_id === botRow.kick_user_id) return;

  const isExternalBot = knownBots.isKnownBot(s.username, s.user_id, botRow, rawBadges);
  if (!isExternalBot && (Number(s.user_id) === Number(channel.id) || rawBadges.some((b) => String(b.type || '').toLowerCase() === 'broadcaster'))) {
    recordKnownStreamer(s.user_id, s.username, s.username);
  }

  const now = Date.now();
  const settings = getSettings(channel.id);
  const fullContent = String(p.content || '');
  // Pairing code (§1 v2): a one-time code typed in chat by the broadcaster or a
  // moderator proves delivery of chat, not the bot role. Wrong/expired codes and codes
  // from ordinary chatters are silently ignored — never a chat reply.
  const paired = modPairCode.tryVerifyWithCode(channel.id, fullContent, s);
  const content = fullContent.slice(0, 500);
  const filtersActive = isFeatureEnabled(settings, 'filters');
  const reasons = isExternalBot || !filtersActive ? [] : moderationReasons(fullContent, settings.banned_words, settings.moderation_filters);
  const createdAt = parseKickTime(p.created_at) || now;
  require('./flows/health').chat(channel.id,parseKickTime(p.created_at),now);
  if (!isExternalBot && filtersActive && settings.moderation_filters.duplicates) {
    const previous = db.prepare('SELECT content FROM chat_messages WHERE channel_id = ? AND sender_id = ? AND created_at >= ? AND created_at <= ? ORDER BY created_at DESC LIMIT 1')
      .get(channel.id, s.user_id, createdAt - 15000, createdAt);
    if (previous && normalize(previous.content).trim().split(' ').filter(Boolean).join(' ') === normalize(content).trim().split(' ').filter(Boolean).join(' ')) reasons.push('پیام تکراری');
  }
  const assistant=require('./assistant/store');
  if(assistant.spoiler(assistant.read(channel.id).prefs,content))reasons.push('اسپویل');
  const flagged = reasons.length ? 1 : 0;
  const flagReason = reasons.length ? [...new Set(reasons)].join('، ') : null;
  const isEntry = !isExternalBot && content.length <= 34 && settings.features?.raffles_polls !== false &&
    db.prepare("SELECT keyword FROM raffles WHERE channel_id=? AND status='open' ORDER BY id DESC LIMIT 1").get(channel.id)?.keyword.toLowerCase() === content.trim().toLowerCase();
  const isCommand = !isExternalBot && (content.startsWith(settings.prefix) || isEntry) ? 1 : 0;
  const knownStreamer = !isExternalBot && isKnownStreamer(s.user_id, s.username);
  const badges = knownBots.normalizeBadges(rawBadges, {
    channelId: channel.id,
    senderId: s.user_id,
    username: s.username,
    streamerUsernames: settings.streamer_usernames || [],
    knownStreamer,
    botRow,
  });
  const color = s.identity?.username_color || null;
  const rp = (p.replies_to && typeof p.replies_to === 'object')
    ? p.replies_to
    : (p.reply_to || p.message?.reply_to || null);
  let reply = null;
  if (rp) {
    reply = {
      id: String(rp.message_id || rp.id || ''),
      username: String(rp.username || rp.sender?.username || rp.original_sender?.username || ''),
      content: String(rp.content || rp.original_message?.content || '').slice(0, 500),
    };
  } else if (p.original_message) {
    reply = {
      id: String(p.original_message.message_id || p.original_message.id || ''),
      username: String(p.original_sender?.username || ''),
      content: String(p.original_message.content || '').slice(0, 500),
    };
  }
  if (reply?.id && (!reply.username || !reply.content)) {
    const quoted = db.prepare('SELECT username, content FROM chat_messages WHERE id = ? AND channel_id = ?').get(reply.id, channel.id);
    if (quoted) {
      reply.username = reply.username || quoted.username;
      reply.content = reply.content || quoted.content;
    }
  }

  const inserted = db.prepare(`INSERT OR IGNORE INTO chat_messages (id, channel_id, sender_id, username, color, badges, content, reply_to_id, reply_to_username, reply_to_content, flagged, flag_reason, is_command, created_at, widget_chat_public)
    VALUES (@id, @channel_id, @sender_id, @username, @color, @badges, @content, @reply_to_id, @reply_to_username, @reply_to_content, @flagged, @flag_reason, @is_command, @created_at, @widget_chat_public)`).run({
    id: p.message_id,
    channel_id: channel.id,
    sender_id: s.user_id,
    username: s.username,
    color,
    badges: JSON.stringify(badges),
    content,
    reply_to_id: reply?.id || null,
    reply_to_username: reply?.username || null,
    reply_to_content: reply?.content || null,
    flagged,
    flag_reason: flagReason,
    is_command: isCommand,
    created_at: createdAt,
    widget_chat_public: paired.matched || paired.reason==='not_privileged' || flagged ? -1 : 0,
  });
  if (!inserted.changes) return;

  if (isExternalBot) {
    db.prepare('DELETE FROM users WHERE channel_id = ? AND kick_user_id = ?').run(channel.id, s.user_id);
    realtime.publish(channel.id, 'chat', bot.toChatView({
      channel_id: channel.id, id: p.message_id, sender_id: s.user_id, username: s.username, color, badges: JSON.stringify(badges),
      content, reply_to_id: reply?.id || null, reply_to_username: reply?.username || null, reply_to_content: reply?.content || null,
      flagged, flag_reason: flagReason, pinned: 0, deleted: 0, is_command: isCommand, created_at: createdAt,
    }, { knownStreamer: false, topChatterId: null }));
    return;
  }

  const session = db.prepare('SELECT id, started_at FROM stream_sessions WHERE channel_id = ? AND ended_at IS NULL ORDER BY id DESC LIMIT 1').get(channel.id);
  if (session) {
    db.prepare(`INSERT INTO session_chatter_stats (session_id, kick_user_id, username, message_count, updated_at)
      VALUES (?, ?, ?, 1, ?)
      ON CONFLICT(session_id, kick_user_id) DO UPDATE SET username = excluded.username, message_count = session_chatter_stats.message_count + 1, updated_at = excluded.updated_at`)
      .run(session.id, s.user_id, s.username, now);
  }
  const topChatterId = session ? bot.topChatterOf(channel.id) : null;

  const view = bot.toChatView({
    channel_id: channel.id, id: p.message_id, sender_id: s.user_id, username: s.username, color, badges: JSON.stringify(badges),
    content, reply_to_id: reply?.id || null, reply_to_username: reply?.username || null, reply_to_content: reply?.content || null,
    flagged, flag_reason: flagReason, pinned: 0, deleted: 0, is_command: isCommand, created_at: createdAt,
  }, { knownStreamer, topChatterId });

  if (isFeatureEnabled(settings, 'loyalty')) {
    const u = upsertUser(channel.id, s.user_id, s.username, color, now);
    const next = { points: u.points, streak_days: u.streak_days, streak_day: u.streak_day, watch_tickets: u.watch_tickets, watch_minutes: u.watch_minutes || 0, returned_at: u.returned_at };
    if (u.last_seen > 0 && now - u.last_seen > WEEK) next.returned_at = now;
    let presenceAward = 0;
    if (session) {
      const coins = [5, 10].includes(Number(settings.presence_coins)) ? Number(settings.presence_coins) : 5;
      const gapMs = ([5, 10].includes(Number(settings.presence_interval_min)) ? Number(settings.presence_interval_min) : 5) * 60e3;
      const lastPresence = db.prepare("SELECT MAX(created_at) AS at FROM point_transactions WHERE channel_id = ? AND kick_user_id = ? AND type = 'presence'").get(channel.id, s.user_id)?.at || 0;
      if (!lastPresence || now - lastPresence >= gapMs) { presenceAward = coins; next.points += coins; }
    }
    let dailyAward = 0;
    const today = dayKey(now);
    if (session && u.streak_day !== today) {
      let missedLiveSession = false;
      if (u.streak_day && u.streak_day < today) {
        const lastDayStart = Date.parse(`${u.streak_day}T00:00:00+03:30`);
        const gapStart = lastDayStart + DAY;
        const todayStart = dayStart(now);
        if (Number.isFinite(lastDayStart) && gapStart < todayStart) {
          missedLiveSession = !!db.prepare('SELECT 1 FROM stream_sessions WHERE channel_id = ? AND COALESCE(ended_at, ?) > ? AND started_at < ? LIMIT 1')
            .get(channel.id, now, gapStart, todayStart);
        }
      }
      next.streak_days = missedLiveSession ? 1 : (u.streak_day ? u.streak_days + 1 : 1);
      next.streak_day = today;
      const bonus = settings.daily_bonus;
      if (Number.isInteger(bonus) && bonus > 0 && bonus <= 10000) { dailyAward = bonus; next.points += bonus; }
    }
    let watchProgress = Number(u.watch_progress_ms) || 0;
    if (session) {
      const participant = db.prepare('INSERT OR IGNORE INTO session_participants (session_id, kick_user_id) VALUES (?, ?)').run(session.id, s.user_id);
      if (participant.changes) watchProgress = 0;
      else {
        const activeGap = Math.max(0, Math.min(now - u.last_seen, 2 * 60e3));
        // Preserve sub-minute visits and cap idle gaps at the active-chat window.
        next.watch_minutes += Math.floor((watchProgress % 60000 + activeGap) / 60000);
        watchProgress += activeGap;
        const earned = Math.floor(watchProgress / (10 * 60e3));
        next.watch_tickets += earned;
        watchProgress %= 10 * 60e3;
      }

    } else watchProgress = 0;
    const saveUserActivity = db.transaction(() => {
      const earned = next.points - u.points;
      db.prepare(`UPDATE users SET username = ?, color = ?, points = ?, experience = experience + ?, streak_days = ?, streak_day = ?, watch_tickets = ?, watch_minutes = ?, watch_progress_ms = ?, returned_at = ?, last_seen = ?
        WHERE channel_id = ? AND kick_user_id = ?`).run(
        s.username, color, next.points, earned, next.streak_days, next.streak_day, next.watch_tickets, next.watch_minutes, watchProgress, next.returned_at, now, channel.id, s.user_id,
      );
      const journal = db.prepare('INSERT INTO point_transactions (channel_id, kick_user_id, delta, type, note, created_at) VALUES (?, ?, ?, ?, ?, ?)');
      if (presenceAward > 0) journal.run(channel.id, s.user_id, presenceAward, 'presence', 'سکه حضور در استریم', now);
      if (dailyAward > 0) journal.run(channel.id, s.user_id, dailyAward, 'daily', 'جایزه اولین پیام روزانه', now);
      const otherEarned = earned - presenceAward - dailyAward;
      if (otherEarned > 0) journal.run(channel.id, s.user_id, otherEarned, 'earn', 'فعالیت چت', now);
    });
    saveUserActivity();
  }

  if (!flagged && !isPatoghBot && !paired.matched && paired.reason!=='not_privileged') require('./flows/triggers').capture(channel.id,p.message_id,{
    uid:Number(s.user_id),name:s.username,message:content,
    badges:rawBadges.map(b=>String(b.type).toLowerCase()),
    // Display badges may include the directory's normalized streamer mark;
    // keep raw platform badges above for all operator/flow permission gates.
    displayBadges:view.badges.map(b=>b.type),guestStreamer:view.guest_streamer===true,topChatterId
  },createdAt);
  realtime.publish(channel.id, 'chat', view);
  realtime.publish(channel.id, 'counters', {});

  // Watch-time presence (server/presence.js — owned by the watch-time
  // agent): every chat message counts as activity. Guarded so a missing
  // or broken module never breaks chat handling. Runs for all real
  // chatters (the bot's own messages and known external bots already
  // returned above).
  try { require('./presence').recordChatActivity({ channelId: channel.id, userId: s.user_id, username: s.username }); } catch {}

  if (isCommand) {
    await bot.runCommand(channel.id, { id: s.user_id, username: s.username, badges }, isEntry ? settings.prefix + 'enter' : content)
      .catch((e) => log('warn', 'bot', e.message, channel.id));
  }
}

async function onMetadata(channel, p) {
  const m = p.metadata || {};
  stream.setState(channel.id, {
    title: m.title ?? undefined,
    category_id: m.category?.id ?? undefined,
    category_name: m.category?.name ?? undefined,
    category_thumb: m.category?.thumbnail ?? undefined,
  });
}

async function onStatus(channel, p) {
  const live = !!p.is_live;
  const wasLive = !!db.prepare('SELECT is_live FROM live_state WHERE channel_id = ?').get(channel.id)?.is_live;
  const resumed=stream.setState(channel.id, {
    is_live: live,
    title: p.title || null,
    started_at: live ? parseKickTime(p.started_at) || Date.now() : null,
    viewers: live ? undefined : 0,
  });
  const settings = getSettings(channel.id);
  if(resumed)return;
  const greeting = settings.greeting;
  if (live && !wasLive && greeting && isFeatureEnabled(settings, 'greeting')) {
    await bot.say(channel.id, greeting).catch((e) => log('warn', 'bot', e.message, channel.id));
  }
  if (live && !wasLive && settings.telegram_preferences?.notifyStreamStart) {
    await telegram.notifyChannel(channel.id).catch((e) => log('warn', 'telegram', e.message, channel.id));
  }
  if (!live && wasLive && settings.telegram_preferences?.notifyStreamOffline !== false) {
    // Stream ended: send the night report to the streamer's linked Telegram chat, if any.
    await telegram.sendNightReport(channel.id).catch((e) => log('warn', 'telegram', e.message, channel.id));
  }
}

module.exports = { handle, verifyWithPem, onChat, onStatus, onStreamStatus: onStatus, parseKickTime, dispatch, onRewardRedemption };
