const test = require('node:test');
const assert = require('node:assert');
test('batch30: live poll 5s, offline 30s', () => {
  const poller = require('./poller');
  assert.equal(poller.EVERY_MS, 5000);
  assert.equal(poller.OFFLINE_EVERY_MS, 30000);
});
test('batch30: SPA uses WS push and dock chat polls 1s independently of metadata', () => {
  const fs = require('fs');
  const ctx = fs.readFileSync('app-src/src/context/PatoghContext.tsx', 'utf8');
  assert.match(ctx, /new WebSocket/);
  assert.match(ctx, /msg\.type === 'viewers'/);
  const dock = fs.readFileSync('app-src/src/pages/ObsMonitorDockPage.tsx', 'utf8');
  assert.match(dock, /\/api\/monitor\/chat/);
  assert.match(dock, /void read\(\)\},1000\)/);
  assert.match(dock, /void loadDockData\(\)\}, 6000\)/);
});
test('batch30: login alone grants no streamer tick; thesurena never streamer', () => {
  const fs = require('fs');
  const routes = fs.readFileSync('server/routes.js', 'utf8');
  assert.ok(!routes.includes('recordKnownStreamer(kickId'), 'login must not record known streamer');
  const channels = require('./channels');
  channels.recordKnownStreamer(424242, 'thesurena', 'thesurena');
  assert.equal(channels.isKnownStreamer(424242, 'thesurena'), false);
  const dir = require('./streamer-directory');
  assert.equal(dir.guestFields('thesurena', { senderId: 1, ownerId: 2, knownStreamer: true }).guest_streamer, false);
});
test('batch30: known streamer visiting another channel gets guest badge', () => {
  const dir = require('./streamer-directory');
  const g = dir.guestFields('some_streamer', { senderId: 10, ownerId: 20, ownerSlug: 'owner', knownStreamer: true });
  assert.equal(g.guest_streamer, true);
  const own = dir.guestFields('owner', { senderId: 20, ownerId: 20, ownerSlug: 'owner', knownStreamer: true });
  assert.equal(own.guest_streamer, false);
  const plain = dir.guestFields('random_viewer', { senderId: 30, ownerId: 20, ownerSlug: 'owner', knownStreamer: false });
  assert.equal(plain.guest_streamer, false);
});
