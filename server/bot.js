const crypto = require('crypto');
const db = require('./db');
const kick = require('./kick');
const realtime = require('./realtime');
const { httpError } = require('./errors');
const { dayKey, getChannel, getSettings } = require('./channels');
const { planOf } = require('./plans');
const rewards = require('./rewards');
const points = require('./points');

// The bot account sends and deletes chat as a moderator the streamer added in their own chat.
const cooldowns = new Map();
const BUILTIN_COMMANDS = new Map([
  ['امتیاز', 'points'], ['points', 'points'],
  ['دستورات', 'commands'], ['commands', 'commands'],
  ['top', 'top'], ['برتر', 'top'], ['streak', 'streak'], ['استریک', 'streak'],
  ['tickets', 'tickets'], ['بلیت', 'tickets'],
  ['watchtime', 'watchtime'], ['تماشا', 'watchtime'],
  ['title', 'title'], ['عنوان', 'title'],
  ['category', 'category'], ['game', 'category'], ['کتگوری', 'category'],
  ['viewers', 'viewers'], ['بیننده', 'viewers'], ['بینندگان', 'viewers'],
  ['uptime', 'uptime'],
  ['8ball', '8ball'], ['magicball', '8ball'],
  ['joke', 'joke'], ['جوک', 'joke'],
  ['معما', 'riddle'],
  ['shop', 'shop'], ['فروشگاه', 'shop'],
  ['buy', 'buy'], ['خرید', 'buy'],
  ['level', 'level'], ['سطح', 'level'], ['xp', 'xp'], ['تجربه', 'xp'],
  ['topxp', 'topxp'], ['toplevel', 'topxp'], ['topstreak', 'topstreak'], ['topwatchtime', 'topwatchtime'],
  ['give', 'give'], ['انتقال', 'give'],
]);

function quota(channel) {
  const used = db.prepare('SELECT bot_messages FROM usage WHERE channel_id = ? AND day = ?').get(channel.id, dayKey())?.bot_messages || 0;
  return { used, limit: planOf(channel.plan).botMessagesPerDay };
}

function toChatView(r) {
  let badges = [];
  try { badges = JSON.parse(r.badges || '[]'); } catch { badges = []; }
  // Streamer badge, automatic + manual: the channel owner always gets it, and the streamer can
  // name extra usernames (co-streamers) in the dashboard settings. Kick's own broadcaster badge,
  // when present in the webhook payload, is kept as-is.
  const hasStreamer = badges.some((b) => String(typeof b === 'string' ? b : b?.type || '').toLowerCase() === 'broadcaster');
  if (!hasStreamer && Number(r.sender_id) > 0) {
    const isOwner = Number(r.sender_id) === Number(r.channel_id);
    const manual = (getSettings(r.channel_id).streamer_usernames || [])
      .some((u) => String(u).toLowerCase() === String(r.username || '').toLowerCase());
    if (isOwner || manual) badges = [{ type: 'broadcaster', text: 'استریمر' }, ...badges];
  }
  return {
    id: r.id,
    sender_id: r.sender_id,
    username: r.username,
    color: r.color,
    badges,
    content: r.content,
    reply_to_id: r.reply_to_id || null,
    reply_to_username: r.reply_to_username || null,
    reply_to_content: r.reply_to_content || null,
    flagged: !!r.flagged,
    flag_reason: r.flag_reason || null,
    pinned: !!r.pinned,
    deleted: !!r.deleted,
    is_command: !!r.is_command,
    created_at: r.created_at,
  };
}

