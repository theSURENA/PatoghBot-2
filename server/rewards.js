const db = require('./db');
const { httpError } = require('./errors');

function itemInput(body, current = {}) {
  const name = String(body.name ?? current.name ?? '').trim().slice(0, 80);
  const description = String(body.description ?? current.description ?? '').trim().slice(0, 300);
  const cost = Number(body.cost_points ?? current.cost_points);
  if (!name || !Number.isSafeInteger(cost) || cost < 1) throw httpError(400, 'نام جایزه و هزینه‌ی معتبر بر پایه‌ی امتیاز لازم است');
  return { name, description, cost };
}

function list(channelId) {
  return {
    items: db.prepare('SELECT id, name, description, cost_points, enabled FROM reward_items WHERE channel_id = ? ORDER BY id').all(channelId)
      .map((item) => ({ ...item, enabled: !!item.enabled })),
    redemptions: db.prepare('SELECT id, kick_user_id, username, reward_name, cost_points, status, created_at FROM reward_redemptions WHERE channel_id = ? ORDER BY id DESC LIMIT 50').all(channelId),
  };
}

function create(channelId, body) {
  const item = itemInput(body || {});
  const result = db.prepare('INSERT INTO reward_items (channel_id, name, description, cost_points, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(channelId, item.name, item.description, item.cost, Date.now());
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
  db.prepare('UPDATE reward_items SET name = ?, description = ?, cost_points = ? WHERE id = ? AND channel_id = ?')
    .run(item.name, item.description, item.cost, itemId, channelId);
}

function disable(channelId, itemId) {
  const result = db.prepare('UPDATE reward_items SET enabled = 0 WHERE id = ? AND channel_id = ?').run(itemId, channelId);
  if (!result.changes) throw httpError(404, 'جایزه پیدا نشد');
}

function purchase(channelId, userId, username, itemId) {
  const item = db.prepare('SELECT id, name, cost_points FROM reward_items WHERE id = ? AND channel_id = ? AND enabled = 1').get(itemId, channelId);
  if (!item) throw httpError(404, 'شماره‌ی جایزه پیدا نشد یا فروش آن بسته است');
  const now = Date.now();
  const createRedemption = db.transaction(() => {
    const user = db.prepare('SELECT points FROM users WHERE channel_id = ? AND kick_user_id = ?').get(channelId, userId);
    if (!user) throw httpError(409, 'برای خرید، ابتدا در چت امتیاز بگیرید');
    if (user.points < item.cost_points) throw httpError(409, `امتیاز کافی نیست؛ هزینه ${item.cost_points} امتیاز است`);
    db.prepare('UPDATE users SET points = points - ? WHERE channel_id = ? AND kick_user_id = ? AND points >= ?')
      .run(item.cost_points, channelId, userId, item.cost_points);
    const redemption = db.prepare(`INSERT INTO reward_redemptions (channel_id, reward_id, kick_user_id, username, reward_name, cost_points, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)`).run(channelId, item.id, userId, username, item.name, item.cost_points, now, now);
    db.prepare('INSERT INTO point_transactions (channel_id, kick_user_id, delta, type, note, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(channelId, userId, -item.cost_points, 'redeem', item.name, now);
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
    if (status === 'cancelled') {
      db.prepare('UPDATE users SET points = points + ? WHERE channel_id = ? AND kick_user_id = ?')
        .run(row.cost_points, channelId, row.kick_user_id);
      db.prepare('INSERT INTO point_transactions (channel_id, kick_user_id, delta, type, note, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(channelId, row.kick_user_id, row.cost_points, 'refund', row.reward_name, Date.now());
    }
    db.prepare('UPDATE reward_redemptions SET status = ?, updated_at = ? WHERE id = ? AND channel_id = ?')
      .run(status, Date.now(), redemptionId, channelId);
  });
  changeStatus();
}

module.exports = { list, create, update, disable, purchase, setRedemptionStatus };
