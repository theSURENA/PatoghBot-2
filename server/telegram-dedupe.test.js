const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Duplicate /start (2-3x) regression: update_id is claimed in the DB before
// handling, offset persists across restarts, and the banner is sent once.

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-telegram-dedupe-'));
process.env.DB_PATH = path.join(dir, 'test.db');
process.env.TELEGRAM_BOT_TOKEN = 'test-token';

const calls = [];
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  calls.push(u.split('/').at(-1));
  return { ok: true, status: 200, json: async () => ({ ok: true, result: {} }) };
};

const telegram = require('./telegram');

const startUpdate = (id) => ({
  update_id: id,
  message: { text: '/start', chat: { id: 9001, type: 'private' }, from: { id: 9001 } },
});

test('همان update_id سه بار فقط یک بار پاسخ می‌گیرد', async () => {
  calls.length = 0;
  assert.equal(await telegram.processUpdate(startUpdate(5001)), true);
  assert.equal(await telegram.processUpdate(startUpdate(5001)), false);
  assert.equal(await telegram.processUpdate(startUpdate(5001)), false);
  assert.equal(calls.filter((c) => c === 'sendMessage').length, 1);
  assert.equal(calls.filter((c) => c === 'sendPhoto').length, 1, 'بنر فقط یک بار');
});

test('offset ماندگار است و /start بعدی بنر را تکرار نمی‌کند', async () => {
  assert.equal(telegram.persistedOffset(), 5002);
  calls.length = 0;
  assert.equal(await telegram.processUpdate(startUpdate(5002)), true);
  assert.equal(calls.filter((c) => c === 'sendMessage').length, 1);
  assert.equal(calls.filter((c) => c === 'sendPhoto').length, 0);
  assert.equal(telegram.persistedOffset(), 5003);
  const status = telegram.botStatus();
  assert.equal(status.offset, 5003);
  assert.equal(typeof status.poller_started, 'boolean');
});
