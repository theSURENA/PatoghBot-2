const crypto = require('crypto');
const config = require('./config');
const db = require('./db');
const stream = require('./stream');
const bot = require('./bot');
const donofa = require('./donofa');
const categories = require('./categories');
const realtime = require('./realtime');
const adminStore = require('./admin-store');
const { log } = require('./log');
const { DAY, dayStart, getChannel, getSettings, updateSettings, isFeatureEnabled } = require('./channels');

const { httpError } = require('./errors');

const API = () => `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN || config.telegram.token}`;
const LINK_TTL_MS = 10 * 60e3;
let offset = 0;
let cachedUsername = null;
let cachedToken = null;
let lastPollOkAt = 0;
let lastPollError = null;

function activeToken() {
  return String(process.env.TELEGRAM_BOT_TOKEN || config.telegram.token || '').trim();
}

function miniAppUrl() {
  const explicit = String(process.env.TELEGRAM_MINI_APP_URL || config.telegram.miniAppUrl || '').trim().replace(/^['"]|['"]$/g, '');
  // A Google-hosted (ai.studio) or shelved-build URL in the env is treated
  // as unset: a streamer hit a Google region error from such a link, so
  // the Mini App URL always derives from this site's own host instead.
  const badHost = (u) => /(^|\.)(freemilk\.app|l\.meta\.ai|ai\.studio)$/i.test(u);
  const usable = (candidate) => {
    if (!candidate) return '';
    try {
      const parsed = new URL(candidate);
      if (!['http:', 'https:'].includes(parsed.protocol)) return '';
      if (badHost(parsed.hostname)) return '';
      return parsed.toString();
    } catch {
      return '';
    }
  };
  const target=usable(explicit) || usable(config.publicUrl ? `${config.publicUrl}/cockpit-tg.html` : '');
  if(!target)return '';
  const url=new URL(target);
  if (url.hash.includes('miniapp') || ['/','/app','/app/'].includes(url.pathname)) {
    url.hash='';url.pathname='/miniapp';
  }
  return url.toString();
}

async function configureMenuButton() {
  const token = activeToken();
  const url = miniAppUrl();
  if (!token || !url || !/^https:\/\//i.test(url)) return false;
  try {
    const res = await fetch(`${API()}/setChatMenuButton`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        menu_button: {
          type: 'web_app',
          text: 'اتاق کنترل',
          web_app: { url },
        },
      }),
      signal: AbortSignal.timeout(10000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) {
      log('warn', 'telegram', `setChatMenuButton ناموفق: ${data.description || res.status}`);
      return false;
    }
    return true;
  } catch (e) {
    log('warn', 'telegram', `setChatMenuButton خطا: ${e.message}`);
    return false;
  }
}

async function send(chatId, text, extra = {}) {
  const payload = { chat_id: chatId, text, ...extra };
  await fetch(`${API()}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000),
  }).catch((e) => log('warn', 'telegram', e.message));
}

async function sendTest(channelId) {
  return sendFlow(channelId,`پیام آزمایشی PatoghBot برای کانال «${getChannel(channelId)?.slug || channelId}» با موفقیت ارسال شد! دستور /help را بفرستید.`);
}
async function sendFlow(channelId,text) {
  if (!adminStore.isFlagEnabled('telegram_bot')) throw httpError(409,'ربات تلگرام غیرفعال است.');
  if (!activeToken()) throw httpError(503, 'توکن ربات تلگرام روی سرور تنظیم نشده است.');
  const chatId = chatOf(channelId);
  if (!chatId) throw httpError(409, 'ابتدا ربات تلگرام را با کد اتصال به چت خصوصی یا گروه اضافه و لینک کنید.');
  const res = await fetch(`${API()}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
    }),
    signal: AbortSignal.timeout(10000),
  }).catch(() => {
    throw httpError(502, 'ارتباط با سرور تلگرام برقرار نشد؛ کمی بعد دوباره تلاش کنید.');
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw httpError(400, 'ربات تلگرام دسترسی ارسال پیام در این چت یا گروه را ندارد (ممکن است ربات حذف یا مسدود شده باشد).');
  }
  return { ok: true, sent_at: Date.now() };
}

