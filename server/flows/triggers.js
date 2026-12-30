const db = require('../db');
const engine = require('./engine');
const { RE2JS } = require('re2js');
const { normalize } = require('../persian');
const { httpError } = require('../errors');
const chat = ['command', 'keyword', 'exact', 'regex', 'first', 'link', 'chat'];
const types = [
  ...chat,
  'follow',
  'sub',
  'renew',
  'gift',
  'kicks',
  'raid',
  'redeem',
  'donation',
  'live',
  'offline',
  'scene',
  'obs',
  'song',
  'timer',
  'daily',
  'manual',
  'webhook',
];
const patterns = new Map();
function pattern(expr) {
  if (!patterns.has(expr)) {
    if (patterns.size >= 100) patterns.clear();
    try {
      patterns.set(expr, RE2JS.compile(expr, RE2JS.CASE_INSENSITIVE));
    } catch {
      throw httpError(400, 'عبارت منظم پشتیبانی نمی‌شود.');
    }
  }
  return patterns.get(expr);
}
function validateTrigger(t, { check, integer, string, time }) {
  check(types.includes(t?.type), 'رویداد نامعتبر است.');
  if (['regex', 'exact', 'keyword', 'command'].includes(t.type))
    check(string(t.text, 160), 'عبارت رویداد را وارد کنید.');
  if (t.type === 'regex') pattern(t.text);
  if (t.type === 'command') check(/^\S+$/.test(t.text), 'فرمان نباید فاصله داشته باشد.');
  if (t.type === 'timer') check(integer(t.interval, 10, 86400), 'فاصلهٔ زمانی بین ۱۰ تا ۸۶۴۰۰ ثانیه باشد.');
  if (t.type === 'daily') check(time(t.at), 'ساعت را تعیین کنید.');
  if (t.type === 'donation') check(['all', 'donofa', 'reymit', 'foreign'].includes(t.provider || 'all'));
  check(integer(t.minimum ?? 0, 0, 1e12) && integer(t.quiet ?? 0, 0, 86400));
  if (t.reward) check(string(t.reward, 160));
  if (t.text) check(string(t.text, 160));
}
function match(t, e) {
  const msg = normalize(e.message).trim(),
    text = normalize(t.text).trim();
  switch (t.type) {
    case 'command':
      return msg.split(/\s+/, 1)[0] === text;
    case 'keyword':
      return msg.includes(text);
    case 'exact':
      return msg === text;
    case 'first':
      return !!e.first;
    case 'link':
      return /(?:https?:\/\/|www\.|[\w-]+\.[a-z]{2,}(?:\/|\s|$))/i.test(msg);
    case 'regex':
      return pattern(t.text)
        .matcher(String(e.message || '').slice(0, 1000))
        .find();
    case 'redeem':
      return !t.reward || t.reward === e.rewardId || t.reward === e.reward;
    case 'donation':
      return !t.provider || t.provider === 'all' || t.provider === e.provider;
    case 'scene':
    case 'obs':
      return !text || msg === text;
    default:
      return true;
  }
}
const chatKinds = chat.map((k) => "'" + k + "'").join(',');
const firstIndex = 'CREATE INDEX IF NOT EXISTS flow_chat_sender ON chat_messages(channel_id,sender_id)';
db.exec(firstIndex);
// Store one small envelope on the chat path. Regex, rules and all effects are
// handled by the worker. The primary key keeps delivery order across restarts.
db.exec(`CREATE TABLE IF NOT EXISTS flow_chat_inbox (
 id INTEGER PRIMARY KEY, channel INT NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
 message TEXT NOT NULL, data TEXT NOT NULL, created INT NOT NULL, UNIQUE(channel,message))`);
