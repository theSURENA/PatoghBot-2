const db = require('./db');
const kick = require('./kick');
const realtime = require('./realtime');
const { rememberCategory } = require('./categories');
const { httpError } = require('./errors');
const { log } = require('./log');

const FIELDS = ['title', 'category_id', 'category_name', 'category_thumb', 'viewers', 'started_at'];
const DEFAULTS = { title: null, category_id: null, category_name: null, category_thumb: null, viewers: 0, started_at: null };

function snapshot(channelId) {
  const s = db.prepare('SELECT * FROM live_state WHERE channel_id = ?').get(channelId);
  if (!s) return { ...DEFAULTS, is_live: false };
  return { ...s, is_live: !!s.is_live };
}

// Writes the live state and records stream sessions when the status flips. Undefined fields are left alone.
function setState(channelId, patch) {
  const cur = db.prepare('SELECT * FROM live_state WHERE channel_id = ?').get(channelId);
  const wasLive = !!cur?.is_live;
  const p = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
  const isLive = p.is_live !== undefined ? !!p.is_live : wasLive;
  const now = Date.now();

  const next = { channel_id: channelId, is_live: isLive ? 1 : 0, updated_at: now };
  for (const k of FIELDS) next[k] = k in p ? p[k] : (cur ? cur[k] : DEFAULTS[k]);
  if (!wasLive && isLive && !next.started_at) next.started_at = now;
  if (wasLive && !isLive) {
    next.viewers = 0;
    next.started_at = null;
  }

  db.prepare(`INSERT INTO live_state (channel_id, is_live, title, category_id, category_name, category_thumb, viewers, started_at, updated_at)
    VALUES (@channel_id, @is_live, @title, @category_id, @category_name, @category_thumb, @viewers, @started_at, @updated_at)
    ON CONFLICT(channel_id) DO UPDATE SET is_live = @is_live, title = @title, category_id = @category_id, category_name = @category_name,
      category_thumb = @category_thumb, viewers = @viewers, started_at = @started_at, updated_at = @updated_at`).run(next);

  if (!wasLive && isLive) {
    db.prepare('INSERT INTO stream_sessions (channel_id, started_at) VALUES (?, ?)').run(channelId, next.started_at);
    log('info', 'stream', `استریم شروع شد: ${next.title || ''}`, channelId);
  } else if (wasLive && !isLive) {
    db.prepare('UPDATE stream_sessions SET ended_at = ? WHERE channel_id = ? AND ended_at IS NULL').run(now, channelId);
    log('info', 'stream', 'استریم پایان یافت', channelId);
  }
  let resumed=false;
  if (isLive !== wasLive) resumed=require('./assistant/control').boundary(channelId,isLive);
  if (isLive !== wasLive && !(resumed && isLive)) require('./flows/triggers').emit(channelId,isLive?'live':'offline',isLive?next.started_at:cur.started_at,{message:next.title || ''});
  if (isLive !== wasLive) realtime.publish(channelId, isLive ? 'live' : 'offline', {});
  realtime.publish(channelId, 'status', snapshot(channelId));
  return resumed;
}

async function setTitle(channelId, title) {
  const t = String(title || '').trim().slice(0, 140);
  if (!t) throw httpError(400, 'عنوان خالی است');
  await kick.api('/public/v1/channels', { channelId, method: 'PATCH', body: { stream_title: t } });
  setState(channelId, { title: t });
  return t;
}

async function setCategory(channelId, categoryId, name, thumb) {
  const id = Number(categoryId);
  if (!Number.isInteger(id) || id < 1) throw httpError(400, 'شناسه کتگوری نامعتبر است');
  const cleanName = String(name || '').slice(0, 100);
  const cleanThumb = typeof thumb === 'string' && thumb.startsWith('/img?u=') ? thumb : null;
  await kick.api('/public/v1/channels', { channelId, method: 'PATCH', body: { category_id: id } });
  rememberCategory(channelId, id, cleanName, cleanThumb);
  setState(channelId, { category_id: id, category_name: cleanName, category_thumb: cleanThumb });
}

module.exports = { snapshot, setState, setTitle, setCategory };
