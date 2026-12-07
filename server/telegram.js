const crypto = require('crypto');
const config = require('./config');
const db = require('./db');
const stream = require('./stream');
const bot = require('./bot');
const donofa = require('./donofa');
const categories = require('./categories');
const realtime = require('./realtime');
const { log } = require('./log');
const { DAY, dayStart, getChannel, getSettings, updateSettings } = require('./channels');

const API = () => `https://api.telegram.org/bot${config.telegram.token}`;
const LINK_TTL_MS = 10 * 60e3;
let offset = 0;
let username = null;

async function send(chatId, text) {
  await fetch(`${API()}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text }),
    signal: AbortSignal.timeout(10000),
  }).catch((e) => log('warn', 'telegram', e.message));
}

async function botUsername() {
  if (username) return username;
  const res = await fetch(`${API()}/getMe`, { signal: AbortSignal.timeout(10000) });
  const data = await res.json().catch(() => ({}));
  username = data.result?.username || null;
  return username;
}

// Night report, sent automatically when a stream ends: the last finished session only.
function nightReport(id) {
  const s = db.prepare('SELECT * FROM stream_sessions WHERE channel_id = ? AND ended_at IS NOT NULL ORDER BY id DESC LIMIT 1').get(id);
  if (!s) return null;
  const from = s.started_at;
  const to = s.ended_at;
  const mins = Math.max(1, Math.round((to - from) / 60000));
  const q = (sql, ...args) => db.prepare(sql).get(id, ...args);
  const chats = q('SELECT COUNT(*) AS n FROM chat_messages WHERE channel_id = ? AND created_at >= ? AND created_at <= ?', from, to).n;
  const follows = q("SELECT COUNT(*) AS n FROM events WHERE channel_id = ? AND type = 'follow' AND created_at >= ? AND created_at <= ?", from, to).n;
  const subs = q("SELECT COUNT(*) AS n FROM events WHERE channel_id = ? AND type IN ('sub', 'gift') AND created_at >= ? AND created_at <= ?", from, to).n;
  const dons = q('SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS s FROM donations WHERE channel_id = ? AND created_at >= ? AND created_at <= ?', from, to);
  const people = db.prepare('SELECT COUNT(DISTINCT kick_user_id) AS n FROM session_participants WHERE session_id = ?').get(s.id).n;
  return [
    'گزارش پایان استریم',
    `مدت: ${mins} دقیقه | اوج بیننده: ${s.peak_viewers}`,
    `بیننده‌های حاضر در چت: ${people}`,
    `پیام‌های چت: ${chats}`,
    `فالو: ${follows} | ساب: ${subs}`,
    `دونیت: ${dons.n} مورد، جمعاً ${dons.s} تومان`,
  ].join('\n');
}

async function sendNightReport(id) {
  const chatId = chatOf(id);
  if (!chatId) return;
  const night = nightReport(id);
  if (night) await send(chatId, night);
}

function report(id, start, title) {
  const q = (sql, ...args) => db.prepare(sql).get(id, ...args);
  const chats = q('SELECT COUNT(*) AS n FROM chat_messages WHERE channel_id = ? AND created_at >= ?', start).n;
  const dons = q('SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS s FROM donations WHERE channel_id = ? AND created_at >= ?', start);
  const follows = q("SELECT COUNT(*) AS n FROM events WHERE channel_id = ? AND type = 'follow' AND created_at >= ?", start).n;
  const subs = q("SELECT COUNT(*) AS n FROM events WHERE channel_id = ? AND type = 'sub' AND created_at >= ?", start).n;
  const newViewers = q('SELECT COUNT(*) AS n FROM users WHERE channel_id = ? AND first_seen >= ?', start).n;
  return [
    title,
    `پیام‌های چت: ${chats}`,
    `بیننده‌های جدید: ${newViewers}`,
    `فالو: ${follows} | ساب: ${subs}`,
    `دونیت: ${dons.n} مورد، جمعاً ${dons.s}`,
  ].join('\n');
}

function weekReport(id) {
  return report(id, Date.now() - 7 * DAY, 'گزارش ۷ روز اخیر');
}

function todayReport(id) {
  return report(id, dayStart(), 'آمار امروز (به وقت تهران)');
}

function statusReport(channel) {
  const live = stream.snapshot(channel.id);
  const settings = getSettings(channel.id);
  return [
    `کانال: ${channel.username}`,
    `Kick: ${channel.access_token ? 'متصل' : 'نیازمند ورود دوباره'}`,
    `دونوفا: ${donofa.hasKey(channel.id) ? 'کلید ثبت شده' : 'وصل نشده'}`,
    `ربات چت: ${settings.muted ? 'ساکت' : 'فعال'}`,
    `استریم: ${live.is_live ? 'روشن' : 'خاموش'}`,
  ].join('\n');
}

const HELP = 'دستورها: /status /live /title /category /say /addsong /queue /delete /pause /resume /stats /week /help';

// One-time code for one streamer. The deep link t.me/<bot>?start=<code> binds the chat that opens it to that channel.
function createLinkCode(channelId) {
  db.prepare('DELETE FROM telegram_link_codes WHERE channel_id = ? OR expires_at < ?').run(channelId, Date.now());
  const code = crypto.randomBytes(16).toString('base64url');
  db.prepare('INSERT INTO telegram_link_codes (code, channel_id, expires_at) VALUES (?, ?, ?)')
    .run(code, channelId, Date.now() + LINK_TTL_MS);
  return code;
}

// A code works once. A chat that is linked again moves to the new channel, and no chat is linked to two channels.
function consumeLinkCode(code, chatId) {
  const row = db.prepare('SELECT channel_id, expires_at FROM telegram_link_codes WHERE code = ?').get(code);
  db.prepare('DELETE FROM telegram_link_codes WHERE code = ?').run(code);
  if (!row || row.expires_at < Date.now()) return null;
  db.transaction(() => {
    db.prepare('DELETE FROM telegram_links WHERE chat_id = ?').run(String(chatId));
    db.prepare(`INSERT INTO telegram_links (channel_id, chat_id, linked_at) VALUES (?, ?, ?)
      ON CONFLICT(channel_id) DO UPDATE SET chat_id = excluded.chat_id, linked_at = excluded.linked_at`)
      .run(row.channel_id, String(chatId), Date.now());
  })();
  return row.channel_id;
}

// The only way a Telegram chat reaches a channel: its row in telegram_links, which a valid code created.
function linkedChannel(chatId) {
  const row = db.prepare('SELECT channel_id FROM telegram_links WHERE chat_id = ?').get(String(chatId));
  return row ? getChannel(row.channel_id) : null;
}

function chatOf(channelId) {
  return db.prepare('SELECT chat_id FROM telegram_links WHERE channel_id = ?').get(channelId)?.chat_id || null;
}

function unlink(channelId) {
  db.prepare('DELETE FROM telegram_links WHERE channel_id = ?').run(channelId);
}

async function handle(chatId, text) {
  const [raw, ...rest] = text.trim().split(/\s+/);
  const name = raw.split('@')[0].toLowerCase();
  const arg = rest.join(' ');

  if (name === '/start') {
    if (!arg.trim()) return send(chatId, 'درود. برای اتصال، از داشبورد PatoghBot کد یک‌بارمصرف بگیرید و لینک آن را باز کنید.');
    const channelId = consumeLinkCode(arg.trim(), chatId);
    if (!channelId) return send(chatId, 'کد اتصال نامعتبر یا منقضی است. یک کد تازه از داشبورد PatoghBot بگیرید.');
    return send(chatId, 'اتصال انجام شد. از این چت فقط روی کانال خودتان دستور اجرا می‌شود.');
  }
  if (name === '/help') return send(chatId, HELP);

  const channel = linkedChannel(chatId);
  if (!channel) {
    log('warn', 'telegram', 'دستور از چت بدون اتصال رد شد');
    return send(chatId, 'این چت به هیچ کانالی وصل نیست. از داشبورد PatoghBot کد اتصال بگیرید.');
  }
  const id = channel.id;

  try {
    switch (name) {
      case '/status':
        return send(chatId, statusReport(channel));
      case '/stats':
        return send(chatId, todayReport(id));
      case '/live': {
        const s = stream.snapshot(id);
        const g = donofa.goalFor(id);
        return send(chatId, [
          s.is_live ? 'استریم روشن است' : 'استریم خاموش است',
          `عنوان: ${s.title || '—'}`,
          `کتگوری: ${s.category_name || '—'}`,
          `بیننده: ${s.viewers}`,
          `هدف دونیت: ${g.current} از ${g.target}`,
        ].join('\n'));
      }
      case '/title': {
        if (!arg) return send(chatId, 'عنوان را بعد از دستور بنویسید: /title متن');
        const t = await stream.setTitle(id, arg);
        return send(chatId, `عنوان تغییر کرد: ${t}`);
      }
      case '/category': {
        if (!arg) return send(chatId, 'نام کتگوری را بعد از دستور بنویسید: /category نام');
        const items = await categories.search(arg).catch(() => []);
        if (!items.length) return send(chatId, 'کتگوری پیدا نشد');
        const c = items[0];
        await stream.setCategory(id, c.id, c.name, c.thumbnail);
        return send(chatId, `کتگوری تغییر کرد: ${c.name}`);
      }
      case '/say': {
        if (!arg) return send(chatId, 'متن را بعد از دستور بنویسید: /say متن');
        await bot.say(id, arg, { as: 'channel' });
        return send(chatId, 'پیام در چت فرستاده شد');
      }
      case '/delete': {
        if (!arg) return send(chatId, 'شناسه پیام را بعد از دستور بنویسید: /delete شناسه');
        await bot.remove(id, arg.trim());
        return send(chatId, 'پیام حذف شد');
      }
      case '/addsong': {
        if (!arg) return send(chatId, 'نام آهنگ را بعد از دستور بنویسید: /addsong نام');
        const title = arg.slice(0, 120);
        db.prepare('INSERT INTO songs (channel_id, title, requested_by, created_at) VALUES (?, ?, ?, ?)')
          .run(id, title, 'تلگرام', Date.now());
        const queue = db.prepare("SELECT id, title, requested_by, status FROM songs WHERE channel_id = ? AND status IN ('queued', 'playing') ORDER BY id").all(id);
        realtime.publish(id, 'songs', queue);
        return send(chatId, `به صف آهنگ اضافه شد: ${title}`);
      }
      case '/queue': {
        const queue = db.prepare("SELECT title, requested_by FROM songs WHERE channel_id = ? AND status IN ('queued', 'playing') ORDER BY id LIMIT 10").all(id);
        if (!queue.length) return send(chatId, 'صف آهنگ خالی است');
        return send(chatId, ['صف آهنگ:', ...queue.map((s, i) => `${i + 1}. ${s.title}${s.requested_by ? ` (${s.requested_by})` : ''}`)].join('\n'));
      }
      case '/pause':
        updateSettings(id, { muted: true });
        return send(chatId, 'ربات در حالت سکوت است');
      case '/resume':
        updateSettings(id, { muted: false });
        return send(chatId, 'ربات دوباره حرف می‌زند');
      case '/week':
        return send(chatId, weekReport(id));
      default:
        return send(chatId, HELP);
    }
  } catch (e) {
    return send(chatId, `خطا: ${e.message}`);
  }
}

// Long polling. Private chats only: a group never controls a stream.
async function loop() {
  for (;;) {
    try {
      const res = await fetch(`${API()}/getUpdates?timeout=25&offset=${offset}`, { signal: AbortSignal.timeout(35e3) });
      const data = await res.json();
      for (const u of data.result || []) {
        offset = u.update_id + 1;
        const m = u.message;
        if (!m?.text || m.chat?.type !== 'private') continue;
        await handle(m.chat.id, m.text);
      }
    } catch (e) {
      log('warn', 'telegram', e.message);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}

function start() {
  if (!config.telegram.token) {
    log('warn', 'telegram', 'TELEGRAM_BOT_TOKEN تنظیم نشده است؛ ربات تلگرام غیرفعال است');
    return;
  }
  loop();
}

module.exports = { start, handle, createLinkCode, linkedChannel, chatOf, unlink, botUsername, nightReport, sendNightReport };
