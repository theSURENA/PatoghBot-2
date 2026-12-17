'use strict';
// The secret management address must survive deploys and serverless cold
// starts: same ADMIN_KEY -> same path, different key -> different path,
// explicit ADMIN_PANEL_PATH override always wins.
process.env.ADMIN_KEY = 'fictional-admin-key-for-entry-test';
delete process.env.ADMIN_PANEL_PATH;

const test = require('node:test');
const assert = require('node:assert/strict');
const { entryPath } = require('./management-entry');

test('entry path is deterministic for a given ADMIN_KEY', () => {
  const first = entryPath();
  assert.match(first, /^\/[a-f0-9]{48}$/);
  assert.equal(entryPath(), first);
});

test('entry path rotates with the ADMIN_KEY', () => {
  const before = entryPath();
  process.env.ADMIN_KEY = 'another-fictional-admin-key';
  assert.notEqual(entryPath(), before);
  process.env.ADMIN_KEY = 'fictional-admin-key-for-entry-test';
  assert.equal(entryPath(), before);
});

test('ADMIN_PANEL_PATH override wins over derivation', () => {
  process.env.ADMIN_PANEL_PATH = 'my-own-secret-panel-path-123';
  assert.equal(entryPath(), '/my-own-secret-panel-path-123');
  delete process.env.ADMIN_PANEL_PATH;
});