// as 'bot': the PatoghKickBot account, for automatic replies, timers and greetings.
// as 'channel': the streamer's own token, for messages the streamer sends from the cockpit or Telegram.
// as 'moderator': the logged-in moderator's own token, so their cockpit messages go out under their name.
// Each channel uses only its own token, so a message always goes out under the name of the person who sent it.
async function say(channelId, content, { as = 'bot', moderatorId = null, replyTo = null } = {}) {
  const channel = getChannel(channelId);
  if (!channel) throw httpError(404, 'کانال پیدا نشد');
  const text = String(content || '').trim().slice(0, 500);
  if (!text) throw httpError(400, 'متن خالی است');
  if (getSettings(channelId).muted) throw httpError(409, 'ربات در حالت سکوت است');
  const q = quota(channel);
  if (q.used >= q.limit) throw httpError(429, `سقف ${q.limit} پیام روزانه ربات برای پلن شما پر شده است`);

  const own = as === 'channel';
  const mod = as === 'moderator';
  if (own && !channel.access_token) throw httpError(409, 'ورود دوباره لازم است');
  if (mod && !moderatorId) throw httpError(400, 'مادریتور مشخص نیست');

  // A real Kick reply: the API takes reply_to_message_id, and the original is stored locally
  // so the cockpit can show "in reply to …" even for messages that arrived before.
  const replyRow = replyTo
    ? db.prepare('SELECT id, username, content FROM chat_messages WHERE id = ? AND channel_id = ?').get(String(replyTo), channelId)
    : null;
  const body = { type: 'user', broadcaster_user_id: channelId, content: text };
  if (replyRow) body.reply_to_message_id = replyRow.id;

  let res;
  if (mod) {
    const token = await kick.moderatorToken(channelId, moderatorId);
    res = await kick.requestWithToken(token, '/public/v1/chat', { method: 'POST', body });
  } else {
    res = await kick.api('/public/v1/chat', { kind: own ? 'channel' : 'bot', channelId, method: 'POST', body });
  }

  const sender = own
    ? { id: channelId, username: channel.username }
    : mod
      ? db.prepare('SELECT kick_user_id AS id, username FROM moderators WHERE channel_id = ? AND kick_user_id = ?').get(channelId, moderatorId) || { id: moderatorId, username: 'مادریتور' }
      : db.prepare('SELECT kick_user_id AS id, username FROM bot_account WHERE id = 1').get() || { id: 0, username: 'PatoghBot' };
  const row = {
    id: res?.data?.message_id || `local-${Date.now()}`,
    channel_id: channelId,
    sender_id: sender.id,
    username: sender.username,
    color: own ? null : '#53FC18',
    badges: JSON.stringify(own ? [{ type: 'broadcaster', text: 'استریمر' }] : mod ? [{ type: 'moderator', text: 'مادریشن' }] : [{ type: 'bot', text: 'ربات' }]),
    content: text,
    reply_to_id: replyRow?.id || null,
    reply_to_username: replyRow?.username || null,
    reply_to_content: replyRow?.content || null,
    flagged: 0,
    pinned: 0,
    deleted: 0,
    is_command: 0,
    created_at: Date.now(),
  };
  db.prepare(`INSERT OR IGNORE INTO chat_messages (id, channel_id, sender_id, username, color, badges, content, reply_to_id, reply_to_username, reply_to_content, flagged, pinned, deleted, is_command, created_at)
    VALUES (@id, @channel_id, @sender_id, @username, @color, @badges, @content, @reply_to_id, @reply_to_username, @reply_to_content, @flagged, @pinned, @deleted, @is_command, @created_at)`).run(row);
  db.prepare(`INSERT INTO usage (channel_id, day, bot_messages) VALUES (?, ?, 1)
    ON CONFLICT(channel_id, day) DO UPDATE SET bot_messages = bot_messages + 1`).run(channelId, dayKey());
  realtime.publish(channelId, 'chat', toChatView(row));
  return row.id;
}

const DELETE_SCOPE_ERROR = 'حساب ربات اجازه‌ی حذف پیام ندارد؛ scope «moderation:chat_message:manage» را در اپ Kick فعال کنید و حساب ربات را دوباره متصل کنید.';

async function remove(channelId, messageId) {
  try {
    await kick.api(`/public/v1/chat/${encodeURIComponent(messageId)}`, { kind: 'bot', channelId, method: 'DELETE' });
  } catch (e) {
    if (e.upstreamStatus === 401) throw httpError(409, 'توکن حساب ربات این اقدام را نپذیرفت؛ حساب ربات را دوباره متصل کنید.');
    if (e.upstreamStatus === 403) throw httpError(403, DELETE_SCOPE_ERROR);
    throw e;
  }
  db.prepare('UPDATE chat_messages SET deleted = 1, pinned = 0 WHERE id = ? AND channel_id = ?').run(messageId, channelId);
  realtime.publish(channelId, 'chat_update', { id: messageId, deleted: true });
}

