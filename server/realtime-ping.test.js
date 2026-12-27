const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { onClientMessage } = require('./realtime');

test('realtime answers application ping with pong, ignores junk', () => {
  const sent = [];
  const ws = { readyState: 1, send: (m) => sent.push(JSON.parse(m)) };
  onClientMessage(ws, JSON.stringify({ type: 'ping' }));
  assert.equal(sent.length, 1);
  assert.equal(sent[0].type, 'pong');
  onClientMessage(ws, 'not json');
  onClientMessage(ws, JSON.stringify({ type: 'chat' }));
  onClientMessage({ readyState: 3, send: (m) => sent.push(m) }, JSON.stringify({ type: 'ping' }));
  assert.equal(sent.length, 1);
});

test('vpn reconnect guards stay wired in widget, dashboard, dock, legacy overlays', () => {
  const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
  const widget = read('widgets-src/src/store/api.ts');
  assert.match(widget, /35_000/);
  assert.match(widget, /addEventListener\('online'/);
  assert.match(widget, /reconnectDelayMs\(this\.failures\+\+, 15_000\)/);
  const dash = read('app-src/src/context/PatoghContext.tsx');
  assert.match(dash, /type: 'ping'/);
  assert.match(dash, /40_000/);
  assert.match(dash, /addEventListener\('online'/);
  const dock = read('app-src/src/pages/ObsMonitorDockPage.tsx');
  assert.match(dock, /addEventListener\('online'/);
  for (const rel of ['public/js/overlay.js', 'public/js/redeem-overlay.js', 'public/js/monitor.js']) {
    const src = read(rel);
    assert.match(src, /AbortSignal\.timeout\(8000\)/, rel);
    assert.match(src, /addEventListener\('online'/, rel);
  }
});
