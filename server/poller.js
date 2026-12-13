const db = require('./db');
const kick = require('./kick');
const stream = require('./stream');
const bot = require('./bot');
const timers = require('./timers');
const categories = require('./categories');
const realtime = require('./realtime');
const { log } = require('./log');
const { DAY, isBotEnabled, isFeatureEnabled, getSettings, parseKickTime, recordKnownStreamer } = require('./channels');

// Batch 30 live-stats freshness: tick every 5s; LIVE channels sync every
// tick (viewer count at most ~5s old server-side), offline channels only
// every 30s (live-start detection). Rate math: one Kick channels call per
// live channel per 5s = 12/min/channel; with a handful of channels that is
// far below Kick limits, and it is one shared poll per channel regardless
// of how many cockpits/docks are watching (clients read our DB/WS).
const EVERY_MS = 5e3;
const OFFLINE_EVERY_MS = 30e3;
const lastSyncAt = new Map();
const liveChannels = new Set();

// The official /public/v1/channels payload carries NO followers_count
// (verified against the live API shape), so the dashboard KPI stayed «—»
// forever. The public channel page payload (kick.com/api/v2/channels/
// <slug>, same source the directory/emotes already use) does carry
// followers_count (as a string). Fetch it at most every 10 min per
// channel, only when the official payload lacked the count; on failure
// (datacenter IPs sometimes 403) keep the honest «—» and retry later.
const publicFollowersAt = new Map();
const PUBLIC_FOLLOWERS_EVERY_MS = 10 * 60e3;

function parsePublicFollowers(data) {
  const raw = data?.followers_count ?? data?.followersCount;
  if (raw === null || raw === undefined || raw === '') return null; // Number(null)===0 fabricated a zero
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

async function fetchPublicFollowers(slug, fetchImpl = fetch) {
  const clean = String(slug || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  if (!clean) return null;
  const res = await fetchImpl(`https://kick.com/api/v2/channels/${encodeURIComponent(clean)}`, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', Accept: 'application/json' },
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) {
    log('warn', 'poll-followers', `kick.com/api/v2 ${res.status} for ${clean} (browser route is primary)`);
    return null;
  }
  const data = await res.json().catch(() => null);
  const count = parsePublicFollowers(data);
  if (count === null) return null;
  return {
    count,
    chatroomId: Number(data?.chatroom?.id) || null,
    avatar: data?.user?.profile_pic || data?.user?.profile_picture || null,
  };
}

async function syncPublicFollowers(id) {
  const last = publicFollowersAt.get(id) || 0;
  if (Date.now() - last < PUBLIC_FOLLOWERS_EVERY_MS) return;
  publicFollowersAt.set(id, Date.now());
  const ch = db.prepare('SELECT slug FROM channels WHERE id = ?').get(id);
  if (!ch?.slug) return;
  const got = await fetchPublicFollowers(ch.slug).catch(() => null);
  if (!got) return;
  db.prepare('UPDATE channels SET followers_count = ?, followers_updated_at = ?, avatar_url = COALESCE(?, avatar_url), chatroom_id = COALESCE(chatroom_id, ?) WHERE id = ?')
    .run(got.count, Date.now(), got.avatar ? String(got.avatar).slice(0, 500) : null, got.chatroomId, id);
}

// Reads each connected streamer's live state from Kick, records a viewer sample for the chart,
// and sends the due timer messages while the stream is live.
async function syncChannel(id) {
  const data = await kick.api('/public/v1/channels', { channelId: id, query: { broadcaster_user_id: id } });
  const c = data.data?.[0];
  if (!c) return;

  const chatroomId = Number(c.chatroom?.id ?? c.chatroom_id);
  const avatar = c.user?.profile_picture || c.profile_picture || null;
  const followersRaw = c.followers_count ?? c.followersCount;
  const followers = followersRaw === null || followersRaw === undefined || followersRaw === ''
    ? NaN : Number(followersRaw);
  if (Number.isSafeInteger(chatroomId) && chatroomId > 0) {
    db.prepare('UPDATE channels SET chatroom_id = COALESCE(chatroom_id, ?) WHERE id = ?').run(chatroomId, id);
  }
  if (Number.isFinite(followers) && followers >= 0) {
    // followers_updated_at marks the count as really fetched; until then
    // the dashboard shows «—» instead of a fabricated zero.
    db.prepare('UPDATE channels SET followers_count = ?, followers_updated_at = ?, avatar_url = COALESCE(?, avatar_url) WHERE id = ?')
      .run(Math.round(followers), Date.now(), avatar ? String(avatar).slice(0, 500) : null, id);
  } else {
    if (avatar) {
      db.prepare('UPDATE channels SET avatar_url = COALESCE(avatar_url, ?) WHERE id = ?')
        .run(String(avatar).slice(0, 500), id);
    }
    // Official payload has no follower count — public page fallback.
    await syncPublicFollowers(id).catch((e) => log('warn', 'poll-followers', e.message, id));
  }

  const live = !!c.stream?.is_live;
  if (live) { liveChannels.add(id); recordKnownStreamer(id, c.slug || c.username || '', c.username || c.slug || ''); } else liveChannels.delete(id);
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
  const now = Date.now();
  // Parallel (capped by channel count, which is small): one slow channel
  // must not delay every other channel's viewer count.
  await Promise.all(rows.map(async ({ id }) => {
    const due = liveChannels.has(id) || now - (lastSyncAt.get(id) || 0) >= OFFLINE_EVERY_MS;
    if (!due) return;
    lastSyncAt.set(id, now);
    try {
      await syncChannel(id);
      runTimers(id);
    } catch (e) {
      log('warn', 'poll', e.message, id);
    }
  }));
  flushReminders();
  db.prepare('DELETE FROM viewer_samples WHERE at < ?').run(Date.now() - 2 * DAY);
}

function start() {
  tick();
  setInterval(tick, EVERY_MS).unref();
}

module.exports = { start, tick, flushReminders, runTimers, parsePublicFollowers, fetchPublicFollowers, syncPublicFollowers, EVERY_MS, OFFLINE_EVERY_MS };
