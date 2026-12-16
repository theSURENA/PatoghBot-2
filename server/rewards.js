const db = require('./db');
const { httpError } = require('./errors');

// Stock lives on reward_items as an optional column (NULL = unlimited).
// Added here, not in db.js, so the shop owns its own migration.
if (!db.prepare('PRAGMA table_info(reward_items)').all().some((c) => c.name === 'stock')) {
  db.exec('ALTER TABLE reward_items ADD COLUMN stock INTEGER');
}

// Null limits preserve the purchase rules for pre-existing rewards.
if (!db.prepare('PRAGMA table_info(reward_items)').all().some(c => c.name === 'shop_options')) {
  db.exec('ALTER TABLE reward_items ADD COLUMN shop_options TEXT');
}

function shopOptions(body, current = {}) {
  const options = { ...current };
  for (const field of ['category', 'iconKey']) {
    if (body[field] === undefined) continue;
    if (typeof body[field] !== 'string' || body[field].length > 60) throw httpError(400, 'مشخصات جایزه معتبر نیست');
    options[field] = body[field];
  }
  if (body.maxPerUser !== undefined) {
    if (!Number.isSafeInteger(body.maxPerUser) || body.maxPerUser < 1) throw httpError(400, 'سقف خرید معتبر نیست');
    options.maxPerUser = body.maxPerUser;
  }
  return JSON.stringify(options);
}

function itemInput(body, current = {}) {
  if (String(body.name || '').trim().length > 80 || String(body.description || '').trim().length > 300)
    throw httpError(400, 'نام جایزه حداکثر ۸۰ و توضیح حداکثر ۳۰۰ نویسه است');
  const name = String(body.name ?? current.name ?? '').trim().slice(0, 80);
  const description = String(body.description ?? current.description ?? '').trim().slice(0, 300);
  const cost = Number(body.cost_points ?? current.cost_points);
  if (!name || !Number.isSafeInteger(cost) || cost < 1) throw httpError(400, 'نام جایزه و هزینه‌ی معتبر بر پایه‌ی سکه لازم است');
  return { name, description, cost };
}

// Stock: null/undefined = unlimited; otherwise a non-negative integer.
function parseStock(value, current = null) {
  if (value === undefined) return current;
  if (value === null || value === '') return null;
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 0) throw httpError(400, 'موجودی باید عدد صحیح صفر یا بیشتر باشد');
  return n;
}

function list(channelId) {
  return {
    items: db.prepare('SELECT id, name, description, cost_points, stock, enabled, shop_options FROM reward_items WHERE channel_id = ? ORDER BY id').all(channelId)
      .map(({ shop_options, ...item }) => ({ ...item, ...JSON.parse(shop_options || '{}'), enabled: !!item.enabled })),
    redemptions: db.prepare('SELECT id, kick_user_id, username, reward_name, cost_points, status, created_at FROM reward_redemptions WHERE channel_id = ? ORDER BY id DESC LIMIT 50').all(channelId),
  };
}

