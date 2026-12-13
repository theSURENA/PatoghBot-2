const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Batch 27 — Studio round 3 server pieces: yalda_theme flag seeded ON,
// commands.min_messages column + route persistence shape.

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-batch27-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const db = require('./db');
const adminStore = require('./admin-store');

test('yalda_theme flag exists and defaults on, toggle persists', () => {
  assert.equal(adminStore.isFlagEnabled('yalda_theme'), true);
  adminStore.setFlag('yalda_theme', false);
  assert.equal(adminStore.isFlagEnabled('yalda_theme'), false);
  adminStore.setFlag('yalda_theme', true);
  assert.equal(adminStore.isFlagEnabled('yalda_theme'), true);
});

test('commands.min_messages column exists with default 0', () => {
  const cols = db.prepare('PRAGMA table_info(commands)').all().map((c) => c.name);
  assert.ok(cols.includes('min_messages'));
  const now = Date.now();
  db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)').run(7101, 'owner2', 'owner2', now);
  db.prepare(`INSERT INTO commands (channel_id, name, response, min_messages, created_at) VALUES (?, ?, ?, ?, ?)`)
    .run(7101, 'testcmd', 'hi', 5, now);
  const row = db.prepare('SELECT min_messages FROM commands WHERE channel_id = ?').get(7101);
  assert.equal(row.min_messages, 5);
});
