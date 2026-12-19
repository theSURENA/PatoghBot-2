// YouTube song queue engine (batch 12).
//
// The server is the source of truth: queue rows in `songs`, playback
// state in `song_state`. Players (OBS Browser Source page or the site
// player) poll state, claim playback with a heartbeat, and ack track
// end/skip. Exactly one player holds the claim at a time — a second
// player is told it is on standby, so audio never doubles.
//
// Honesty rule: a request is queued only after YouTube really
// answered with a video. Search failure = a clear Persian message,
// never a fake queue entry.

const db = require('./db');
const youtube = require('./youtube');
const { getSettings, isFeatureEnabled } = require('./channels');

const CLAIM_TTL_MS = 15000;
const lastRequestAt = new Map(); // `${channelId}:${username}` -> ts (cooldown)

const SONG_COLUMNS = 'id, title, video_id, audio_id, duration_sec, thumbnail, channel_title, requested_by, status, position, source, created_at, played_at';

function stateRow(channelId) {
  db.prepare('INSERT OR IGNORE INTO song_state (channel_id, updated_at) VALUES (?, ?)')
    .run(channelId, Date.now());
  return db.prepare('SELECT * FROM song_state WHERE channel_id = ?').get(channelId);
}

function queueOf(channelId) {
  return db.prepare(
    `SELECT ${SONG_COLUMNS} FROM songs WHERE channel_id = ? AND status IN ('queued', 'playing')
     ORDER BY CASE status WHEN 'playing' THEN 0 ELSE 1 END, position, id`,
  ).all(channelId);
}

function historyOf(channelId, limit = 20) {
  return db.prepare(
    `SELECT ${SONG_COLUMNS} FROM songs WHERE channel_id = ? AND status IN ('done', 'skipped')
     ORDER BY COALESCE(played_at, created_at) DESC, id DESC LIMIT ?`,
  ).all(channelId, limit);
}

function currentOf(channelId) {
  const st = stateRow(channelId);
  if (st.current_song_id) {
    const row = db.prepare(`SELECT ${SONG_COLUMNS} FROM songs WHERE id = ? AND channel_id = ? AND status = 'playing'`)
      .get(st.current_song_id, channelId);
    if (row) return row;
  }
  return db.prepare(`SELECT ${SONG_COLUMNS} FROM songs WHERE channel_id = ? AND status = 'playing' ORDER BY position, id LIMIT 1`)
    .get(channelId) || null;
}

// Promote the head of the queue to playing when nothing is playing and
// playback is not switched off. Returns the current row (or null).
function ensureCurrent(channelId, settings) {
  const cfg = settings.song;
  let current = currentOf(channelId);
  if (current) return current;
  if (cfg.mode === 'off') return null;
  const next = db.prepare(
    `SELECT ${SONG_COLUMNS} FROM songs WHERE channel_id = ? AND status = 'queued' AND (video_id IS NOT NULL OR audio_id IS NOT NULL)
     ORDER BY position, id LIMIT 1`,
  ).get(channelId);
  if (!next) {
    db.prepare('UPDATE song_state SET current_song_id = NULL, updated_at = ? WHERE channel_id = ?')
      .run(Date.now(), channelId);
    return null;
  }
  db.prepare("UPDATE songs SET status = 'playing', played_at = ? WHERE id = ?").run(Date.now(), next.id);
  db.prepare('UPDATE song_state SET current_song_id = ?, updated_at = ? WHERE channel_id = ?')
    .run(next.id, Date.now(), channelId);
  db.prepare('DELETE FROM song_skip_votes WHERE channel_id = ? AND song_id = ?').run(channelId, next.id);
  require('./flows/triggers').emit(channelId,'song',next.id,{message:next.title});
  return { ...next, status: 'playing' };
}

function view(channelId) {
  const settings = getSettings(channelId);
  const st = stateRow(channelId);
  const current = ensureCurrent(channelId, settings);
  const now = Date.now();
  return {
    enabled: isFeatureEnabled(settings, 'song_queue'),
    settings: settings.song,
    paused: !!st.paused,
    volume: st.volume,
    current,
    queue: queueOf(channelId).filter((s) => !current || s.id !== current.id),
    history: historyOf(channelId),
    skip_votes: current
      ? db.prepare('SELECT COUNT(*) AS n FROM song_skip_votes WHERE channel_id = ? AND song_id = ?')
        .get(channelId, current.id).n
      : 0,
    player: st.player_id && st.claim_expires_at > now
      ? { kind: st.player_kind, active: true }
      : { kind: null, active: false },
  };
}

