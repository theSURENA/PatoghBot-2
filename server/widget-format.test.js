const test = require('node:test');
const assert = require('node:assert/strict');
const { digits, formatNumber, formatAmount, formatDateTime } = require('../public/widget-engine/format.mjs');

test('widget numbers localize mixed digit sets and separators', () => {
  assert.equal(digits('۶٠0 × ۱۲0'), '۶۰۰ × ۱۲۰');
  assert.equal(digits('۶٠0 × ۱۲0', 'en'), '600 × 120');
  assert.equal(formatNumber(1024.5), '۱٬۰۲۴٫۵');
  assert.equal(formatNumber(1024.5, 'en'), '1,024.5');
  assert.equal(formatNumber(0), '۰');
  assert.equal(formatNumber(null), '—');
});

test('widget money uses tomans by default and compacts only at ten billion', () => {
  assert.equal(formatAmount({ value: 1000 }), '۱٬۰۰۰ تومان');
  assert.equal(formatAmount({ value: 10001, currency: 'IRR' }), '۱٬۰۰۰٫۱ تومان');
  assert.equal(formatAmount({ value: 9_999_999_999, currency: 'IRT' }), '۹٬۹۹۹٬۹۹۹٬۹۹۹ تومان');
  assert.equal(formatAmount({ value: 10_000_000_000 }), '۱۰ میلیارد تومان');
  assert.equal(formatAmount({ value: 12_000_000_000 }), '۱۲ میلیارد تومان');
  assert.equal(formatAmount({ value: 12_500_000_000 }, 'en'), '12.5 میلیارد تومان');
});

test('foreign amounts use only a conversion captured with the event', () => {
  const amount = { currency: 'USD', value: 10.25 };
  assert.equal(formatAmount(amount), '۱۰٫۲۵ دلار');
  assert.equal(formatAmount({ ...amount, convertedIrt: 512_500 }, 'en'), '10.25 دلار (معادل 512,500 تومان)');
  assert.equal(formatAmount({ value: 0.00000001, currency: 'CRYPTO' }), '۰٫۰۰۰۰۰۰۰۱ رمزارز');
  assert.equal(formatAmount({ value: 2, currency: 'EUR', convertedIrt: null }), '۲ یورو');
  assert.equal(formatAmount({ value: 3, currency: 'unknown' }), '—');
  assert.equal(formatAmount({ value: NaN }), '—');
  assert.equal(formatAmount(), '—');
});

test('Jalali dates follow the specified zone across leap day and Nowruz', () => {
  assert.equal(formatDateTime('2026-12-17T18:10:00Z'), '۱۴۰۵/۰۹/۲۶ — ۲۱:۴۰');
  assert.equal(formatDateTime('2024-03-19T20:30:00Z'), '۱۴۰۳/۰۱/۰۱ — ۰۰:۰۰');
  const nowruz = Date.parse('2025-03-20T20:30:00Z');
  assert.equal(formatDateTime(nowruz - 1, 'en'), '1403/12/30 — 23:59');
  assert.equal(formatDateTime(nowruz, 'en'), '1404/01/01 — 00:00');
  assert.equal(formatDateTime(nowruz, 'en', 'UTC'), '1403/12/30 — 20:30');
  assert.equal(formatDateTime(nowruz, 'en', 'Unknown/Area'), '1404/01/01 — 00:00');
  assert.equal(formatDateTime(null), '—');
  assert.equal(formatDateTime('invalid'), '—');
});

test('chat clock shows a stable 24-hour HH:mm using chosen numerals and zone', () => {
  const instant = '2026-12-30T20:34:20Z';
  assert.equal(formatDateTime(instant, 'fa', 'Asia/Tehran', true), '۰۰:۰۴');
  assert.equal(formatDateTime(Date.parse(instant), 'en', 'UTC', true), '20:34');
  assert.equal(formatDateTime(instant, 'en', 'Unknown/Area', true), '00:04');
  assert.equal(formatDateTime(null, 'fa', 'Asia/Tehran', true), '—');
  assert.equal(formatDateTime('invalid', 'en', 'UTC', true), '—');
});