async function botUsername() {
  const token = activeToken();
  const envUser = String(process.env.TELEGRAM_BOT_USERNAME || '').trim().replace(/^@/, '');
  if (token && cachedUsername && cachedToken === token) return cachedUsername;
  if (!token) return envUser || null;
  try {
    const res = await fetch(`${API()}/getMe`, { signal: AbortSignal.timeout(10000) });
    const data = await res.json().catch(() => ({}));
    if (data?.ok && data.result?.username) {
      cachedUsername = data.result.username;
      cachedToken = token;
      return cachedUsername;
    }
  } catch {}
  return envUser || null;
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

async function notifyChannel(id, donation) {
  const prefs = getSettings(id).telegram_preferences || {};
  if (donation ? !prefs.notifyDonations || donation.amount < (prefs.minDonationAlert ?? 20000)
    : !prefs.notifyStreamStart) return;
  const chatId = chatOf(id);
  if (!chatId || !adminStore.isFlagEnabled('telegram_bot')) return;
  const slug = getChannel(id).slug;
  await send(chatId, donation
    ? `دونیت برای ${slug} از ${donation.donor}، ${donation.currency ? donation.original_amount+' '+donation.currency+' · حدود ' : ''}${donation.amount} تومان\n${donation.message || ''}`
    : `پخش زندهٔ ${slug} شروع شد.`);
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
    `کانال: ${channel.access_token ? 'متصل' : 'نیازمند ورود دوباره'}`,
    `دونوفا: ${donofa.hasKey(channel.id) ? 'کلید ثبت شده' : 'وصل نشده'}`,
    `ربات چت: ${settings.muted ? 'ساکت' : 'فعال'}`,
    `استریم: ${live.is_live ? 'روشن' : 'خاموش'}`,
  ].join('\n');
}

const HELP = 'دستورها: /status /live /title /category /say /addsong /queue /skip /musicpause /musicresume /delete /pause /resume /stats /week /help';

// One-time code for one streamer (or linked moderator).
// Deep link t.me/<bot>?start=<code> or group /start@<bot> <code> binds the chat or moderator Telegram ID to that channel.
function createLinkCode(channelId, opts = {}) {
  const role = opts.role === 'moderator' ? 'moderator' : 'owner';
  const kickUserId = role === 'moderator' && opts.kickUserId ? Number(opts.kickUserId) : null;
  if (role === 'moderator') {
    db.prepare("DELETE FROM telegram_link_codes WHERE (channel_id = ? AND role = 'moderator' AND kick_user_id = ?) OR expires_at < ?")
      .run(channelId, kickUserId, Date.now());
  } else {
    db.prepare("DELETE FROM telegram_link_codes WHERE (channel_id = ? AND role = 'owner') OR expires_at < ?")
      .run(channelId, Date.now());
  }
  const code = crypto.randomBytes(16).toString('base64url');
  db.prepare('INSERT INTO telegram_link_codes (code, channel_id, role, kick_user_id, expires_at) VALUES (?, ?, ?, ?, ?)')
    .run(code, channelId, role, kickUserId, Date.now() + LINK_TTL_MS);
  return code;
}

// A code works once. A chat that is linked again moves to the new channel, and no chat is linked to two channels.
function consumeLinkCode(code, chatId, fromUserId = null) {
  const row = db.prepare('SELECT channel_id, expires_at, role, kick_user_id FROM telegram_link_codes WHERE code = ?').get(code);
  db.prepare('DELETE FROM telegram_link_codes WHERE code = ?').run(code);
  if (!row || row.expires_at < Date.now()) return null;

  const actorId = fromUserId && Number(fromUserId) > 0
    ? String(fromUserId)
    : (Number(chatId) > 0 ? String(chatId) : null);

  if (row.role === 'moderator' && row.kick_user_id) {
    if (!actorId) return null;
    const upd = db.prepare('UPDATE moderators SET telegram_user_id = ?, telegram_linked_at = ? WHERE channel_id = ? AND kick_user_id = ?')
      .run(actorId, Date.now(), row.channel_id, row.kick_user_id);
    if (!upd.changes) return null;
    return { channelId: row.channel_id, role: 'moderator' };
  }

  db.transaction(() => {
    db.prepare('DELETE FROM telegram_links WHERE chat_id = ?').run(String(chatId));
    db.prepare(`INSERT INTO telegram_links (channel_id, chat_id, owner_tg_user_id, linked_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(channel_id) DO UPDATE SET chat_id = excluded.chat_id, owner_tg_user_id = excluded.owner_tg_user_id, linked_at = excluded.linked_at`)
      .run(row.channel_id, String(chatId), actorId, Date.now());
  })();
  return { channelId: row.channel_id, role: 'owner' };
}

// The only way a Telegram chat reaches a channel: its row in telegram_links, which a valid code created.
function linkedChannel(chatId) {
  const row = db.prepare('SELECT channel_id FROM telegram_links WHERE chat_id = ?').get(String(chatId));
  return row ? getChannel(row.channel_id) : null;
}

function linkInfo(channelId) {
  return db.prepare('SELECT chat_id, owner_tg_user_id, linked_at FROM telegram_links WHERE channel_id = ?').get(channelId) || null;
}

function chatOf(channelId) {
  return db.prepare('SELECT chat_id FROM telegram_links WHERE channel_id = ?').get(channelId)?.chat_id || null;
}

