const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createDonofaWs } = require('./donofa-ws');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class FakeSocket extends EventEmitter {
  constructor(url) {
    super();
    this.url = url;
    this.sent = [];
    FakeSocket.instances.push(this);
  }
  send(data) { this.sent.push(String(data)); }
  terminate() { this.emit('close'); }
}
FakeSocket.instances = [];

const makeClient = (handlers = {}) => {
  const events = { donate: [], goal: [], timer: [], status: [] };
  const client = createDonofaWs({
    wsUrl: 'wss://ws.donofa.com/app/AF5Ed2JK',
    WebSocketImpl: FakeSocket,
    reconnectBaseMs: 15,
    reconnectMaxMs: 30,
    log: () => {},
    onDonate: (ch, d) => { events.donate.push([ch, d]); handlers.onDonate?.(ch, d); },
    onGoal: (ch, d, e) => { events.goal.push([ch, d, e]); handlers.onGoal?.(ch, d, e); },
    onTimer: (ch, d) => { events.timer.push([ch, d]); handlers.onTimer?.(ch, d); },
    onStatus: (ch, s) => { events.status.push([ch, s]); handlers.onStatus?.(ch, s); },
  });
  return { client, events };
};

test('روی باز شدن سوکت، کانال user.<کلید خام> سابسکرایب می‌شود', () => {
  FakeSocket.instances = [];
  const { client } = makeClient();
  client.connect(1, 'key-abc');
  assert.equal(FakeSocket.instances.length, 1);
  assert.equal(FakeSocket.instances[0].url, 'wss://ws.donofa.com/app/AF5Ed2JK');
  assert.equal(client.status(1), 'connecting');
  FakeSocket.instances[0].emit('open');
  // Open is not connected — only subscription_succeeded proves the feed.
  assert.equal(client.status(1), 'connecting');
  assert.equal(client.isConnected(1), false);
  FakeSocket.instances[0].emit('message', JSON.stringify({ event: 'pusher:subscription_succeeded', channel: 'user.key-abc', data: '{}' }));
  assert.equal(client.status(1), 'connected');
  assert.equal(client.isConnected(1), true);
  const sub = JSON.parse(FakeSocket.instances[0].sent[0]);
  assert.equal(sub.event, 'pusher:subscribe');
  assert.equal(sub.data.channel, 'user.key-abc');
  client.disconnect(1);
});

test('connect دوباره سوکت دوم نمی‌سازد', () => {
  FakeSocket.instances = [];
  const { client } = makeClient();
  client.connect(2, 'key-x');
  client.connect(2, 'key-x');
  assert.equal(FakeSocket.instances.length, 1);
  client.disconnect(2);
});

test('ping با pong جواب داده می‌شود', () => {
  FakeSocket.instances = [];
  const { client } = makeClient();
  client.connect(3, 'key-p');
  const ws = FakeSocket.instances[0];
  ws.emit('open');
  ws.emit('message', JSON.stringify({ event: 'pusher:ping', data: {} }));
  const pong = JSON.parse(ws.sent[ws.sent.length - 1]);
  assert.equal(pong.event, 'pusher:pong');
  client.disconnect(3);
});

test('هر چهار رویداد دونوفا به هندلر درست می‌رسند', () => {
  FakeSocket.instances = [];
  const { client, events } = makeClient();
  client.connect(4, 'key-e');
  const ws = FakeSocket.instances[0];
  ws.emit('open');
  ws.emit('message', JSON.stringify({ event: '.donate.created', data: JSON.stringify({ id: 'd1', name: 'Ali', amount: 10000 }) }));
  ws.emit('message', JSON.stringify({ event: '.goal.updated', data: { title: 'هدف', total: 1000000, progress: 500000 } }));
  ws.emit('message', JSON.stringify({ event: '.goal.completed', data: JSON.stringify({ title: 'هدف', total: 1000000, progress: 1000000 }) }));
  ws.emit('message', JSON.stringify({ event: '.timer.updated', data: { remaining: 120 } }));
  assert.equal(events.donate.length, 1);
  assert.equal(events.donate[0][1].name, 'Ali');
  assert.equal(events.goal.length, 2);
  assert.equal(events.goal[0][2], '.goal.updated');
  assert.equal(events.goal[1][2], '.goal.completed');
  assert.equal(events.goal[1][1].progress, 1000000);
  assert.equal(events.timer.length, 1);
  assert.equal(events.timer[0][1].remaining, 120);
  client.disconnect(4);
});

test('پیام خراب و رویداد ناشناخته نادیده گرفته می‌شوند', () => {
  FakeSocket.instances = [];
  const { client, events } = makeClient();
  client.connect(5, 'key-m');
  const ws = FakeSocket.instances[0];
  ws.emit('open');
  ws.emit('message', 'not-json{{{');
  ws.emit('message', JSON.stringify({ event: '.something.else', data: {} }));
  ws.emit('message', JSON.stringify({ event: 'pusher:connection_established', data: '{}' }));
  assert.equal(events.donate.length, 0);
  assert.equal(events.goal.length, 0);
  assert.equal(events.timer.length, 0);
  client.disconnect(5);
});

test('backoff نمایی است و سقف دارد', () => {
  const { client } = makeClient();
  assert.equal(client.delayFor(0), 15);
  assert.equal(client.delayFor(1), 30);
  assert.equal(client.delayFor(2), 30);
  assert.equal(client.delayFor(9), 30);
});

test('قطع سوکت باعث اتصال دوباره می‌شود', async () => {
  FakeSocket.instances = [];
  const { client, events } = makeClient();
  client.connect(6, 'key-r');
  const first = FakeSocket.instances[0];
  first.emit('open');
  first.emit('message', JSON.stringify({ event: 'pusher:subscription_succeeded', channel: 'user.key-r', data: '{}' }));
  assert.equal(client.isConnected(6), true);
  first.emit('close');
  assert.equal(client.status(6), 'reconnecting');
  await sleep(60);
  assert.equal(FakeSocket.instances.length, 2);
  const second = FakeSocket.instances[1];
  second.emit('open');
  second.emit('message', JSON.stringify({ event: 'pusher:subscription_succeeded', channel: 'user.key-r', data: '{}' }));
  assert.equal(client.isConnected(6), true);
  assert.ok(events.status.some(([, s]) => s === 'reconnecting'));
  client.disconnect(6);
  assert.equal(client.status(6), 'disconnected');
});

test('disconnect جلوی اتصال دوباره را می‌گیرد', async () => {
  FakeSocket.instances = [];
  const { client } = makeClient();
  client.connect(7, 'key-d');
  const ws = FakeSocket.instances[0];
  ws.emit('open');
  client.disconnect(7);
  assert.equal(FakeSocket.instances.length, 1);
  await sleep(60);
  assert.equal(FakeSocket.instances.length, 1);
  assert.equal(client.status(7), 'disconnected');
});
