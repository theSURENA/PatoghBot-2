'use strict';
const { createHash, randomBytes, randomUUID } = require('node:crypto');
const { Router } = require('express');
const db = require('./db');
const { httpError } = require('./errors');
const { rateLimit } = require('./ratelimit');
const { seal, open, sealingActive } = require('./secrets');
const { migrate } = require('./widget-migration');
const { createQueue, testEvent } = require('./widget-queue');
const { registry, settings } = require('../public/widget-engine/registry.mjs');

const feature_flags = Object.freeze({ enforcePlans: false });
const hash = (token) => createHash('sha256').update(token).digest('hex');
const studio = Router();
const source = Router();
const listeners = new Map();
// ACK records the start of playback. Keep 500ms free after a 3s test.
const displayMs = 3000;
const intervalMs = 500;
let queue;
const { accepts, alerts } = require('../public/widget-engine/catalog.mjs');
const { bus } = require('./widget-events');
const aggregate = new Set(['W05', 'W08', 'W17', 'W21', 'W22', 'W35']);
const queued = new Set(['W01', 'W02', 'W04']);
const windows = new Map();
function total(id) {
  return db.prepare('SELECT COALESCE(SUM(value),0) n FROM widget_totals WHERE source=?').get(id).n;
}
function filtered(config, event) {
  const copy = { ...event };
  for (const word of (config.options?.filter || '')
    .split(/[,،]/)
    .map((w) => w.trim())
    .filter(Boolean))
    copy.message = copy.message.replaceAll(word, '***');
  if (config.rules?.[event.kind]?.hideMessage) copy.message = '';
  return copy;
}
function duration(kind, config, event) {
  if (!event || event.source === 'test') return displayMs;
  if (kind === 'scene')
    return Math.max(
      displayMs,
      ...config.layers
        .filter((l) => !l.hidden && accepts(l.kind, l.config, event))
        .map((l) => duration(l.kind, l.config, event)),
    );
  const rule = config.rules?.[event.kind];
  return rule ? (rule.duration + rule.delay) * 1000 : displayMs;
}
let installed = false;
bus.on('event', (channel, event) => {
  if (!installed) {
    if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name='widget_totals'").get()) return;
    installed = true;
  }
  if (!queue) queue = createQueue(db, { gap: displayMs + intervalMs });
  const chat = event.kind === 'chat';
  const rows = db
    .prepare(
      "SELECT id,kind,config FROM widget_sources WHERE channel_id=? AND deleted_at IS NULL AND kind!='W00'",
    )
    .all(channel);
  for (const row of rows) {
    const { id, kind } = row;
    if (chat && !listeners.has(id)) continue;
    const c = JSON.parse(row.config);
    if (!accepts(kind, c, event)) continue;
    const safe = filtered(c, event);
    if (aggregate.has(kind)) {
      const amount = ['W05', 'W22', 'W35'].includes(kind) ? (event.amount?.value ?? 1) : 1;
      const result = db
        .prepare('INSERT OR IGNORE INTO widget_totals VALUES (?,?,?)')
        .run(id, event.id, amount);
      if (result.changes) publish(id, { type: 'total', value: total(id) });
    } else if (queued.has(kind) || (kind === 'scene' && Object.hasOwn(alerts, event.kind))) {
      if (c.options?.offline && liveState(channel).live === false) continue;
      if (c.options?.rateLimit) {
        const recent = (windows.get(id) || []).filter((t) => t > Date.now() - 60000);
        if (recent.length >= c.options.rateLimit) continue;
        windows.set(id, [...recent, Date.now()]);
      }
      if (!queue.enqueue(id, safe).duplicate) pump(id);
    } else publish(id, { type: 'activity', event: safe });
  }
});

function ready(req, res, next) {
  res.set('Cache-Control', 'no-store');
  if (!queue) {
    migrate(db);
    queue = createQueue(db, { gap: displayMs + intervalMs });
  }
  next();
}

