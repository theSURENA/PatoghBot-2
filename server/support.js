const { hasAccessClaim, publicCopy } = require('./public-copy');
// چت پشتیبانی زنده PatoghBot — مغز Gemini با زنجیره مدل جایگزین.
// کلید فقط از process.env.GEMINI_API_KEY خوانده می‌شود؛ هرگز در فایل، لاگ
// یا تست نوشته نمی‌شود. بدون کلید، جواب مودبانه فارسی برمی‌گردد و سوال
// برای ویرایشگر دانش پنل ادمین ثبت می‌شود.
// سوال‌های بی‌جواب در جدول support_questions ثبت می‌شوند (همان جدولی که
// پنل ادمین در GET /admin/api/support می‌خواند). جدول اینجا هم با
// CREATE TABLE IF NOT EXISTS ساخته می‌شود تا ماژول مستقل بماند؛ db.js
// دست نخورده است.

const express = require('express');
const db = require('./db');
const { rateLimit } = require('./ratelimit');
const { SYSTEM_PROMPT } = require('./support-kb');

// زنجیره مدل‌ها: اول مدلی که روی کلید فعلی حتماً کار می‌کند
// (gemini-flash-lite-latest)، بعد lite دیگر، و در آخر gemini-2.5-flash
// برای کیفیت بیشتر اگر روزی روی کلید فعال شد. روی کلید فعلی
// gemini-2.5-flash خطای 404 می‌دهد؛ اگر اول بود، هر پیام پشتیبانی یک
// رفت‌وبرگشت بی‌نتیجه داشت. جواب پشتیبانی کوتاه و مبتنی بر دانش سایت
// است و مدل lite برایش کافی است.
const GEMINI_MODELS = ['gemini-flash-lite-latest', 'gemini-3.5-flash-lite', 'gemini-2.5-flash'];
const GEMINI_MODEL = GEMINI_MODELS[0];
const geminiUrl = (model) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
const ATTEMPT_TIMEOUT_MS = 15000;
const UNANSWERED_TOKEN = '[[UNANSWERED]]';
const NO_KEY_REPLY = 'پشتیبانی هوشمند فعلاً فعال نیست؛ سوالت را ثبت کردیم و مالک سایت به‌زودی جوابش را در راهنما می‌گذارد. برای سوال فوری، از صفحه راهنما (docs.html) کمک بگیر.';
const FALLBACK_REPLY = 'مشکلی در ارتباط با پشتیبانی هوشمند پیش آمد؛ سوالت ثبت شد و به‌زودی بررسی می‌شود. لطفاً کمی بعد دوباره تلاش کن.';

db.exec(`
CREATE TABLE IF NOT EXISTS support_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id INTEGER,
  asker_name TEXT NOT NULL DEFAULT 'کاربر',
  source TEXT NOT NULL DEFAULT 'support',
  question TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  admin_answer TEXT,
  article_id INTEGER,
  created_at INTEGER NOT NULL,
  answered_at INTEGER
);
CREATE INDEX IF NOT EXISTS support_questions_status ON support_questions(status, id DESC);
`);

function apiKey() {
  return String(process.env.GEMINI_API_KEY || '').trim();
}

// آیا این جواب یعنی «نمی‌دانم»؟ نشان [[UNANSWERED]] یا شروع جمله با نمی‌دانم.
function isUnanswered(text) {
  const t = String(text || '').trim();
  if (t.includes(UNANSWERED_TOKEN)) return true;
  return /^(نمی‌دانم|نمی‌دونم|متأسفانه نمی‌دانم|اطلاعی ندارم)/.test(t);
}

function stripMarker(text) {
  return String(text || '').replace(UNANSWERED_TOKEN, '').replace(/[ \n]+$/, '').trim();
}

function recordUnanswered({ channelId = null, askerName = 'کاربر', source = 'support-chat', question }) {
  const q = String(question || '').trim().slice(0, 500);
  if (!q) return null;
  const info = db.prepare(
    "INSERT INTO support_questions (channel_id, asker_name, source, question, status, created_at) VALUES (?, ?, ?, ?, 'open', ?)",
  ).run(channelId || null, String(askerName || 'کاربر').slice(0, 60), String(source || 'support-chat').slice(0, 30), q, Date.now());
  return Number(info.lastInsertRowid);
}

// آخرین وضعیت پشتیبانی هوشمند برای پنل ادمین (بدون هیچ داده حساسی).
let lastSupportError = null; // { model, status|null, at }
let lastSupportOk = null; // { model, at }

function getSupportStatus() {
  return {
    ai_configured: Boolean(apiKey()),
    models: [...GEMINI_MODELS],
    last_error: lastSupportError,
    last_ok: lastSupportOk,
  };
}