// Add a resolved YouTube item. Returns { ok, song, position } or
// { ok:false, message } with a chat-ready Persian reason.
function addResolved(channelId, item, requestedBy, { source = 'chat', bypassLimits = false } = {}) {
  const settings = getSettings(channelId);
  const cfg = settings.song;
  if (!isFeatureEnabled(settings, 'song_queue')) {
    return { ok: false, message: 'صف آهنگ در این کانال غیرفعال است.' };
  }
  if (!(item?.audio_id && /^[a-zA-Z0-9_-]{3,40}$/.test(item.audio_id)) && !(item?.video_id && youtube.VIDEO_ID.test(item.video_id))) {
    return { ok: false, message: 'شناسه آهنگ معتبر نیست.' };
  }
  if (Number(item.duration_sec) > cfg.max_duration_sec) {
    return {
      ok: false,
      message: `این آهنگ ${youtube.fmtDuration(item.duration_sec)} است و از حد مجاز کانال (${youtube.fmtDuration(cfg.max_duration_sec)}) طولانی‌تر است.`,
    };
  }
  const active = queueOf(channelId);
  if (!bypassLimits) {
    if (active.length >= cfg.queue_cap) {
      return { ok: false, message: `صف آهنگ پر است (حداکثر ${cfg.queue_cap} آهنگ). کمی بعد دوباره تلاش کن.` };
    }
    const mine = active.filter((s) => (s.requested_by || '').toLowerCase() === String(requestedBy || '').toLowerCase());
    if (mine.length >= cfg.per_user_limit) {
      return { ok: false, message: `@${requestedBy} تو همین حالا ${mine.length} آهنگ در صف داری (حداکثر ${cfg.per_user_limit}).` };
    }
    if (active.some((s) => item.audio_id ? s.audio_id === item.audio_id : s.video_id === item.video_id)) {
      return { ok: false, message: 'این آهنگ همین حالا در صف است.' };
    }
    const cdKey = `${channelId}:${String(requestedBy || '').toLowerCase()}`;
    const last = lastRequestAt.get(cdKey) || 0;
    if (cfg.user_cooldown_sec > 0 && Date.now() - last < cfg.user_cooldown_sec * 1000) {
      const wait = Math.ceil((cfg.user_cooldown_sec * 1000 - (Date.now() - last)) / 1000);
      return { ok: false, message: `@${requestedBy} برای درخواست بعدی ${wait} ثانیه صبر کن.` };
    }
    lastRequestAt.set(cdKey, Date.now());
  }
  const maxPos = db.prepare(
    "SELECT COALESCE(MAX(position), 0) AS p FROM songs WHERE channel_id = ? AND status IN ('queued', 'playing')",
  ).get(channelId).p;
  const info = db.prepare(
    `INSERT INTO songs (channel_id, title, video_id, audio_id, duration_sec, thumbnail, channel_title,
       requested_by, status, position, source, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'queued', ?, ?, ?)`,
  ).run(
    channelId, String(item.title || '').slice(0, 200), item.video_id || null, item.audio_id || null,
    Number(item.duration_sec) || null, item.thumbnail || null,
    String(item.channel_title || '').slice(0, 120) || null,
    String(requestedBy || '').slice(0, 60) || null,
    maxPos + 1, source, Date.now(),
  );
  const song = db.prepare(`SELECT ${SONG_COLUMNS} FROM songs WHERE id = ?`).get(info.lastInsertRowid);
  const current = ensureCurrent(channelId, settings);
  const position = current && current.id === song.id
    ? 0
    : queueOf(channelId).filter((s) => s.status === 'queued').findIndex((s) => s.id === song.id) + 1;
  return { ok: true, song, position, now_playing: position === 0 };
}

