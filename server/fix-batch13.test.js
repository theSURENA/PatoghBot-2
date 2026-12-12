// Batch 13 — sidebar/timers, Jalali periods, doubled donations, slim overview.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-batch13-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const db = require('./db');
const reports = require('./reports');
const donofa = require('./donofa');

const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

test('Jalali month: 21 Azar starts 1 Azar Tehran midnight, not Dec 1', () => {
  const now = Date.parse('2026-12-12T12:00:00+03:30'); // 21 Azar 1405
  assert.deepEqual(reports.jalaliParts(now), { day: 21, monthName: 'آذر', year: 1405 });
  assert.equal(reports.periodStart('month', now), Date.parse('2026-11-22T00:00:00+03:30'));
  assert.equal(reports.periodLabel('month', now), 'این ماه شمسی (آذر)');
});

test('Jalali month boundary: last minute of Aban vs first of Azar', () => {
  const lastAban = Date.parse('2026-11-21T23:59:00+03:30'); // 30 Aban
  assert.equal(reports.jalaliParts(lastAban).monthName, 'آبان');
  assert.equal(reports.periodStart('month', lastAban), Date.parse('2026-10-23T00:00:00+03:30'));
  const firstAzar = Date.parse('2026-11-22T00:01:00+03:30'); // 1 Azar
  assert.equal(reports.jalaliParts(firstAzar).day, 1);
  assert.equal(reports.periodStart('month', firstAzar), Date.parse('2026-11-22T00:00:00+03:30'));
  // Nowruz boundary: 1 Farvardin 1406 = 21 Mar 2027.
  const nowruz = Date.parse('2027-03-21T10:00:00+03:30');
  assert.equal(reports.jalaliParts(nowruz).monthName, 'فروردین');
  assert.equal(reports.periodStart('month', nowruz), Date.parse('2027-03-21T00:00:00+03:30'));
});

test('week starts Saturday Tehran', () => {
  const sat = Date.parse('2026-12-12T12:00:00+03:30'); // Saturday
  assert.equal(reports.periodStart('week', sat), Date.parse('2026-12-12T00:00:00+03:30'));
  const fri = Date.parse('2026-12-11T12:00:00+03:30'); // Friday
  assert.equal(reports.periodStart('week', fri), Date.parse('2026-12-05T00:00:00+03:30'));
  assert.equal(reports.periodLabel('week', sat), 'این هفته (از شنبه)');
});

test('topDonators month uses Jalali boundary', () => {
  const C = 9501;
  const now = Date.now();
  db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)')
    .run(C, 'fictional-chan', 'fictional-chan', now);
  const ins = db.prepare('INSERT INTO donations (channel_id, external_id, donor, amount, message, created_at, time_known) VALUES (?, ?, ?, ?, ?, ?, 1)');
  // Relative to the real Jalali month start: one just inside, one just before.
  const start = reports.periodStart('month', now);
  ins.run(C, 'ext-inside', 'InsideDonor', 100000, '', start + 1000);
  ins.run(C, 'ext-before', 'BeforeDonor', 200000, '', start - 1000);
  const month = reports.topDonators(C, { limit: 5, period: 'month' });
  assert.deepEqual(month.items.map((i) => i.donor), ['InsideDonor']);
  assert.match(month.period_label, /این ماه شمسی/);
  const all = reports.topDonators(C, { limit: 5, period: 'all' });
  assert.equal(all.items.length, 2);
});

test('public page parse: same donation embedded twice (id + no id) counts once', () => {
  const one = (extra) => `{"donorName":"Fictional Donor","amount":50000,"message":"hi","createdAt":"2026-12-01T10:00:00.000Z","currency":"IRT","status":"paid"${extra}}`;
  const html = `<script>self.__next_f.push([1,"${one(',"id":123').replace(/"/g, '\\"')} ${one('').replace(/"/g, '\\"')} ${one(',"id":123').replace(/"/g, '\\"')}"])</script>`;
  const parsed = donofa.parsePublicPage(html);
  assert.ok(parsed);
  assert.equal(parsed.donations.length, 1);
  assert.equal(parsed.donations[0].amount, 50000);
});

test('sidebar flat: no group headers, timers entry right after commands', () => {
  const html = read('public/dashboard.html');
  assert.ok(!html.includes('nav-group'), 'no group headers');
  const nav = /<nav class="tabs" id="dashNav"[\s\S]*?<\/nav>/.exec(html)[0];
  assert.ok(nav.indexOf('#commands') < nav.indexOf('#timers'));
  assert.ok(nav.indexOf('#timers') < nav.indexOf('#songs'));
  // Timers is its own section, not buried inside commands.
  assert.match(html, /<section class="dsec" id="timers" hidden>/);
  const commandsSec = /<section class="dsec" id="commands"[\s\S]*?<section class="dsec" id="timers"/.exec(html)[0];
  assert.ok(!commandsSec.includes('id="timerList"'), 'timers not inside commands');
});

test('overview slim: small bot pill, conn card hidden by default', () => {
  const html = read('public/dashboard.html');
  assert.ok(!html.includes('bot-power-card'));
  assert.match(html, /class="bot-power-row" id="botPowerCard"/);
  assert.match(html, /id="dashConnCard" hidden/);
  const js = read('public/js/dashboard.js');
  assert.match(js, /connCard\.hidden = !setup \|\| !!setup\.complete/);
  assert.match(html, /dashboard\.js\?v=27/);
  assert.match(html, /app\.css\?v=28/);
});
