require('../test-support/offline.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { once } = require('node:events');
const db = require('./db');
const session = require('./session');
const { api } = require('./routes');

// Drive the actual Studio client over HTTP, replacing only browser origin and cookie handling.
async function studio(t, channel) {
  const now = Date.now();
  db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(channel, 'studio-' + channel, 'studio-' + channel, 'fixture', now + 3600000, now);
  const cookie = 'pb_session=' + encodeURIComponent(session.createSession(channel));
  const app = express();
  app.use(express.json());
  app.use('/api', api);
  app.use((err, req, res, next) => res.status(err.httpStatus || err.status || 500).json({ message: err.message }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const send = global.fetch;
  t.mock.method(global, 'fetch', (path, init) => send(origin + path, {
    ...init, headers: { ...init.headers, Cookie: cookie },
  }));
  return (await import('../app-src/src/api/client.ts')).patoghApi;
}

test('Studio command creation, duplicate rejection, editing, reload and deletion', async t => {
  const client = await studio(t, 721);
  const { mapCommands } = await import('../app-src/src/api/real.ts');
  const input = { trigger: '!درود', response: 'سلام', role: 'sub', cooldownSec: 0 };
  const save = await client.createCommand(input);
  assert.equal(save.ok, true, save.error);
  const row = save.data.item;
  assert.deepEqual(row.aliases, []);
  assert.equal(row.enabled, true);
  assert.equal((await client.createCommand(input)).status, 409);
  assert.deepEqual((await client.getCommands()).data.items, [row]);
  const [command] = mapCommands([row]);
  assert.equal(command.role, 'sub');
  assert.equal(command.cooldownSec, 0);
  const edit = await client.updateCommand(command.id, { enabled: false, role: 'mod', response: 'خوش آمدی' });
  const list = (await client.getCommands()).data.items;
  assert.deepEqual(list, [edit.data.item]);
  assert.equal(mapCommands(list)[0].role, 'mod');
  assert.equal(list[0].enabled, false);
  const toggle = await client.updateCommand(command.id, { enabled: true });
  assert.deepEqual(toggle.data.item, { ...list[0], enabled: true });
  assert.deepEqual((await client.getCommands()).data.items, [toggle.data.item]);
  assert.ok((await client.deleteCommand(command.id)).ok);
  assert.deepEqual((await client.getCommands()).data.items, []);
});

test('Studio timer preserves minutes, zero threshold and disabled state after reload', async t => {
  const client = await studio(t, 722);
  const { mapTimers } = await import('../app-src/src/api/real.ts');
  const save = await client.createTimer({ name: 'یادآوری', message: 'سلام', intervalMinutes: 4, minMessages: 3, enabled: false });
  assert.equal(save.ok, true, save.error);
  const row = save.data.item;
  assert.equal(row.interval_sec, 240);
  assert.equal(row.enabled, false);
  assert.deepEqual((await client.getTimers()).data.items, [row]);
  const id = String(row.id);
  const edit = await client.updateTimer(id, { intervalMinutes: 7, minMessages: 0, enabled: true });
  const list = (await client.getTimers()).data.items;
  assert.deepEqual(list, [edit.data.item]);
  const [timer] = mapTimers(list);
  assert.equal(timer.intervalMinutes, 7);
  assert.equal(timer.minMessages, 0);
  assert.equal(timer.enabled, true);
  assert.ok((await client.deleteTimer(id)).ok);
  assert.deepEqual((await client.getTimers()).data.items, []);
});
