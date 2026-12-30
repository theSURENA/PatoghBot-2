// Private story builder. All figures originate in the active channel's DB.
// No raw chat text, donor names, messages, IDs from providers or contact
// details leave this endpoint. A story file can only go to a linked private
// owner account, never to a group, moderator, or admin view-as session.
const db = require('../db');
const { collapseDonations } = require('../donofa');
const { session, report } = require('./insights');
const { httpError } = require('../errors');
const config = require('../config');
const adminStore = require('../admin-store');
const express = require('express');
const { rateLimit } = require('../ratelimit');

const capped = rateLimit({ windowMs: 60000, max: 4, key: req => req.channel.id });
const loading = new Set();
const mediaLimit = 12 * 1024 * 1024;
const types = { 'image/png': 'png', 'video/mp4': 'mp4', 'video/webm': 'webm' };
const token = () => String(process.env.TELEGRAM_BOT_TOKEN || config.telegram.token || '').trim();

function requireStoryOwner(req) {
  // An admin view-as session is intentionally NOT a real owner.
  if (req.role !== 'owner') throw httpError(403, 'ارسال استوری و اطلاعات خصوصی آن فقط برای صاحب واقعی کانال است.');
}
function delivery(channelId) {
  if (!adminStore.isFlagEnabled('telegram_bot')) return { available: false, reason: 'ربات تلگرام غیرفعال است.' };
  if (!token()) return { available: false, reason: 'ربات تلگرام در سرور تنظیم نشده است.' };
  const row = db.prepare('SELECT chat_id, owner_tg_user_id FROM telegram_links WHERE channel_id=?').get(channelId);
  // Only a verified private chat belonging to the linked owner is permitted.
  if (!row || !/^[1-9]\d{0,15}$/.test(String(row.chat_id)) ||
      String(row.chat_id) !== String(row.owner_tg_user_id)) {
    return { available: false, reason: 'ابتدا ربات را به گفت‌وگوی خصوصی حساب تلگرام خود متصل کن؛ اتصال گروه برای ارسال استوری مجاز نیست.' };
  }
  return { available: true, chatId: String(row.chat_id) };
}
function deliveryStatus(channelId) {
  const d = delivery(channelId);
  return { available: d.available, reason: d.reason || '' };
}
function ownDonations(channelId, from, to) {
  // Limit the single-donation picker, not the latest-stream total.
  return collapseDonations(db.prepare(
    'SELECT id, donor, amount, message, created_at, currency, source, time_known FROM donations WHERE channel_id=? AND time_known=1 AND created_at>=? AND created_at<? ORDER BY created_at DESC,id DESC'
  ).all(channelId, from, to));
}
function validAmount(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}
function storyCatalog(channelId, now = Date.now()) {
  const s = session(channelId);
  const latest = s && s.started_at <= now ? (() => {
    const from = s.from, to = Math.min(now, s.ended_at || now);
    const stats = report(channelId, from, to);
    const events = db.prepare(`SELECT
      count(CASE WHEN type='sub' THEN 1 END) AS subs,
      count(CASE WHEN type='renew' THEN 1 END) AS renewals,
      coalesce(sum(CASE WHEN type IN ('gift','gifted_subs') THEN max(0,amount) ELSE 0 END),0) AS gifts,
      count(CASE WHEN type='raid' THEN 1 END) AS raids
      FROM events WHERE channel_id=? AND created_at BETWEEN ? AND ?`).get(channelId, from, to);
    // Unknown timestamps cannot prove that a donation belongs to this stream.
    const donations = ownDonations(channelId, from, to + 1);
    return {
      from, to, live: !s.ended_at,
      duration: stats.duration,
      messages: stats.messages, people: stats.people, peak: stats.peak || 0,
      follows: stats.follows, wins: stats.wins, clips: stats.clips,
      ...events,
      donations: donations.length,
      amount: donations.reduce((n, d) => n + validAmount(d.amount), 0),
      approximate: donations.some(d => Boolean(d.currency)),
    };
  })() : null;
  // A bounded picker of recent recorded donations. Unknown time is still
  // useful for a single story (but its date is not shown).
  const recent = collapseDonations(db.prepare(`
    SELECT id,donor,amount,message,created_at,currency,time_known,source
    FROM donations WHERE channel_id=? ORDER BY id DESC LIMIT 150
  `).all(channelId)).filter(d => validAmount(d.amount)).slice(0, 50)
    .map(d => ({ id: d.id, amount: validAmount(d.amount), at: d.time_known === 1 ? d.created_at : null, approximate: Boolean(d.currency) }));
  const eventRows = db.prepare(`SELECT id,type,amount,created_at at FROM events WHERE channel_id=?
    AND type IN ('follow','sub','renew','gift','gifted_subs','raid','kicks') ORDER BY id DESC LIMIT 50`).all(channelId)
    .map(r => ({ ref: 'e:'+r.id, type:r.type, amount:validAmount(r.amount), at:r.at }));
  const moments = db.prepare('SELECT id,created_at at FROM clip_moments WHERE channel_id=? ORDER BY id DESC LIMIT 20').all(channelId)
    .map(r=>({ref:'m:'+r.id,type:'clip',amount:1,at:r.at}));
  const events = [...eventRows,...moments].sort((a,b)=>b.at-a.at).slice(0,50);
  return { latest, donations: recent, events, telegram: deliveryStatus(channelId) };
}
function validFile(mime, file) {
  if (!types[mime] || !Buffer.isBuffer(file) || file.length < 16 || file.length > mediaLimit) return false;
  if (mime === 'image/png') {
    return file.length >= 33 && file.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) &&
      file.toString('ascii', 12, 16) === 'IHDR' && file.readUInt32BE(16) === 1080 && file.readUInt32BE(20) === 1920;
  }
  if (mime === 'video/mp4') return file.toString('ascii', 4, 8) === 'ftyp';
  return file.subarray(0, 4).equals(Buffer.from([0x1a,0x45,0xdf,0xa3]));
}
async function sendStory(req, mime, file, fetchImpl = globalThis.fetch) {
  requireStoryOwner(req);
  if (!validFile(mime, file)) throw httpError(400, 'فایل استوری معتبر نیست یا از سقف ۱۲ مگابایت بیشتر است.');
  // Re-resolve after receiving the upload: a disconnected/relinked owner is
  // not silently served via an earlier chat ID.
  const d = delivery(req.channel.id);
  if (!d.available) throw httpError(409, d.reason);
  if (req.storyDelivery && req.storyDelivery !== d.chatId) throw httpError(409, 'حساب تلگرام هنگام ارسال تغییر کرده است؛ دوباره بررسی کن.');
  if (req.tgUser && String(req.tgUser.id) !== d.chatId) throw httpError(403, 'حساب متصل تغییر کرده است.');
  const form = new FormData();
  form.append('chat_id', d.chatId);
  form.append('document', new Blob([file], { type: mime }), 'Patogh-Story.' + types[mime]);
  form.append('caption', 'استوری پاتوق من');
  let response;
  try {
    response = await fetchImpl('https://api.telegram.org/bot' + token() + '/sendDocument', {
      method: 'POST', body: form, signal: AbortSignal.timeout(25000),
    });
  } catch {
    throw httpError(502, 'ارتباط با تلگرام قطع شد؛ تحویل تأیید نشد. قبل از ارسال دوباره، چت خود را بررسی کن.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.ok !== true || !Number.isSafeInteger(data.result?.message_id) ||
      data.result.message_id < 1 || String(data.result?.chat?.id) !== d.chatId ||
      data.result?.chat?.type !== 'private') {
    throw httpError(502, 'تلگرام دریافت فایل در گفت‌وگوی خصوصی را تأیید نکرد؛ امکان ارسال را بررسی کن.');
  }
  return { ok: true, sent_at: Date.now() };
}
function routes(api, wrap) {
  // Mounted BEFORE assistant's JSON-only middleware. Authenticate and cap
  // concurrent owner uploads before buffering their bytes.
  api.post('/assistant/story/telegram', (req, res, next) => {
    requireStoryOwner(req);
    res.set('Cache-Control', 'private, no-store');
    if (!Object.keys(types).some(t => req.is(t))) throw httpError(415, 'فرمت فایل PNG، MP4 یا WebM باید باشد.');
    const d = delivery(req.channel.id);
    if (!d.available) throw httpError(409, d.reason);
    req.storyDelivery = d.chatId;
    next();
  }, capped, (req, res, next) => {
    const id = req.channel.id;
    if (loading.has(id) || loading.size >= 4) throw httpError(429, 'ارسال دیگری در حال انجام است؛ کمی صبر کن.');
    loading.add(id);
    let released = false;
    const release = () => { if (!released) { released = true; loading.delete(id); } };
    req.releaseStory = release;
    res.once('finish', () => { if (!req.sendingStory) release(); });
    res.once('close', () => { if (!req.sendingStory) release(); });
    next();
  }, express.raw({ type: ['image/png', 'video/mp4', 'video/webm'], limit: mediaLimit, inflate: false }),
  wrap(async (req, res) => {
    const mime = Object.keys(types).find(t => req.is(t));
    req.sendingStory = true;
    try { res.json(await sendStory(req, mime, req.body)); }
    finally { req.releaseStory?.(); }
  }));
  api.get('/assistant/story', (req, res) => {
    requireStoryOwner(req);
    res.set('Cache-Control','private, no-store');
    res.json(storyCatalog(req.channel.id));
  });
}
module.exports = { routes, storyCatalog, sendStory, validFile, deliveryStatus };
