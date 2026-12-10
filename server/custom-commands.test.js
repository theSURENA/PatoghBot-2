const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-custom-cmds-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const custom = require('./custom-commands');

test('match returns the response for an exact trigger, case-insensitive and with a leading !', () => {
  custom.add(1, 'Hello', 'Hi there!', 'owner');
  assert.equal(custom.match('hello'), 'Hi there!');
  assert.equal(custom.match('HELLO'), 'Hi there!');
  assert.equal(custom.match('!hello'), 'Hi there!');
  assert.equal(custom.match('hello world'), 'Hi there!');
  assert.equal(custom.match('unknown'), null);
  assert.equal(custom.match(''), null);
  assert.equal(custom.match('   '), null);
});

test('match is scoped per channel when a channel id is given', () => {
  custom.add(1, 'discord', 'Channel 1 discord', 'owner');
  custom.add(2, 'discord', 'Channel 2 discord', 'owner');
  assert.equal(custom.match('discord', 1), 'Channel 1 discord');
  assert.equal(custom.match('discord', 2), 'Channel 2 discord');
  assert.equal(custom.match('discord', 3), null);
  assert.equal(custom.list(1).length, 2);
  assert.equal(custom.list(2).length, 1);
});

test('add upserts the same trigger and remove deletes only that channel', () => {
  custom.add(5, 'rules', 'Rule one', 'mod');
  custom.add(5, 'rules', 'Rule two', 'mod');
  assert.equal(custom.match('rules', 5), 'Rule two');
  assert.equal(custom.list(5).length, 1);
  assert.equal(custom.remove(5, 'rules'), true);
  assert.equal(custom.remove(5, 'rules'), false);
  assert.equal(custom.match('rules', 5), null);
  assert.equal(custom.list(5).length, 0);
});

test('add rejects an empty trigger or an empty response', () => {
  assert.throws(() => custom.add(1, '   ', 'x', 'owner'), /تریگر/);
  assert.throws(() => custom.add(1, 'ok', '   ', 'owner'), /متن پاسخ/);
});
