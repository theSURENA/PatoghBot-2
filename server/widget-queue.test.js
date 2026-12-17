const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');
const { installQueue, createQueue, streamEvent, testEvent } = require('./widget-queue');

function fixture(t, options = {}) {
  const db = new Database(':memory:');
  t.after(() => db.close());
  installQueue(db);
  return createQueue(db, options);
}

test('adapter exposes only public fields and preserves the conversion at event time', () => {
  const event = testEvent();
  assert.equal(event.source, 'test');
  assert.notEqual(event.id, testEvent().id);
  const normalized = streamEvent({
    ...event,
    id: 'local',
    event_id: 'external',
    raw: { private: true },
    actor: { ...event.actor, private: true },
    amount: { value: 1, currency: 'USD', convertedIrt: 90_000, private: true },
  });
  assert.deepEqual(normalized, {
    ...event,
    id: 'external',
    amount: { value: 1, currency: 'USD', convertedIrt: 90_000 },
  });
  assert.throws(() => streamEvent({ ...event, amount: { value: -1, currency: 'IRT' } }));
  assert.throws(() => streamEvent({ ...event, at: 'invalid' }));
  assert.throws(() => streamEvent({ ...event, source: 'demo' }));
});

test('fallback identity survives round trips, keeps distinct tips and scopes playback by widget', (t) => {
  const q = fixture(t);
  const event = { ...testEvent(), kind: 'donation', amount: { value: 1000, currency: 'IRT' } };
  delete event.id;
  const first = q.enqueue('a', event);
  assert.deepEqual(q.enqueue('a', { ...event, raw: {} }), { seq: first.seq, duplicate: true });
  assert.equal(q.enqueue('b', event).duplicate, false);
  assert.equal(q.enqueue('a', { ...event, amount: { value: 1001, currency: 'IRT' } }).duplicate, false);
  assert.equal(q.enqueue('a', { ...event, message: 'درود' }).duplicate, false);
  assert.equal(q.ack('a', first.seq), false); // Not offered yet.
  assert.equal(q.next('a').seq, first.seq);
  assert.equal(q.ack('b', first.seq), false);
  assert.equal(q.ack('a', first.seq), true);
  assert.equal(q.ack('a', first.seq), false);
  assert.equal(q.enqueue('a', event).duplicate, true);
  assert.equal(q.status('a').pending, 2);
  assert.equal(q.status('b').pending, 1);
});

