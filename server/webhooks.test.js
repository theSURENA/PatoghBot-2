const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { verifyWithPem } = require('./webhooks');

// The same signing that Kick does: RSASSA-PKCS1-v1_5 over SHA-256 of "id.timestamp.body".
const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = publicKey.export({ type: 'spki', format: 'pem' });
const body = Buffer.from(JSON.stringify({ message_id: 'abc', content: 'سلام' }));
const sig = (id, ts) => crypto.sign('sha256', Buffer.concat([Buffer.from(`${id}.${ts}.`), body]), privateKey).toString('base64');

test('امضای درست پذیرفته می‌شود', () => {
  assert.equal(verifyWithPem(pem, 'evt-1', '2026-12-06T10:00:00Z', body, sig('evt-1', '2026-12-06T10:00:00Z')), true);
});

test('امضای غلط رد می‌شود', () => {
  assert.equal(verifyWithPem(pem, 'evt-1', '2026-12-06T10:00:00Z', body, 'AAAA'), false);
});

test('بدنه‌ی دست‌کاری‌شده با همان امضا رد می‌شود', () => {
  const other = Buffer.from(JSON.stringify({ message_id: 'abc', content: 'تغییر' }));
  assert.equal(verifyWithPem(pem, 'evt-1', '2026-12-06T10:00:00Z', other, sig('evt-1', '2026-12-06T10:00:00Z')), false);
});

test('شناسه‌ی دیگر با همان امضا رد می‌شود', () => {
  assert.equal(verifyWithPem(pem, 'evt-2', '2026-12-06T10:00:00Z', body, sig('evt-1', '2026-12-06T10:00:00Z')), false);
});

test('کلید دیگر با همان امضا رد می‌شود', () => {
  const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey.export({ type: 'spki', format: 'pem' });
  assert.equal(verifyWithPem(other, 'evt-1', '2026-12-06T10:00:00Z', body, sig('evt-1', '2026-12-06T10:00:00Z')), false);
});