const hasChat = db.prepare(
  'SELECT 1 FROM flows WHERE enabled=1 AND channel=? AND kind IN (' + chatKinds + ') LIMIT 1',
);
const append = db.prepare(
  'INSERT OR IGNORE INTO flow_chat_inbox(channel,message,data,created) VALUES(?,?,?,?)',
);
function capture(channel, key, data, at) {
  require('../widget-events').capture(channel,'chat',key,data,at);
  if (hasChat.get(channel)) append.run(channel, key, JSON.stringify(data), Date.now());
}
const dispatchChat = db.transaction(() => {
  const row = db.prepare('SELECT * FROM flow_chat_inbox ORDER BY id LIMIT 1').get();
  if (!row) return false;
  emit(row.channel, 'chat', row.message, JSON.parse(row.data), row.created);
  db.prepare('DELETE FROM flow_chat_inbox WHERE id=?').run(row.id);
  return true;
});
function emit(channel, kind, key, data = {}, now = Date.now()) {
  const original=data;
  if(kind==='donation'||kind==='chat'){
    const a=require('../assistant/store'),{prefs}=a.read(channel);
    if(kind==='donation'&&prefs.review)data={...data,message:''};
    if(prefs.privacy)data={...data,name:a.clean(data.name),message:a.clean(data.message)};
  }
  if (kind !== 'chat') require('../widget-events').capture(channel,kind,key,original,now);
  const query = 'SELECT * FROM flows WHERE channel=? AND enabled=1 AND kind ';
  const rows =
    kind === 'chat'
      ? db.prepare(query + 'IN (' + chatKinds + ') AND updated<=?').all(channel, now)
      : db.prepare(query + '=?').all(channel, kind);
  if (!rows.length) return { chatQueued: 0 };
  const e = engine.context(channel, data);
  if (kind === 'chat' && rows.some((r) => r.kind === 'first'))
    e.first = !db
      .prepare(
        'SELECT 1 FROM chat_messages WHERE channel_id=? AND sender_id=? AND rowid<(SELECT rowid FROM chat_messages WHERE id=?) LIMIT 1',
      )
      .get(channel, e.uid, key);
  const matching = rows.filter((row) => match(engine.spec(row).trigger, e));
  // Report how many queued runs will actually speak in chat, so the
  // donation settings thank-you can stand down when a flow already
  // replies (one chat reply per donation). Skipped runs (cooldown,
  // condition, minimum, target) and non-chat actions do not count.
  let chatQueued = 0;
  if (matching.length)
    db.transaction(() => {
      for (const row of matching) {
        const runId = engine.enqueue(row, kind + ':' + key, e, now);
        if (!runId) continue;
        const run = db.prepare('SELECT status, payload FROM flow_runs WHERE id=?').get(runId);
        if (run?.status !== 'queued' || !run.payload) continue;
        try {
          if (JSON.parse(run.payload).actions.some((a) => a.type === 'chat')) chatQueued += 1;
        } catch { /* unreadable payload never blocks the event */ }
      }
    })();
  return { chatQueued };
}
function timers(now = Date.now()) {
  const local = new Date(now + 12600000).toISOString();
  for (const row of db.prepare("SELECT * FROM flows WHERE kind IN ('timer','daily') AND enabled=1").all()) {
    const t = engine.spec(row).trigger;
    const slot =
      t.type === 'timer' ? Math.floor((now - row.updated) / (1000 * t.interval)) : local.slice(0, 10);
    if (t.type === 'timer' ? slot < 1 : local.slice(11, 16) !== t.at) continue;
    const last = db
      .prepare(
        'SELECT created_at FROM chat_messages WHERE channel_id=? AND deleted=0 ORDER BY created_at DESC LIMIT 1',
      )
      .get(row.channel);
    engine.send(row.channel, row.id, t.type + ':' + (t.type === 'timer' ? row.updated + ':' : '') + slot, {
      quiet: !!t.quiet && (!last || last.created_at < now - t.quiet * 1000),
    });
  }
}
module.exports = { capture, dispatchChat, emit, timers, validateTrigger, match };
