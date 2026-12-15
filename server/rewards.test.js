const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-rewards-'));
process.env.DB_PATH = path.join(dir, 'test.db');
const sent = [];
globalThis.fetch = async (url, options = {}) => {
  if (String(url).includes('/public/v1/chat')) {
    sent.push(JSON.parse(options.body || '{}'));
    return { ok: true, status: 200, json: async () => ({ data: { message_id: `reward-${sent.length}` } }) };
  }
  return { ok: true, status: 200, json: async () => ({}) };
};

const express = require('express');
const db = require('./db');
const session = require('./session');
const routes = require('./routes');
const bot = require('./bot');
const A = 8101;
const B = 8102;
const now = Date.now();
const addChannel = db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)');
addChannel.run(A, 'store-a', 'store-a', 'token-a', now + 3600e3, now);
addChannel.run(B, 'store-b', 'store-b', 'token-b', now + 3600e3, now);
db.prepare('INSERT INTO bot_account (id, kick_user_id, username, access_token, token_expires_at, updated_at) VALUES (1, ?, ?, ?, ?, ?)')
  .run(9000, 'PatoghKickBot', 'bot-token', now + 3600e3, now);
const addUser = db.prepare('INSERT INTO users (channel_id, kick_user_id, username, points, first_seen, last_seen) VALUES (?, ?, ?, ?, ?, ?)');
addUser.run(A, 8111, 'viewer-a', 40, now, now);
addUser.run(B, 8112, 'viewer-b', 5, now, now);
const sessions = { [A]: session.createSession(A), [B]: session.createSession(B) };

const app = express();
app.use(express.json());
app.use('/api', routes.api);
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  res.status(err.httpStatus || err.status || 500).json({ error: 'request_failed', message: err.message });
});
const server = http.createServer(app);
test.before(() => new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)));
test.after(() => new Promise((resolve) => server.close(resolve)));

function request(method, pathname, token, body) {
  return new Promise((resolve, reject) => {
    const text = body === undefined ? '' : JSON.stringify(body);
    const req = http.request({
      hostname: '127.0.0.1', port: server.address().port, path: pathname, method,
      headers: {
        ...(token ? { Cookie: `pb_session=${encodeURIComponent(token)}` } : {}),
        ...(text ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(text) } : {}),
      },
    }, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (part) => { data += part; });
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    });
    req.on('error', reject);
    if (text) req.write(text);
    req.end();
  });
}

const jsonBody = (response) => JSON.parse(response.body);

test('فروشگاه و درخواست خرید در هر کانال جداست و لغو فقط یک‌بار امتیاز را برمی‌گرداند', async () => {
  const created = await request('POST', '/api/rewards', sessions[A], {
    name: 'درخواست آهنگ', description: 'یک آهنگ برای پخش بعدی', cost_points: 15,
  });
  assert.equal(created.status, 200);
  const rewardId = jsonBody(created).id;

  const hidden = await request('GET', '/api/rewards', sessions[B]);
  assert.equal(hidden.status, 200);
  assert.deepEqual(jsonBody(hidden).items, []);
  const crossChannelEdit = await request('PATCH', `/api/rewards/${rewardId}`, sessions[B], { enabled: false });
  assert.equal(crossChannelEdit.status, 404);
  await bot.runCommand(B, { id: 8112, username: 'viewer-b' }, '!shop');
  assert.equal(sent.at(-1).content, 'فروشگاه امتیازی فعلاً خالی است');
  assert.equal(db.prepare('SELECT points FROM users WHERE channel_id = ? AND kick_user_id = ?').get(B, 8112).points, 5);

  await bot.runCommand(A, { id: 8111, username: 'viewer-a' }, '!shop');
  assert.match(sent.at(-1).content, new RegExp(`${rewardId}\\. درخواست آهنگ — 15 امتیاز`));
  await bot.runCommand(A, { id: 8111, username: 'viewer-a' }, `!buy ${rewardId}`);
  assert.match(sent.at(-1).content, /درخواست «درخواست آهنگ» ثبت شد/);
  assert.equal(db.prepare('SELECT points FROM users WHERE channel_id = ? AND kick_user_id = ?').get(A, 8111).points, 25);

  const list = await request('GET', '/api/rewards', sessions[A]);
  const redemption = jsonBody(list).redemptions[0];
  assert.equal(redemption.status, 'pending');
  assert.equal(redemption.cost_points, 15);
  const crossChannelRefund = await request('POST', `/api/rewards/redemptions/${redemption.id}/status`, sessions[B], { status: 'cancelled' });
  assert.equal(crossChannelRefund.status, 404);

  const cancelled = await request('POST', `/api/rewards/redemptions/${redemption.id}/status`, sessions[A], { status: 'cancelled' });
  assert.equal(cancelled.status, 200);
  const duplicateCancel = await request('POST', `/api/rewards/redemptions/${redemption.id}/status`, sessions[A], { status: 'cancelled' });
  assert.equal(duplicateCancel.status, 409);
  assert.equal(db.prepare('SELECT points FROM users WHERE channel_id = ? AND kick_user_id = ?').get(A, 8111).points, 40);
  assert.deepEqual(db.prepare("SELECT type, delta FROM point_transactions WHERE channel_id = ? AND kick_user_id = ? ORDER BY id").all(A, 8111), [
    { type: 'redeem', delta: -15 }, { type: 'refund', delta: 15 },
  ]);
});

