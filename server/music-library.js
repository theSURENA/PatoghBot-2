// The server holds only the streamer's own audio files, outside the static web root.
// Playlist entries are snapshots, so cleaning the queue/history never rewrites a list.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const db = require('./db');
const { dbPath } = require('./config');
const { httpError } = require('./errors');
const { getSettings } = require('./channels');

db.exec(`
CREATE TABLE IF NOT EXISTS music_files (
  audio_id TEXT PRIMARY KEY, channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  title TEXT NOT NULL, channel_title TEXT NOT NULL, duration_sec INTEGER NOT NULL,
  mime TEXT NOT NULL, bytes INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS music_files_channel ON music_files(channel_id);
CREATE TABLE IF NOT EXISTS song_playlists (
  id INTEGER PRIMARY KEY AUTOINCREMENT, channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  name TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1, items TEXT NOT NULL DEFAULT '[]',
  UNIQUE(channel_id,name)
);`);

const local = (id) => /^local_[0-9a-f]{32}$/.test(id);
const directory = path.resolve(path.dirname(dbPath), 'music');
const fields = 'audio_id,title,channel_title,duration_sec';
const files = (id) =>
  db.prepare('SELECT ' + fields + ' FROM music_files WHERE channel_id=? ORDER BY rowid DESC').all(id);
const file = (id, key) =>
  db.prepare('SELECT ' + fields + ',mime FROM music_files WHERE channel_id=? AND audio_id=?').get(id, key);
const lists = (id) =>
  db
    .prepare('SELECT id,name,revision,items FROM song_playlists WHERE channel_id=? ORDER BY id DESC')
    .all(id)
    .map((row) => ({ ...row, items: JSON.parse(row.items) }));