// Built-in !امتیاز plus channel-scoped custom commands with role and cooldown checks.
const userCooldowns = new Map();
const giveCooldowns = new Map();
const aliasesOf = (row) => {
  try { const value = JSON.parse(row.aliases || '[]'); return Array.isArray(value) ? value : []; } catch { return []; }
};

function canUseCommand(channelId, sender, role) {
  if (role === 'all') return true;
  const badges = (sender.badges || []).map((badge) => String(typeof badge === 'string' ? badge : badge?.type || '').toLowerCase());
  const broadcaster = Number(sender.id) === Number(channelId) || badges.includes('broadcaster');
  const moderator = broadcaster || badges.includes('moderator');
  const vip = moderator || badges.includes('vip');
  const subscriber = vip || badges.some((badge) => ['subscriber', 'founder', 'og'].includes(badge));
  if (role === 'subscriber') return subscriber;
  if (role === 'vip') return vip;
  if (role === 'moderator') return moderator;
  return role === 'broadcaster' && broadcaster;
}

function expandCommand(template, channelId, sender, cmd, count) {
  const channel = getChannel(channelId);
  const state = db.prepare('SELECT title, category_name, viewers FROM live_state WHERE channel_id = ?').get(channelId) || {};
  return String(template)
    .replaceAll('{user}', String(sender.username || ''))
    .replaceAll('{channel}', String(channel?.slug || ''))
    .replaceAll('{title}', String(state.title || '—'))
    .replaceAll('{category}', String(state.category_name || '—'))
    .replaceAll('{viewers}', String(state.viewers || 0))
    .replaceAll('{counter}', String(count))
    .replace(/\{random:(\d+)-(\d+)\}/g, (match, lowText, highText) => {
      const low = Number(lowText);
      const high = Number(highText);
      if (!Number.isSafeInteger(low) || !Number.isSafeInteger(high) || high < low || high - low > 1000000) return match;
      return String(low + crypto.randomInt(high - low + 1));
    })
    .slice(0, 500);
}

