'use strict';
const { createHash } = require('node:crypto');
const { EventEmitter } = require('node:events');
const { alerts } = require('../public/widget-engine/catalog.mjs');
const bus = new EventEmitter();
const aliases = { renew: 'resub', gift: 'giftsub', kicks: 'platform_currency', redeem: 'points_redeem' };
const clean = (text, n) =>
  String(text || '')
    .replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .slice(0, n);
function capture(channel, type, key, data = {}, at = Date.now()) {
  const assistant=require('./assistant/store'),{prefs,state}=assistant.read(channel);
  if(state.panic)return;
  if(prefs.privacy)data={...data,message:assistant.clean(data.message),name:assistant.clean(data.name)};
  const amount = Math.max(0, Number(data.amount) || 0);
  const kind = type === 'gift' && amount > 1 ? 'giftsub_bulk' : aliases[type] || type;
  if (!['chat', 'song'].includes(kind) && !Object.hasOwn(alerts, kind)) return;
  const finance = kind === 'donation';
  // Only public chat, approved event details and opaque delivery IDs cross the boundary.
  const event = {
    id: createHash('sha256')
      .update(JSON.stringify([channel, data.provider, type, key]))
      .digest('hex'),
    kind,
    source: finance ? 'finance' : 'platform',
    at: new Date(at).toISOString(),
    actor: { displayName: clean(data.name, 42) || 'ناشناس' },
    message: clean(data.message, 280),
    operator:
      (type === 'chat' &&
        (Number(data.uid) === Number(channel) ||
          data.badges?.some((v) => ['broadcaster', 'moderator'].includes(v)))) ||
      false,
    reward: clean(data.reward, 80),
    count: Math.trunc(amount) || 1,
    months: Math.trunc(amount) || 1,
  };
  if (type === 'chat' && !prefs.privacy) {
    const allowed = ['broadcaster','moderator','vip','subscriber','bot','system'];
    event.actor.badges = allowed.filter(b=>data.badges?.includes(b));
    if (Number(data.uid) === Number(channel) && !event.actor.badges.includes('broadcaster'))
      event.actor.badges.push('broadcaster');
  }
  if (Number.isSafeInteger(data.tier) && data.tier > 0) event.actor.tier = data.tier;
  if (finance) event.amount = { value: amount, currency: 'IRT' };
  try {
    bus.emit('event', channel, event);
  } catch {
    console.warn('[widgets] دریافت رویداد ناموفق بود');
  }
}
module.exports = { bus, capture };