function list(id, key) {
  const row = db
    .prepare('SELECT id,name,revision,items FROM song_playlists WHERE channel_id=? AND id=?')
    .get(id, key);
  if (!row) throw httpError(404, 'پلی‌لیست پیدا نشد.');
  return { ...row, items: JSON.parse(row.items) };
}
function track(id, key) {
  const row = db
    .prepare('SELECT ' + fields + ' FROM songs WHERE channel_id=? AND id=?')
    .get(id, Number(key) || 0);
  if (!row?.audio_id || (local(row.audio_id) && !file(id, row.audio_id)))
    throw httpError(404, 'فایل این آهنگ در دسترس نیست.');
  return row;
}
function mimeOf(b) {
  if (!Buffer.isBuffer(b) || b.length < 44) return null;
  const tag = (i, n) => b.toString('latin1', i, i + n);
  if (tag(0, 4) === 'RIFF' && tag(8, 4) === 'WAVE') return 'audio/wav';
  if (tag(0, 3) === 'ID3' || (b[0] === 255 && (b[1] & 0xe6) === 0xe2)) return 'audio/mpeg';
  if (tag(0, 4) === 'OggS' && (tag(28, 8) === 'OpusHead' || tag(29, 6) === 'vorbis')) return 'audio/ogg';
  if (tag(0, 4) === 'fLaC') return 'audio/flac';
  if (tag(4, 8) === 'ftypM4A ') return 'audio/mp4';
  return null;
}
function saveFile(id, meta, body) {
  const mime = mimeOf(body),
    title = typeof meta.title === 'string' ? meta.title.trim().slice(0, 180) : '';
  const duration = Math.ceil(Number(meta.duration));
  if (
    !title ||
    !mime ||
    !Number.isSafeInteger(duration) ||
    duration < 1 ||
    duration > getSettings(id).song.max_duration_sec
  )
    throw httpError(422, 'عنوان، قالب صوتی یا مدت قطعه پذیرفته نشد.');
  const used = db
    .prepare('SELECT COUNT(*) AS n,COALESCE(SUM(bytes),0) AS size FROM music_files WHERE channel_id=?')
    .get(id);
  if (used.n >= 200 || used.size + body.length > 100 * 1024 * 1024)
    throw httpError(413, 'فضای موسیقی کانال پر شده است. سقف ۱۰۰ مگابایت و ۲۰۰ قطعه است.');
  const key = 'local_' + crypto.randomBytes(16).toString('hex');
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  // Keep headroom on the persistent volume for SQLite, its WAL and backups.
  const space = fs.statfsSync(directory);
  if (space.bavail * space.bsize - body.length < 256 * 1024 * 1024)
    throw httpError(507, 'فضای کافی برای بارگذاری روی سرور وجود ندارد.');
  const dest = path.join(directory, key);
  try {
    fs.writeFileSync(dest, body, { mode: 0o600, flag: 'wx' });
    db.prepare(
      'INSERT INTO music_files(audio_id,channel_id,title,channel_title,duration_sec,mime,bytes) VALUES(?,?,?,?,?,?,?)',
    ).run(
      key,
      id,
      title,
      String(meta.artist || '')
        .trim()
        .slice(0, 120),
      duration,
      mime,
      body.length,
    );
  } catch (e) {
    if (e.code !== 'EEXIST') fs.rmSync(dest, { force: true });
    throw e;
  }
  return file(id, key);
}
function removeFile(id, key) {
  if (!local(key) || !file(id, key)) throw httpError(404, 'فایل پیدا نشد.');
  if (
    db
      .prepare("SELECT 1 FROM songs WHERE channel_id=? AND audio_id=? AND status IN ('queued','playing')")
      .get(id, key) ||
    lists(id).some((l) => l.items.some((t) => t.audio_id === key))
  )
    throw httpError(409, 'اول این قطعه را از صف و پلی‌لیست‌ها بردارید.');
  fs.rmSync(path.join(directory, key), { force: true });
  db.prepare('DELETE FROM music_files WHERE channel_id=? AND audio_id=?').run(id, key);
}
function edit(id, body) {
  const name = String(body.name || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (['create', 'rename'].includes(body.action)) {
    if (!name || name.length > 60) throw httpError(400, 'نام پلی‌لیست باید بین ۱ تا ۶۰ حرف باشد.');
    if (db.prepare('SELECT 1 FROM song_playlists WHERE channel_id=? AND name=?').get(id, name))
      throw httpError(409, 'پلی‌لیستی با این نام دارید.');
  }
  if (body.action === 'create') {
    if (db.prepare('SELECT count(*) n FROM song_playlists WHERE channel_id=?').get(id).n >= 40)
      throw httpError(409, 'حداکثر ۴۰ پلی‌لیست می‌توانید داشته باشید.');
    return db.prepare('INSERT INTO song_playlists(channel_id,name) VALUES(?,?)').run(id, name)
      .lastInsertRowid;
  }
  const row = list(id, Number(body.id) || 0);
  if (row.revision !== body.revision) throw httpError(409, 'پلی‌لیست تغییر کرده است. دوباره بررسی کنید.');
  const items = row.items;
  switch (body.action) {
    case 'rename':
      row.name = name;
      break;
    case 'delete':
      db.prepare('DELETE FROM song_playlists WHERE channel_id=? AND id=?').run(id, row.id);
      return row.id;
    case 'add': {
      const item = body.file ? file(id, String(body.file)) : track(id, body.song);
      if (!item) throw httpError(404, 'آهنگ پیدا نشد.');
      if (items.some((t) => t.audio_id === item.audio_id)) throw httpError(409, 'این قطعه در پلی‌لیست هست.');
      if (items.length >= 200) throw httpError(409, 'پلی‌لیست پر است.');
      const { audio_id, title, channel_title, duration_sec } = item;
      items.push({ audio_id, title, channel_title, duration_sec });
      break;
    }
    case 'remove':
    case 'move': {
      const from = items.findIndex((t) => t.audio_id === body.key);
      if (from < 0) throw httpError(404, 'این آهنگ در فهرست نیست.');
      const [item] = items.splice(from, 1);
      if (body.action === 'move') {
        if (!Number.isInteger(body.to) || body.to < 0 || body.to > items.length)
          throw httpError(400, 'جایگاه معتبر نیست.');
        items.splice(body.to, 0, item);
      }
      break;
    }
    default:
      throw httpError(400, 'عملیات نامعتبر است.');
  }
  db.prepare('UPDATE song_playlists SET name=?,revision=revision+1,items=? WHERE id=? AND channel_id=?').run(
    row.name,
    JSON.stringify(items),
    row.id,
    id,
  );
  return row.id;
}
module.exports = { files, file, lists, list, edit, removeFile, saveFile, local, directory };