test('ten events survive a restart mid-delivery and a lost acknowledgement', (t) => {
  const dir = fs.mkdtempSync(path.join(process.cwd(), '.queue-test-'));
  const file = path.join(dir, 'queue.db');
  let db = new Database(file);
  t.after(() => {
    if (db.open) db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  installQueue(db);
  let q = createQueue(db, { gap: 0 });
  const events = Array.from({ length: 10 }, (_, i) => testEvent('event-' + i));
  for (const event of events) q.enqueue('a', event);
  for (const [i, event] of events.entries()) {
    const item = q.next('a');
    assert.deepEqual(item.event, event);
    if (i === 4) {
      db.close();
      db = new Database(file);
      installQueue(db);
      q = createQueue(db, { gap: 0 });
      assert.deepEqual(q.next('a'), item);
      for (const e of events) assert.equal(q.enqueue('a', e).duplicate, true);
    }
    assert.equal(q.ack('a', item.seq), true);
  }
  assert.equal(q.next('a'), null);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM widget_queue_events WHERE status='played'").get().n, 10);
});

test('priority changes delivery order without interrupting, skipping or replaying older sequences', (t) => {
  const q = fixture(t, { gap: 0 });
  q.enqueue('a', testEvent('active'));
  const current = q.next('a');
  q.enqueue('a', testEvent('regular'));
  q.enqueue('a', { ...testEvent('gift'), kind: 'gift' }, { firstGift: true });
  q.enqueue('a', { ...testEvent('large'), kind: 'donation', amount: { value: 5_000_000, currency: 'IRR' } });
  q.enqueue('a', testEvent('manual'), { priority: 2 });
  assert.deepEqual(q.next('a'), current);
  q.ack('a', current.seq);
  for (const id of ['manual', 'gift', 'large', 'regular']) {
    const item = q.next('a');
    assert.equal(item.event.id, id);
    q.ack('a', item.seq);
  }
  assert.equal(q.next('a'), null);
});

test('default queue cap evicts oldest lowest priority and logs each overflow', (t) => {
  const q = fixture(t, { gap: 0 });
  q.enqueue('a', testEvent('important'), { priority: 1 });
  for (let i = 0; i < 51; i++) q.enqueue('a', testEvent(String(i)));
  assert.equal(q.status('a').pending, 50);
  assert.equal(q.status('a').overflow, 2);
  const item = q.next('a');
  assert.equal(item.event.id, 'important');
  q.ack('a', item.seq);
  assert.equal(q.next('a').event.id, '2');
});

test('never discard large donations in overflow, including converted amounts', (t) => {
  const q = fixture(t, { maxQueue: 1, gap: 0 });
  q.enqueue('a', { ...testEvent('irt'), kind: 'donation', amount: { currency: 'IRT', value: 500_000 } });
  q.enqueue('a', {
    ...testEvent('usd'),
    kind: 'donation',
    amount: { currency: 'USD', value: 5, convertedIrt: 500_001 },
  });
  q.enqueue('a', testEvent('other'), { priority: 2 });
  assert.equal(q.status('a').overflow, 1);
  const item = q.next('a');
  assert.equal(item.event.id, 'irt');
  q.ack('a', item.seq);
  assert.equal(q.next('a').event.id, 'usd');
});

test('stale events are skipped only after ten minutes, including on reconnect', (t) => {
  let time = Date.now();
  const q = fixture(t, { now: () => time });
  const event = { ...testEvent(), at: new Date(time).toISOString() };
  q.enqueue('a', event);
  q.enqueue('a', { ...event, id: 'other' });
  time += 600_000;
  assert.equal(q.next('a').event.id, event.id);
  time++;
  assert.equal(q.next('a'), null);
  assert.equal(q.status('a').stale, 2);
  assert.equal(q.enqueue('a', event).duplicate, true);
});

test('pause accepts new events, mute keeps visuals, gap starts at ack, replay gets fresh identity, clear needs confirmation', (t) => {
  let time = Date.now();
  const q = fixture(t, { now: () => time });
  assert.equal(q.control('a', 'replay'), false);
  q.control('a', 'pause');
  q.enqueue('a', testEvent('first'));
  q.enqueue('a', testEvent('second'));
  assert.equal(q.next('a'), null);
  assert.equal(q.status('a').pending, 2);
  q.control('a', 'resume');
  q.control('a', 'mute');
  assert.equal(q.status('a').muted, true);
  const item = q.next('a');
  q.ack('a', item.seq);
  assert.equal(q.waitMs('a'), 500);
  time += 499;
  assert.equal(q.next('a'), null);
  time++;
  const second = q.next('a');
  assert.equal(second.event.id, 'second');
  q.control('a', 'skip');
  assert.equal(q.ack('a', second.seq), false);
  q.control('a', 'unmute');
  assert.equal(q.status('a').muted, false);
  q.control('a', 'replay');
  const replay = q.next('a');
  assert.notEqual(replay.event.id, item.event.id);
  assert.equal(replay.event.message, item.event.message);
  assert.equal(replay.event.source, 'test');
  q.enqueue('a', testEvent('third'));
  assert.equal(q.control('a', 'clear'), false);
  assert.deepEqual(q.next('a'), replay);
  q.control('a', 'clear', { confirmed: true });
  assert.equal(q.next('a'), null);
  assert.equal(q.ack('a', replay.seq), false);
});
