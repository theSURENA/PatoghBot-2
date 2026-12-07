const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Each streamer's Donofa key stays with that streamer: their donations, goal and top list never read another channel.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-donofa-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const seen = [];
globalThis.fetch = async (url, opts = {}) => {
  seen.push({ url: String(url), auth: opts.headers?.Authorization || null });
  const body = String(url).includes('/donates/top') ? [{ name: 'Ali', amount: 5000 }] : {};
  return { ok: true, status: 200, json: async () => body };
};

const db = require('./db');
const donofa = require('./donofa');

const A = 2001;
const B = 2002;
const C = 2003;
const now = Date.now();
const insert = db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)');
insert.run(A, 'parham', 'parham', 'token-A', now + 3600e3, now);
insert.run(B, 'shimizu', 'shimizu', 'token-B', now + 3600e3, now);
insert.run(C, 'nokey', 'nokey', 'token-C', now + 3600e3, now);

donofa.saveKey(A, 'donofa-key-A-123');
donofa.saveKey(B, 'donofa-key-B-456');

const countOf = (id) => db.prepare('SELECT COUNT(*) AS n FROM donations WHERE channel_id = ?').get(id).n;

test('وجود کلید بررسی می‌شود؛ خود کلید از ماژول بیرون نمی‌آید', () => {
  assert.equal(donofa.hasKey(A), true);
  assert.equal(donofa.hasKey(C), false);
});

test('هر کانال با کلید خودش درخواست می‌زند', async () => {
  seen.length = 0;
  await donofa.top(A);
  await donofa.top(B);
  assert.deepEqual(seen.map((c) => c.auth), ['Api donofa-key-A-123', 'Api donofa-key-B-456']);
});

test('کانال بدون کلید هیچ درخواستی به Donofa نمی‌فرستد', async () => {
  seen.length = 0;
  assert.deepEqual(await donofa.top(C), []);
  assert.equal(seen.length, 0);
});

test('دونیت کانال A فقط در کانال A ثبت می‌شود', () => {
  donofa.ingest(A, { id: 'd-1', name: 'Ali', amount: 10000 }, false);
  assert.equal(countOf(A), 1);
  assert.equal(countOf(B), 0);
});

test('دونیت تکراری با همان شناسه دوبار شمرده نمی‌شود', () => {
  donofa.ingest(A, { id: 'd-1', name: 'Ali', amount: 10000 }, false);
  assert.equal(countOf(A), 1);
});

test('حذف کلید، کانال را از فید خارج می‌کند', () => {
  donofa.deleteKey(B);
  assert.equal(donofa.hasKey(B), false);
});

test('هدف دونیت را می‌توان دستی عوض کرد؛ مبلغ جمع‌شده همان می‌ماند', () => {
  // Channel C has no Donofa key, so its goal is always the local sum — no async refresh involved.
  donofa.ingest(C, { id: 'd-c1', name: 'X', amount: 7000 }, false);
  donofa.saveSettings(C, { goal_title: 'هدف تازه', goal_target: 500000 });
  const g = donofa.goalFor(C);
  assert.equal(g.title, 'هدف تازه');
  assert.equal(g.target, 500000);
  assert.equal(g.current, 7000);
  assert.equal(g.custom, true);
});

test('تشکر خودکار فقط برای دونیت زنده بالای حداقل فرستاده می‌شود', async () => {
  db.prepare('INSERT INTO bot_account (id, kick_user_id, username, access_token, token_expires_at, updated_at) VALUES (1, ?, ?, ?, ?, ?)')
    .run(321, 'PatoghKickBot', 'token-bot', now + 3600e3, now);
  donofa.saveSettings(A, { thanks_text: 'مرسی {donor} عزیز! {amount} تومان', min_alert_amount: 5000 });
  const before = db.prepare("SELECT COUNT(*) AS n FROM chat_messages WHERE channel_id = ? AND content LIKE 'مرسی%'").get(A).n;
  donofa.ingest(A, { id: 'd-2', name: 'Sara', amount: 10000 }, true);
  donofa.ingest(A, { id: 'd-3', name: 'Tiny', amount: 1000 }, true);
  // The thanks is sent fire-and-forget from ingest; let its promise chain finish.
  await new Promise((r) => setTimeout(r, 100));
  const rows = db.prepare("SELECT content FROM chat_messages WHERE channel_id = ? AND content LIKE 'مرسی%'").all(A);
  assert.equal(rows.length, before + 1);
  assert.equal(rows[rows.length - 1].content, 'مرسی Sara عزیز! 10000 تومان');
});

test('کلید درست تأیید می‌شود و کلید غلط رد می‌شود', async () => {
  assert.equal(await donofa.verifyKey('good-key'), true);
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 401, json: async () => ({}) });
  try {
    await assert.rejects(donofa.verifyKey('bad-key'), (e) => /معتبر نیست/.test(e.message));
  } finally {
    globalThis.fetch = realFetch;
  }
});
