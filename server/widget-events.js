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
function makeEvent(channel, type, key, data = {}, at = Date.now(), prefs = {}) {
  const assistant=require('./assistant/store');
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
    ...(data.displayOnly?{displayOnly:true}:{}),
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
    const allowed = ['broadcaster','moderator','vip','subscriber','founder','og','verified','staff','sub_gifter','level','bot','system'];
    const display = Array.isArray(data.displayBadges) ? data.displayBadges : data.badges;
    event.actor.badges = allowed.filter(b=>display?.includes(b));
    if (Number(data.uid) === Number(channel) && !event.actor.badges.includes('broadcaster'))
      event.actor.badges.push('broadcaster');
    // Guest identity is provided only by the trusted directory-backed server
    // view, never by a self-reported platform badge or message text.
    if(data.guestStreamer===true && Number(data.uid)!==Number(channel) && !event.actor.badges.includes('bot')){
      event.actor.badges=event.actor.badges.filter(b=>b!=='broadcaster');
      event.actor.badges.push('guest_streamer');
    }
    // Do not trust a raw platform/fixture badge named top_chatter. The live
    // hook supplies the existing server-computed session leader; backfill
    // uses one server lookup for the whole reconnect snapshot.
    if(Number.isSafeInteger(data.topChatterId)&&data.topChatterId>0&&Number(data.uid)===data.topChatterId&&!event.actor.badges.includes('bot'))
      event.actor.badges.push('top_chatter');
  }
  if (Number.isSafeInteger(data.tier) && data.tier > 0) event.actor.tier = data.tier;
  if (finance) event.amount = { value: amount, currency: 'IRT' };
  return event;
}
function capture(channel,type,key,data={},at=Date.now()) {
  const {prefs,state}=require('./assistant/store').read(channel);
  if(type==='chat' && (state.panic||prefs.privacy))require('./db').prepare(
    'UPDATE chat_messages SET widget_chat_public=-1 WHERE channel_id=? AND id=?',
  ).run(channel,key);
  if(state.panic)return;
  const event=makeEvent(channel,type,key,data,at,prefs);
  if(!event)return;
  // Only a chat event that passed the live widget gates is eligible for
  // reconnect history. Already-paired/private/flagged rows remain ineligible;
  // do not duplicate or newly retain chat content beyond the existing table.
  if(type==='chat' && !prefs.privacy) require('./db').prepare(
    'UPDATE chat_messages SET widget_chat_public=1 WHERE channel_id=? AND id=? AND deleted=0 AND flagged=0',
  ).run(channel,key);
  try {
    bus.emit('event', channel, event);
  } catch {
    console.warn('[widgets] دریافت رویداد ناموفق بود');
  }
}
module.exports = { bus, capture, makeEvent };