function builtinReply(channelId, sender, command, settings, args) {
  const user = db.prepare('SELECT points, experience, streak_days, watch_tickets, watch_progress_ms FROM users WHERE channel_id = ? AND kick_user_id = ?').get(channelId, sender.id);
  const state = db.prepare('SELECT is_live, title, category_name, viewers, started_at FROM live_state WHERE channel_id = ?').get(channelId) || {};
  const live = !!state.is_live;

  if (command === 'level' || command === 'xp') {
    const experience = user?.experience || 0;
    const level = points.levelOf(experience);
    return command === 'level'
      ? `@${sender.username} سطح ${level} | تجربه ${experience}/${level * 100} XP`
      : `@${sender.username} تجربه: ${experience} XP | سطح ${level} | تا سطح بعد ${level * 100 - experience} XP`;
  }
  if (command === 'points') {
    const target = String(args[0] || '').replace(/^@/, '').replace(/[^a-z0-9_]/gi, '').slice(0, 30);
    if (target) {
      const other = db.prepare('SELECT username, points FROM users WHERE channel_id = ? AND username = ? COLLATE NOCASE').get(channelId, target);
      return other ? `@${other.username} امتیاز: ${other.points}` : 'برای این کاربر هنوز امتیازی ثبت نشده است';
    }
    return `@${sender.username} امتیاز: ${user?.points || 0} | استریک: ${user?.streak_days || 0} روز`;
  }
  if (command === 'streak') return `@${sender.username} استریک فعلی: ${user?.streak_days || 0} روز`;
  if (command === 'tickets') return `@${sender.username} بلیت تماشا: ${user?.watch_tickets || 0}`;
  if (command === 'watchtime') {
    const activeMinutes = Math.floor(((user?.watch_tickets || 0) * 10 * 60e3 + (user?.watch_progress_ms || 0)) / 60e3);
    const progressMinutes = Math.floor((user?.watch_progress_ms || 0) / 60e3);
    return `@${sender.username} حضور فعال تخمینی: ${activeMinutes} دقیقه | پیشرفت بلیت بعدی: ${progressMinutes}/10 دقیقه`;
  }
  if (command === 'title') return live ? `عنوان استریم: ${state.title || '—'}` : 'استریم آفلاین است';
  if (command === 'category') return live ? `کتگوری استریم: ${state.category_name || '—'}` : 'استریم آفلاین است';
  if (command === 'viewers') return live ? `بینندگان فعلی: ${state.viewers || 0}` : 'استریم آفلاین است';
  if (command === 'uptime') {
    if (!live) return 'استریم آفلاین است';
    const minutes = Math.max(0, Math.floor((Date.now() - (Number(state.started_at) || Date.now())) / 60000));
    return `مدت استریم: ${Math.floor(minutes / 60)} ساعت و ${minutes % 60} دقیقه`;
  }
  if (command === 'top') {
    const leaders = db.prepare('SELECT username, points FROM users WHERE channel_id = ? AND kick_user_id != COALESCE((SELECT kick_user_id FROM bot_account WHERE id = 1), -1) ORDER BY points DESC, last_seen ASC LIMIT 3').all(channelId);
    return leaders.length
      ? `برترین امتیازها: ${leaders.map((leader, index) => `${index + 1}. @${leader.username} ${leader.points}`).join(' | ')}`
      : 'هنوز امتیازی ثبت نشده است';
  }
  if (['topxp', 'topstreak', 'topwatchtime'].includes(command)) {
    const columns = {
      topxp: { column: 'experience', label: 'تجربه' },
      topstreak: { column: 'streak_days', label: 'استریک' },
      topwatchtime: { column: '(watch_tickets * 10 + CAST(watch_progress_ms / 60000 AS INTEGER))', label: 'دقیقه حضور تخمینی' },
    };
    const { column, label } = columns[command];
    const leaders = db.prepare(`SELECT username, ${column} AS score FROM users WHERE channel_id = ? AND kick_user_id != COALESCE((SELECT kick_user_id FROM bot_account WHERE id = 1), -1) ORDER BY score DESC, last_seen ASC LIMIT 3`).all(channelId);
    return leaders.length
      ? `برترین‌ها (${label}): ${leaders.map((leader, index) => `${index + 1}. @${leader.username} ${leader.score}`).join(' | ')}`
      : 'هنوز داده‌ای ثبت نشده است';
  }
  if (command === '8ball') {
    if (!args.length) return `@${sender.username} اول سؤال بپرسید؛ مثلاً ${settings.prefix}8ball آیا امشب خوش می‌گذرد؟`;
    const answers = ['به‌نظر می‌رسد بله', 'فعلاً نشانه‌ها می‌گویند نه', 'احتمالش هست', 'بعداً دوباره بپرس'];
    return `@${sender.username} ${answers[crypto.randomInt(answers.length)]}`;
  }
  if (command === 'joke') {
    const jokes = [
      'چرا برنامه‌نویس چای سرد خورد؟ چون فراموش کرد آن را await کند.',
      'ربات گفت امروز خیلی کار کردم؛ همه گفتند لاگش را نشان بده.',
      'چرا استریمر تقویم گذاشت کنار مانیتور؟ که بداند چند بار گفته «آخرین بازی».'
    ];
    return jokes[crypto.randomInt(jokes.length)];
  }
  if (command === 'riddle') {
    return String(args[0] || '').toLowerCase() === 'جواب'
      ? 'پاسخ معما: گودال؛ هرچه بیشتر از آن بردارید، بزرگ‌تر می‌شود.'
      : `معما: چه چیزی هرچه بیشتر از آن بردارید بزرگ‌تر می‌شود؟ پاسخ: ${settings.prefix}معما جواب`;
  }
  if (command === 'shop') {
    const items = db.prepare('SELECT id, name, cost_points FROM reward_items WHERE channel_id = ? AND enabled = 1 ORDER BY id LIMIT 12').all(channelId);
    return items.length
      ? `فروشگاه امتیازی: ${items.map((item) => `${item.id}. ${item.name} — ${item.cost_points} امتیاز`).join(' | ')}`.slice(0, 500)
      : 'فروشگاه امتیازی فعلاً خالی است';
  }
  if (command === 'commands') {
    const builtins = ['امتیاز', 'دستورات', 'top', 'topxp', 'topstreak', 'topwatchtime', 'level', 'xp', 'give', 'streak', 'tickets', 'watchtime', 'title', 'category', 'viewers', 'uptime', '8ball', 'joke', 'معما', 'shop', 'buy'];
    const custom = db.prepare('SELECT * FROM commands WHERE channel_id = ? AND enabled = 1').all(channelId)
      .filter((row) => canUseCommand(channelId, sender, row.required_role || 'all'))
      .map((row) => row.name);
    return `دستورات: ${[...builtins, ...custom].map((name) => `${settings.prefix}${name}`).join('، ')}`.slice(0, 500);
  }
  return null;
}

