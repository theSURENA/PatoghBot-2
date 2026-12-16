const crypto = require('node:crypto');
const db = require('./db');
const secrets = require('./secrets');

db.exec(`CREATE TABLE IF NOT EXISTS song_sources (
  channel_id INTEGER PRIMARY KEY, digest TEXT UNIQUE NOT NULL, sealed TEXT NOT NULL
)`);
const hash = key => crypto.createHash('sha256').update(key).digest('hex');
function source(channel, rotate=false) {
  const row = db.prepare('SELECT sealed FROM song_sources WHERE channel_id=?').get(channel);
  if (row && !rotate) return secrets.open(row.sealed);
  const key = crypto.randomBytes(32).toString('base64url');
  db.prepare(`INSERT INTO song_sources(channel_id,digest,sealed) VALUES(?,?,?)
    ON CONFLICT(channel_id) DO UPDATE SET digest=excluded.digest,sealed=excluded.sealed`)
    .run(channel,hash(key),secrets.seal(key));
  return key;
}
const resolve = key => db.prepare('SELECT channel_id FROM song_sources WHERE digest=?').get(hash(key))?.channel_id;
const exists = channel => !!db.prepare('SELECT 1 FROM song_sources WHERE channel_id=?').get(channel);
module.exports = {source,resolve,exists};
