// Bot-account connection is owner-only (2026-12-11): the site owner
// connects the PATOGHbot account ONCE from the admin panel and every
// streamer shares that single global bot_account row. Streamers never
// see a "connect the bot account" step.
//
// The admin panel's token lives only in page memory (no cookie), so the
// OAuth redirect cannot carry admin auth. Instead the panel asks
// POST /admin/api/bot-connect/start (behind requireAdmin) for a
// one-time ticket and navigates to /auth/kick/start?role=bot&ticket=…
// The ticket is single-use, short-lived, stored hashed, and carries the
// requested scope set server-side so the query string cannot widen it.
'use strict';

const crypto = require('crypto');

const TICKET_TTL_MS = 5 * 60e3;
const tickets = new Map(); // sha256(ticket) -> { scope, expiresAt }

const hash = (ticket) => crypto.createHash('sha256').update(String(ticket || ''), 'utf8').digest('hex');

function prune() {
  const now = Date.now();
  for (const [key, row] of tickets) {
    if (row.expiresAt <= now) tickets.delete(key);
  }
}

// scope: 'moderation' for the full scope set, anything else = default set.
function createTicket(scope) {
  prune();
  const ticket = crypto.randomBytes(32).toString('base64url');
  tickets.set(hash(ticket), {
    scope: scope === 'moderation' ? 'moderation' : 'default',
    expiresAt: Date.now() + TICKET_TTL_MS,
  });
  return ticket;
}

// Single-use: a valid ticket is consumed whether or not login succeeds.
function consumeTicket(ticket) {
  if (typeof ticket !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(ticket)) return null;
  const key = hash(ticket);
  const row = tickets.get(key);
  if (!row) return null;
  tickets.delete(key);
  if (row.expiresAt <= Date.now()) return null;
  return row;
}

module.exports = { createTicket, consumeTicket, TICKET_TTL_MS };
