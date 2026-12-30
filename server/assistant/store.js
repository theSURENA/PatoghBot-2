const db = require('../db');
const { httpError } = require('../errors');
db.exec(`
CREATE TABLE IF NOT EXISTS assistant_state(channel INTEGER PRIMARY KEY, prefs TEXT NOT NULL DEFAULT '{}', state TEXT NOT NULL DEFAULT '{}', rev INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS assistant_cards(id INTEGER PRIMARY KEY AUTOINCREMENT, channel INTEGER NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, due INTEGER, status TEXT DEFAULT 'open', extra TEXT NOT NULL, created INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS assistant_board ON assistant_cards(channel,status,kind,due);
CREATE INDEX IF NOT EXISTS assistant_due ON assistant_cards(status,due);
CREATE TABLE IF NOT EXISTS assistant_marks(channel INTEGER, ref TEXT, until INTEGER, PRIMARY KEY(channel,ref));
CREATE TABLE IF NOT EXISTS assistant_links(channel INTEGER, session INTEGER PRIMARY KEY, root INTEGER, gap INTEGER);
CREATE TABLE IF NOT EXISTS assistant_reminders(channel INTEGER, card INTEGER, PRIMARY KEY(channel,card));
CREATE TABLE IF NOT EXISTS assistant_private(channel INTEGER, viewer INTEGER, PRIMARY KEY(channel, viewer));
CREATE INDEX IF NOT EXISTS assistant_donations ON donations(channel_id,created_at);
CREATE INDEX IF NOT EXISTS assistant_sessions ON stream_sessions(channel_id, started_at);
`);
const get = (sql, ...args) => db.prepare(sql).get(...args);
const all = (sql, ...args) => db.prepare(sql).all(...args);
const run = (sql, ...args) => db.prepare(sql).run(...args);
function check(ok, msg = 'ورودی معتبر نیست.') {
  if (!ok) throw httpError(400, msg);
}
function str(v, max = 160, required = false) {
  check(typeof v === 'string' && v.length <= max && (!required || v.trim()));
  return v.trim().replace(/[\u0000-\u0008\u202a-\u202e]/g, '');
}
function read(c) {
  const r = get('SELECT * FROM assistant_state WHERE channel=?', c);
  return { prefs: JSON.parse(r?.prefs || '{}'), state: JSON.parse(r?.state || '{}'), rev: r?.rev || 0 };
}
function patch(c, changes) {
  const s = read(c).state;
  run(
    'INSERT INTO assistant_state(channel,state) VALUES(?,?) ON CONFLICT(channel) DO UPDATE SET state=excluded.state',
    c,
    JSON.stringify({ ...s, ...changes }),
  );
}
const fields = {
  safe: 200,
  mic: 200,
  brb: 200,
  guest: 200,
  game: 200,
  notice: 180,
  spoilers: 480,
  pronounce: 800,
  language: 30,
  mood: 50,
  availability: 32,
};
const flags = [
  'finglish',
  'guard',
  'telegram',
  'recover',
  'review',
  'privacy',
  'autoFocus',
  'autoClip',
  'allowPromises',
  'maskSpoilers',
  'pauseMusic',
  'coach',
];
function save(c, input, rev) {
  const prev = read(c);
  check(rev === prev.rev, 'تنظیمات تغییر کرده است. صفحه را تازه کنید.');
  const p = {};
  check(input && typeof input === 'object');
  for (const [k, n] of Object.entries(fields)) p[k] = str(input[k] ?? '', n);
  for (const f of flags) p[f] = input[f] === true;
  check(!p.availability || ['همکاری', 'هم‌تیمی', 'مهمان'].includes(p.availability));
  if (p.availability) check(canShare(c), 'انتشار عمومی برای این حساب فعال نیست.');
  run(
    'INSERT INTO assistant_state(channel,prefs,rev) VALUES(?,?,1) ON CONFLICT(channel) DO UPDATE SET prefs=excluded.prefs,rev=rev+1',
    c,
    JSON.stringify(p),
  );
  return read(c);
}
function visibleSlug(slug) {
  return !!slug && !require('../streamer-directory').isExcluded(slug) &&
    !require('../known-bots').isKnownBotUsername(slug);
}
function canShare(c) {
  const r = get('SELECT slug FROM channels WHERE id=?', c);
  return !!r && visibleSlug(r.slug);
}
function add(c, kind, title, due = null, extra = {}) {
  check(
    get("SELECT count(*) n FROM assistant_cards WHERE channel=? AND kind=? AND status='open'", c, kind).n <
      100,
    'ابتدا چند مورد قبلی را ببندید.',
  );
  return Number(
    run(
      'INSERT INTO assistant_cards(channel,kind,title,due,extra,created) VALUES(?,?,?,?,?,?)',
      c,
      kind,
      str(title, 240, true),
      due,
      JSON.stringify(extra),
      Date.now(),
    ).lastInsertRowid,
  );
}
function decode(r) {
  return { ...r, extra: JSON.parse(r.extra) };
}
function card(c, id) {
  const r = get('SELECT * FROM assistant_cards WHERE channel=? AND id=?', c, id);
  check(r, 'مورد پیدا نشد.');
  return decode(r);
}
function change(c, id, status, extra) {
  const r = card(c, id);
  run(
    'UPDATE assistant_cards SET status=?,extra=? WHERE channel=? AND id=?',
    status,
    JSON.stringify(extra || r.extra),
    c,
    id,
  );
  return card(c, id);
}
function digits(t) {
  return t.replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) & 15));
}
function clean(t) {
  return String(t || '')
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '[ایمیل]')
    .replace(/(?:[+۰-۹٠-٩0-9][ \-().]*){9,}/g, '[شماره] ');
}
function visible(p, t) {
  return p.privacy ? clean(t) : String(t || '');
}
function spoiler(p, t) {
  return (
    p.maskSpoilers &&
    p.spoilers?.split(/[,،\n]/).some((s) => s.trim() && t.toLowerCase().includes(s.trim().toLowerCase()))
  );
}
const aliases = new Map(
  Object.entries({
    hava: 'هوا',
    ghol: 'قول',
    clip: 'کلیپ',
    kilip: 'کلیپ',
    komak: 'راهنما',
    rahnama: 'راهنما',
    saat: 'ساعت',
    emtiyaz: 'امتیاز',
    seke: 'سکه',
    sherkat: 'شرکت',
    ray: 'رأی',
    ahang: 'آهنگ',
    bazi: 'بازی',
    saf: 'صف',
    zaman: 'مدت',
    vaziat: 'وضعیت',
    donate: 'دونیت',
    ghore: 'قرعه',
  }),
);
function command(c, t) {
  return aliases.has(t) && read(c).prefs.finglish ? aliases.get(t) : t;
}
function speak(c, t) {
  for (const line of (read(c).prefs.pronounce || '').split('\n')) {
    const [a, b] = line.split('=').map((s) => s.trim());
    if (a && b) t = t.split(a).join(b).slice(0, 500);
  }
  return t;
}
function proposal(c, uid, args) {
  if (!read(c).prefs.allowPromises) return 'پیشنهاد قول در این کانال فعال نیست.';
  const title = args.join(' ').trim();
  if (!title) return 'موضوع قول را بعد از دستور بنویسید.';
  if (
    get(
      "SELECT 1 FROM assistant_cards WHERE channel=? AND kind='proposal' AND status='open' AND json_extract(extra,'$.uid')=?",
      c,
      uid,
    )
  )
    return 'پیشنهاد قبلی هنوز بررسی نشده.';
  add(c, 'proposal', clean(title).slice(0, 220), null, { uid });
  return 'پیشنهاد برای بررسی ثبت شد.';
}
function publicBoard() {
  const items = all(
    `SELECT a.id,c.slug,a.title,a.due,a.kind,
      json_extract(a.extra,'$.eventType') AS eventType,
      json_extract(a.extra,'$.game') AS game,
      json_extract(a.extra,'$.language') AS language,
      json_extract(a.extra,'$.style') AS style
      FROM assistant_cards a JOIN channels c ON c.id=a.channel WHERE a.status='open' AND a.kind IN ('calendar','collab') AND a.due>? ORDER BY a.due LIMIT 200`,
    Date.now() - 3600000,
  ).filter(r=>visibleSlug(r.slug)).map(r=>({
    ...r,title:clean(r.title),
    eventType:r.kind==='collab'?'collaboration':['stream','competition','shared','special','collaboration'].includes(r.eventType)?r.eventType:'stream',
    game:clean(r.game).slice(0,70), language:clean(r.language).slice(0,30), style:clean(r.style).slice(0,60),
  }));
  const profiles = all(
    "SELECT c.slug,s.prefs FROM assistant_state s JOIN channels c ON c.id=s.channel WHERE length(json_extract(s.prefs,'$.availability'))>0 LIMIT 300",
  ).filter(r=>visibleSlug(r.slug)).map((r) => {
    const { mood, language, availability } = JSON.parse(r.prefs);
    return { slug: r.slug, mood:clean(mood), language:clean(language), availability:clean(availability) };
  });
  return { items, profiles };
}
module.exports = {
  command,
  get,
  all,
  run,
  read,
  patch,
  save,
  card,
  change,
  add,
  decode,
  check,
  str,
  clean,
  digits,
  visible,
  spoiler,
  speak,
  proposal,
  publicBoard,
  canShare,
};
