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

// The live socket must never touch the network in tests: stub it out.
// `wsConnected` lets tests flip the socket state to check fallback polling.
let wsConnected = false;
donofa._setWsClient({
  connect() {},
  disconnect() {},
  status: () => (wsConnected ? 'connected' : 'disconnected'),
  isConnected: () => wsConnected,
});

const A = 2001;
const B = 2002;
const C = 2003;
const now = Date.now();
const insert = db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)');
insert.run(A, 'streamer-a', 'streamer-a', 'token-A', now + 3600e3, now);
insert.run(B, 'streamer-b', 'streamer-b', 'token-B', now + 3600e3, now);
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
  assert.deepEqual(await donofa.verifyKey('good-key'), { ok: true, warning: null });
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 401, json: async () => ({}) });
  try {
    await assert.rejects(donofa.verifyKey('bad-key'), (e) => /معتبر نیست/.test(e.message));
  } finally {
    globalThis.fetch = realFetch;
  }
});

// §3: the streamer enters only the bare key; the server adds `Api ` itself.
test('نرمال‌سازی کلید: خام، با پیشوند، با فاصله — همه یکی می‌شوند', () => {
  assert.equal(donofa.normalizeKey('donofa-key-X'), 'donofa-key-X');
  assert.equal(donofa.normalizeKey('Api donofa-key-X'), 'donofa-key-X');
  assert.equal(donofa.normalizeKey('api donofa-key-X'), 'donofa-key-X');
  assert.equal(donofa.normalizeKey('API donofa-key-X'), 'donofa-key-X');
  assert.equal(donofa.normalizeKey('  donofa-key-X  '), 'donofa-key-X');
  assert.equal(donofa.normalizeKey('  Api   donofa-key-X  '), 'donofa-key-X');
  assert.equal(donofa.normalizeKey(''), '');
});

test('ذخیره کلید با پیشوند و فاصله، هدر را دقیقاً «Api <کلید خام>» می‌کند', async () => {
  const D = 2004;
  donofa.saveKey(D, '  Api donofa-key-D-789  ');
  seen.length = 0;
  await donofa.top(D);
  assert.deepEqual(seen.map((c) => c.auth), ['Api donofa-key-D-789']);
  assert.ok(!seen.some((c) => (c.auth || '').includes('Api Api')));
  const stored = db.prepare('SELECT api_key FROM donofa_keys WHERE channel_id = ?').get(D).api_key;
  assert.equal(stored, 'donofa-key-D-789');
});

test('تأیید کلید با پیشوند هم هدر تمیز می‌فرستد', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    seen.push({ url: String(url), auth: opts.headers?.Authorization || null });
    return { ok: true, status: 200, json: async () => ({}) };
  };
  try {
    seen.length = 0;
    assert.equal((await donofa.verifyKey('Api good-key-2')).ok, true);
    assert.deepEqual(seen.map((c) => c.auth), ['Api good-key-2']);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('خطاهای دونوفا پیام فارسی روشن می‌دهند، نه سکوت', async () => {
  const cases = [
    [2005, 404, /هدفی/],
    [2006, 429, /محدودیت نرخ/],
    [2007, 403, /پلن/], // 403 = plan/API-access limit, not a wrong key
  ];
  const realFetch = globalThis.fetch;
  for (const [ch, status, re] of cases) {
    donofa.saveKey(ch, `donofa-key-${ch}`);
    globalThis.fetch = async () => ({ ok: false, status, json: async () => ({}) });
    await assert.rejects(donofa.top(ch), (e) => re.test(e.message));
  }
  globalThis.fetch = realFetch;
});

test('API اول .com را می‌زند؛ وقتی .com جواب می‌دهد .ir امتحان نمی‌شود', async () => {
  const E = 3001;
  insert.run(E, 'hostcom', 'hostcom', 'token-E', now + 3600e3, now);
  donofa.saveKey(E, 'donofa-key-E');
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    seen.push({ url: String(url), auth: opts.headers?.Authorization || null });
    return { ok: true, status: 200, json: async () => ({ donates: [] }) };
  };
  try {
    seen.length = 0;
    await donofa.top(E);
    assert.equal(seen.length, 1);
    assert.ok(seen[0].url.startsWith('https://api.donofa.com/'));
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('وقتی .com در دسترس نیست، همان درخواست به .ir می‌رود', async () => {
  const E = 3002;
  insert.run(E, 'hostir', 'hostir', 'token-E2', now + 3600e3, now);
  donofa.saveKey(E, 'donofa-key-E2');
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    seen.push({ url: String(url), auth: opts.headers?.Authorization || null });
    if (String(url).includes('api.donofa.com')) throw new Error('connect ECONNREFUSED');
    return { ok: true, status: 200, json: async () => ({ donates: [] }) };
  };
  try {
    seen.length = 0;
    await donofa.top(E);
    assert.deepEqual(seen.map((c) => c.url.split('/')[2]), ['api.donofa.com', 'api.donofa.ir']);
    assert.deepEqual(seen.map((c) => c.auth), ['Api donofa-key-E2', 'Api donofa-key-E2']);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('شکل واقعی هدف دونوفا (goal/total/progress) خوانده می‌شود و owner_label دارد', async () => {
  const F = 3003;
  insert.run(F, 'goalshape', 'goalshape', 'token-F', now + 3600e3, now);
  donofa.saveKey(F, 'donofa-key-F');
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('/goals/default')) {
      return { ok: true, status: 200, json: async () => ({ status: true, goal: { id: 22733, title: 'اولین هدف', total: 1000000, progress: 250000 } }) };
    }
    if (u.includes('/donates/last')) {
      return { ok: true, status: 200, json: async () => ({ donates: [{ id: 'g1', name: 'Sara', amount: 5000 }] }) };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };
  try {
    await donofa.sync(F);
    const g = donofa.goalFor(F);
    assert.equal(g.title, 'اولین هدف');
    assert.equal(g.target, 1000000);
    assert.equal(g.current, 250000);
    assert.equal(g.source, 'donofa');
    assert.equal(g.owner_label, 'goalshape — کلید دونوفای خودش');
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM donations WHERE channel_id = ?').get(F).n, 1);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('owner_label کانال بدون کلید، محلی بودن را می‌گوید', () => {
  assert.equal(donofa.goalFor(C).owner_label, 'nokey — کلید دونوفا ثبت نشده');
});

test('با سوکت وصل پولینگ فوری نیست (فقط تطبیق کند ۵ دقیقه‌ای)؛ با سوکت قطع پولینگ انجام می‌شود', async () => {
  const realFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return { ok: true, status: 200, json: async () => ({}) };
  };
  try {
    wsConnected = true;
    calls = 0;
    donofa.start();
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(calls, 0);
    wsConnected = false;
    calls = 0;
    donofa.start();
    await new Promise((r) => setTimeout(r, 150));
    assert.ok(calls > 0);
  } finally {
    globalThis.fetch = realFetch;
  }
});
