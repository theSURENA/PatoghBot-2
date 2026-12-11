const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-overlay-'));
process.env.DB_PATH = path.join(dir, 'test.db');
const db = require('./db');
const overlay = require('./overlay');
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)').run(101, 'one', 'one', now);
db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)').run(202, 'two', 'two', now);

function addEvent(channelId, type, username) {
  return db.prepare('INSERT INTO events (channel_id, type, username, created_at) VALUES (?, ?, ?, ?)')
    .run(channelId, type, username, now).lastInsertRowid;
}

test('OBS overlay tokens are one-time, hashed, revocable, and channel-isolated', async () => {
  // No-key channel: public-page fallback fetch is stubbed (never real Donofa).
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: false, status: 404, text: async () => 'nope' });
  try {
  const token = overlay.rotate(101);
  const stored = db.prepare('SELECT token_hash FROM overlay_tokens WHERE channel_id = ?').get(101).token_hash;
  assert.equal(stored, crypto.createHash('sha256').update(token).digest('hex'));
  assert.equal(overlay.status(101).enabled, true);
  assert.equal(await overlay.data('not-a-token', null, null), null);

  addEvent(101, 'follow', 'viewer-a');
  addEvent(202, 'follow', 'viewer-b');
  db.prepare('INSERT INTO donations (channel_id, external_id, donor, amount, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(101, 'donation-a', 'donor-a', 1200, now);
  const baseline = await overlay.data(token, null, null);
  assert.deepEqual(baseline.events, []);
  assert.deepEqual(baseline.donations, []);

  const eventId = addEvent(101, 'sub', 'viewer-c');
  db.prepare('INSERT INTO donations (channel_id, external_id, donor, amount, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(202, 'donation-b', 'donor-b', 9900, now);
  const next = await overlay.data(token, baseline.event_cursor, baseline.donation_cursor);
  assert.deepEqual(next.events.map((event) => event.id), [eventId]);
  assert.deepEqual(next.donations, []);
  assert.doesNotMatch(JSON.stringify(next), /viewer-b|donor-b/);

  overlay.revoke(101);
  assert.equal(overlay.status(101).enabled, false);
  assert.equal(await overlay.data(token, 0, 0), null);
  } finally { globalThis.fetch = realFetch; }
});