function create(channelId, body) {
  const item = itemInput(body || {});
  const stock = parseStock(body?.stock, null);
  const result = db.prepare('INSERT INTO reward_items (channel_id, name, description, cost_points, stock, shop_options, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(channelId, item.name, item.description, item.cost, stock, shopOptions(body), Date.now());
  return result.lastInsertRowid;
}

function update(channelId, itemId, body) {
  const current = db.prepare('SELECT * FROM reward_items WHERE id = ? AND channel_id = ?').get(itemId, channelId);
  if (!current) throw httpError(404, 'جایزه پیدا نشد');
  if (Object.keys(body || {}).length === 1 && typeof body.enabled === 'boolean') {
    db.prepare('UPDATE reward_items SET enabled = ? WHERE id = ? AND channel_id = ?').run(body.enabled ? 1 : 0, itemId, channelId);
    return;
  }
  const item = itemInput(body || {}, current);
  const stock = parseStock(body?.stock, current.stock ?? null);
  db.prepare('UPDATE reward_items SET name = ?, description = ?, cost_points = ?, stock = ?, shop_options = ? WHERE id = ? AND channel_id = ?')
    .run(item.name, item.description, item.cost, stock, shopOptions(body, JSON.parse(current.shop_options || "{}")), itemId, channelId);
}

// Change only the stock of an item (null = unlimited). Returns the new stock.
function setStock(channelId, itemId, stock) {
  const current = db.prepare('SELECT * FROM reward_items WHERE id = ? AND channel_id = ?').get(itemId, channelId);
  if (!current) throw httpError(404, 'جایزه پیدا نشد');
  const next = parseStock(stock, null);
  db.prepare('UPDATE reward_items SET stock = ? WHERE id = ? AND channel_id = ?').run(next, itemId, channelId);
  return next;
}

function disable(channelId, itemId) {
  const result = db.prepare('UPDATE reward_items SET enabled = 0 WHERE id = ? AND channel_id = ?').run(itemId, channelId);
  if (!result.changes) throw httpError(404, 'جایزه پیدا نشد');
}

function purchase(channelId, userId, username, itemId, input = '') {
  const item = db.prepare('SELECT id, name, cost_points, stock, shop_options FROM reward_items WHERE id = ? AND channel_id = ? AND enabled = 1').get(itemId, channelId);
  if (!item) throw httpError(404, 'شماره‌ی جایزه پیدا نشد یا فروش آن بسته است');
  if (item.stock !== null && item.stock !== undefined && item.stock <= 0) throw httpError(409, 'موجودی این جایزه تمام شده است');
  const now = Date.now();
  const createRedemption = db.transaction(() => {
    const { maxPerUser,iconKey } = JSON.parse(item.shop_options || '{}');
    const speech = iconKey==='mic' ? String(input).trim() : '';
    if (speech.length>180) throw httpError(400,'متن خواندنی باید حداکثر ۱۸۰ نویسه باشد.');
    if (maxPerUser) {
      const { count } = db.prepare(`SELECT COUNT(*) AS count FROM reward_redemptions
        WHERE channel_id = ? AND reward_id = ? AND kick_user_id = ? AND status <> 'cancelled'`)
        .get(channelId, itemId, userId);
      if (count >= maxPerUser) throw httpError(409, 'به سقف خرید این جایزه رسیده‌اید');
    }
    const user = db.prepare('SELECT points FROM users WHERE channel_id = ? AND kick_user_id = ?').get(channelId, userId);
    if (!user) throw httpError(409, 'برای خرید، ابتدا در چت سکه بگیرید');
    if (user.points < item.cost_points) throw httpError(409, `سکه کافی نیست؛ هزینه ${item.cost_points} سکه است`);
    // Re-check stock inside the transaction so two simultaneous buys
    // cannot oversell the last item.
    if (item.stock !== null && item.stock !== undefined) {
      const changed = db.prepare('UPDATE reward_items SET stock = stock - 1 WHERE id = ? AND channel_id = ? AND stock > 0')
        .run(item.id, channelId);
      if (!changed.changes) throw httpError(409, 'موجودی این جایزه تمام شده است');
    }
    db.prepare('UPDATE users SET points = points - ? WHERE channel_id = ? AND kick_user_id = ? AND points >= ?')
      .run(item.cost_points, channelId, userId, item.cost_points);
    const redemption = db.prepare(`INSERT INTO reward_redemptions (channel_id, reward_id, kick_user_id, username, reward_name, cost_points, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)`).run(channelId, item.id, userId, username, item.name, item.cost_points, now, now);
    db.prepare('INSERT INTO point_transactions (channel_id, kick_user_id, delta, type, note, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(channelId, userId, -item.cost_points, 'redeem', item.name, now);
    if (speech) db.prepare('UPDATE reward_redemptions SET speech=? WHERE id=?').run(speech,redemption.lastInsertRowid);
    return { id: redemption.lastInsertRowid, name: item.name, cost_points: item.cost_points };
  });
  return createRedemption();
}

function setRedemptionStatus(channelId, redemptionId, status) {
  if (!['fulfilled', 'cancelled'].includes(status)) throw httpError(400, 'وضعیت خرید معتبر نیست');
  const changeStatus = db.transaction(() => {
    const row = db.prepare('SELECT * FROM reward_redemptions WHERE id = ? AND channel_id = ?').get(redemptionId, channelId);
    if (!row) throw httpError(404, 'خرید پیدا نشد');
    if (row.status !== 'pending') throw httpError(409, 'این خرید قبلاً تعیین تکلیف شده است');
    if (status === 'fulfilled' && row.speech) {
      const actions = require('./redeem-actions');
      const config=actions.validateConfig({steps:[{type:'tts',template:'{input}',duration_ms:12000}]});
      const run=actions.queueRun(channelId,{config,ctx:{input:row.speech,user:row.username,reward:row.reward_name},redemptionId:'shop:'+row.id});
      if (run?.status!=='queued') throw httpError(409,'پخش ثبت نشد. وضعیت ربات را بررسی کنید.');
    }
    if (status === 'cancelled') {
      db.prepare('UPDATE users SET points = points + ? WHERE channel_id = ? AND kick_user_id = ?')
        .run(row.cost_points, channelId, row.kick_user_id);
      db.prepare('INSERT INTO point_transactions (channel_id, kick_user_id, delta, type, note, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(channelId, row.kick_user_id, row.cost_points, 'refund', row.reward_name, Date.now());
      // Give the item back to stock when the purchase is refunded.
      db.prepare('UPDATE reward_items SET stock = stock + 1 WHERE id = ? AND channel_id = ? AND stock IS NOT NULL')
        .run(row.reward_id, channelId);
    }
    db.prepare('UPDATE reward_redemptions SET status = ?, updated_at = ? WHERE id = ? AND channel_id = ?')
      .run(status, Date.now(), redemptionId, channelId);
  });
  changeStatus();
}

// Mark a pending redemption as delivered/used (the streamer handed the
// item over, or the buyer consumed it). Same as status 'fulfilled'.
function fulfillRedemption(channelId, redemptionId) {
  setRedemptionStatus(channelId, redemptionId, 'fulfilled');
}

// Alias the commands agent uses for "use an item": using a bought item is
// fulfilling its redemption.
function useRedemption(channelId, redemptionId) {
  fulfillRedemption(channelId, redemptionId);
}

module.exports = { list, create, update, disable, purchase, setRedemptionStatus, fulfillRedemption, useRedemption, setStock };
