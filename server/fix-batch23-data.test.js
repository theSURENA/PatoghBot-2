// Batch 23: dashboard data correctness + top-donor periods + directory
// exclusion. Fixtures are fictional; the excluded slug is the owner's own
// channel per his 2026-12-13 order.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-b23-'));
process.env.DB_PATH = path.join(dir, 'test.db');
process.env.PATOGH_DIRECTORY_SYNC = 'off';

const db = require('./db');
const reports = require('./reports');
const directory = require('./streamer-directory');

const C = 23001;
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(C, 'chan23', 'chan23', 't', now + 3600e3, now);
// Donations: today 100k + 50k (same donor), yesterday 70k, 40 days ago 900k.
const ins = db.prepare('INSERT INTO donations (channel_id, external_id, donor, amount, message, created_at) VALUES (?, ?, ?, ?, ?, ?)');
// «امروز» یعنی امروز تهران؛ نزدیک نیمه‌شب، یک ساعت قبل دیروز است و تست
// می‌شکست. زمان‌ها را داخل امروز تهران نگه دار.
const tehran = new Date(now + 3.5 * 3600e3);
const sinceMidnight = ((tehran.getUTCHours() * 60 + tehran.getUTCMinutes()) * 60 + tehran.getUTCSeconds()) * 1000;
const ago = (ms) => now - Math.min(ms, Math.max(1000, sinceMidnight - 1000));
ins.run(C, 'a1', 'حامی الف', 100000, '', ago(3600e3));
ins.run(C, 'a2', 'حامی الف', 50000, '', ago(1800e3));
ins.run(C, 'b1', 'حامی ب', 70000, '', now - 26 * 3600e3);
ins.run(C, 'c1', 'حامی ج', 900000, '', now - 40 * 24 * 3600e3);
db.prepare('INSERT INTO chat_messages (id, channel_id, sender_id, username, content, is_command, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
  .run('m1', C, 1, 'u1', '!دلار', 1, ago(600e3));
db.prepare('INSERT INTO chat_messages (id, channel_id, sender_id, username, content, is_command, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
  .run('m2', C, 2, 'u2', 'درود', 0, ago(300e3));

test('برترین حامیان با دوره‌ی امروز فقط دونیت امروز را می‌شمارد', () => {
  const today = reports.topDonators(C, { limit: 5, period: 'today' });
  assert.equal(today.period, 'today');
  assert.equal(today.items.length, 1);
  assert.equal(today.items[0].total, 150000);
  assert.equal(today.items[0].count, 2);
});

test('برترین حامیان همه‌ی دوره‌ها جمع کل را می‌دهد', () => {
  const all = reports.topDonators(C, { limit: 5, period: 'all' });
  assert.equal(all.items[0].total, 900000);
  const month = reports.topDonators(C, { limit: 5, period: 'month' });
  assert.ok(month.items.every((d) => d.total < 900000), '40-day-old donation must not be in Jalali month');
});

test('آمار داشبورد از ردیف واقعی می‌آید نه داده نمایشی', () => {
  const s = reports.dashboardStats(C, { followers: 211 });
  assert.equal(s.today.donationsTotal, 150000);
  assert.equal(s.today.messages, 2);
  assert.equal(s.today.commandsRun, 1);
  assert.equal(s.today.followers, 211);
  assert.equal(s.dailySeries.length, 7);
  assert.equal(s.monthlyDonations.length, 4);
  const monthSum = s.monthlyDonations.reduce((a, w) => a + w.amount, 0);
  assert.equal(monthSum, s.month.donationsTotal);
});

test('کانال مالک از دایرکتوری حذف و دوباره اضافه نمی‌شود', () => {
  assert.equal(directory.isExcluded('thesurena'), true);
  directory.upsertKickLive([
    { slug: 'thesurena', display_name: 'owner', avatar_url: null, viewers: 10, category: null, title: null },
    { slug: 'fictional_chan', display_name: 'Fictional', avatar_url: null, viewers: 5, category: null, title: null },
  ]);
  assert.equal(directory.upsertTwitchFarsiEntry(
    { tf_slug: 'thesurena', display_name: 'owner', avatar_url: null, profile_url: 'https://twitchfarsi.com/thesurena', followers: 1 },
    { kick: 'https://kick.com/thesurena' },
  ), null);
  const list = directory.listDirectory({});
  assert.ok(!list.items.some((i) => i.slug === 'thesurena'));
  assert.ok(list.items.some((i) => i.slug === 'fictional_chan'));
  const parsed = directory.parseKickLivestreams({ data: { livestreams: [
    { language: 'fa', channel: { slug: 'thesurena', username: 'owner' }, viewer_count: 1 },
    { language: 'fa', channel: { slug: 'fictional_chan', username: 'Fictional' }, viewer_count: 2 },
  ] } });
  assert.deepEqual(parsed.map((i) => i.slug), ['fictional_chan']);
});