test('موجودی فروشگاه: خرید آخر موجودی را صفر می‌کند، خرید بعدی رد می‌شود و لغو موجودی را برمی‌گرداند', async () => {
  const rewards = require('./rewards');
  const created = await request('POST', '/api/rewards', sessions[A], {
    name: 'آیتم محدود', description: 'فقط یکی', cost_points: 10, stock: 1,
  });
  assert.equal(created.status, 200);
  const rewardId = jsonBody(created).id;
  assert.equal(jsonBody(await request('GET', '/api/rewards', sessions[A])).items.find((i) => i.id === rewardId).stock, 1);

  await bot.runCommand(A, { id: 8111, username: 'viewer-a' }, `!buy ${rewardId}`);
  assert.match(sent.at(-1).content, /درخواست «آیتم محدود» ثبت شد/);
  assert.equal(db.prepare('SELECT stock FROM reward_items WHERE id = ?').get(rewardId).stock, 0);
  assert.equal(db.prepare('SELECT points FROM users WHERE channel_id = ? AND kick_user_id = ?').get(A, 8111).points, 30);

  // Stock is 0: the next buy is refused and no points move.
  await bot.runCommand(A, { id: 8111, username: 'viewer-a' }, `!buy ${rewardId}`);
  assert.match(sent.at(-1).content, /موجودی این جایزه تمام شده است/);
  assert.equal(db.prepare('SELECT points FROM users WHERE channel_id = ? AND kick_user_id = ?').get(A, 8111).points, 30);

  // Cancelling the pending redemption refunds the points AND the stock.
  const redemption = jsonBody(await request('GET', '/api/rewards', sessions[A])).redemptions[0];
  const cancelled = await request('POST', `/api/rewards/redemptions/${redemption.id}/status`, sessions[A], { status: 'cancelled' });
  assert.equal(cancelled.status, 200);
  assert.equal(db.prepare('SELECT stock FROM reward_items WHERE id = ?').get(rewardId).stock, 1);
  assert.equal(db.prepare('SELECT points FROM users WHERE channel_id = ? AND kick_user_id = ?').get(A, 8111).points, 40);

  // Buy again, then mark it used (fulfilled); a second use is rejected.
  await bot.runCommand(A, { id: 8111, username: 'viewer-a' }, `!buy ${rewardId}`);
  const second = jsonBody(await request('GET', '/api/rewards', sessions[A])).redemptions[0];
  rewards.useRedemption(A, second.id);
  assert.equal(db.prepare('SELECT status FROM reward_redemptions WHERE id = ?').get(second.id).status, 'fulfilled');
  assert.throws(() => rewards.useRedemption(A, second.id), /قبلاً تعیین تکلیف/);
  assert.throws(() => rewards.setStock(A, rewardId, -1), /موجودی/);
  assert.equal(rewards.setStock(A, rewardId, null), null);
});

test('فروشگاه هزینه‌ی نامعتبر و خرید بدون امتیاز کافی را نمی‌پذیرد', async () => {
  const invalid = await request('POST', '/api/rewards', sessions[A], { name: 'نامعتبر', cost_points: 0 });
  assert.equal(invalid.status, 400);
  const expensive = await request('POST', '/api/rewards', sessions[B], { name: 'گران', cost_points: 20 });
  assert.equal(expensive.status, 200);
  const rewardId = jsonBody(expensive).id;
  await bot.runCommand(B, { id: 8112, username: 'viewer-b' }, `!buy ${rewardId}`);
  assert.match(sent.at(-1).content, /امتیاز کافی نیست/);
  assert.equal(db.prepare('SELECT points FROM users WHERE channel_id = ? AND kick_user_id = ?').get(B, 8112).points, 5);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM reward_redemptions WHERE channel_id = ?').get(B).count, 0);
});

test('stored shop options apply to purchases and a disabled reward cannot be bought', () => {
  const store = require('./rewards');
  const id = store.create(A, { name: 'آزمون', cost_points: 1, maxPerUser: 1, iconKey: 'gift', category: 'تعامل چت' });
  store.update(A, id, { name: 'آزمون دوم' });
  const row = store.list(A).items.find(item => item.id === id);
  assert.equal(row.iconKey, 'gift');
  assert.equal(row.maxPerUser, 1);
  db.prepare('UPDATE users SET points = 10 WHERE channel_id = ? AND kick_user_id = ?').run(A, 8111);
  store.purchase(A, 8111, 'fixture-pb', id);
  assert.throws(() => store.purchase(A, 8111, 'fixture-pb', id), /سقف/);
  store.update(A, id, { enabled: false });
  assert.throws(() => store.purchase(A, 8111, 'fixture-pb', id), /بسته/);
});