function unlink(channelId) {
  db.prepare('DELETE FROM telegram_links WHERE channel_id = ?').run(channelId);
}

async function handle(chatId, text, meta = {}) {
  if (!adminStore.isFlagEnabled('telegram_bot')) {
    return send(chatId, 'ربات تلگرام در حال حاضر توسط مالک سایت موقتاً غیرفعال است.');
  }
  const [raw, ...rest] = text.trim().split(/\s+/);
  const name = raw.split('@')[0].toLowerCase();
  const arg = rest.join(' ');
  const isPrivate = meta.chatType ? meta.chatType === 'private' : Number(chatId) > 0;
  const appUrl = miniAppUrl();
  const cockpitMarkup = () => (isPrivate && appUrl
    ? { reply_markup: { inline_keyboard: [[{ text: 'اتاق کنترل', web_app: { url: appUrl } }]] } }
    : {});

  if (name === '/start') {
    if (!arg.trim()) {
      return send(
        chatId,
        'درود. برای اتصال چت یا گروه، از صفحه اتصال‌های PatoghBot دکمه «اتصال به تلگرام» را بزنید یا کد یک‌بارمصرف اتصال را بفرستید.',
        cockpitMarkup(),
      );
    }
    const consumed = consumeLinkCode(arg.trim(), chatId, meta.fromUserId ?? null);
    if (!consumed) return send(chatId, 'کد اتصال نامعتبر یا منقضی است. یک کد تازه از صفحه اتصال‌های PatoghBot بگیرید.');
    const ch = getChannel(consumed.channelId);
    const chName = ch?.username || ch?.slug || `#${consumed.channelId}`;
    if (consumed.role === 'moderator') {
      return send(chatId, `حساب تلگرام شما به‌عنوان مادریتور به کانال «${chName}» متصل شد.`, cockpitMarkup());
    }
    return send(chatId, `اتصال انجام شد! تلگرام شما به کانال «${chName}» لینک شد و از این چت فقط روی همین کانال دستور اجرا می‌شود.`, cockpitMarkup());
  }
  if (name === '/help') return send(chatId, HELP);

  const actor=String(meta.fromUserId || (isPrivate ? chatId : ''));
  let channel = linkedChannel(chatId);
  let mod=null;
  if(!channel && isPrivate) {
    const links=db.prepare('SELECT channel_id,kick_user_id FROM moderators WHERE telegram_user_id=?').all(actor);
    if(links.length>1)return send(chatId,'برای تعیین کانال، اتاق کنترل را باز کنید.',cockpitMarkup());
    if(links.length===1){mod=links[0];channel=getChannel(mod.channel_id);}
  }
  if(channel && !isPrivate){
    const owner=db.prepare('SELECT owner_tg_user_id FROM telegram_links WHERE channel_id=?').get(channel.id);
    if(!actor || actor!==String(owner?.owner_tg_user_id)){
      mod=db.prepare('SELECT kick_user_id FROM moderators WHERE channel_id=? AND telegram_user_id=?').get(channel.id,actor);
      if(!mod && (owner?.owner_tg_user_id || !['/status','/help'].includes(name)))
        return send(chatId,'برای این کانال مجوز ندارید.');
    }
  }
  if(channel && mod){
    const scope={'/title':'stream','/category':'stream','/say':'chat','/delete':'chat','/addsong':'music','/skip':'music',
      '/musicpause':'music','/musicresume':'music','/pause':'settings','/resume':'settings'}[name];
    const access=require('./moderator-access').read(channel.id,mod.kick_user_id);
    if(!access || (scope && !access[scope]))return send(chatId,'صاحب کانال این دسترسی را نداده است.');
  }
  if (!channel) {
    log('warn', 'telegram', 'دستور از چت بدون اتصال رد شد');
    return send(chatId, 'این چت به هیچ کانالی وصل نیست. از صفحه اتصال‌های PatoghBot کد اتصال بگیرید.');
  }
  const id = channel.id;
  if (getSettings(id).telegram_preferences?.allowBotQuickCommands === false) {
    return send(chatId, 'دستورهای سریع در پنل کانال غیرفعال شده‌اند.');
  }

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
          g.source === 'unconfigured' && !g.custom
            ? 'هدف دونیت: کلید دونوفا ثبت نشده'
            : `هدف دونیت: ${g.current} از ${g.target}${g.source === 'public' ? ' (از صفحه عمومی دونوفا)' : ''}${g.stale ? ' (قدیمی)' : ''}`,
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
        await bot.remove(id, arg.trim(),mod?{as:'moderator',moderatorId:mod.kick_user_id}:{});
        return send(chatId, 'پیام حذف شد');
      }
      case '/addsong': {
        if (!isFeatureEnabled(getSettings(id), 'song_queue')) return send(chatId, 'صف آهنگ در حال حاضر غیرفعال است.');
        if (!arg) return send(chatId, 'نام آهنگ را بعد از دستور بنویسید: /addsong نام');
        const songs = require('./songs');
        const r = await songs.requestSong(id, arg.slice(0, 200), 'تلگرام', { source: 'telegram', bypassLimits: true });
        if (!r.ok) return send(chatId, r.message);
        realtime.publish(id, 'songs', songs.view(id));
        return send(chatId, r.now_playing
          ? `در حال پخش: ${r.song.title}`
          : `به صف آهنگ اضافه شد (جایگاه ${r.position}): ${r.song.title}`);
      }
      case '/skip':
      case '/musicpause':
      case '/musicresume': {
        const music=require('./songs');
        if (!isFeatureEnabled(getSettings(id),'song_queue') || !music.currentOf(id))return send(chatId,'آهنگ فعالی وجود ندارد.');
        const result=music.control(id,{'/skip':'skip','/musicpause':'pause','/musicresume':'resume'}[name]);
        realtime.publish(id,'songs',result.view);
        return send(chatId,result.view.current ? (result.view.paused?'مکث · ':'قطعهٔ فعلی · ')+result.view.current.title : 'صف تمام شد.');
      }
      case '/queue': {
        if (!isFeatureEnabled(getSettings(id), 'song_queue')) return send(chatId, 'صف آهنگ در حال حاضر غیرفعال است.');
        const songs = require('./songs');
        const v = songs.view(id);
        const queue = [v.current, ...v.queue].filter(Boolean).slice(0, 10);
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

async function deleteWebhook() {
  try {
    await fetch(`${API()}/deleteWebhook?drop_pending_updates=false`, {
      method: 'POST',
      signal: AbortSignal.timeout(10000),
    });
  } catch (e) {
    log('warn', 'telegram', `deleteWebhook: ${e.message}`);
  }
}

// Long polling. Accepts private chats and groups bound via one-time /start <code> deep link.
async function loop() {
  await deleteWebhook();
  for (;;) {
    try {
      const res = await fetch(`${API()}/getUpdates?timeout=25&offset=${offset}`, { signal: AbortSignal.timeout(35e3) });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409 || data?.error_code === 409) {
        log('warn', 'telegram', 'getUpdates 409 Conflict — clearing stale webhook');
        await deleteWebhook();
        await new Promise((r) => setTimeout(r, 2000));
        continue;
      }
      if (res.ok && data?.ok) {
        lastPollOkAt = Date.now();
        lastPollError = null;
      }
      for (const u of data.result || []) {
        offset = u.update_id + 1;
        const m = u.message;
        const type = m?.chat?.type;
        if (!m?.text || !m.text.trim().startsWith('/')) continue;
        if (!['private', 'group', 'supergroup'].includes(type)) continue;
        await handle(m.chat.id, m.text, { fromUserId: m.from?.id ?? null, chatType: type });
      }
    } catch (e) {
      lastPollError = String(e.message || 'خطا').slice(0, 160);
      log('warn', 'telegram', e.message);
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}

async function sendBroadcast(chatIds, text) {
  const token = activeToken();
  if (!token) throw httpError(503, 'توکن ربات تلگرام روی سرور تنظیم نشده است.');
  const unique = [...new Set((chatIds || []).map((c) => String(c || '').trim()).filter(Boolean))];
  let sent = 0;
  let failed = 0;
  for (const chatId of unique) {
    try {
      const res = await fetch(`${API()}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text }),
        signal: AbortSignal.timeout(10000),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) sent += 1;
      else failed += 1;
    } catch {
      failed += 1;
    }
  }
  return { targeted: unique.length, sent, failed };
}

function botStatus() {
  const token = activeToken();
  const linkedCount = db.prepare('SELECT COUNT(*) AS n FROM telegram_links').get().n;
  return {
    configured: Boolean(token),
    username: cachedUsername || (String(process.env.TELEGRAM_BOT_USERNAME || '').trim().replace(/^@/, '') || null),
    linked_channels: linkedCount,
    last_poll_ok_at: lastPollOkAt || null,
    last_poll_error: lastPollError,
  };
}

function start() {
  if (!activeToken()) {
    log('warn', 'telegram', 'TELEGRAM_BOT_TOKEN تنظیم نشده است؛ ربات تلگرام غیرفعال است');
    return;
  }
  configureMenuButton().catch(() => {});
  loop();
}

module.exports = { sendFlow, notifyChannel, start, handle, createLinkCode, linkedChannel, linkInfo, chatOf, unlink, sendTest, sendBroadcast, botStatus, botUsername, nightReport, sendNightReport, configureMenuButton, miniAppUrl };