async function runCommand(channelId, sender, content) {
  const settings = getSettings(channelId);
  if (settings.muted) return;
  if (!content.startsWith(settings.prefix)) return;
  const parts = content.slice(settings.prefix.length).trim().split(/\s+/);
  const name = (parts.shift() || '').toLowerCase();
  if (!name) return;

  const builtin = BUILTIN_COMMANDS.get(name);
  if (builtin === 'give') {
    const targetName = String(parts[0] || '').replace(/^@/, '').replace(/[^a-z0-9_]/gi, '').slice(0, 30);
    const amount = Number(parts[1]);
    if (!targetName || !Number.isSafeInteger(amount) || amount < 1 || amount > points.MAX_GIFT) {
      await say(channelId, `روش استفاده: ${settings.prefix}give @کاربر مقدار (حداکثر ${points.MAX_GIFT} امتیاز)`);
      return;
    }
    const cooldownKey = `${channelId}:${sender.id}`;
    const now = Date.now();
    if (now - (giveCooldowns.get(cooldownKey) || 0) < 60e3) {
      await say(channelId, `برای انتقال بعدی ${Math.ceil((60e3 - (now - giveCooldowns.get(cooldownKey))) / 1000)} ثانیه صبر کنید`);
      return;
    }
    let transfer;
    try {
      transfer = points.transfer(channelId, sender.id, targetName, amount);
    } catch (error) {
      if (!error.httpStatus) throw error;
      await say(channelId, error.message);
      return;
    }
    giveCooldowns.set(cooldownKey, now);
    await say(channelId, `@${transfer.sender}، ${transfer.amount} امتیاز به @${transfer.recipient} منتقل شد`);
    return;
  }
  if (builtin === 'buy') {
    const itemId = Number(parts[0]);
    if (!Number.isSafeInteger(itemId) || itemId < 1) {
      await say(channelId, `برای خرید، شماره‌ی جایزه را وارد کنید؛ مثال: ${settings.prefix}buy 1`);
      return;
    }
    let redemption;
    try {
      redemption = rewards.purchase(channelId, sender.id, sender.username, itemId);
    } catch (error) {
      if (!error.httpStatus) throw error;
      await say(channelId, error.message);
      return;
    }
    await say(channelId, `@${sender.username} درخواست «${redemption.name}» ثبت شد؛ هزینه ${redemption.cost_points} امتیاز. برای تحویل، استریمر باید درخواست را بررسی کند.`);
    return;
  }
  if (builtin) {
    await say(channelId, builtinReply(channelId, sender, builtin, settings, parts));
    return;
  }

  const candidates = db.prepare('SELECT * FROM commands WHERE channel_id = ? AND enabled = 1').all(channelId);
  const cmd = candidates.find((row) => row.name === name || aliasesOf(row).includes(name));
  if (!cmd || !canUseCommand(channelId, sender, cmd.required_role || 'all')) return;
  if (cmd.live_only && !db.prepare('SELECT 1 FROM live_state WHERE channel_id = ? AND is_live = 1').get(channelId)) return;

  const now = Date.now();
  const key = `${channelId}:${cmd.id}`;
  const userKey = `${key}:${sender.id}`;
  if (cmd.cooldown_sec > 0 && now - (cooldowns.get(key) || 0) < cmd.cooldown_sec * 1000) return;
  if (cmd.user_cooldown_sec > 0 && now - (userCooldowns.get(userKey) || 0) < cmd.user_cooldown_sec * 1000) return;
  cooldowns.set(key, now);
  userCooldowns.set(userKey, now);
  db.prepare('UPDATE commands SET uses = uses + 1 WHERE id = ? AND channel_id = ?').run(cmd.id, channelId);
  const count = db.prepare('SELECT uses FROM commands WHERE id = ? AND channel_id = ?').get(cmd.id, channelId)?.uses || 0;
  await say(channelId, expandCommand(cmd.response, channelId, sender, cmd, count));
}

module.exports = { say, remove, runCommand, toChatView };
