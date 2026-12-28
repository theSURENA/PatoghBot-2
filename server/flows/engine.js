const db = require('../db');
const { createHash, randomUUID } = require('node:crypto');
const { httpError } = require('../errors');
const { isBotEnabled, getSettings } = require('../channels');
const points = require('../points');
const { validate, check } = require('./model');

db.exec(`
CREATE TABLE IF NOT EXISTS flows(
 id INTEGER PRIMARY KEY AUTOINCREMENT,channel INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
 kind TEXT NOT NULL,enabled INT NOT NULL, spec TEXT NOT NULL, updated INT NOT NULL,
 state TEXT NOT NULL DEFAULT '{}',key_hash TEXT
);
CREATE TABLE IF NOT EXISTS flow_origins (
 flow INTEGER PRIMARY KEY REFERENCES flows(id) ON DELETE CASCADE,
 channel INTEGER NOT NULL, origin TEXT NOT NULL, UNIQUE(channel,origin)
);
CREATE INDEX IF NOT EXISTS flow_channel ON flows(channel,kind,enabled);
CREATE TABLE IF NOT EXISTS flow_runs(
 id INTEGER PRIMARY KEY AUTOINCREMENT, flow INT NOT NULL REFERENCES flows(id) ON DELETE CASCADE,
 event TEXT NOT NULL, created INT NOT NULL,due INT NOT NULL,status TEXT NOT NULL,
 payload TEXT, trace TEXT NOT NULL, UNIQUE(flow,event)
);
CREATE INDEX IF NOT EXISTS flow_due ON flow_runs(status,due);
CREATE INDEX IF NOT EXISTS flow_history ON flow_runs(flow,id DESC);
`);
const hash = (s) => createHash('sha256').update(String(s)).digest('hex');
function get(channel, id) {
  const row = db.prepare('SELECT * FROM flows WHERE channel=? AND id=?').get(channel, id);
  if (!row) throw httpError(404, 'فلو پیدا نشد.');
  return row;
}
const spec = (row) => ({ ...JSON.parse(row.spec), enabled: !!row.enabled });
function save(channel, input, id) {
  const f = validate(input);
  const values = [f.trigger.type, +f.enabled, JSON.stringify(f), Date.now(), channel];
  if (id != null) {
    check(Number.isSafeInteger(id) && id > 0);
    const previous = get(channel, id);
    if (previous.kind !== f.trigger.type) db.prepare('UPDATE flows SET key_hash=NULL WHERE id=?').run(id);
    db.prepare('UPDATE flows SET kind=?,enabled=?,spec=?,updated=? WHERE channel=? AND id=?').run(
      ...values,
      id,
    );
  } else {
    check(
      db.prepare('SELECT count(*) n FROM flows WHERE channel=?').get(channel).n < 60,
      'سقف هر کانال ۶۰ فلو است.',
    );
    id = db
      .prepare('INSERT INTO flows(kind,enabled,spec,updated,channel) VALUES(?,?,?,?,?)')
      .run(...values).lastInsertRowid;
  }
  return id;
}
// A retry after the response is lost must not create a second live flow.
// Deleting a flow frees its recipe key via the foreign key above.
const createOnce = db.transaction((channel, origin, input) => {
  const found = db.prepare('SELECT flow FROM flow_origins WHERE channel=? AND origin=?').get(channel, origin);
  if (found) return found.flow;
  const id = save(channel, input);
  db.prepare('INSERT INTO flow_origins(flow,channel,origin) VALUES(?,?,?)').run(id, channel, origin);
  return id;
});
function list(channel) {
  return db
    .prepare(
      'SELECT f.*,o.origin FROM flows f LEFT JOIN flow_origins o ON o.flow=f.id WHERE f.channel=? ORDER BY f.id DESC',
    )
    .all(channel)
    .map((row) => ({
      ...spec(row),
      id: row.id,
      recipe: row.origin?.startsWith('recipe:') ? row.origin.slice(7) : undefined,
      hasKey: !!row.key_hash,
      last: db
        .prepare('SELECT status,created FROM flow_runs WHERE flow=? ORDER BY id DESC LIMIT 1')
        .get(row.id),
      ...summary(row),
    }));
}
function context(channel, data) {
  const live = db.prepare('SELECT is_live,viewers FROM live_state WHERE channel_id=?').get(channel);
  const session = db
    .prepare('SELECT id FROM stream_sessions WHERE channel_id=? ORDER BY id DESC LIMIT 1')
    .get(channel);
  return { viewers: live?.viewers || 0, ...data, live: !!live?.is_live, session: session?.id || 0 };
}
function stateOf(row, e, now) {
  const state = JSON.parse(row.state);
  const reset = spec(row).reset;
  const epoch =
    reset === 'session' ? e.session : reset === 'day' ? Math.floor((now + 12600000) / 86400000) : 0;
  if (state.epoch !== epoch || state.reset !== reset)
    return {
      reset,
      epoch,
      on: true,
      count: 0,
      members: [],
      times: [],
      users: {},
      session: e.session,
      total: 0,
    };
  if (state.session !== e.session) Object.assign(state, { session: e.session, total: 0 });
  return state;
}
function summary(row) {
  const { count, on, members } = stateOf(row, context(row.channel, {}), Date.now());
  return { count, on, size: members.length };
}
const writeState = (id, s) => db.prepare('UPDATE flows SET state=? WHERE id=?').run(JSON.stringify(s), id);
function checkpoint(row, state) {
  // A draft has no database row. Carry its changes into later simulated steps.
  if (row.simulated) row.state = JSON.stringify(state);
  else writeState(row.id, state);
}
function evaluate(row, e, now, trace) {
  const f = spec(row),
    s = stateOf(row, e, now);
  const gate = (label, pass) => {
    trace.push({ label, ok: !!pass });
    return pass;
  };
  if (!gate('ربات فعال باشد', isBotEnabled(getSettings(row.channel))) || !gate('سوییچ روشن باشد', s.on))
    return false;
  if (
    f.trigger.minimum &&
    !gate(
      f.trigger.type === 'raid' ? 'حداقل بیننده' : 'حداقل مبلغ',
      (f.trigger.type === 'raid' ? e.viewers : e.amount) >= f.trigger.minimum,
    )
  )
    return false;
  if (e.quiet && !gate('چت ساکت است', false)) return false;
  if (f.live && !gate('پخش زنده باشد', e.live)) return false;
  if (
    f.condition &&
    !require('./conditions').evaluate(f.condition, { channel: row.channel, e, s, now, trace })
  )
    return false;
  const key = e.uid || (e.name ? hash(e.name) : null);
  s.times = s.times.filter((t) => t > now - 3600000);
  if (f.cooldown && !gate('فاصلهٔ سراسری', !s.last || now - s.last >= f.cooldown * 1000)) return false;
  if (f.perUser) {
    if (!gate('شناسهٔ کاربر موجود باشد', key)) return false;
    if (!gate('فاصلهٔ هر کاربر', !s.users[key] || now - s.users[key] >= f.perUser * 1000)) return false;
    s.users = Object.fromEntries(Object.entries(s.users).filter(([, t]) => t > now - f.perUser * 1000));
  }
  if (f.minute && !gate('سقف دقیقه', s.times.filter((t) => t > now - 60000).length < f.minute)) return false;
  if (f.hour && !gate('سقف ساعت', s.times.length < f.hour)) return false;
  if (f.session && !gate('سقف جلسه', s.total < f.session)) return false;
  e.count = ++s.count;
  if (f.target) {
    if (!gate('رسیدن شمارنده به ' + f.target, s.count >= f.target)) {
      checkpoint(row, s);
      return false;
    }
    s.count = 0;
  }
  s.last = now;
  if (f.minute || f.hour) s.times.push(now);
  if (f.perUser) s.users[key] = now;
  s.total++;
  checkpoint(row, s);
  return true;
}
function adjust(c, uid, delta, type) {
  const balance = uid && points.getBalance(c, uid);
  if (type !== 'flow_refund') {
    check(require('../channels').isFeatureEnabled(getSettings(c), 'loyalty'), 'وفاداری کانال غیرفعال است.');
    check(
      !balance || !require('../known-bots').isKnownBotUsername(balance.username),
      'تغییر سکهٔ ربات مجاز نیست.',
    );
  }
  if (!balance) throw httpError(409, 'این رویداد بینندهٔ شناخته‌شده ندارد.');
  if (balance.points + delta < 0) throw httpError(409, 'موجودی سکه کافی نیست. زنجیره متوقف شد.');
  check(Number.isSafeInteger(balance.points + delta));
  db.prepare('UPDATE users SET points=points+? WHERE channel_id=? AND kick_user_id=?').run(delta, c, uid);
  db.prepare(
    'INSERT INTO point_transactions(channel_id,kick_user_id,delta,type,created_at) VALUES(?,?,?,?,?)',
  ).run(c, uid, delta, type, Date.now());
}
function local(row, p, a, now) {
  const { e } = p;
  const s = stateOf(row, e, now);
  switch (a.type) {
    case 'points':
      adjust(row.channel, e.uid, a.delta, 'flow');
      if (a.delta < 0) p.debit -= a.delta;
      return;
    case 'switch':
      s.on = a.on;
      break;
    case 'add':
      check(e.uid, 'شناسهٔ کاربر در دسترس نیست.');
      if (!s.members.some((m) => m.uid === e.uid)) {
        check(s.members.length < 5000, 'فهرست پر شده است.');
        s.members.push({ uid: e.uid, name: e.name });
      }
      break;
    case 'remove':
      s.members = s.members.filter((m) => m.uid !== e.uid);
      break;
    case 'draw':
      check(s.members.length, 'فهرست قرعه خالی است.');
      e.name = s.members.splice(Math.floor(Math.random() * s.members.length), 1)[0].name;
      break;
    case 'reset':
      return checkpoint(row, {});
    default:
      throw httpError(400, 'عملیات در دسترس نیست.');
  }
  checkpoint(row, s);
}
const update = db.prepare('UPDATE flow_runs SET status=?,due=?,payload=?,trace=? WHERE id=?');
function finish(run, status, due = 0) {
  update.run(status, due, due ? JSON.stringify(run.p) : null, JSON.stringify(run.trace), run.id);
}
function fail(run, error) {
  const { p, trace } = run;
  trace.push({
    label: p.actions[p.i]?.type || 'اجرا',
    ok: false,
    reason: error.httpStatus ? error.message : 'پاسخ سرویس تأیید نشد.',
  });
  if (p.debit) {
    adjust(p.channel, p.e.uid, p.debit, 'flow_refund');
    trace.push({ label: 'بازگشت سکه', ok: true, amount: p.debit });
  }
  finish(run, 'failed');
}
function enqueue(row, key, e, now = Date.now()) {
  const r = db
    .prepare(
      "INSERT OR IGNORE INTO flow_runs(flow,event,created,due,status,trace) VALUES(?,?,?,?,'queued','[]')",
    )
    .run(row.id, hash(key), now, now);
  if (!r.changes) return;
  const run = {
    id: r.lastInsertRowid,
    trace: [],
    p: {
      channel: row.channel,
      e: { ...e },
      actions: spec(row).actions.map(require('./actions').choose),
      i: 0,
      debit: 0,
    },
  };
  if (evaluate(row, run.p.e, now, run.trace)) finish(run, 'queued', now);
  else finish(run, 'skipped');
  return run.id;
}
const send = db.transaction((channel, id, key = randomUUID(), data = {}, test = false) => {
  const row = get(channel, id);
  check(test || row.enabled, 'فلو غیرفعال است.');
  return enqueue(row, key, context(channel, data));
});
const read = (r) => ({ ...r, p: JSON.parse(r.payload), trace: JSON.parse(r.trace) });
function advance(run, a, now, note) {
  run.trace.push({ label: a.type, ok: true, note });
  if (++run.p.i >= run.p.actions.length) finish(run, 'done');
  else finish(run, 'queued', now + (a.type === 'delay' ? 1000 * a.seconds : 0));
}
// The server owns a single worker. Local mutations and cursor checkpoints
// share a SQLite transaction. Never repeat an unacknowledged external send.
const step = db.transaction((now, adapter) => {
  const r = db
    .prepare("SELECT * FROM flow_runs WHERE status='queued' AND due<=? ORDER BY due,id LIMIT 1")
    .get(now);
  if (!r) return;
  const run = read(r),
    p = run.p,
    row = get(p.channel, r.flow),
    a = p.actions[p.i];
  try {
    if (!isBotEnabled(getSettings(row.channel))) throw httpError(409, 'ربات متوقف شده است.');
    if(require('../assistant/store').read(row.channel).state.panic)throw httpError(409,'حالت نجات فعال است.');
    if (adapter?.external(a)) {
      finish(run, 'sending', now);
      return { run, a };
    }
    const note = db.transaction(() =>
      a.type === 'delay'
        ? undefined
        : adapter?.handles(a)
          ? adapter.local(row, p, a, now)
          : local(row, p, a, now),
    )();
    advance(run, a, now, note);
  } catch (err) {
    fail(run, err);
  }
  return true;
});
async function tick(adapter, now = Date.now()) {
  const task = step(now, adapter);
  if (!task?.run) return !!task;
  const { run, a } = task;
  try {
    const result = await adapter.send(run.p.channel, run.p.e, a, run.id + '-' + run.p.i);
    advance(run, a, Date.now(), result);
  } catch (err) {
    db.transaction(() => fail(run, err))();
  }
  return true;
}
function recover() {
  for (const row of db.prepare("SELECT * FROM flow_runs WHERE status='sending'").all())
    db.transaction(() =>
      fail(
        read(row),
        httpError(409, 'ارسال هنگام راه‌اندازی مجدد نامشخص ماند. برای جلوگیری از تکرار، دوباره ارسال نشد.'),
      ),
    )();
}
function preview(channel, id, data, adapter, draft) {
  // Roll back the same state and balance code, including auto resets. Remote
  // services and queues must never be called here.
  const rollback = Symbol();
  let trace = [];
  try {
    db.transaction(() => {
      const row = id == null && draft ? { id: -1, channel, state: '{}' } : get(channel, id);
      const now = Date.now(),
        e = context(channel, data);
      row.simulated = true;
      if (draft) {
        if (typeof data.live === 'boolean') e.live = data.live;
        row.spec = JSON.stringify(validate(draft));
        const t = spec(row).trigger;
        const matched = require('./triggers').match(t, e);
        trace.push({ label: 'تطابق رویداد نمونه', ok: matched });
        if (!matched) throw rollback;
      }
      if (evaluate(row, e, now, trace)) {
        const p = { e, debit: 0 };
        for (const a of spec(row).actions.map(require('./actions').choose)) {
          try {
            if (a.type !== 'delay' && !adapter?.handles(a) && !adapter?.external(a)) local(row, p, a, now);
            trace.push({ label: a.type, ok: true, note: adapter?.describe(a, e) ?? a.seconds ?? a.delta });
          } catch (err) {
            trace.push({ label: a.type, ok: false, reason: err.httpStatus ? err.message : 'خطای آزمایش' });
            break;
          }
        }
      }
      throw rollback;
    })();
  } catch (err) {
    if (err !== rollback) throw err;
  }
  return trace;
}
module.exports = {
  get,
  spec,
  save,
  createOnce,
  list,
  hash,
  context,
  writeState,
  enqueue,
  send,
  tick,
  recover,
  preview,
};
