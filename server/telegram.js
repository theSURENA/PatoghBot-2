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
const usernameLink = require('./telegram-username-link');

const API = () => `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN || config.telegram.token}`;
const LINK_TTL_MS = 10 * 60e3;
let offset = 0;
let pollerStarted = false;
let conflictCount = 0;
// Persisted dedupe: offset/processed update_ids survive restarts, and a
// second process polling the same token cannot re-answer /start because
// each update_id is claimed in the DB before it is handled.
db.exec(`CREATE TABLE IF NOT EXISTS telegram_state(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS telegram_processed_updates(update_id INTEGER PRIMARY KEY, processed_at INTEGER NOT NULL);`);
function persistedOffset() {
  const row = db.prepare("SELECT value FROM telegram_state WHERE key='offset'").get();
  return row ? Number(row.value) || 0 : 0;
}
function claimUpdate(updateId) {
  if (!Number.isSafeInteger(updateId)) return false;
  const claimed = db.prepare('INSERT OR IGNORE INTO telegram_processed_updates(update_id, processed_at) VALUES(?,?)')
    .run(updateId, Date.now()).changes > 0;
  offset = Math.max(offset, updateId + 1);
  db.prepare("INSERT INTO telegram_state(key,value) VALUES('offset',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value")
    .run(String(offset));
  // Keep the dedupe table bounded; offset alone covers older ids.
  db.prepare('DELETE FROM telegram_processed_updates WHERE update_id < ?').run(offset - 10000);
  return claimed;
}
async function processUpdate(u) {
  if (!claimUpdate(u?.update_id)) return false;
  if (u.callback_query) { await handleCallback(u.callback_query); return true; }
  if (u.inline_query) { await handleInline(u.inline_query); return true; }
  const m = u.message;
  const type = m?.chat?.type;
  if (!m?.text || !m.text.trim().startsWith('/')) return true;
  if (!['private', 'group', 'supergroup'].includes(type)) return true;
  await handle(m.chat.id, m.text, { fromUserId: m.from?.id ?? null, fromUsername: m.from?.username, fromIsBot: m.from?.is_bot, chatType: type });
  return true;
}
async function webhookInfo() {
  try {
    const res = await fetch(`${API()}/getWebhookInfo`, { signal: AbortSignal.timeout(10000) });
    const data = await res.json().catch(() => ({}));
    return data?.result || null;
  } catch { return null; }
}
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

