const test = require('node:test');
const assert = require('node:assert/strict');
const { normalize, containsBanned } = require('./persian');

test('ك ي ى به شکل فارسی تبدیل می‌شوند', () => {
  assert.equal(normalize('كتاب يك ى'), 'کتاب یک ی');
});

test('ارقام فارسی و عربی به لاتین تبدیل می‌شوند', () => {
  assert.equal(normalize('۱۲۳ ٤٥٦'), '123 456');
});

test('کشیده و نویسه‌های نامرئی حذف می‌شوند', () => {
  assert.equal(normalize('سـلام\u200Cدوست'), 'سلامدوست');
});

test('حروف جداشده با فاصله، نقطه یا خط تیره پیدا می‌شوند', () => {
  assert.equal(containsBanned('ک ل ا س', ['کلاس']), true);
  assert.equal(containsBanned('ک.ل.ا.س', ['کلاس']), true);
  assert.equal(containsBanned('ك-ل-ا-س', ['کلاس']), true);
});

test('متن عادی بدون کلمه‌ی ممنوع پیدا نمی‌شود', () => {
  assert.equal(containsBanned('سلام، امروز بازی خوبی بود', ['کلاس']), false);
});

test('فهرست خالی هیچ‌چیز را پیدا نمی‌کند', () => {
  assert.equal(containsBanned('هر متنی', []), false);
});
