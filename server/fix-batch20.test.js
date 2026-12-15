// Batch 20 — Yalda homepage theme: Tehran date-text logic (before /
// Yalda night / auto-hide after), liquid-glass banner above the hero
// headline, CSS/SVG garland + corners, version pins.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const yalda = require('../public/js/yalda');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

/* Tehran is UTC+03:30 year-round; build instants from Tehran wall time. */
const tehran = (stamp) => new Date(`${stamp}:00+03:30`);

test('yalda: before Yalda night shows پیشاپیش', () => {
  assert.equal(yalda.yaldaState(tehran('2026-12-13T02:35')), 'before');
  assert.equal(yalda.yaldaState(tehran('2026-12-21T15:59')), 'before');
  assert.equal(yalda.yaldaText('before'), 'یلدا پیشاپیش مبارک');
});

test('yalda: Yalda evening through next day shows یلدا مبارک', () => {
  assert.equal(yalda.yaldaState(tehran('2026-12-21T16:00')), 'night');
  assert.equal(yalda.yaldaState(tehran('2026-12-21T23:59')), 'night');
  assert.equal(yalda.yaldaState(tehran('2026-12-22T08:00')), 'night');
  assert.equal(yalda.yaldaText('night'), 'یلدا مبارک');
});

test('yalda: theme hides itself after Yalda and stays off before season', () => {
  assert.equal(yalda.yaldaState(tehran('2026-12-23T00:00')), 'off');
  assert.equal(yalda.yaldaState(tehran('2027-01-15T12:00')), 'off');
  assert.equal(yalda.yaldaState(tehran('2026-12-09T23:59')), 'off');
  assert.equal(yalda.yaldaText('off'), '');
});

test('yalda: state follows Tehran wall clock, not visitor timezone', () => {
  /* 12:30 UTC = 16:00 Tehran on 21 Dec — night begins. */
  assert.equal(yalda.yaldaState(new Date('2026-12-21T12:30:00Z')), 'night');
  assert.equal(yalda.tehranStamp(new Date('2026-12-21T12:30:00Z')), '2026-12-21T16:00');
});

test('yalda: homepage carries banner above headline, garland, corners, pins', () => {
  const html = read('public/index.html');
  assert.ok(html.includes('/css/app.css?v=29'));
  assert.ok(html.includes('/js/yalda.js?v=1'));
  const banner = html.indexOf('id="yaldaTitle"');
  const headline = html.indexOf('id="heroTitle"');
  assert.ok(banner > -1 && headline > banner, 'banner sits above hero headline');
  assert.ok(html.includes('یلدا پیشاپیش مبارک'));
  assert.ok(html.includes('بلندترین شب سال'));
  assert.ok(html.includes('yalda-garland yalda-only'));
  assert.ok(html.includes('yalda-candle yalda-only'));
  assert.ok(html.includes('yalda-melon yalda-only'));
  assert.ok(!/yalda[^"]*https?:\/\//.test(html), 'no external Yalda images');
  const css = read('public/css/app.css');
  assert.ok(css.includes('.yalda-banner{'));
  assert.ok(css.includes('backdrop-filter:blur(22px) saturate(1.7)'));
  assert.ok(css.includes('.yalda-only[hidden]{display:none!important}'));
  const pkg = JSON.parse(read('package.json'));
  assert.ok(pkg.scripts.check.includes('node --check public/js/yalda.js'));
  assert.equal(pkg.scripts.test, 'node scripts/test-server.js');
  const files = require('../scripts/test-server');
  for (const name of ['fix-batch20', 'chatroom', 'emotes', 'monitor-ui']) {
    assert.ok(files.includes('server/' + name + '.test.js'));
  }
});
