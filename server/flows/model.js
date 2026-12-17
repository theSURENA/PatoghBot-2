const { httpError } = require('../errors');
function check(ok, msg = 'تنظیمات فلو معتبر نیست.') {
  if (!ok) throw httpError(400, msg);
}
const integer = (n, min = 0, max = 1000000) => Number.isSafeInteger(n) && n >= min && n <= max;
const string = (s, max = 400) => typeof s === 'string' && s.trim() && s.length <= max;
const time = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const limits = ['cooldown', 'perUser', 'minute', 'hour', 'session', 'target'];
function validateAction(a, nested = false) {
  check(a && typeof a === 'object');
  switch (a.type) {
    case 'delay':
      check(integer(a.seconds, 1, 86400));
      break;
    case 'points':
      check(integer(a.delta, -1000000) && a.delta !== 0);
      break;
    case 'switch':
      check(typeof a.on === 'boolean');
      break;
    case 'add':
    case 'remove':
    case 'draw':
    case 'reset':
      break;
    case 'random':
      check(!nested && Array.isArray(a.choices) && a.choices.length > 1 && a.choices.length <= 12);
      a.choices.forEach((choice) => validateAction(choice, true));
      break;
    default:
      require('./actions').validate(a);
  }
}
function validate(input) {
  check(
    input &&
      JSON.stringify(input).length <= 16000 &&
      string(input.name, 80) &&
      typeof input.enabled === 'boolean',
  );
  const { name, enabled, trigger, actions, condition = null, reset = 'manual', live = false } = input;
  require('./triggers').validateTrigger(trigger, { check, integer, string, time });
  if (condition !== null) require('./conditions').validate(condition);
  check(['manual', 'day', 'session'].includes(reset) && typeof live === 'boolean');
  check(Array.isArray(actions) && actions.length && actions.length <= 24, 'یک تا ۲۴ مرحله انتخاب کنید.');
  actions.forEach((a) => validateAction(a));
  let f = { name: name.trim(), enabled, trigger, actions, condition, reset, live };
  for (const k of limits) {
    f[k] = input[k] ?? 0;
    check(integer(f[k]));
  }
  return f;
}
// Portable files contain only structure and public parameters. Even arbitrary
// free text (including names, URLs and regexes) can contain private data.
function portable(input) {
  const f = validate(input);
  const defaults = require('./recipes').map((r) => r.flow);
  // Only literals shipped as part of public recipes can cross accounts.
  function publicFields(node, candidates) {
    const out = {};
    for (const key of ['text', 'keyword', 'scene']) {
      if (
        typeof node[key] === 'string' &&
        candidates.some((x) => x.type === node.type && x[key] === node[key])
      )
        out[key] = node[key];
    }
    return out;
  }
  const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
  function condition(c) {
    if (!c) return null;
    if (c.items && ['and', 'or', 'not'].includes(c.op)) return { op: c.op, items: c.items.map(condition) };
    const keys = {
      number: ['field', 'compare', 'value'],
      chance: ['value'],
      time: ['from', 'to'],
      role: ['role'],
      grant: ['grant'],
    };
    return { op: c.op, ...pick(c, keys[c.op] || []) };
  }
  function action(a) {
    const out = {
      type: a.type,
      ...publicFields(
        a,
        defaults.flatMap((f) => f.actions),
      ),
    };
    if (a.type === 'random') out.choices = a.choices.map(action);
    if (a.type === 'sound' && require('../redeem-actions').BUILTIN_SOUNDS.includes(a.url)) out.url = a.url;
    if (a.type === 'points') out.delta = a.delta;
    if (a.type === 'delay') out.seconds = a.seconds;
    if (a.type === 'volume') out.volume = a.volume;
    if (a.type === 'tts') out.minimum = a.minimum || 0;
    if (typeof a.on === 'boolean') out.on = a.on;
    return out;
  }
  const t = f.trigger;
  const trigger = {
    ...pick(t, ['type', 'minimum', 'quiet']),
    ...publicFields(
      t,
      defaults.map((f) => f.trigger),
    ),
  };
  if (t.type === 'donation') trigger.provider = t.provider || 'all';
  if (t.type === 'daily') trigger.at = t.at;
  if (t.type === 'timer') trigger.interval = t.interval;
  return {
    version: 1,
    ...pick(f, [...limits, 'live', 'reset']),
    trigger,
    condition: condition(f.condition),
    actions: f.actions.map(action),
    enabled: false,
    name: 'قالب واردشده',
  };
}

// Import into an inactive draft only. Discard sender identifiers, endpoints,
// state and arbitrary strings before the editor can display or resubmit them.
function importDraft(file) {
  check(
    file?.version === 1 && Array.isArray(file.actions) && file.trigger?.type,
    'نسخه یا ساختار فایل معتبر نیست.',
  );
  function hydrate(a, nested = false) {
    check(a && typeof a.type === 'string');
    if (a.type === 'random') {
      check(!nested && Array.isArray(a.choices));
      return { type: a.type, choices: a.choices.map((choice) => hydrate(choice, true)) };
    }
    const sample = { ...a, id: 1, options: ['الف', 'ب'], source: 'نمونه', filter: 'نمونه', body: '{}' };
    for (const k of ['text', 'keyword', 'scene']) if (!string(sample[k])) sample[k] = 'نمونه';
    if (!require('../redeem-actions').BUILTIN_SOUNDS.includes(a.url)) sample.url = 'https://example.invalid/';
    return sample;
  }
  const trigger = { ...file.trigger };
  if (!string(trigger.text)) trigger.text = 'نمونه';
  return portable({
    ...file,
    trigger,
    name: 'پیش‌نویس',
    enabled: false,
    actions: file.actions.map((a) => hydrate(a)),
  });
}
module.exports = { validate, portable, importDraft, check, integer, string, time };