// Relevance: a queued song must actually match what was asked for.
// Audius ranking alone returned unrelated tracks (and Persian titles
// often live there under Latin names), so identification goes through
// YouTube's first relevant result first, then the playable audio must
// score against that title. No confident match = honest error, never
// a wrong song in the queue.
const PENALTY = ['remix', 'ریمیکس', 'cover', 'کاور', 'live', 'زنده', 'karaoke', 'کارائوکه', 'slowed', 'reverb', 'nightcore', 'sped up', 'instrumental', 'بیکلام', 'بی کلام', 'mix', 'میکس', 'loop'];
function relevance(query, item) {
  const q = youtube.normalize(query);
  const title = youtube.normalize(item.title);
  const artist = youtube.normalize(item.channel_title);
  if (!q || !title) return 0;
  const tokens = [...new Set(q.split(' ').filter((t) => t.length > 1))];
  if (!tokens.length) return 0;
  const inTitle = tokens.filter((t) => title.includes(t)).length;
  const inArtist = tokens.filter((t) => artist.includes(t)).length;
  let score = (inTitle / tokens.length) * 100 + (inArtist / tokens.length) * 30;
  if (title.includes(q)) score += 40;
  for (const term of PENALTY) if (title.includes(term) && !q.includes(term)) score -= 25;
  return Math.round(score);
}
async function audiusSearch(term, maxSeconds, fetchImpl) {
  const url = new URL('https://api.audius.co/v1/tracks/search');
  url.search = new URLSearchParams({ query: term, limit: '20', app_name: 'Patogh' });
  const response = await fetchImpl(url.href, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw Error('audius');
  const { data } = await response.json();
  if (!Array.isArray(data)) throw Error('audius');
  return data.filter((t) => t?.is_streamable === true && !t.is_stream_gated && !t.is_unlisted && !t.is_delete
    && /^[a-zA-Z0-9_-]{3,40}$/.test(t.id || '') && t.title && t.duration > 0 && t.duration <= maxSeconds)
    .map((t) => ({ audio_id: t.id, title: String(t.title).slice(0, 200), duration_sec: Math.round(t.duration), channel_title: t.user?.name || '' }));
}
async function searchAudio(query, maxSeconds, fetchImpl = globalThis.fetch) {
  let term = String(query || '').trim().slice(0, 200);
  if (!term) return { ok: false, message: 'نام آهنگ را وارد کنید.' };
  const video = /^https?:/.test(term) && youtube.parseVideoId(term);
  if (video) {
    const info = await youtube.videoInfo(video, { fetchImpl }).catch(() => null);
    if (!info?.item?.title) return { ok: false, message: 'عنوان پیدا نشد. نام آهنگ را وارد کنید.' };
    term = info.item.title;
  }
  let identified = '';
  if (!video) {
    const yt = await youtube.search(term, { fetchImpl, maxDurationSec: maxSeconds, limit: 5 }).catch(() => null);
    if (yt?.ok && yt.items?.length) identified = [yt.items[0].title, yt.items[0].channel_title].filter(Boolean).join(' ');
  }
  try {
    const seen = new Map();
    for (const q of [identified, term].filter(Boolean)) {
      for (const item of await audiusSearch(q, maxSeconds, fetchImpl)) {
        if (!seen.has(item.audio_id)) seen.set(item.audio_id, item);
      }
      if (seen.size && q === identified) break;
    }
    const scored = [...seen.values()]
      .map((item) => ({ ...item, score: Math.max(relevance(term, item), identified ? relevance(identified, item) : 0) }))
      .sort((a, b) => b.score - a.score);
    const confident = scored.filter((item) => item.score >= 50);
    if (confident.length) return { ok: true, items: confident, identified: identified || null };
    if (scored.length) return { ok: false, message: identified
      ? `«${identified}» پیدا شد ولی نسخهٔ صوتی مطمئنی از آن نبود؛ آهنگ اشتباه وارد صف نشد. نام خواننده را هم بنویسید.`
      : 'نسخهٔ مطمئنی از این آهنگ پیدا نشد؛ آهنگ اشتباه وارد صف نشد. نام خواننده را هم بنویسید.' };
    return { ok: false, message: 'نسخه صوتی قابل پخش در محدودهٔ زمانی کانال پیدا نشد.' };
  } catch { return { ok: false, message: 'ارتباط با سرویس صوتی برقرار نشد. صف تغییر نکرد.' }; }
}

async function requestSong(channelId, query, requestedBy, { source = 'chat', bypassLimits = false, fetchImpl } = {}) {
  const settings = getSettings(channelId);
  if (!isFeatureEnabled(settings, 'song_queue')) return { ok: false, message: 'صف آهنگ در این کانال غیرفعال است.' };
  const found = await searchAudio(query, settings.song.max_duration_sec, fetchImpl);
  if (!found.ok) return found;
  return addResolved(channelId, found.items[0], requestedBy, { source, bypassLimits });
}

// Site search lets the streamer pick the exact result; the pick is
// re-verified against the audio service, never trusted from the client.
async function addByAudioId(channelId, audioId, requestedBy, { fetchImpl = globalThis.fetch } = {}) {
  if (!/^[a-zA-Z0-9_-]{3,40}$/.test(String(audioId || ''))) return { ok: false, message: 'شناسه آهنگ معتبر نیست.' };
  try {
    const res = await fetchImpl(`https://api.audius.co/v1/tracks/${encodeURIComponent(audioId)}?app_name=Patogh`,
      { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw Error('audius');
    const { data: t } = await res.json();
    if (!t?.is_streamable || t.is_stream_gated || t.is_unlisted || t.is_delete || !t.title || !(t.duration > 0))
      return { ok: false, message: 'این نسخه قابل پخش نیست.' };
    return addResolved(channelId,
      { audio_id: t.id, title: String(t.title).slice(0, 200), duration_sec: Math.round(t.duration), channel_title: t.user?.name || '' },
      requestedBy, { source: 'dashboard', bypassLimits: true });
  } catch { return { ok: false, message: 'ارتباط با سرویس صوتی برقرار نشد. صف تغییر نکرد.' }; }
}

function finishCurrent(channelId, status = 'done') {
  const current = currentOf(channelId);
  if (!current) return null;
  db.prepare('UPDATE songs SET status = ?, played_at = COALESCE(played_at, ?) WHERE id = ?')
    .run(status, Date.now(), current.id);
  db.prepare('DELETE FROM song_skip_votes WHERE channel_id = ? AND song_id = ?').run(channelId, current.id);
  db.prepare('UPDATE song_state SET current_song_id = NULL, updated_at = ? WHERE channel_id = ?')
    .run(Date.now(), channelId);
  return ensureCurrent(channelId, getSettings(channelId));
}

function control(channelId, action, value) {
  const st = stateRow(channelId);
  if (action === 'pause') db.prepare('UPDATE song_state SET paused = 1, updated_at = ? WHERE channel_id = ?').run(Date.now(), channelId);
  else if (action === 'resume') db.prepare('UPDATE song_state SET paused = 0, updated_at = ? WHERE channel_id = ?').run(Date.now(), channelId);
  else if (action === 'volume') {
    const v = Math.min(100, Math.max(0, Math.round(Number(value) || 0)));
    db.prepare('UPDATE song_state SET volume = ?, updated_at = ? WHERE channel_id = ?').run(v, Date.now(), channelId);
  } else if (action === 'skip') finishCurrent(channelId, 'skipped');
  else if (action === 'stop') {
    // Clear queued rows first so finishCurrent cannot promote a ghost track.
    db.prepare("UPDATE songs SET status = 'skipped' WHERE channel_id = ? AND status = 'queued'").run(channelId);
    finishCurrent(channelId, 'skipped');
    db.prepare('UPDATE song_state SET paused = 1, current_song_id = NULL, updated_at = ? WHERE channel_id = ?')
      .run(Date.now(), channelId);
  } else return { ok: false, message: 'دستور نامعتبر است' };
  return { ok: true, view: view(channelId) };
}

function removeSong(channelId, songId) {
  const row = db.prepare('SELECT id, status FROM songs WHERE id = ? AND channel_id = ?').get(songId, channelId);
  if (!row) return { ok: false, message: 'آهنگ پیدا نشد' };
  if (row.status === 'playing') return control(channelId, 'skip');
  db.prepare("UPDATE songs SET status = 'skipped' WHERE id = ?").run(songId);
  return { ok: true, view: view(channelId) };
}

function reorder(channelId, ids) {
  const clean = (Array.isArray(ids) ? ids : []).map(Number).filter(Number.isSafeInteger);
  const queued = queueOf(channelId).filter((s) => s.status === 'queued');
  const known = new Set(queued.map((s) => s.id));
  const ordered = clean.filter((id) => known.has(id));
  for (const s of queued) if (!ordered.includes(s.id)) ordered.push(s.id);
  const upd = db.prepare('UPDATE songs SET position = ? WHERE id = ? AND channel_id = ?');
  ordered.forEach((id, i) => upd.run(i + 1, id, channelId));
  return { ok: true, view: view(channelId) };
}

// Player claim/heartbeat. kind: 'browser' | 'site'. The streamer's
// mode decides which kinds may claim; one live claim wins, others are
// standby until it expires (CLAIM_TTL_MS without heartbeat).
function claim(channelId, playerId, kind) {
  const settings = getSettings(channelId);
  const mode = settings.song.mode;
  const st = stateRow(channelId);
  const now = Date.now();
  const enabled = isFeatureEnabled(settings,'song_queue');
  const allowed = enabled && mode !== 'off' && kind === 'site';
  if (!allowed) {
    return { claimed: false, standby: false, reason: !enabled || mode === 'off' ? 'off' : 'mode', view: view(channelId) };
  }
  const heldByOther = st.player_id && st.player_id !== playerId && st.claim_expires_at > now;
  if (heldByOther) return { claimed: false, standby: true, reason: 'other_player', view: view(channelId) };
  db.prepare('UPDATE song_state SET player_id = ?, player_kind = ?, claim_expires_at = ?, updated_at = ? WHERE channel_id = ?')
    .run(String(playerId).slice(0, 80), kind, now + CLAIM_TTL_MS, now, channelId);
  return { claimed: true, standby: false, view: view(channelId) };
}

function release(channelId, playerId) {
  db.prepare('UPDATE song_state SET player_id = NULL, player_kind = NULL, claim_expires_at = 0 WHERE channel_id = ? AND player_id = ?')
    .run(channelId, String(playerId).slice(0, 80));
  return { ok: true };
}

// A player reports its track ended (or errored). Only the claim holder
// may advance the queue, and only for the song it was playing.
function playerEnded(channelId, playerId, songId, errored = false) {
  const st = stateRow(channelId);
  if (!st.player_id || st.player_id !== playerId || st.claim_expires_at <= Date.now() || !isFeatureEnabled(getSettings(channelId),'song_queue')) return { ok: false, reason: 'not_claimed', view: view(channelId) };
  const current = currentOf(channelId);
  if (!current || current.id !== Number(songId)) return { ok: false, reason: 'stale', view: view(channelId) };
  finishCurrent(channelId, errored ? 'skipped' : 'done');
  return { ok: true, view: view(channelId) };
}

// Chat skip: requester or mod skips instantly; everyone else votes.
function voteSkip(channelId, username, { isMod = false } = {}) {
  const settings = getSettings(channelId);
  const current = currentOf(channelId);
  if (!current) return { ok: false, message: 'الان آهنگی در حال پخش نیست.' };
  const isRequester = (current.requested_by || '').toLowerCase() === String(username || '').toLowerCase();
  if (isMod || isRequester) {
    finishCurrent(channelId, 'skipped');
    return { ok: true, skipped: true, message: `«${current.title}» رد شد.` };
  }
  db.prepare('INSERT OR IGNORE INTO song_skip_votes (channel_id, song_id, username, created_at) VALUES (?, ?, ?, ?)')
    .run(channelId, current.id, String(username).slice(0, 60), Date.now());
  const votes = db.prepare('SELECT COUNT(*) AS n FROM song_skip_votes WHERE channel_id = ? AND song_id = ?')
    .get(channelId, current.id).n;
  const needed = settings.song.skip_votes_needed;
  if (votes >= needed) {
    finishCurrent(channelId, 'skipped');
    return { ok: true, skipped: true, message: `با رأی چت (${votes}/${needed}) «${current.title}» رد شد.` };
  }
  return { ok: true, skipped: false, message: `رأی رد شدن ثبت شد: ${votes}/${needed}` };
}

// !wrongsong — remove your own most recent queued request.
function wrongSong(channelId, username) {
  const row = db.prepare(
    `SELECT ${SONG_COLUMNS} FROM songs WHERE channel_id = ? AND status = 'queued'
     AND LOWER(COALESCE(requested_by, '')) = LOWER(?) ORDER BY id DESC LIMIT 1`,
  ).get(channelId, String(username || ''));
  if (!row) return { ok: false, message: `@${username} آهنگی از تو در صف نیست.` };
  db.prepare("UPDATE songs SET status = 'skipped' WHERE id = ?").run(row.id);
  return { ok: true, message: `«${row.title}» از صف حذف شد.` };
}

module.exports = {
  view, queueOf, historyOf, currentOf, ensureCurrent, addResolved, requestSong, searchAudio, addByAudioId, relevance,
  finishCurrent, control, removeSong, reorder, claim, release, playerEnded,
  voteSkip, wrongSong, CLAIM_TTL_MS,
};
