const db = require('./db');
const knownBots = require('./known-bots');
const { DAY, dayStart } = require('./channels');

const q = (sql) => db.prepare(sql);

function isBotMsg(row) {
  return knownBots.isKnownBotUsername(row.username) || String(row.badges || '').includes('"type":"bot"');
}

function topChattersBetween(channelId, start, end, limit = 5) {
  const rows = db.prepare(`SELECT username, badges, COUNT(*) AS messages
    FROM chat_messages
    WHERE channel_id = ? AND created_at >= ? AND created_at < ? AND deleted = 0
    GROUP BY LOWER(username)
    ORDER BY messages DESC
    LIMIT 20`).all(channelId, start, end);
  return rows.filter((r) => !isBotMsg(r)).slice(0, limit).map((r) => ({ username: r.username, messages: r.messages }));
}

function oneSession(s, now) {
  const end = s.ended_at || now;
  const start = s.started_at;
  const range = [s.channel_id, start, end];
  const chat = q('SELECT COUNT(*) AS n, COUNT(DISTINCT sender_id) AS c FROM chat_messages WHERE channel_id = ? AND created_at >= ? AND created_at < ?').get(...range);
  const ev = q("SELECT type, COUNT(*) AS n FROM events WHERE channel_id = ? AND created_at >= ? AND created_at < ? GROUP BY type").all(...range);
  const dons = q('SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS s FROM donations WHERE channel_id = ? AND created_at >= ? AND created_at < ?').get(...range);
  const topDonor = q('SELECT donor, SUM(amount) AS total FROM donations WHERE channel_id = ? AND created_at >= ? AND created_at < ? GROUP BY LOWER(donor) ORDER BY total DESC LIMIT 1').get(...range) || null;
  const avg = q('SELECT AVG(viewers) AS a FROM viewer_samples WHERE channel_id = ? AND at >= ? AND at < ?').get(...range).a;
  const events = Object.fromEntries(ev.map((r) => [r.type, r.n]));
  return {
    id: s.id,
    started_at: start,
    ended_at: s.ended_at || null,
    live: !s.ended_at,
    duration_sec: Math.max(0, Math.round((end - start) / 1000)),
    peak_viewers: s.peak_viewers || 0,
    avg_viewers: avg ? Math.round(avg) : 0,
    chat: chat.n,
    chatters: chat.c,
    follows: events.follow || 0,
    subs: events.sub || 0,
    gifted_subs: events.gift || events.gifted_subs || 0,
    raids: events.raid || 0,
    donations: dons.n,
    donations_total: dons.s,
    top_chatters: topChattersBetween(s.channel_id, start, end, 5),
    top_donor: topDonor ? { donor: topDonor.donor, amount: topDonor.total } : null,
  };
}

function reportsOf(channelId, limit = 10) {
  const now = Date.now();
  const rows = db.prepare('SELECT * FROM stream_sessions WHERE channel_id = ? ORDER BY started_at DESC LIMIT ?').all(channelId, limit);
  return rows.map((s) => oneSession(s, now));
}

// Last 7 Tehran days: for each day, minutes live, chat messages, donations.
function weekStrip(channelId) {
  const now = Date.now();
  const today = dayStart(now);
  const out = [];
  for (let i = 6; i >= 0; i--) {
    const start = today - i * DAY;
    const end = start + DAY;
    const sessions = db.prepare('SELECT started_at, ended_at FROM stream_sessions WHERE channel_id = ? AND started_at < ? AND (ended_at IS NULL OR ended_at > ?)').all(channelId, end, start);
    const minutes = Math.round(sessions.reduce((sum, s) => {
      const a = Math.max(s.started_at, start);
      const b = Math.min(s.ended_at || now, end);
      return sum + Math.max(0, b - a);
    }, 0) / 60000);
    const chat = db.prepare('SELECT COUNT(*) AS n FROM chat_messages WHERE channel_id = ? AND created_at >= ? AND created_at < ?').get(channelId, start, end).n;
    const dons = db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS s FROM donations WHERE channel_id = ? AND created_at >= ? AND created_at < ?').get(channelId, start, end);
    out.push({
      day: new Date(start).toISOString().slice(0, 10),
      minutes,
      chat,
      donations: dons.n,
      donations_total: dons.s,
    });
  }
  return out;
}

function highlightsOf(channelId) {
  const now = Date.now();
  const weekAgo = dayStart(now) - 6 * DAY;
  const bestChatters = topChattersBetween(channelId, weekAgo, now + 1000, 5);
  const peakSession = db.prepare('SELECT id, started_at, ended_at, peak_viewers FROM stream_sessions WHERE channel_id = ? AND started_at >= ? ORDER BY peak_viewers DESC LIMIT 1')
    .get(channelId, weekAgo) || null;
  const topDonors = db.prepare('SELECT donor, SUM(amount) AS total, COUNT(*) AS count FROM donations WHERE channel_id = ? AND created_at >= ? GROUP BY LOWER(donor) ORDER BY total DESC LIMIT 5')
    .all(channelId, weekAgo)
    .map((d) => ({ donor: d.donor, total: d.total, count: d.count }));
  return { best_chatters: bestChatters, peak_session: peakSession, top_donors: topDonors };
}

module.exports = { reportsOf, weekStrip, highlightsOf };
