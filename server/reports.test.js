const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Stream reports aggregate a finished session from sessions, chat, events, donations and viewer samples;
// the week strip sums minutes live per Tehran day.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-reports-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const db = require('./db');
const reports = require('./reports');

const C = 6001;
const now = Date.now();
const start = now - 2 * 3600e3;
const end = now - 1 * 3600e3;
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(C, 'rep', 'rep', 't', now + 3600e3, now);
const s = db.prepare('INSERT INTO stream_sessions (channel_id, started_at, ended_at, peak_viewers) VALUES (?, ?, ?, ?)')
  .run(C, start, end, 120);
db.prepare('INSERT INTO viewer_samples (channel_id, at, viewers) VALUES (?, ?, ?)').run(C, start + 600e3, 80);
db.prepare('INSERT INTO viewer_samples (channel_id, at, viewers) VALUES (?, ?, ?)').run(C, start + 1200e3, 100);
db.prepare('INSERT INTO chat_messages (id, channel_id, sender_id, username, content, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run('m1', C, 1, 'a', 'hi', start + 1000);
db.prepare('INSERT INTO chat_messages (id, channel_id, sender_id, username, content, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run('m2', C, 2, 'b', 'hi', start + 2000);
db.prepare("INSERT INTO events (channel_id, type, username, created_at) VALUES (?, 'follow', 'f1', ?)").run(C, start + 3000);
db.prepare("INSERT INTO events (channel_id, type, username, created_at) VALUES (?, 'sub', 's1', ?)").run(C, start + 4000);
db.prepare("INSERT INTO donations (channel_id, external_id, donor, amount, created_at) VALUES (?, 'd1', 'd', 25000, ?)").run(C, start + 5000);

test('گزارش جلسه‌ی تمام‌شده همه‌ی شمارنده‌ها را درست می‌دهد', () => {
  const [r] = reports.reportsOf(C);
  assert.equal(r.id, s.lastInsertRowid);
  assert.equal(r.live, false);
  assert.equal(r.duration_sec, 3600);
  assert.equal(r.peak_viewers, 120);
  assert.equal(r.avg_viewers, 90);
  assert.equal(r.chat, 2);
  assert.equal(r.chatters, 2);
  assert.equal(r.follows, 1);
  assert.equal(r.subs, 1);
  assert.equal(r.donations, 1);
  assert.equal(r.donations_total, 25000);
});

test('نوار هفته ۷ روز برمی‌گرداند و دقیقه‌های زنده‌ی روز جلسه درست است', () => {
  const week = reports.weekStrip(C);
  assert.equal(week.length, 7);
  // The fixture session is "2h–1h ago": when the suite runs 00:00–02:00
  // Tehran it falls on the previous Tehran day, so find the bucket that
  // actually holds it instead of assuming it is always the last one.
  const day = week.find((d) => d.chat >= 2);
  assert.ok(day, 'week strip must contain the session day');
  assert.equal(day.donations_total, 25000);
  assert.equal(day.minutes > 0, true);
});
