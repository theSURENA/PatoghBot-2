'use strict';
const { createHash, randomBytes } = require('node:crypto');
const { rateLimit } = require('./ratelimit');
const { httpError } = require('./errors');
const { validStroke } = require('../public/widget-engine/ink.mjs');
const { settings } = require('../public/widget-engine/registry.mjs');

const digest = (token) => createHash('sha256').update(token).digest('hex');

// Ephemeral, write-only capabilities. Never reuse a source credential or store strokes.
function installInk({ studio, source, publish, read, ready }) {
  const tickets = new Map();
  function revoke(channel) {
    for (const [key, ticket] of tickets)
      if (ticket.channel === channel || ticket.until <= Date.now()) tickets.delete(key);
  }
  function post(row, line, guest) {
    if (!validStroke(line)) throw httpError(400, 'فرمان نقاشی معتبر نیست.');
    const c = settings('W31', JSON.parse(row.config));
    if (!c.enabled) throw httpError(409, 'نقاشی غیرفعال است.');
    if (
      guest &&
      (!c.options.guestLink || ((line.clear || line.tool === 'پاک‌کن') && !c.options.guestCanClear))
    )
      throw httpError(403, 'اجازهٔ پاک کردن ندارید.');
    const msg = { type: 'ink', line };
    publish(row.id, msg);
    const scene = read(row.channel_id, 'scene');
    if (!scene || scene.deleted_at) return;
    const { enabled, layers } = JSON.parse(scene.config);
    if (enabled && layers.some((l) => l.kind === 'W31' && !l.hidden)) publish(scene.id, msg);
  }
  studio.post('/W31/guest', (req, res) => {
    const row = req.widget;
    const { enabled, options } = settings('W31', JSON.parse(row.config));
    res.set('Cache-Control', 'no-store');
    if (req.body?.revoke === true) {
      revoke(row.channel_id);
      return res.json({ revoked: true });
    }
    if (!enabled || !options.guestLink) throw httpError(409, 'ابتدا دسترسی مهمان را فعال و ذخیره کنید.');
    revoke(row.channel_id);
    const secret = randomBytes(32).toString('base64url');
    const until = Date.now() + options.guestTokenTTL * 60000;
    tickets.set(digest(secret), { channel: row.channel_id, until });
    res.json({ url: '/widget-engine/draw.html#' + secret, until });
  });
  studio.post('/W31/ink', (req, res) => {
    post(req.widget, req.body, false);
    res.json({ sent: true });
  });
  source.post('/ink', rateLimit({ windowMs: 60000, max: 480 }), ready, (req, res) => {
    const key = /^Ink ([A-Za-z0-9_-]{43})$/.exec(req.get('Authorization') || '')?.[1];
    const ticket = key && tickets.get(digest(key));
    if (!ticket || ticket.until <= Date.now()) return res.sendStatus(401);
    const row = read(ticket.channel, 'W31');
    if (!row || row.deleted_at) return res.sendStatus(401);
    if (!req.is('application/json')) return res.sendStatus(400);
    post(row, req.body, true);
    res.json({ sent: true });
  });
  return revoke;
}
module.exports = { installInk };
