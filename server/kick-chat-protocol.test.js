// Tests for the Centrifugo protocol helpers (server/kick-chat-protocol.js).
// Pure functions — no network, no DB, no other modules.
'use strict';

const assert = require('node:assert');
const test = require('node:test');
const protocol = require('./kick-chat-protocol');

test('realtime endpoint builders', () => {
  assert.equal(
    protocol.realtimeConnectionUrl(12345678),
    'https://web.kick.com/api/v1/realtime/channels/12345678/chat/connection',
  );
  assert.equal(
    protocol.realtimeAuthUrl(),
    'https://web.kick.com/api/v1/realtime/auth/connection',
  );
  const body = protocol.connectionRequestBody('client-1');
  assert.equal(body.client.id, 'client-1');
  assert.equal(body.client.type, 'web');
  assert.deepEqual(
    body.capabilities.accepted_providers.map((p) => p.provider),
    ['pusher', 'centrifugo'],
  );
});

test('connect/subscribe command shapes (Kick Centrifugo protocol)', () => {
  assert.deepEqual(protocol.connectCommand(1, 'jwt-token'), {
    id: 1,
    connect: { token: 'jwt-token', name: 'js', version: '' },
  });
  assert.deepEqual(protocol.subscribeCommand(2, 87654321), {
    id: 2,
    subscribe: { channel: 'chatrooms.87654321.v2' },
  });
});

test('event prefix stripping tolerates one or two backslashes', () => {
  assert.equal(protocol.stripEventPrefix('App\\Events\\ChatMessageEvent'), 'ChatMessageEvent');
  assert.equal(protocol.stripEventPrefix('App\\\\Events\\\\ChatMessageEvent'), 'ChatMessageEvent');
  assert.equal(protocol.stripEventPrefix('ChatMessageEvent'), 'ChatMessageEvent');
  assert.equal(protocol.stripEventPrefix(''), '');
  assert.equal(protocol.isChatMessageEvent('App\\Events\\ChatMessageEvent'), true);
  assert.equal(protocol.isChatMessageEvent('App\\Events\\ChatMessageSentEvent'), false);
});

test('parseFrame classifies Centrifugo frames', () => {
  assert.equal(protocol.parseFrame(''), null);
  assert.equal(protocol.parseFrame('   '), null);
  assert.equal(protocol.parseFrame('not json'), null);
  assert.equal(protocol.parseFrame('[1,2]'), null);
  assert.deepEqual(protocol.parseFrame('{}'), { kind: 'ping' });
  const connect = protocol.parseFrame(JSON.stringify({
    id: 1, connect: { client: 'c1', version: '6.9.7 PRO', expires: true, ttl: 2699, ping: 25, pong: true },
  }));
  assert.equal(connect.kind, 'connect');
  assert.equal(connect.ttl, 2699);
  assert.equal(connect.ping, 25);
  assert.deepEqual(protocol.parseFrame(JSON.stringify({ id: 2, subscribe: {} })), { kind: 'subscribe', id: 2 });
  const push = protocol.parseFrame(JSON.stringify({
    push: { channel: 'chatrooms.87654321.v2', pub: { data: { event: 'ChatMessageEvent', data: '{}' } } },
  }));
  assert.equal(push.kind, 'push');
  assert.equal(push.channel, 'chatrooms.87654321.v2');
  assert.equal(push.data.event, 'ChatMessageEvent');
  const err = protocol.parseFrame(JSON.stringify({ id: 3, error: { code: 100, message: 'boom' } }));
  assert.equal(err.kind, 'error');
  assert.equal(err.error.code, 100);
  assert.equal(protocol.parseFrame(JSON.stringify({ foo: 1 })).kind, 'unknown');
});

test('extractChatEvent parses string or object payloads', () => {
  const msg = { id: 'm1', content: '!دلار', sender: { id: 1, username: 'x' } };
  const fromString = protocol.extractChatEvent({ event: 'App\\Events\\ChatMessageEvent', data: JSON.stringify(msg) });
  assert.equal(fromString.event, 'ChatMessageEvent');
  assert.deepEqual(fromString.payload, msg);
  const fromObject = protocol.extractChatEvent({ event: 'ChatMessageEvent', data: msg });
  assert.equal(fromObject.event, 'ChatMessageEvent');
  assert.deepEqual(fromObject.payload, msg);
  assert.equal(protocol.extractChatEvent({ event: 'ChatMessageEvent', data: 'not json' }), null);
  assert.equal(protocol.extractChatEvent({ data: msg }), null);
  assert.equal(protocol.extractChatEvent(null), null);
  assert.equal(protocol.extractChatEvent('str'), null);
});