function send(res, data) {
  if (!res.destroyed && !res.writableEnded && !res.write('data: ' + JSON.stringify(data) + '\n\n')) {
    // A stalled client reconnects to the authoritative snapshot, not a growing buffer.
    if (res.writableLength > 128 * 1024) res.destroy();
  }
}
function publish(id, data) {
  for (const res of listeners.get(id) || []) {
    send(res, data);
    if (data.type === 'revoked') res.end();
  }
  if (data.type === 'revoked') listeners.delete(id);
}
function liveState(channel) {
  const state = db.prepare('SELECT is_live,updated_at FROM live_state WHERE channel_id=?').get(channel);
  return state ? { live: !!state.is_live, at: state.updated_at } : { live: null };
}
function status(id) {
  const row = db.prepare('SELECT last_seen,channel_id FROM widget_sources WHERE id=?').get(id);
  return {
    connected: !!listeners.get(id)?.size,
    lastSeen: row.last_seen,
    queue: { ...queue.status(id), playing: queue.waitMs(id) > intervalMs },
    stream: liveState(row.channel_id),
    total: total(id),
  };
}
function view(row) {
  return {
    id: row.id,
    kind: row.kind,
    revision: row.revision,
    config: settings(row.kind, JSON.parse(row.config)),
    deletedAt: row.deleted_at,
    updatedAt: row.updated_at,
    hasLink: !!row.token_hash,
    copyable: !!row.sealed_link && sealingActive(),
    feature_flags,
    ...status(row.id),
  };
}

const read = (channel, kind) =>
  db.prepare('SELECT * FROM widget_sources WHERE channel_id=? AND kind=?').get(channel, kind);
studio.use((req, res, next) => {
  if (req.role !== 'owner') throw httpError(403, 'این بخش فقط برای صاحب کانال است.');
  if (req.method !== 'GET' && (!req.is('application/json') || req.get('X-Patogh-Widget') !== '1'))
    throw httpError(400, 'درخواست معتبر نیست.');
  next();
});
studio.use(
  '/:kind',
  (req, res, next) => {
    const { kind } = req.params;
    if (!registry.has(kind)) throw httpError(404, 'ویجت پیدا نشد.');
    next();
  },
  ready,
  (req, res, next) => {
    const { kind } = req.params;
    const channel = req.channel.id;
    if (req.method === 'POST' && req.path === '/open') {
      db.prepare(
        `INSERT INTO widget_sources(id,channel_id,kind,revision,config,updated_at)
      VALUES (?,?,?,1,?,?) ON CONFLICT(channel_id,kind) DO NOTHING`,
      ).run(randomUUID(), channel, kind, JSON.stringify(settings(kind)), Date.now());
    }
    const row = read(channel, kind);
    if (!row) throw httpError(404, 'ویجت پیدا نشد.');
    if (row.deleted_at && !['/', '/open', '/restore'].includes(req.path))
      throw httpError(410, 'ویجت حذف شده است.');
    req.widget = row;
    next();
  },
);
studio.post('/:kind/open', (req, res) => res.json(view(req.widget)));
studio.get('/:kind', (req, res) => res.json(view(req.widget)));
studio.get('/:kind/status', (req, res) =>
  res.json({ ...status(req.widget.id), revision: req.widget.revision }),
);
studio.get('/:kind/history', (req, res) => {
  const versions = db
    .prepare('SELECT * FROM widget_versions WHERE source_id=? ORDER BY revision DESC LIMIT 20')
    .all(req.widget.id);
  res.json({
    versions: versions.map((v) => ({
      revision: v.revision,
      at: v.at,
      config: settings(req.widget.kind, JSON.parse(v.config)),
    })),
  });
});

