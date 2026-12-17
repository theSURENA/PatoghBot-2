const db = require('../db');
const { check, time } = require('./model');
const operators = {
  '>': (a, b) => a > b,
  '<': (a, b) => a < b,
  '=': (a, b) => a === b,
  '>=': (a, b) => a >= b,
  '<=': (a, b) => a <= b,
  '!=': (a, b) => a !== b,
};
const fields = ['amount', 'viewers', 'count', 'length', 'points'];
function validate(c, depth = 0) {
  check(c && depth <= 5, 'ساختار شرط پیچیده یا ناقص است.');
  switch (c.op) {
    case 'and':
    case 'or':
    case 'not':
      check(
        Array.isArray(c.items) &&
          c.items.length > 0 &&
          c.items.length < 17 &&
          (c.op !== 'not' || c.items.length === 1),
      );
      c.items.forEach((child) => validate(child, depth + 1));
      break;
    case 'role':
      check(['moderator', 'broadcaster', 'subscriber', 'vip', 'og'].includes(c.role));
      break;
    case 'grant':
      check(['edit_commands', 'manage_raffle'].includes(c.grant));
      break;
    case 'time':
      check(time(c.from) && time(c.to));
      break;
    case 'member':
      break;
    case 'chance':
      check(Number.isFinite(c.value) && c.value >= 0 && c.value <= 100);
      break;
    case 'number':
      check(fields.includes(c.field) && Object.hasOwn(operators, c.compare) && Number.isFinite(c.value));
      break;
    default:
      check(false, 'شرط ناشناخته است.');
  }
}
function evaluate(c, { channel, e, s, now, trace }) {
  const { op, field, compare, value } = c;
  let ok = false,
    label = op;
  switch (op) {
    case 'and':
    case 'or':
    case 'not': {
      const results = c.items.map((child) => evaluate(child, { channel, e, s, now, trace }));
      ok = op === 'not' ? !results[0] : op === 'and' ? results.every(Boolean) : results.some(Boolean);
      break;
    }
    case 'role':
      label = c.role;
      ok = !!e.uid && require('../bot').canUseCommand(channel, { id: e.uid, badges: e.badges }, c.role);
      break;
    case 'grant':
      label = c.grant;
      ok =
        channel === e.uid ||
        !!(
          e.uid &&
          db
            .prepare(
              'SELECT edit_commands,manage_raffle FROM moderators WHERE channel_id=? AND kick_user_id=?',
            )
            .get(channel, e.uid)?.[c.grant]
        );
      break;
    case 'member':
      ok = s.members.some((m) => m.uid === e.uid);
      break;
    case 'time': {
      const current = new Date(now + 12600000).toISOString().slice(11, 16);
      ok = c.from <= c.to ? current >= c.from && current <= c.to : current >= c.from || current <= c.to;
      label = c.from + ' – ' + c.to;
      break;
    }
    case 'chance':
      ok = Math.random() * 100 < value;
      label = 'احتمال ' + value + '٪';
      break;
    case 'number': {
      const n =
        field === 'count'
          ? s.count + 1
          : field === 'length'
            ? Array.from(e.message || '').length
            : field === 'points'
              ? e.uid
                ? require('../points').getBalance(channel, e.uid)?.points
                : null
              : e[field];
      ok = Number.isFinite(n) && operators[compare](n, value);
      label = field + ' ' + compare + ' ' + value;
      break;
    }
  }
  trace.push({ label, ok, reason: ok ? undefined : 'شرط برقرار نیست' });
  return ok;
}
module.exports = { validate, evaluate };
