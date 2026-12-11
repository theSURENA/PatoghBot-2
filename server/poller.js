const db = require('./db');
const kick = require('./kick');
const stream = require('./stream');
const bot = require('./bot');
const timers = require('./timers');
const categories = require('./categories');
const realtime = require('./realtime');
const { log } = require('./log');
const { DAY, isBotEnabled, isFeatureEnabled, getSettings, parseKickTime } = require('./channels');

const EVERY_MS = 15e3;

// Reads each connected streamer's live state from Kick, records a viewer sample for the chart,
// and sends the due timer messages while the stream is live.
async function syncChannel(id) {
  const data = await kick.api('/public/v1/channels', { channelId: id, query: { broadcaster_user_id: id } });
  const c = data.data?.[0];
  if (!c) return;

  const chatroomId = Number(c.chatroom?.id ?? c.chatroom_id);
  const avatar = c.user?.profile_picture || c.profile_picture || null;
  const followers = Number(c.followers_count ?? c.followersCount);
  if (Number.isSafeInteger(chatroomId) && chatroomId > 0) {
    db.prepare('UPDATE channels SET chatroom_id = COALESCE(chatroom_id, ?) WHERE id = ?').run(chatroomId, id);
  }
  if (Number.isFinite(followers) && followers >= 0) {
    // followers_updated_at marks the count as really fetched; until then
    // the dashboard shows «—» instead of a fabricated zero.
    db.prepare('UPDATE channels SET followers_count = ?, followers_updated_at = ?, avatar_url = COALESCE(?, avatar_url) WHERE id = ?')
      .run(Math.round(followers), Date.now(), avatar ? String(avatar).slice(0, 500) : null, id);
  } else if (avatar) {
    db.prepare('UPDATE channels SET avatar_url = COALESCE(avatar_url, ?) WHERE id = ?')
      .run(String(avatar).slice(0, 500), id);
  }

  const live = !!c.stream?.is_live;
  const viewers = live ? Number(c.stream.viewer_count) || 0 : 0;
  stream.setState(id, {
    is_live: live,
    title: c.stream_title || null,
    category_id: c.category?.id ?? null,
    category_name: c.category?.name ?? null,
    category_thumb: categories.imageUrl(c.category?.thumbnail),
    viewers,
    started_at: live && c.stream?.start_time ? parseKickTime(c.stream.start_time) || undefined : undefined,
  });

  if (live) {
    db.prepare('INSERT INTO viewer_samples (channel_id, at, viewers) VALUES (?, ?, ?)').run(id, Date.now(), viewers);
    const session = db.prepare('SELECT id FROM stream_sessions WHERE channel_id = ? AND ended_at IS NULL ORDER BY id DESC LIMIT 1').get(id);
    if (session) db.prepare('UPDATE stream_sessions SET peak_viewers = MAX(peak_viewers, ?) WHERE id = ?').run(viewers, session.id);
    realtime.publish(id, 'viewers', { viewers, at: Date.now() });
  }
}

async function runTimers(id) {
  const settings = getSettings(id);
  if (!isFeatureEnabled(settings, 'timers')) return;
  // timers.runDue applies the live_only rule itself: a timer fires only
  // while live_state says the channel is live, unless live_only = 0.
  await timers.runDue(id, (channelId, message) => bot.say(channelId, message))
    .catch((e) => log('warn', 'timer', e.message, id));
}

function flushReminders(channelId = null) {
  const now = Date.now();
  const due = channelId
    ? db.prepare('SELECT * FROM chat_reminders WHERE channel_id = ? AND fired = 0 AND fire_at <= ? ORDER BY fire_at ASC LIMIT 20').all(channelId, now)
    : db.prepare('SELECT * FROM chat_reminders WHERE fired = 0 AND fire_at <= ? ORDER BY fire_at ASC LIMIT 20').all(now);
  for (const r of due) {
    db.prepare('UPDATE chat_reminders SET fired = 1 WHERE id = ?').run(r.id);
    const settings = getSettings(r.channel_id);
    if (!isBotEnabled(settings)) continue;
    const tag = r.created_by ? ` (@${r.created_by})` : '';
    bot.say(r.channel_id, `یادآور${tag}: ${r.message}`).catch((e) => log('warn', 'reminder', e.message, r.channel_id));
  }
}

async function tick() {
  const rows = db.prepare('SELECT id FROM channels WHERE access_token IS NOT NULL').all();
  for (const { id } of rows) {
    try {
      await syncChannel(id);
      runTimers(id);
    } catch (e) {
      log('warn', 'poll', e.message, id);
    }
  }
  flushReminders();
  db.prepare('DELETE FROM viewer_samples WHERE at < ?').run(Date.now() - 2 * DAY);
}

function start() {
  tick();
  setInterval(tick, EVERY_MS).unref();
}

module.exports = { start, flushReminders, runTimers };