async function api(method, payload = {}) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(`${API()}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 429 && attempt < 2) {
        const wait = Math.min(30, Number(data?.parameters?.retry_after) || 1);
        await new Promise((r) => setTimeout(r, wait * 1000));
        continue;
      }
      if (!res.ok || !data.ok) log('warn', 'telegram', `${method}: ${data.description || res.status}`);
      return data;
    } catch (e) {
      if (attempt === 2) { log('warn', 'telegram', `${method}: ${e.message}`); return {}; }
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
    }
  }
  return {};
}

db.exec('CREATE TABLE IF NOT EXISTS telegram_banner_sent(chat_id TEXT PRIMARY KEY, sent_at INTEGER NOT NULL)');
async function sendBannerOnce(chatId) {
  if (db.prepare('SELECT 1 FROM telegram_banner_sent WHERE chat_id=?').get(String(chatId))) return false;
  try {
    const form = new FormData();
    form.append('chat_id', String(chatId));
    form.append('photo', new Blob([require('./telegram-banner').banner], { type: 'image/png' }), 'telegram-banner.png');
    const res = await fetch(`${API()}/sendPhoto`, { method: 'POST', body: form, signal: AbortSignal.timeout(15000) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) return false;
  } catch { return false; }
  db.prepare('INSERT OR IGNORE INTO telegram_banner_sent(chat_id, sent_at) VALUES(?,?)').run(String(chatId), Date.now());
  return true;
}
async function setProfilePhoto() {
  // Bot API setMyProfilePhoto (newer Bot API); older servers reject it and
  // the photo then stays a one-time @BotFather /setuserpic step.
  try {
    const form = new FormData();
    form.append('photo', JSON.stringify({ type: 'static', photo: 'attach://profile' }));
    form.append('profile', new Blob([require('./telegram-banner').profile], { type: 'image/png' }), 'telegram-profile.png');
    const res = await fetch(`${API()}/setMyProfilePhoto`, { method: 'POST', body: form, signal: AbortSignal.timeout(15000) });
    const data = await res.json().catch(() => ({}));
    if (!data.ok) log('warn', 'telegram', 'setMyProfilePhoto پشتیبانی نشد؛ عکس پروفایل از BotFather تنظیم شود');
    return !!data.ok;
  } catch { return false; }
}

async function send(chatId, text, extra = {}) {
  const data = await api('sendMessage', { chat_id: chatId, text, link_preview_options: { is_disabled: true }, ...extra });
  return data.result || null;
}

// Bot API 9.4+ coloured buttons; Bot API 10.5 settings/commands configured from code.
const COMMANDS = [
  ['menu', 'منوی سریع اتاق کنترل'], ['status', 'وضعیت کانال و اتصال‌ها'],
  ['live', 'وضعیت استریم و هدف دونیت'], ['stats', 'آمار امروز'],
  ['week', 'گزارش ۷ روز اخیر'], ['title', 'تغییر عنوان استریم'],
  ['category', 'تغییر کتگوری استریم'], ['say', 'ارسال پیام در چت استریم'],
  ['addsong', 'افزودن آهنگ به صف'], ['queue', 'صف آهنگ'],
  ['skip', 'آهنگ بعدی'], ['musicpause', 'مکث آهنگ'], ['musicresume', 'ادامه آهنگ'],
  ['poll', 'نظرسنجی: سوال | گزینه۱ | گزینه۲'], ['goal', 'پیشرفت هدف دونیت'],
  ['pause', 'سکوت ربات چت'], ['resume', 'فعال‌کردن ربات چت'], ['help', 'راهنما'],
].map(([command, description]) => ({ command, description }));

function menuKeyboard(isPrivate = true) {
  const url = miniAppUrl();
  const rows = [
    [{ text: 'وضعیت استریم', callback_data: 'tg:live', style: 'primary' }, { text: 'آمار امروز', callback_data: 'tg:stats' }],
    [{ text: 'صف آهنگ', callback_data: 'tg:queue' }, { text: 'هدف دونیت', callback_data: 'tg:goal' }],
    [{ text: 'سکوت ربات', callback_data: 'tg:pause', style: 'danger' }, { text: 'فعال‌کردن ربات', callback_data: 'tg:resume', style: 'success' }],
  ];
  if (isPrivate && url && /^https:\/\//i.test(url)) rows.unshift([{ text: 'اتاق کنترل', web_app: { url }, style: 'primary' }]);
  return { inline_keyboard: rows };
}

function parsePoll(arg) {
  const parts = String(arg || '').split('|').map((x) => x.trim()).filter(Boolean);
  if (parts.length < 3 || parts.length > 11) return null;
  return { question: parts[0].slice(0, 300), options: parts.slice(1).map((text) => ({ text: text.slice(0, 100) })) };
}

async function configureBot() {
  if (!activeToken()) return false;
  const results = await Promise.allSettled([
    api('setMyCommands', { commands: COMMANDS }),
    api('setMyCommands', { commands: COMMANDS, scope: { type: 'all_private_chats' } }),
    api('setMyDescription', { description: 'اتاق کنترل استریم در تلگرام: وضعیت لایو، آمار، صف آهنگ، نظرسنجی و کنترل سریع کانال.', language_code: 'fa' }),
    api('setMyShortDescription', { short_description: 'اتاق کنترل استریم', language_code: 'fa' }),
    // Bot API 10.5: settings that used to need @BotFather.
    api('setMySettings', {
      can_join_groups: true,
      supports_inline_queries: true,
      inline_query_placeholder: 'وضعیت استریم من',
      callback_query_mode: 'auto',
    }),
    configureMenuButton(),
    api('setMyName', { name: 'پاتوق‌بات', language_code: 'fa' }),
    setProfilePhoto(),
  ]);
  return results.some((r) => r.status === 'fulfilled');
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
  const assistant=require('./assistant/store');
  const s = db.prepare('SELECT * FROM stream_sessions WHERE channel_id = ? AND ended_at IS NOT NULL ORDER BY id DESC LIMIT 1').get(id);
  if (!s) return null;
  const merged=db.prepare('SELECT * FROM assistant_links WHERE session=? AND channel=?').get(s.id,id);
  const from = merged?.root||s.started_at;
  const to = s.ended_at;
  const mins = Math.max(1, Math.round((to - from - (merged?.gap||0)) / 60000));
  const q = (sql, ...args) => db.prepare(sql).get(id, ...args);
  const chats = q('SELECT COUNT(*) AS n FROM chat_messages WHERE channel_id = ? AND created_at >= ? AND created_at <= ?', from, to).n;
  const follows = q("SELECT COUNT(*) AS n FROM events WHERE channel_id = ? AND type = 'follow' AND created_at >= ? AND created_at <= ?", from, to).n;
  const subs = q("SELECT COUNT(*) AS n FROM events WHERE channel_id = ? AND type IN ('sub', 'gift') AND created_at >= ? AND created_at <= ?", from, to).n;
  const dons = q('SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS s FROM donations WHERE channel_id = ? AND created_at >= ? AND created_at <= ?', from, to);
  const people = db.prepare('SELECT COUNT(DISTINCT kick_user_id) AS n FROM session_participants WHERE session_id IN (SELECT id FROM stream_sessions WHERE channel_id=? AND started_at BETWEEN ? AND ?)').get(id,from,to).n;
  return [
    'گزارش پایان استریم',
    `مدت: ${mins} دقیقه | اوج بیننده: ${s.peak_viewers}`,
    `بیننده‌های حاضر در چت: ${people}`,
    `پیام‌های چت: ${chats}`,
    `فالو: ${follows} | ساب: ${subs}`,
    `دونیت: ${dons.n} مورد، جمعاً ${dons.s} تومان`,
    ...(merged?['وقفهٔ پخش · '+Math.round(merged.gap/1000)+' ثانیه']:[]),
    ...(assistant.read(id).prefs.coach?require('./assistant/insights').insights(id).coach:[]),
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

// !باگ reports reach the linked Telegram chat unless turned off.
async function notifyBugReport(id, sender, note) {
  const prefs = getSettings(id).telegram_preferences || {};
  if (prefs.notifyBugReports === false) return;
  const chatId = chatOf(id);
  if (!chatId || !adminStore.isFlagEnabled('telegram_bot')) return;
  await send(chatId, `گزارش باگ تازه در کانال ${getChannel(id).slug} از ${sender}:\n${String(note || '').slice(0, 300) || 'بدون توضیح'}`);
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

const HELP = 'دستورها: /menu /status /live /stats /week /goal /poll /title /category /say /addsong /queue /skip /musicpause /musicresume /delete /pause /resume /help\nنظرسنجی: /poll سوال | گزینه۱ | گزینه۲';

// One-time code for one streamer (or linked moderator).
// Deep link t.me/<bot>?start=<code> or group /start@<bot> <code> binds the chat or moderator Telegram ID to that channel.
function createLinkCode(channelId, opts = {}) {
  const role = opts.role === 'moderator' ? 'moderator' : 'owner';
  const kickUserId = role === 'moderator' && opts.kickUserId ? Number(opts.kickUserId) : null;
  if (role === 'moderator') {
    db.prepare("DELETE FROM telegram_link_codes WHERE (channel_id = ? AND role = 'moderator' AND kick_user_id = ?) OR expires_at < ?")
      .run(channelId, kickUserId, Date.now());
  } else {
    usernameLink.cancel(channelId);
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
    usernameLink.cancel(row.channel_id);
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
  usernameLink.cancel(channelId);
  db.prepare("DELETE FROM telegram_link_codes WHERE channel_id=? AND role='owner'").run(channelId);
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
    if (isPrivate) await sendBannerOnce(chatId);
    if (!arg.trim()) {
      const proof = usernameLink.proofForStart(chatId, meta);
      if (proof) {
        return send(chatId, 'اگر خودتان در پنل پاتوق درخواست اتصال با نام کاربری داده‌اید، این کد یک‌بارمصرف را فقط در همان پنل وارد کنید. کد را برای هیچ شخصی نفرستید. با ارسال کد در پنل، اتصال تأیید می‌شود.\n' + proof, cockpitMarkup());
      }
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
  if (name === '/help' || name === '/menu') return send(chatId, HELP, { reply_markup: menuKeyboard(isPrivate) });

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
      case '/goal': {
        const g = donofa.goalFor(id);
        const pct = g.target > 0 ? Math.min(100, Math.round((g.current / g.target) * 100)) : 0;
        const bar = '█'.repeat(Math.round(pct / 10)) + '░'.repeat(10 - Math.round(pct / 10));
        return send(chatId, `هدف دونیت\n${bar} ${pct}٪\n${Number(g.current).toLocaleString('fa-IR')} از ${Number(g.target).toLocaleString('fa-IR')} تومان`);
      }
      case '/poll': {
        const poll = parsePoll(arg);
        if (!poll) return send(chatId, 'نظرسنجی: /poll سوال | گزینه۱ | گزینه۲');
        const data = await api('sendPoll', { chat_id: chatId, ...poll, is_anonymous: false, allows_multiple_answers: false });
        return data.ok ? null : send(chatId, 'ساخت نظرسنجی ناموفق بود.');
      }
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
          ? `انتخاب اول صف: ${r.song.title}`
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

async function handleCallback(query) {
  const chatId = query.message?.chat?.id;
  const type = query.message?.chat?.type || 'private';
  await api('answerCallbackQuery', { callback_query_id: query.id });
  if (!chatId) return;
  const action = String(query.data || '').replace(/^tg:/, '');
  const map = { live: '/live', stats: '/stats', queue: '/queue', goal: '/goal', pause: '/pause', resume: '/resume' };
  if (map[action]) await handle(chatId, map[action], { fromUserId: query.from?.id ?? null, chatType: type });
}

// Inline mode (Bot API 10.5 settings): share own live status into any chat.
async function handleInline(query) {
  const actor = String(query.from?.id || '');
  const link = db.prepare('SELECT channel_id FROM telegram_links WHERE owner_tg_user_id = ?').get(actor);
  const results = [];
  if (link) {
    const channel = getChannel(link.channel_id);
    const s = stream.snapshot(link.channel_id);
    const text = `${s.is_live ? '🔴 زنده' : '⚪ آفلاین'} · ${channel?.username || ''}\n${s.title || ''}\nبیننده: ${s.viewers}`;
    results.push({ type: 'article', id: 'live', title: 'وضعیت استریم من', description: s.is_live ? 'الان زنده‌ام' : 'الان آفلاینم',
      input_message_content: { message_text: text }, reply_markup: menuKeyboard(false) });
  } else {
    results.push({ type: 'article', id: 'invite', title: 'اتاق کنترل استریم', description: 'کنترل استریم از تلگرام',
      input_message_content: { message_text: 'اتاق کنترل استریم با PatoghBot' } });
  }
  await api('answerInlineQuery', { inline_query_id: query.id, results, cache_time: 10, is_personal: true });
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
  offset = Math.max(offset, persistedOffset());
  const info = await webhookInfo();
  if (info?.url) {
    log('warn', 'telegram', 'webhook فعال بود و با polling تداخل داشت؛ حذف شد');
    await deleteWebhook();
  }
  for (;;) {
    try {
      const allowed = encodeURIComponent(JSON.stringify(['message', 'callback_query', 'inline_query']));
      const res = await fetch(`${API()}/getUpdates?timeout=25&offset=${offset}&allowed_updates=${allowed}`, { signal: AbortSignal.timeout(35e3) });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409 || data?.error_code === 409) {
        // 409 = webhook still set OR another poller with the same token.
        // Clear a webhook once, then back off instead of fighting the
        // other poller (which is what produced duplicate /start replies).
        conflictCount += 1;
        const current = await webhookInfo();
        if (current?.url) await deleteWebhook();
        lastPollError = '409: نمونهٔ دیگری با همین توکن در حال polling است یا webhook فعال است';
        log('warn', 'telegram', `getUpdates 409 Conflict (#${conflictCount}) — backoff`);
        await new Promise((r) => setTimeout(r, Math.min(60000, 2000 * 2 ** Math.min(conflictCount, 5))));
        continue;
      }
      if (res.ok && data?.ok) {
        lastPollOkAt = Date.now();
        lastPollError = null;
        conflictCount = 0;
      }
      for (const u of data.result || []) await processUpdate(u);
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
      await new Promise((r) => setTimeout(r, 40));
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
    poller_started: pollerStarted,
    conflict_count: conflictCount,
    offset,
  };
}

function start() {
  if (pollerStarted) return; // single poller per process, always
  if (!activeToken()) {
    log('warn', 'telegram', 'TELEGRAM_BOT_TOKEN تنظیم نشده است؛ ربات تلگرام غیرفعال است');
    return;
  }
  pollerStarted = true;
  configureBot().catch(() => {});
  loop();
}

module.exports = { sendBannerOnce, setProfilePhoto, processUpdate, claimUpdate, persistedOffset, webhookInfo, COMMANDS, menuKeyboard, parsePoll, configureBot, handleCallback, handleInline, sendFlow, notifyChannel, notifyBugReport, start, handle, createLinkCode, linkedChannel, linkInfo, chatOf, unlink, sendTest, sendBroadcast, botStatus, botUsername, nightReport, sendNightReport, configureMenuButton, miniAppUrl };
