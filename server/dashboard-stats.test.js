'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseFollowersCount, createFollowersCache, mergeRecentEvents, connectionCard } = require('./dashboard-stats');

test('followers count parses only a real non-negative number', () => {
  assert.equal(parseFollowersCount({ followers_count: 1234 }), 1234);
  assert.equal(parseFollowersCount({ followersCount: '56' }), 56);
  assert.equal(parseFollowersCount({ followers_count: 0 }), 0);
  assert.equal(parseFollowersCount({}), null);
  assert.equal(parseFollowersCount({ followers_count: -3 }), null);
  assert.equal(parseFollowersCount({ followers_count: 'x' }), null);
  assert.equal(parseFollowersCount(null), null);
});

test('followers cache reads once per window and failure stays unknown', async () => {
  let calls = 0;
  let clock = 1000;
  const ok = createFollowersCache(async () => { calls += 1; return { followers_count: 10 }; }, { now: () => clock });
  assert.deepEqual(await ok('Chan'), { count: 10, checked_at: 1000 });
  clock += 60e3;
  assert.equal((await ok('chan')).count, 10);
  assert.equal(calls, 1);

  const down = createFollowersCache(async () => { throw new Error('kick down'); }, { now: () => clock });
  assert.deepEqual(await down('chan'), { count: null, checked_at: clock });
  assert.deepEqual(await down(''), { count: null, checked_at: null });
});

test('recent events merge donations for the owner only, newest first', () => {
  const events = [
    { type: 'follow', username: 'a', amount: 0, created_at: 100 },
    { type: 'raid', username: 'b', amount: 25, created_at: 300 },
  ];
  const donations = [{ donor: 'c', amount: 50000, created_at: 200 }];
  const ownerView = mergeRecentEvents(events, donations, { owner: true });
  assert.deepEqual(ownerView.map((e) => e.type), ['raid', 'donation', 'follow']);
  assert.equal(ownerView[1].amount, 50000);
  const modView = mergeRecentEvents(events, donations, { owner: false });
  assert.deepEqual(modView.map((e) => e.type), ['raid', 'follow']);
});

test('connection card is green only when really connected', () => {
  const card = connectionCard({
    kick: { connected: true, scopes_complete: true, heartbeat_status: 'ok', checked_at: 111 },
    telegram: { enabled: true, linked: false, linked_at: null },
    donofa: { configured: true, status: 'disconnected', error: 'قطع', last_sync_at: 222 },
    owner: true,
  });
  assert.deepEqual(card.map((c) => [c.id, c.state]), [['kick', 'ok'], ['telegram', 'warn'], ['donofa', 'down']]);
  assert.equal(card[0].last_sync_at, 111);
  assert.equal(card[2].last_sync_at, 222);

  const old = connectionCard({
    kick: { connected: true, scopes_complete: false, heartbeat_status: 'unknown', checked_at: null },
    telegram: { enabled: false, linked: false },
    donofa: { configured: false, status: 'unconfigured', last_sync_at: 0 },
    owner: true,
  });
  assert.deepEqual(old.map((c) => c.state), ['warn', 'off', 'off']);
});

test('moderator connection card contains no telegram or donofa state', () => {
  const card = connectionCard({
    kick: { connected: true, scopes_complete: true, heartbeat_status: 'ok', checked_at: 1 },
    telegram: { enabled: true, linked: true, linked_at: 2 },
    donofa: { configured: true, status: 'ok', last_sync_at: 3 },
    owner: false,
  });
  assert.deepEqual(card.map((c) => c.id), ['kick']);
});
