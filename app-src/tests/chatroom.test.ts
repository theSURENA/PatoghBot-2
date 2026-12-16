import assert from 'node:assert/strict';
import test from 'node:test';
import { discoverRoom } from '../src/api/chatroom';

const channel = { slug: 'fixture-pb-room', id: 12 };
test('browser discovers the room, posts once and verifies the persisted channel', async t => {
  const calls: string[] = [];
  let stored = 73;
  t.mock.method(globalThis, 'fetch', async (path: string, init: RequestInit) => {
    calls.push(path);
    if (path.startsWith('https:')) {
      assert.equal(init.credentials, 'omit');
      return Response.json({ slug: channel.slug, user_id: 12, id: 66, chatroom: { channel_id: 66, id: 73 } });
    }
    if (init.method === 'POST') {
      assert.deepEqual(JSON.parse(String(init.body)), { channel_id: 12, automatic: true, chatroom_id: '73' });
      return Response.json({ ok: true });
    }
    return Response.json({ channel_id: 12, chatroom_id: stored });
  });
  const signal = new AbortController().signal;
  assert.equal(await discoverRoom(channel, signal), '73');
  assert.deepEqual(calls, ['https://kick.com/api/v2/channels/' + channel.slug, '/api/chat/chatroom', '/api/chat/status']);
  stored = 74;
  await assert.rejects(discoverRoom(channel, signal));
});

test('missing, blocked and mismatched Kick data never reach a write', async t => {
  let writes = 0;
  let payload: unknown;
  t.mock.method(globalThis, 'fetch', async (_: string, init: RequestInit) => {
    if (init.method === 'POST') writes++;
    return payload ? Response.json(payload) : new Response('', { status: 403 });
  });
  for (payload of [null, {}, { slug: channel.slug, id: 73 }, { slug: 'other', chatroom_id: 73 },
    { slug: channel.slug, chatroom_id: 73, user_id: 13 }, { slug: channel.slug, chatroom_id: -1 }])
    await assert.rejects(discoverRoom(channel, new AbortController().signal));
  assert.equal(writes, 0);
});
