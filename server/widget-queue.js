'use strict';

const { createHash, randomUUID } = require('node:crypto');

// A queue belongs to a server-resolved widget/stream, never to its rotatable URL.
// The caller owns schema versioning, the backup and the migration transaction.
function installQueue(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS widget_queue_state (
      widget_id TEXT PRIMARY KEY,
      paused INTEGER NOT NULL DEFAULT 0,
      muted INTEGER NOT NULL DEFAULT 0,
      last_played TEXT,
      last_ack_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS widget_queue_events (
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      widget_id TEXT NOT NULL REFERENCES widget_queue_state(widget_id),
      event_id TEXT NOT NULL,
      event_at INTEGER NOT NULL,
      priority INTEGER NOT NULL,
      protected INTEGER NOT NULL,
      payload TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      finished_at INTEGER,
      UNIQUE(widget_id, event_id)
    );
    CREATE INDEX IF NOT EXISTS widget_queue_order
      ON widget_queue_events(widget_id, status, priority DESC, seq);
    CREATE UNIQUE INDEX IF NOT EXISTS widget_queue_delivery
      ON widget_queue_events(widget_id) WHERE status = 'sending';
  `);
}

const sources = new Set(['platform', 'finance', 'manual', 'system', 'test']);
const currencies = new Set(['IRT', 'IRR', 'USD', 'EUR', 'CRYPTO']);

// Adapter boundary. Never forward a provider's raw object, user IDs, credentials
// or additional fields to the renderer, even inside the actor or amount.
function streamEvent(input) {
  const { kind, source, actor, amount } = input;
  if (
    !sources.has(source) ||
    typeof kind !== 'string' ||
    !/^[a-z][a-z0-9_]{0,63}$/.test(kind) ||
    typeof actor?.displayName !== 'string' ||
    typeof input.at !== 'string' ||
    !Number.isFinite(Date.parse(input.at))
  ) {
    throw new TypeError('اطلاعات رویداد معتبر نیست.');
  }
  const at = new Date(input.at).toISOString();
  const event = { kind, source, at, actor: { displayName: actor.displayName } };
  if (typeof actor.color === 'string') event.actor.color = actor.color;
  if (Number.isSafeInteger(actor.tier)) event.actor.tier = actor.tier;
  if (Array.isArray(actor.badges)) event.actor.badges = actor.badges.filter((v) => typeof v === 'string');
  if (amount != null) {
    const { value, currency, convertedIrt } = amount;
    if (!Number.isFinite(value) || value < 0 || !currencies.has(currency)) {
      throw new TypeError('مبلغ رویداد معتبر نیست.');
    }
    event.amount = { value, currency };
    if (Number.isFinite(convertedIrt) && convertedIrt >= 0) event.amount.convertedIrt = convertedIrt;
  }
  for (const field of ['message', 'target', 'reward']) {
    if (typeof input[field] === 'string') event[field] = input[field];
  }
  for (const field of ['months', 'count']) {
    if (Number.isSafeInteger(input[field])) event[field] = input[field];
  }
  const id = input.event_id ?? input.id;
  event.id =
    (typeof id === 'string' && id.trim()) ||
    (Number.isSafeInteger(id) && String(id)) ||
    createHash('sha256')
      .update(JSON.stringify([kind, actor.displayName, at, amount?.value, amount?.currency, event.message]))
      .digest('hex');
  return event;
}

function testEvent(id = randomUUID()) {
  return streamEvent({
    id,
    kind: 'custom',
    source: 'test',
    at: new Date().toISOString(),
    actor: { displayName: 'ViewerOne' },
    message: 'این یک پیام آزمایشی است',
  });
}

function createQueue(
  db,
  { now = Date.now, gap = 500, maxQueue = 50, staleAfter = 600_000, priorityAmount = 500_000 } = {},
) {
  if (
    ![gap, maxQueue, staleAfter, priorityAmount].every(Number.isSafeInteger) ||
    gap < 0 ||
    gap > 5000 ||
    maxQueue < 1 ||
    staleAfter < 1 ||
    priorityAmount < 1
  ) {
    throw new RangeError('تنظیمات صف معتبر نیست.');
  }
  const ensure = db.prepare('INSERT INTO widget_queue_state(widget_id) VALUES (?) ON CONFLICT DO NOTHING');
  const state = db.prepare('SELECT * FROM widget_queue_state WHERE widget_id = ?');
  const expire = db.prepare(`UPDATE widget_queue_events SET status='stale', finished_at=?, payload=NULL
    WHERE widget_id=? AND status IN ('pending','sending','review') AND event_at < ?`);
  const insert = db.prepare(`INSERT INTO widget_queue_events
    (widget_id, event_id, event_at, priority, protected, payload) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(widget_id, event_id) DO NOTHING`);
  const existing = db.prepare('SELECT seq FROM widget_queue_events WHERE widget_id=? AND event_id=?');
  const count = db.prepare(
    "SELECT COUNT(*) AS n FROM widget_queue_events WHERE widget_id=? AND status='pending'",
  );
  const overflow = db.prepare(`UPDATE widget_queue_events SET status='overflow', finished_at=?, payload=NULL
    WHERE seq IN (SELECT seq FROM widget_queue_events
      WHERE widget_id=? AND status='pending' AND protected=0 ORDER BY priority, seq LIMIT ?)`);
  const first = db.prepare(`SELECT seq, payload, status FROM widget_queue_events
    WHERE widget_id=? AND status IN ('sending','pending')
    ORDER BY (status='sending') DESC, priority DESC, seq LIMIT 1`);
  const matching = db.prepare(`SELECT seq,payload,status FROM widget_queue_events
    WHERE widget_id=? AND status IN ('sending','pending') AND
    (status='sending' OR json_extract(payload,'$.kind') IN (SELECT value FROM json_each(?)))
    ORDER BY (status='sending') DESC,priority DESC,seq LIMIT 1`);
  const send = db.prepare("UPDATE widget_queue_events SET status='sending' WHERE seq=?");
  const sent = db.prepare(
    "SELECT payload FROM widget_queue_events WHERE widget_id=? AND seq=? AND status='sending'",
  );
  const finish = db.prepare(
    'UPDATE widget_queue_events SET status=?, finished_at=?, payload=NULL WHERE seq=?',
  );
  const played = db.prepare('UPDATE widget_queue_state SET last_played=?, last_ack_at=? WHERE widget_id=?');
  const pause = db.prepare('UPDATE widget_queue_state SET paused=? WHERE widget_id=?');
  const mute = db.prepare('UPDATE widget_queue_state SET muted=? WHERE widget_id=?');
  const clear = db.prepare(`UPDATE widget_queue_events SET status='cleared', finished_at=?, payload=NULL
    WHERE widget_id=? AND status IN ('pending','sending','review')`);
  const totals = db.prepare(`SELECT status, COUNT(*) AS n FROM widget_queue_events
    WHERE widget_id=? AND status IN ('pending','sending','stale','overflow') GROUP BY status`);

  function sweep(widgetId) {
    const time = now();
    expire.run(time, widgetId, time - staleAfter);
  }

  function enqueue(widgetId, input, { priority = 0, firstGift = false, review = false } = {}) {
    const event = streamEvent(input);
    const amount = event.amount;
    const irt =
      amount?.currency === 'IRT'
        ? amount.value
        : amount?.currency === 'IRR'
          ? amount.value / 10
          : amount?.convertedIrt;
    const large = event.kind === 'donation' && irt >= priorityAmount;
    const rank = Math.max(Number.isSafeInteger(priority) ? priority : 0, large || firstGift ? 1 : 0);
    ensure.run(widgetId);
    const added = insert.run(
      widgetId,
      event.id,
      Date.parse(event.at),
      rank,
      Number(large),
      JSON.stringify(event),
    );
    if (!added.changes) return { seq: existing.get(widgetId, event.id).seq, duplicate: true };

    if (review)
      db.prepare("UPDATE widget_queue_events SET status='review' WHERE seq=?").run(added.lastInsertRowid);
    sweep(widgetId);
    // Never interrupt a delivery or drop a large donation. The limit is soft
    // only when every waiting event is protected.
    const extra = count.get(widgetId).n - maxQueue;
    if (extra > 0) overflow.run(now(), widgetId, extra);
    return { seq: added.lastInsertRowid, duplicate: false };
  }

  function waitMs(widgetId) {
    const last = state.get(widgetId)?.last_ack_at;
    return last == null ? 0 : Math.max(0, last + gap - now());
  }

  // Reconnect re-offers the exact unacknowledged sequence. A cumulative
  // last_seq comparison would lose earlier, lower-priority events.
  function next(widgetId, kinds) {
    sweep(widgetId);
    if (state.get(widgetId)?.paused || waitMs(widgetId)) return null;
    const row = kinds ? matching.get(widgetId, JSON.stringify(kinds)) : first.get(widgetId);
    if (!row) return null;
    if (row.status !== 'sending') send.run(row.seq);
    return { seq: row.seq, event: JSON.parse(row.payload) };
  }

  function ack(widgetId, seq, spacing = gap) {
    if (!Number.isSafeInteger(seq)) return false;
    const row = sent.get(widgetId, seq);
    if (!row) return false;
    const time = now();
    played.run(row.payload, time + Math.min(90500, Math.max(0, spacing)) - gap, widgetId);
    finish.run('played', time, seq);
    return true;
  }

  function control(widgetId, action, { confirmed = false } = {}) {
    ensure.run(widgetId);
    sweep(widgetId);
    switch (action) {
      case 'pause':
      case 'resume':
        pause.run(Number(action === 'pause'), widgetId);
        return true;
      case 'mute':
      case 'unmute':
        mute.run(Number(action === 'mute'), widgetId);
        return true;
      case 'skip': {
        const row = first.get(widgetId);
        if (!row) return false;
        finish.run('skipped', now(), row.seq);
        return true;
      }
      case 'replay': {
        const last = state.get(widgetId).last_played;
        if (!last) return false;
        return enqueue(
          widgetId,
          {
            ...JSON.parse(last),
            id: randomUUID(),
            at: new Date(now()).toISOString(),
          },
          { priority: 2 },
        );
      }
      case 'clear':
        if (confirmed !== true) return false;
        clear.run(now(), widgetId);
        return true;
      default:
        throw new RangeError('فرمان صف معتبر نیست.');
    }
  }

  function status(widgetId) {
    sweep(widgetId);
    const row = state.get(widgetId);
    const stats = {
      paused: !!row?.paused,
      muted: !!row?.muted,
      pending: 0,
      sending: 0,
      stale: 0,
      overflow: 0,
    };
    for (const item of totals.all(widgetId)) stats[item.status] = item.n;
    return stats;
  }

  return {
    enqueue: db.transaction(enqueue).immediate,
    next: db.transaction(next).immediate,
    ack: db.transaction(ack).immediate,
    control: db.transaction(control).immediate,
    status: db.transaction(status).immediate,
    waitMs,
  };
}

module.exports = { installQueue, createQueue, streamEvent, testEvent };
