require('../test-support/offline.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('./db');
const donofa = require('./donofa');
const reymit = require('./reymit');
const foreign = require('./foreign');
const engine = require('./flows/engine');
const actions = require('./flows/actions');

// All donors/handles/amounts are fictional fixtures.
const said = [];
require('./bot').say = async (channelId, text) => { said.push([channelId, text]); };

let rateDown = false;
require('./rates').fetchRateItems = async () => (rateDown ? null : {
  items: {
    usd: { toman: 90000, updated: Date.now() },
    eur: { toman: 100000, updated: Date.now() },
  },
  at: Date.now(), source: 'fixture.invalid',
});

const mk = (id) => {
  db.prepare("INSERT INTO channels(id,slug,username,created_at) VALUES(?,?,?,?)")
    .run(id, `fixture_${id}`, `fixture_${id}`, Date.now());
  donofa.saveSettings(id, { thanks_text: 'تنظیمات: مرسی {donor} بابت {amount}', min_alert_amount: 0 });
  return id;
};
const chatFlow = (id, trigger = { type: 'donation' }) => engine.save(id, {
  name: 'تشکر فلو', enabled: true, trigger,
  actions: [{ type: 'chat', text: 'فلو: مرسی {name} بابت {amount}' }],
});
const drain = async () => { for (let i = 0; i < 30 && await engine.tick(actions); i += 1) { /* run queued flows */ } };
const replies = (id) => said.filter(([c]) => c === id).map(([, t]) => t);
const rowsOf = (id) => db.prepare('SELECT * FROM donations WHERE channel_id = ? ORDER BY id').all(id);

test('دونوفا: فلو چت + تشکر تنظیمات = فقط یک پاسخ، پاسخ فلو', async () => {
  const id = mk(7101);
  chatFlow(id);
  donofa.ingest(id, { id: 't1', name: 'حامی', amount: 50000 }, true);
  await drain();
  assert.deepEqual(replies(id), ['فلو: مرسی حامی بابت ۵۰٬۰۰۰']);
});

test('دونوفا: فلوی ردشده (حداقل مبلغ) یا بدون چت، تشکر تنظیمات را نمی‌بندد', async () => {
  const id = mk(7102);
  chatFlow(id, { type: 'donation', minimum: 1000000 });
  engine.save(id, {
    name: 'متن اورلی', enabled: true, trigger: { type: 'donation' },
    actions: [{ type: 'text', text: 'مرسی {name}' }],
  });
  donofa.ingest(id, { id: 't2', name: 'حامی', amount: 50000 }, true);
  await drain();
  assert.deepEqual(replies(id), ['تنظیمات: مرسی حامی بابت 50000']);
});

test('ریمیت: فلو چت + تشکر تنظیمات = فقط یک پاسخ', async () => {
  const id = mk(7103);
  chatFlow(id);
  reymit.ingest(id, { id: 'r1', name: 'حامی', amount: 60000 }, true);
  await drain();
  assert.equal(replies(id).length, 1);
  assert.match(replies(id)[0], /^فلو:/);
});

test('رسید ارزی: بدون فلو تشکر تنظیمات با «حدود» می‌رود؛ با فلوی چت فقط فلو', async () => {
  const a = mk(7104);
  const read = await foreign.record(a, { id: 'fx-a', currency: 'USD', amount: '2', donor: 'حامی' });
  assert.equal(read.amount, 180000);
  await drain();
  assert.deepEqual(replies(a), ['تنظیمات: مرسی حامی بابت حدود 180000']);
  const row = rowsOf(a)[0];
  assert.equal(row.currency, 'USD');
  assert.equal(row.original_amount, '2');
  assert.equal(row.amount, 180000);

  const b = mk(7105);
  chatFlow(b);
  await foreign.record(b, { id: 'fx-b', currency: 'USD', amount: '2', donor: 'حامی' });
  await drain();
  assert.equal(replies(b).length, 1);
  assert.match(replies(b)[0], /^فلو:/);
});

test('دونوفای دلاری در لیست با اصل مبلغ و معادل تومان می‌نشیند و تکراری نمی‌شود', async () => {
  const id = mk(7106);
  const r = await donofa.ingest(id,
    { id: 'usd1', donorName: 'حامی', amount: '1.10', currency: 'USD', message: 'دمت گرم' }, true);
  assert.equal(r.inserted, true);
  assert.equal(r.amount, 99000);
  await drain();
  assert.deepEqual(replies(id), ['تنظیمات: مرسی حامی بابت حدود 99000']);
  const list = donofa.collapseDonations(rowsOf(id));
  assert.equal(list.length, 1);
  assert.equal(list[0].currency, 'USD');
  assert.equal(list[0].original_amount, '1.10');
  assert.equal(list[0].amount, 99000);
  assert.equal(list[0].rate_toman, 90000);
  assert.equal(list[0].source, 'donofa');
  // Re-poll: duplicate, historical equivalent and thanks do not repeat.
  assert.equal((await donofa.ingest(id,
    { id: 'usd1', donorName: 'حامی', amount: '1.10', currency: 'USD', message: 'دمت گرم' }, true)).duplicate, true);
  await drain();
  assert.equal(rowsOf(id).length, 1);
  assert.equal(replies(id).length, 1);
  assert.equal(donofa.goalFor(id).approximate, true);
});

test('ریمیت یورویی معادل تومان می‌شود، نه مبلغ خام', async () => {
  const id = mk(7107);
  const r = await reymit.ingest(id, { id: 'eur1', name: 'حامی', amount: '3.5', currency: 'EUR' }, true);
  assert.equal(r.inserted, true);
  assert.equal(r.amount, 350000);
  await drain();
  assert.deepEqual(replies(id), ['تنظیمات: مرسی حامی بابت حدود 350000']);
  const row = rowsOf(id)[0];
  assert.equal(row.source, 'reymit');
  assert.equal(row.currency, 'EUR');
  assert.equal(row.original_amount, '3.5');
  assert.equal(row.amount, 350000);
  assert.equal((await reymit.ingest(id, { id: 'eur1', name: 'حامی', amount: '3.5', currency: 'EUR' }, true)).duplicate, true);
  assert.equal(rowsOf(id).length, 1);
});

test('بدون نرخ تازه دونیت ارزی ذخیره نمی‌شود و پول بعدی دوباره تلاش می‌کند', async () => {
  const id = mk(7108);
  rateDown = true;
  try {
    const r = await donofa.ingest(id, { id: 'usd2', name: 'حامی', amount: 5, currency: 'USD' }, false);
    assert.equal(r.skipped, true);
    assert.equal(rowsOf(id).length, 0);
  } finally { rateDown = false; }
  const r = await donofa.ingest(id, { id: 'usd2', name: 'حامی', amount: 5, currency: 'USD' }, false);
  assert.equal(r.inserted, true);
  assert.equal(rowsOf(id)[0].amount, 450000);
});

test('ارز ناشناخته هرگز تومان شمرده نمی‌شود؛ ریال دقیق تقسیم بر ده است', async () => {
  const id = mk(7109);
  assert.equal(donofa.ingest(id, { id: 'x1', name: 'حامی', amount: 5000, currency: 'XYZ' }, false).skipped, true);
  assert.equal(reymit.ingest(id, { id: 'x2', name: 'حامی', amount: 5000, currency: 'XYZ' }, false).skipped, true);
  assert.equal(rowsOf(id).length, 0);
  const r = await donofa.ingest(id, { id: 'irr1', name: 'حامی', amount: 500000, currency: 'IRR' }, false);
  assert.equal(r.inserted, true);
  assert.equal(rowsOf(id)[0].amount, 50000);
  assert.equal(rowsOf(id)[0].currency, 'IRR');
});

test('صفحه عمومی دونوفا دونیت دلاری را با ارز و مبلغ اصلی برمی‌گرداند', () => {
  const html = '<script>self.__next_f.push([1,"{\\"donates\\":[{\\"id\\":7,\\"donorName\\":\\"FxFan\\",\\"message\\":\\"hi\\",\\"currency\\":\\"USD\\",\\"amount\\":2.5,\\"createdAt\\":\\"2026-12-11T17:00:00.000Z\\",\\"status\\":\\"paid\\",\\"goalId\\":3,\\"isVisible\\":true}]}"])</script>';
  const parsed = donofa.parsePublicPage(html);
  assert.equal(parsed.donations.length, 1);
  assert.equal(parsed.donations[0].currency, 'USD');
  assert.equal(parsed.donations[0].original_amount, '2.5');
});

test('قالب تشکر دونیت در چت با فعال‌سازی، بازخوانی و تکرار رویداد فقط یک پیام می‌فرستد', async (t) => {
  const id = mk(7110);
  const second = mk(7111);
  const express = require('express');
  const app = express().use(express.json());
  app.use('/api', require('./routes').api);
  app.use((err, req, res, next) => res.status(err.httpStatus || 500).json({ message: err.message }));
  const server = app.listen(0, '127.0.0.1');
  await require('node:events').once(server, 'listening');
  t.after(() => server.close());
  const request = async (channel, path, body) => {
    const r = await fetch('http://127.0.0.1:' + server.address().port + '/api/automations/flows' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Cookie: 'pb_session=' + require('./session').createSession(channel), 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    assert.equal(r.status, 200);
    return r.json();
  };
  const initial = await request(id, '');
  const recipe = initial.recipes.find((r) => r.key === 'welcome-donation');
  assert.ok(recipe);
  assert.equal(initial.items.filter((f) => f.recipe === recipe.key).length, 0);
  const install = () => request(id, '/recipes/' + recipe.key, {});
  const first = await install();
  const again = await install();
  assert.equal(first.id, again.id);
  const reread = (await request(id, '')).items.filter((f) => f.recipe === recipe.key);
  assert.equal(reread.length, 1);
  const saved = reread[0];
  assert.equal(saved.enabled, true);
  assert.deepEqual(saved.trigger, { type: 'donation', provider: 'all' });
  assert.equal(saved.actions[0].type, 'chat');
  assert.equal((await request(second, '')).items.some((f) => f.recipe === recipe.key), false);
  const preview = await request(id, '/preview', { draft: saved, sample: { amount: 50000, viewers: 0 } });
  assert.match(preview.trace.find((v) => v.label === 'chat').note, /بیننده.*۵۰٬۰۰۰/);
  assert.deepEqual(replies(id), []);
  const d = { id: 'template-donofa', name: 'حامی', amount: 50000 };
  donofa.ingest(id, d, true);
  donofa.ingest(id, d, true);
  reymit.ingest(id, { id: 'template-reymit', name: 'حامی', amount: 60000 }, true);
  await foreign.record(id, { id: 'template-foreign', currency: 'USD', amount: '2', donor: 'حامی' });
  await drain();
  assert.deepEqual(replies(id), [
    'حامی عزیز، ممنون بابت حمایت ۵۰٬۰۰۰ تومانی‌ات! 💚',
    'حامی عزیز، ممنون بابت حمایت ۶۰٬۰۰۰ تومانی‌ات! 💚',
    'حامی عزیز، ممنون بابت حمایت حدود ۱۸۰٬۰۰۰ تومانی‌ات! 💚',
  ]);
  assert.equal((await request(id, '/' + saved.id + '/log')).items.filter((x) => x.status === 'done').length, 3);
  assert.deepEqual(replies(second), []);
});
