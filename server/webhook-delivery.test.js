const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Handler-level tests: missing headers, a valid event, a tampered event and a duplicate delivery.
// Kick's public key is served by a stub, and the database is a temporary file.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-webhook-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = publicKey.export({ type: 'spki', format: 'pem' });
let keyFetches = 0;
globalThis.fetch = async (url) => {
  if (String(url).includes('/public-key')) {
    keyFetches += 1;
    return { ok: true, status: 200, json: async () => ({ data: { public_key: pem } }) };
  }
  return { ok: true, status: 200, json: async () => ({}) };
};

const db = require('./db');
const { handle } = require('./webhooks');

function delivery(id, body, { ts = new Date().toISOString(), sigOverride = null } = {}) {
  const buf = Buffer.from(JSON.stringify(body));
  const sig = sigOverride || crypto.sign('sha256', Buffer.concat([Buffer.from(`${id}.${ts}.`), buf]), privateKey).toString('base64');
  const headers = {
    'Kick-Event-Message-Id': id,
    'Kick-Event-Message-Timestamp': ts,
    'Kick-Event-Signature': sig,
    'Kick-Event-Type': 'livestream.status.updated',
  };
  return { get: (h) => headers[h], body: buf };
}

function response() {
  const r = { code: 200 };
  r.status = (c) => { r.code = c; return r; };
  r.end = () => r;
  return r;
}

// broadcaster 999 has no channel here, so a verified event is accepted and then ignored.
const body = { broadcaster: { user_id: 999 }, is_live: true };

test('هدر امضا نداشته باشد: ۴۰۱', async () => {
  const res = response();
  await handle({ get: () => undefined, body: Buffer.alloc(0) }, res);
  assert.equal(res.code, 401);
});

test('رویداد با امضای درست: ۲۰۴ و ثبت شناسه', async () => {
  const res = response();
  await handle(delivery('evt-valid-1', body), res);
  assert.equal(res.code, 204);
  assert.ok(db.prepare('SELECT 1 FROM processed_webhooks WHERE message_id = ?').get('evt-valid-1'));
});

test('رویداد با امضای غلط: ۴۰۱ و ثبت نمی‌شود', async () => {
  const res = response();
  await handle(delivery('evt-bad-1', body, { sigOverride: 'AAAA' }), res);
  assert.equal(res.code, 401);
  assert.equal(db.prepare('SELECT 1 FROM processed_webhooks WHERE message_id = ?').get('evt-bad-1'), undefined);
});

test('رویداد تکراری: ۲۰۴ و بدون پردازش دوباره', async () => {
  const before = keyFetches;
  const res = response();
  await handle(delivery('evt-valid-1', body), res);
  assert.equal(res.code, 204);
  assert.equal(keyFetches, before, 'a duplicate must not fetch or verify again');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM processed_webhooks WHERE message_id = ?').get('evt-valid-1').n, 1);
});

test('امضای قدیمی‌تر از ۵ دقیقه: ۴۰۱', async () => {
  const old = new Date(Date.now() - 10 * 60e3).toISOString();
  const res = response();
  await handle(delivery('evt-old-1', body, { ts: old }), res);
  assert.equal(res.code, 401);
});