function checkRevision(req) {
  if (req.body.revision !== req.widget.revision)
    throw httpError(409, 'نسخهٔ دیگری ذخیره شده است. تغییرات را بررسی کنید.');
}
studio.post('/:kind/save', (req, res) => {
  checkRevision(req);
  const row = req.widget;
  let config;
  try {
    config = settings(row.kind, req.body.config ?? null, true);
  } catch {
    throw httpError(400, 'مقدار تنظیمات معتبر نیست. متن و اندازه‌ها را بررسی کنید.');
  }
  const previous = JSON.parse(row.config);
  const patch = Object.fromEntries(Object.entries(config).filter(([k, v]) => previous[k] !== v));
  db.transaction(() => {
    db.prepare('INSERT INTO widget_versions VALUES (?,?,?,?)').run(
      row.id,
      row.revision,
      row.config,
      row.updated_at,
    );
    db.prepare(
      'DELETE FROM widget_versions WHERE source_id=? AND revision NOT IN (SELECT revision FROM widget_versions WHERE source_id=? ORDER BY revision DESC LIMIT 20)',
    ).run(row.id, row.id);
    const result = db
      .prepare(
        'UPDATE widget_sources SET config=?,revision=revision+1,updated_at=? WHERE id=? AND revision=?',
      )
      .run(JSON.stringify(config), Date.now(), row.id, row.revision);
    if (!result.changes) throw httpError(409, 'نسخه تغییر کرده است.');
  }).immediate();
  const revision = row.revision + 1;
  publish(row.id, { type: 'patch', revision, patch });
  if (config.enabled && !previous.enabled) pump(row.id);
  res.json({ revision });
});

for (const action of ['delete', 'restore']) {
  studio.post('/:kind/' + action, (req, res) => {
    checkRevision(req);
    const row = req.widget;
    if ((action === 'restore') !== !!row.deleted_at) throw httpError(409, 'وضعیت ویجت تغییر کرده است.');
    db.prepare('UPDATE widget_sources SET deleted_at=?,revision=revision+1,updated_at=? WHERE id=?').run(
      action === 'delete' ? Date.now() : null,
      Date.now(),
      row.id,
    );
    if (action === 'delete') publish(row.id, { type: 'revoked' });
    res.json(view(read(req.channel.id, row.kind)));
  });
}

function issue(row) {
  const token = randomBytes(32).toString('base64url');
  db.prepare('UPDATE widget_sources SET token_hash=?,sealed_link=?,last_seen=NULL WHERE id=?').run(
    hash(token),
    sealingActive() ? seal(token) : null,
    row.id,
  );
  publish(row.id, { type: 'revoked' });
  return token;
}
// The fragment stays off the HTTP request line. Never store a plaintext copy,
// even on an installation without a configured sealing key.
studio.post('/:kind/link', (req, res) => {
  const row = req.widget;
  if (row.token_hash && (!row.sealed_link || !sealingActive()))
    throw httpError(409, 'کپی دوباره در دسترس نیست. برای دریافت لینک تازه، لینک را بچرخانید.');
  res.json({ url: '/widget-engine/#' + (row.token_hash ? open(row.sealed_link) : issue(row)) });
});
studio.post('/:kind/rotate', (req, res) => {
  if (req.body.confirmed !== true) throw httpError(400, 'تغییر لینک نیاز به تأیید دارد.');
  res.json({ url: '/widget-engine/#' + issue(req.widget) });
});

