const crypto = require('node:crypto');
const db = require('./db');
const secrets = require('./secrets');
const actions = require('./redeem-actions');

db.exec(`CREATE TABLE IF NOT EXISTS redeem_sources(
  channel_id INTEGER PRIMARY KEY, digest TEXT UNIQUE NOT NULL, sealed TEXT NOT NULL)`);
const hash = key => crypto.createHash('sha256').update(key).digest('hex');

// This link can only read queued media. Issuing it never rotates general overlays.
function source(channel, rotate = false) {
  const row = db.prepare('SELECT sealed FROM redeem_sources WHERE channel_id=?').get(channel);
  if (row && !rotate) return secrets.open(row.sealed);
  const key = crypto.randomBytes(32).toString('base64url');
  db.prepare(`INSERT INTO redeem_sources(channel_id,digest,sealed) VALUES(?,?,?)
    ON CONFLICT(channel_id) DO UPDATE SET digest=excluded.digest,sealed=excluded.sealed`)
    .run(channel, hash(key), secrets.seal(key));
  return key;
}
function events(key, cursor) {
  const row = db.prepare('SELECT channel_id FROM redeem_sources WHERE digest=?').get(hash(key));
  if (!row) return null;
  const after = /^\d+$/.test(cursor) ? Number(cursor) : null;
  const {runs, cursor:next} = actions.runsAfter(row.channel_id,after,Date.now()-900000);
  return {redeem_runs:runs,redeem_cursor:next};
}
function summary(id) {
  return db.prepare(`SELECT username, reward_title AS title, count(*) AS total,
    sum(status='rejected') AS rejected, max(redeemed_at) AS latest FROM channel_point_redemptions
    WHERE channel_id=? GROUP BY coalesce(user_id,lower(username)),coalesce(nullif(reward_id,''),reward_title)
    ORDER BY latest DESC`).all(id);
}
function serve(req,res) {
    const key = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.get('authorization') || '')?.[1];
    const result = key && events(key,req.query.redeems);
    if (!result) return res.status(401).json({error:'not_authorized'});
    res.setHeader('Cache-Control','no-store');
    res.json(result);
  }
module.exports = {source,events,summary,serve};
