const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-support-'));
process.env.DB_PATH = path.join(dir, 'test.db');
// هیچ کلیدی در تست نیست و هیچ فراخوانی واقعی Gemini انجام نمی‌شود:
// fetch همیشه stub است.
delete process.env.GEMINI_API_KEY;

const express = require('express');
const db = require('./db');
const support = require('./support');

function stubGemini(replyText, { status = 200 } = {}) {
  return async (url, opts) => {
    // کلید هرگز نباید در URL یا بدنه لاگ شود؛ اینجا فقط ساختار چک می‌شود.
    assert.ok(String(url).startsWith('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent'));
    const body = JSON.parse(opts.body);
    assert.ok(String(body.contents[0].parts[0].text).length > 0);
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: replyText }] } }],
      }),
    };
  };
}

function makeApp(router) {
  const app = express();
  app.use(express.json());
  app.use('/api/support', router);
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    res.status(err.httpStatus || err.status || 500).json({ error: 'request_failed', message: err.message });
  });
  const server = http.createServer(app);
  return { app, server };
}

function call(server, method, pathname, body) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? '' : JSON.stringify(body);
    const req = http.request({
      hostname: '127.0.0.1',
      port: server.address().port,
      path: pathname,
      method,
      headers: payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {},
    }, (res) => {
      let raw = '';
      res.on('data', (c) => { raw += c; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(raw); } catch {}
        resolve({ status: res.statusCode, json, raw });
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

// --- بدون کلید: جواب مودبانه + ثبت سوال ---
const noKey = makeApp(support.createRouter({ getKey: () => '' }));
test.before(() => new Promise((r) => noKey.server.listen(0, '127.0.0.1', r)));
test.after(() => new Promise((r) => noKey.server.close(r)));

test('بدون GEMINI_API_KEY جواب مودبانه فارسی می‌دهد و سوال ثبت می‌شود', async () => {
  const res = await call(noKey.server, 'POST', '/api/support/chat', { question: 'قیمت پلن پرو چقدر است؟' });
  assert.equal(res.status, 200);
  assert.equal(res.json.ai_available, false);
  assert.equal(res.json.answered, false);
  assert.match(res.json.reply, /پشتیبانی هوشمند فعلاً فعال نیست/);
  assert.ok(res.json.question_id, 'question_id باید برگردد');
  const row = db.prepare('SELECT * FROM support_questions WHERE id = ?').get(res.json.question_id);
  assert.ok(row, 'سوال باید در support_questions ثبت شده باشد');
  assert.equal(row.status, 'open');
  assert.equal(row.source, 'support-chat');
  assert.equal(row.question, 'قیمت پلن پرو چقدر است؟');
});

test('سوال خالی 400 می‌دهد', async () => {
  const res = await call(noKey.server, 'POST', '/api/support/chat', { question: '   ' });
  assert.equal(res.status, 400);
});

// --- با stub جمینای: جواب درست، ثبت نمی‌شود ---
const stubbed = makeApp(support.createRouter({
  fetchImpl: stubGemini('برای اتصال Kick از داشبورد وارد شو و ‎/mod PATOGHbot‎ را در چت بزن.'),
  getKey: () => 'test-key-never-real',
}));
test.before(() => new Promise((r) => stubbed.server.listen(0, '127.0.0.1', r)));
test.after(() => new Promise((r) => stubbed.server.close(r)));

test('جواب Gemini برگردانده می‌شود و سوال جواب‌دار ثبت نمی‌شود', async () => {
  const before = db.prepare('SELECT COUNT(*) AS n FROM support_questions').get().n;
  const res = await call(stubbed.server, 'POST', '/api/support/chat', { question: 'چطور ربات را وصل کنم؟' });
  assert.equal(res.status, 200);
  assert.equal(res.json.ai_available, true);
  assert.equal(res.json.answered, true);
  assert.match(res.json.reply, /\/mod PATOGHbot/);
  assert.equal(res.json.question_id, null);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM support_questions').get().n, before);
});

// --- جواب «نمی‌دانم»: نشان حذف و سوال ثبت می‌شود ---
const dontKnow = makeApp(support.createRouter({
  fetchImpl: stubGemini('نمی‌دانم قیمت دقیق پلن پرو چقدر است. [[UNANSWERED]]'),
  getKey: () => 'test-key-never-real',
}));
test.before(() => new Promise((r) => dontKnow.server.listen(0, '127.0.0.1', r)));
test.after(() => new Promise((r) => dontKnow.server.close(r)));

test('جواب بی‌جواب (نمی‌دانم) ثبت می‌شود و نشان از متن حذف می‌شود', async () => {
  const res = await call(dontKnow.server, 'POST', '/api/support/chat', { question: 'قیمت پلن پرو دقیقاً چقدر است؟' });
  assert.equal(res.status, 200);
  assert.equal(res.json.answered, false);
  assert.ok(!res.json.reply.includes('[[UNANSWERED]]'), 'نشان نباید به کاربر نشان داده شود');
  assert.match(res.json.reply, /^نمی‌دانم/);
  const row = db.prepare('SELECT * FROM support_questions WHERE id = ?').get(res.json.question_id);
  assert.ok(row && row.status === 'open');
});

// --- خطای Gemini: جواب جایگزین مودبانه + ثبت ---
const failing = makeApp(support.createRouter({
  fetchImpl: async () => ({ ok: false, status: 500, json: async () => ({}) }),
  getKey: () => 'test-key-never-real',
}));
test.before(() => new Promise((r) => failing.server.listen(0, '127.0.0.1', r)));
test.after(() => new Promise((r) => failing.server.close(r)));

test('خطای Gemini جواب جایگزین می‌دهد و سوال را ثبت می‌کند', async () => {
  const res = await call(failing.server, 'POST', '/api/support/chat', { question: 'دونوفا چطور وصل می‌شود؟' });
  assert.equal(res.status, 200);
  assert.equal(res.json.answered, false);
  assert.match(res.json.reply, /مشکلی در ارتباط/);
  assert.ok(res.json.question_id);
});

// --- rate limit: یازدهمین درخواست در یک دقیقه 429 ---
const limited = makeApp(support.createRouter({ getKey: () => '' }));
test.before(() => new Promise((r) => limited.server.listen(0, '127.0.0.1', r)));
test.after(() => new Promise((r) => limited.server.close(r)));

test('بیش از ۱۰ درخواست در دقیقه 429 می‌دهد', async () => {
  let last = null;
  for (let i = 0; i < 11; i += 1) {
    last = await call(limited.server, 'POST', '/api/support/chat', { question: `سوال تستی ${i}` });
  }
  assert.equal(last.status, 429);
  assert.equal(last.json.error, 'rate_limited');
});