function pump(id, only) {
  const clients = listeners.get(id);
  if (!clients?.size) return;
  const row = db.prepare('SELECT config FROM widget_sources WHERE id=? AND deleted_at IS NULL').get(id);
  if (!row || !JSON.parse(row.config).enabled) return;
  const item = queue.next(id);
  if (!item) return;
  for (const res of only ? [only] : clients) {
    if (res.delivery === item.seq) continue;
    res.delivery = item.seq;
    send(res, { type: 'event', ...item, muted: queue.status(id).muted });
  }
}
studio.post(
  '/:kind/test',
  rateLimit({ windowMs: 60000, max: 60, key: (req) => req.channel.id }),
  (req, res) => {
    if (typeof req.body.id !== 'string' || !/^[a-f0-9-]{36}$/i.test(req.body.id))
      throw httpError(400, 'شناسهٔ تست معتبر نیست.');
    if (!JSON.parse(req.widget.config).enabled) throw httpError(409, 'ابتدا ویجت را فعال کنید.');
    const { id } = req.widget;
    const sample = testEvent(req.body.id);
    if (req.widget.kind !== 'W00') {
      sample.actor.displayName = 'بینندهٔ نمونه';
      sample.kind = Object.hasOwn(alerts, req.body.event) ? req.body.event : 'follow';
      sample.amount = { value: 120000, currency: 'IRT' };
      sample.months = 3;
      sample.count = 4;
    }
    const item = queue.enqueue(id, sample);
    pump(id);
    res.json({ ...item, ...status(id) });
  },
);
studio.post('/:kind/control', (req, res) => {
  const { action, confirmed } = req.body;
  const { id } = req.widget;
  // Once the renderer has acknowledged, the active item is no longer pending.
  // Skipping it must not also throw away the next event.
  const playing = queue.waitMs(id) > intervalMs;
  if (!(action === 'skip' && playing)) {
    if (
      !['pause', 'resume', 'mute', 'unmute', 'skip', 'replay', 'clear'].includes(action) ||
      !queue.control(id, action, { confirmed })
    )
      throw httpError(400, 'اجرای این فرمان ممکن نیست.');
  }
  if (playing && ['skip', 'clear'].includes(action)) {
    db.prepare('UPDATE widget_queue_state SET last_ack_at=? WHERE widget_id=?').run(
      Date.now() - displayMs,
      id,
    );
    setTimeout(() => pump(id), intervalMs + 1).unref();
  }
  if (['mute', 'unmute'].includes(action)) publish(id, { type: 'mute', muted: action === 'mute' });
  if (['skip', 'clear'].includes(action)) publish(id, { type: 'skip' });
  pump(id);
  res.json(status(id));
});

source.use(
  rateLimit({ windowMs: 60000, max: 300 }),
  (req, res, next) => {
    const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.get('authorization') || '')?.[1];
    if (!token) return res.sendStatus(401);
    req.widgetHash = hash(token);
    next();
  },
  ready,
  (req, res, next) => {
    req.widget = db
      .prepare('SELECT * FROM widget_sources WHERE token_hash=? AND deleted_at IS NULL')
      .get(req.widgetHash);
    if (!req.widget) return res.status(401).json({ message: 'لینک این ویجت باطل شده است.' });
    next();
  },
);
source.get('/events', (req, res) => {
  const row = req.widget;
  const { id } = row;
  const clients = listeners.get(id) || new Set();
  if (clients.size >= 20) return res.sendStatus(429);
  clients.add(res);
  listeners.set(id, clients);
  res.set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-store, no-transform',
    'X-Accel-Buffering': 'no',
  });
  const seen = db.prepare('UPDATE widget_sources SET last_seen=? WHERE id=?');
  seen.run(Date.now(), id);
  send(res, {
    type: 'snapshot',
    kind: row.kind,
    revision: row.revision,
    config: settings(row.kind, JSON.parse(row.config)),
    stream: liveState(row.channel_id),
    total: total(row.id),
  });
  pump(id, res);
  const heartbeat = setInterval(() => {
    try {
      const latest = read(row.channel_id, row.kind);
      if (!latest || latest.token_hash !== row.token_hash || latest.deleted_at) {
        send(res, { type: 'revoked' });
        return res.end();
      }
      seen.run(Date.now(), id);
      send(res, { type: 'heartbeat', revision: latest.revision, stream: liveState(row.channel_id) });
      pump(id, res);
    } catch {
      res.end();
    }
  }, 15000);
  res.on('close', () => {
    clearInterval(heartbeat);
    clients.delete(res);
    if (!clients.size && listeners.get(id) === clients) listeners.delete(id);
  });
});
source.post('/ack', (req, res) => {
  const { id } = req.widget;
  const playing = db
    .prepare("SELECT payload FROM widget_queue_events WHERE widget_id=? AND status='sending'")
    .get(id);
  const spacing =
    intervalMs +
    duration(req.widget.kind, JSON.parse(req.widget.config), playing && JSON.parse(playing.payload));
  if (queue.ack(id, req.body?.seq, spacing)) setTimeout(() => pump(id), queue.waitMs(id) + 1).unref();
  res.sendStatus(204);
});
module.exports = { studio, source };
