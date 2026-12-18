'use strict';
const db = require('./db');
const { periodStart } = require('./reports');
const { donorKey, collapseDonations } = require('./donofa');
const periods = { امروز: 'today', هفته: 'week', ماه: 'month', 'همهٔ زمان‌ها': 'all' };
function boundary(id, period, now = Date.now()) {
  if (period === 'جلسه')
    return (
      db
        .prepare(
          'SELECT started_at FROM stream_sessions WHERE channel_id=? AND ended_at IS NULL ORDER BY started_at DESC LIMIT 1',
        )
        .get(id)?.started_at ?? null
    );
  return periodStart(periods[period], now);
}
function labels(id, o, now = Date.now()) {
  if (!o.label || o.label === 'رویدادهای اخیر') return null;
  const start = boundary(id, o.period, now);
  if (start === null) return [];
  if (o.label === 'تعداد رویدادها')
    return [
      {
        name: 'رویداد',
        count: db
          .prepare('SELECT count(*) n FROM events WHERE channel_id=? AND created_at BETWEEN ? AND ?')
          .get(id, start, now).n,
      },
    ];
  const groups = new Map();
  // Only rows with the same donor, value and provider can be paired by the existing report rules.
  const entries = db
    .prepare(
      'SELECT donor,amount,message,time_known,created_at,source FROM donations WHERE channel_id=? AND created_at BETWEEN ? AND ? ORDER BY created_at DESC,id DESC',
    )
    .iterate(id, start, now);
  for (const item of entries) {
    if (start && item.time_known === 0) continue;
    const key = JSON.stringify([donorKey(item.donor), item.amount, item.source || 'donofa']);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }
  const rows = [...groups.values()].flatMap((group) => collapseDonations(group));
  const amount = rows.reduce((sum, row) => sum + row.amount, 0);
  if (o.label === 'مجموع حمایت') return [{ name: 'مجموع', amount, count: rows.length }];
  const clean = (row) => ({
    name: String(row.donor || 'ناشناس')
      .replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, ' ')
      .slice(0, 42),
    amount: row.amount,
    count: 1,
  });
  if (o.label === 'آخرین حمایت')
    return rows
      .sort((a, b) => b.created_at - a.created_at)
      .slice(0, 1)
      .map(clean);
  if (o.label === 'بزرگ‌ترین حمایت')
    return rows
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 1)
      .map(clean);
  const totals = new Map();
  for (const row of rows) {
    const key = donorKey(row.donor),
      prev = totals.get(key);
    if (!prev) totals.set(key, clean(row));
    else {
      prev.count++;
      prev.amount += row.amount;
    }
  }
  return [...totals.values()].sort((a, b) => b.amount - a.amount || b.count - a.count).slice(0, o.limit);
}
module.exports = { labels, boundary };
