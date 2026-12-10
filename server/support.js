// چت پشتیبانی زنده PatoghBot — مغز Gemini (gemini-2.5-flash).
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

const GEMINI_MODEL = 'gemini-2.5-flash';
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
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

// یک پرسش از Gemini؛ fetchImpl برای تست قابل تزریق است (در عمل همان fetch سراسری).
async function askGemini(question, { fetchImpl = globalThis.fetch, key = apiKey() } = {}) {
  if (!key) return { ok: false, noKey: true, reply: NO_KEY_REPLY };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const res = await fetchImpl(`${GEMINI_URL}?key=${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text: String(question).slice(0, 500) }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 800 },
      }),
      signal: controller.signal,
    });
    if (!res.ok) return { ok: false, status: res.status, reply: FALLBACK_REPLY };
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim() || '';
    if (!text) return { ok: false, reply: FALLBACK_REPLY };
    return { ok: true, reply: text };
  } catch (e) {
    // پیام خطا را بدون هیچ داده حساسی (کلید هرگز در URL لاگ نمی‌شود) ثبت کن.
    try { require('./log').log('warn', 'support-chat', `Gemini chat failed: ${String(e.message || e).slice(0, 120)}`); } catch {}
    return { ok: false, reply: FALLBACK_REPLY };
  } finally {
    clearTimeout(timer);
  }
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
    const question = String(req.body?.question || '').trim().slice(0, 500);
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

    const unanswered = isUnanswered(result.reply);
    const reply = stripMarker(result.reply);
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
  isUnanswered,
  stripMarker,
  recordUnanswered,
  NO_KEY_REPLY,
  FALLBACK_REPLY,
  GEMINI_MODEL,
};