function noteSupportError(model, status, detail) {
  lastSupportError = { model, status: status || null, at: Date.now() };
  // فقط نام مدل و کد وضعیت لاگ می‌شود؛ کلید و URL هرگز.
  try {
    require('./log').log('warn', 'support-chat',
      `Gemini model ${model} failed${status ? ` (HTTP ${status})` : ''}${detail ? `: ${String(detail).slice(0, 120)}` : ''}`);
  } catch {}
}

// یک پرسش از Gemini با زنجیره مدل جایگزین؛ fetchImpl برای تست قابل
// تزریق است (در عمل همان fetch سراسری). هر مدل حداکثر یک تلاش و
// سقف کل تلاش‌ها همان طول زنجیره است؛ خطای مدل (404/400)، سهمیه
// (429/403)، خطای سرور و قطع شبکه همه به مدل بعدی می‌روند.
async function askGemini(question, { fetchImpl = globalThis.fetch, key = apiKey() } = {}) {
  if (!key) return { ok: false, noKey: true, reply: NO_KEY_REPLY };
  const body = JSON.stringify({
    system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: [{ role: 'user', parts: [{ text: String(question).slice(0, 500) }] }],
    generationConfig: { temperature: 0.3, maxOutputTokens: 800 },
  });
  let lastStatus = null;
  for (const model of GEMINI_MODELS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ATTEMPT_TIMEOUT_MS);
    try {
      const res = await fetchImpl(`${geminiUrl(model)}?key=${encodeURIComponent(key)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        signal: controller.signal,
      });
      if (!res.ok) {
        lastStatus = res.status;
        noteSupportError(model, res.status);
        continue;
      }
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim() || '';
      if (!text) {
        noteSupportError(model, res.status, 'empty reply');
        continue;
      }
      lastSupportOk = { model, at: Date.now() };
      return { ok: true, reply: text, model };
    } catch (e) {
      noteSupportError(model, null, e && e.name === 'AbortError' ? 'timeout' : (e && e.message) || e);
    } finally {
      clearTimeout(timer);
    }
  }
  return { ok: false, status: lastStatus, reply: FALLBACK_REPLY };
}

function identifyAsker(req) {
  try {
    const session = require('./session');
    const sess = session.sessionOf(req);
    if (sess?.channel_id) {
      const ch = db.prepare('SELECT id, username FROM channels WHERE id = ?').get(sess.channel_id);
      if (ch) return { channelId: ch.id, askerName: ch.username };
    }
  } catch {}
  return { channelId: null, askerName: String(req.body?.name || '').trim().slice(0, 60) || 'بازدیدکننده' };
}

function createRouter({ fetchImpl, getKey } = {}) {
  const router = express.Router();
  const chatLimit = rateLimit({ windowMs: 60e3, max: 10 });

  router.post('/chat', chatLimit, async (req, res) => {
    // question نام رسمی است؛ message هم پذیرفته می‌شود تا کلاینت‌های قدیمی/جدید نشکنند.
    const question = String(req.body?.question || req.body?.message || '').trim().slice(0, 500);
    if (!question) return res.status(400).json({ error: 'bad_request', message: 'سوال نمی‌تواند خالی باشد' });
    const asker = identifyAsker(req);
    const key = getKey ? getKey() : apiKey();

    if (!key) {
      const questionId = recordUnanswered({ ...asker, question });
      return res.json({ ok: true, ai_available: false, answered: false, reply: NO_KEY_REPLY, question_id: questionId });
    }

    const result = await askGemini(question, { fetchImpl, key });
    if (!result.ok) {
      const questionId = recordUnanswered({ ...asker, question });
      return res.json({ ok: true, ai_available: true, answered: false, reply: result.reply, question_id: questionId });
    }

    const unsupported = hasAccessClaim(result.reply);
    const unanswered = unsupported || isUnanswered(result.reply);
    const reply = unsupported ? 'دربارهٔ شرایط دسترسی اطلاعات تأییدشده‌ای ندارم.' : publicCopy(stripMarker(result.reply));
    let questionId = null;
    if (unanswered) questionId = recordUnanswered({ ...asker, question });
    return res.json({ ok: true, ai_available: true, answered: !unanswered, reply, question_id: questionId });
  });

  return router;
}

module.exports = {
  router: createRouter(),
  createRouter,
  askGemini,
  getSupportStatus,
  isUnanswered,
  stripMarker,
  recordUnanswered,
  NO_KEY_REPLY,
  FALLBACK_REPLY,
  GEMINI_MODEL,
  GEMINI_MODELS,
};
