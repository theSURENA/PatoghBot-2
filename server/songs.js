// Shared queue for chat, the dashboard, Telegram and saved playlists.
// Server-owned metadata only. One site player holds a renewable lease.
const library = require('./music-library');
const db = require('./db');
const youtube = require('./youtube');
const youtubeData = require('./youtube-data');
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
  if (cfg.mode === 'off' || !isFeatureEnabled(settings, 'song_queue')) return null;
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
    youtube_configured: youtubeData.configured(),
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

// Add a resolved audio item. Returns { ok, song, position } or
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
  if (!Number.isFinite(Number(item.duration_sec)) || Number(item.duration_sec) < 1) {
    return { ok: false, message: 'مدت قطعه معتبر نیست.' };
  }
  if (Number(item.duration_sec) > cfg.max_duration_sec) {
    return {
      ok: false,
      message: `این آهنگ ${youtube.fmtDuration(item.duration_sec)} است و از حد مجاز کانال (${youtube.fmtDuration(cfg.max_duration_sec)}) طولانی‌تر است.`,
    };
  }
  const active = queueOf(channelId);
  // Owner/moderator requests bypass viewer quotas and cooldown, not the
  // channel's queue capacity. Deliberate owner repeats remain supported.
  if (active.length >= cfg.queue_cap) {
    return { ok: false, message: `صف آهنگ پر است (حداکثر ${cfg.queue_cap} آهنگ). کمی بعد دوباره تلاش کن.` };
  }
  if (!bypassLimits) {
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
  // Stop leaves an empty, paused queue. The next fresh request may start it,
  // but a request behind an intentionally paused track must never resume it.
  if (!active.length) {
    stateRow(channelId); // first request can follow stop before a page has ever opened
    db.prepare('UPDATE song_state SET paused=0 WHERE channel_id=?').run(channelId);
  }
  const current = ensureCurrent(channelId, settings);
  const position = current && current.id === song.id
    ? 0
    : queueOf(channelId).filter((s) => s.status === 'queued').findIndex((s) => s.id === song.id) + 1;
  return { ok: true, song: position === 0 ? current : song, position, now_playing: position === 0 };
}

// Rank titles and artist names together. A partial title can be useful,
// but an unrelated one-token overlap on a multi-word request cannot win.
const PENALTY = ['remix', 'ریمیکس', 'cover', 'کاور', 'live', 'زنده', 'karaoke', 'کارائوکه', 'slowed', 'reverb', 'nightcore', 'sped up', 'instrumental', 'بیکلام', 'بی کلام', 'mix', 'میکس', 'loop'];
function clean(value){
  return youtube.normalize(String(value||'').normalize('NFKC').replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)%16)))
    .replace(/\b(official|lyrics?|video|audio|hd|4k)\b/g,' ').replace(/\s+/g,' ').trim();
}
function near(a,b){
  if(Math.min(a.length,b.length)<4||Math.abs(a.length-b.length)>1)return false;
  if(a.length>b.length)return near(b,a);
  let i=0;
  while(i<a.length&&a[i]===b[i])i++;
  if(a.length!==b.length)return a.slice(i)===b.slice(i+1);
  return a.slice(i+1)===b.slice(i+1) ||
    (a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2));
}
function relevance(query,item){
  const q=clean(query), title=clean(item.title), artist=clean(item.channel_title);
  if(!q||!title)return 0;
  const tokens=[...new Set(q.split(' '))], words=[...new Set((title+' '+artist).trim().split(' '))];
  const joined=title+' '+artist, reversed=artist+' '+title;
  const flat=x=>x.replaceAll(' ','');
  const exact=flat(title)===flat(q)||flat(joined)===flat(q)||flat(reversed)===flat(q);
  const matched=tokens.filter(t=>words.includes(t)).length;
  const close=tokens.filter(t=>!words.includes(t)&&words.some(w=>near(t,w))).length;
  let score=exact?150:Math.round(100*(matched+0.78*close)/tokens.length);
  if(!exact && matched+close<Math.ceil(tokens.length*0.7))return 0;
  if(title===q)score+=30;
  else if(title.includes(q))score+=15;
  if(artist===q)score+=8;
  if(!exact)for(const term of PENALTY){
    if((' '+title+' ').includes(' '+term+' ')&&!(' '+q+' ').includes(' '+term+' '))score-=12;
  }
  return score;
}
function ranked(term,items){
  return items.map(item=>({...item,score:relevance(term,item)})).filter(item=>item.score>=65)
    .sort((a,b)=>b.score-a.score);
}
// Metadata only, never fetch a provider's audio or try to bypass a gate.
// Use the same eligibility contract for search, pasted URLs and selected IDs.
function audioTrack(t, maxSeconds) {
  if (!t || t.is_streamable !== true || t.is_available === false || t.is_stream_gated
    || t.is_unlisted || t.is_delete || t.is_scheduled_release
    || t.access_authorities?.length || t.allowed_api_keys?.length
    || !/^[a-zA-Z0-9_-]{3,40}$/.test(t.id || '') || library.local(t.id)
    || typeof t.title !== 'string' || !t.title.trim()) return null;
  const seconds = Number(t.duration);
  if (!Number.isFinite(seconds) || seconds < 1 || seconds > maxSeconds) return null;
  return { audio_id: t.id, title: t.title.trim().slice(0,200),
    duration_sec: Math.ceil(seconds), channel_title: String(t.user?.name || '').slice(0,120) };
}
function audioError(status) {
  if (status === 401 || status === 403)
    return 'ارتباط با سرویس صوتی Audius مجاز نیست. فایل‌های مجاز کتابخانهٔ خود را می‌توانید اضافه کنید. صف تغییر نکرد.';
  if (status === 429)
    return 'سرویس صوتی موقتاً درخواست‌ها را محدود کرده است؛ کمی صبر کنید. صف تغییر نکرد.';
  if (status === 404)
    return 'این نسخه در سرویس صوتی پیدا نشد. صف تغییر نکرد.';
  return 'ارتباط با سرویس صوتی برقرار نشد. از فایل‌های مجاز کتابخانهٔ خود استفاده کنید یا دوباره تلاش کنید. صف تغییر نکرد.';
}
async function audiusMetadata(path, params, fetchImpl) {
  const url = new URL('https://api.audius.co/v1/' + path);
  url.search = new URLSearchParams({ ...params, app_name: 'Patogh' });
  const response = await fetchImpl(url.href, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw Object.assign(Error('Audius metadata'), { providerStatus: response.status });
  return (await response.json()).data;
}
async function audiusSearch(term, maxSeconds, fetchImpl) {
  const data = await audiusMetadata('tracks/search', { query: term, limit: '20' }, fetchImpl);
  if (!Array.isArray(data)) throw Error('Invalid Audius search response');
  return data.map(t=>audioTrack(t,maxSeconds)).filter(Boolean);
}
function inputLink(term) {
  // Common copied links may omit a scheme. Never pass an arbitrary URL
  // to a provider, server or audio element.
  const link = /^https?:\/\//i.test(term) ? term
    : /^(?:(?:www\.|m\.|music\.)?youtube\.com|youtu\.be|(?:www\.)?audius\.co)\//i.test(term) ? 'https://' + term : null;
  if (!link) return null;
  try {
    const url = new URL(link);
    if (url.username || url.password || url.port) return { invalid:true };
    const video = youtube.parseVideoId(url.href);
    if (video) return { video };
    if (['audius.co','www.audius.co'].includes(url.hostname) && url.pathname.split('/').filter(Boolean).length===2)
      return { audius:'https://audius.co'+url.pathname };
  } catch { /* explicit error below */ }
  return { invalid:true };
}
async function searchAudio(query, maxSeconds, fetchImpl = globalThis.fetch, channelId, provider = 'auto') {
  let term = String(query || '').trim().slice(0, 500);
  if (!term) return { ok: false, message: 'نام آهنگ را وارد کنید.' };
  const link = inputLink(term);
  if (link?.invalid) return {ok:false,message:'لینک معتبر یک قطعهٔ Audius یا YouTube یا نام آهنگ را وارد کنید.'};
  // Every metadata call shares a single budget, shorter than the client's
  // request timeout. Previously YouTube identification + retry could
  // complete and mutate the queue after the dashboard reported timeout.
  const deadline=AbortSignal.timeout(13500);
  const bounded=(url,options={})=>{
    if(deadline.aborted)return Promise.reject(Error('Song lookup timed out'));
    return fetchImpl(url,{...options,signal:options.signal?AbortSignal.any([deadline,options.signal]):deadline});
  };
  const videoAllowed=channelId && getSettings(channelId).song.youtube_enabled;
  const explainVideoFallback=message=>{
    if(provider!=='auto'||!channelId)return message;
    if(!youtubeData.configured())return message+' جستجوی یوتیوب هنوز روی سرور پیکربندی نشده است.';
    if(!videoAllowed)return message+' برای جستجوی یوتیوب، گزینهٔ پلیر رسمی را در تنظیمات فعال کنید.';
    return message;
  };
  const videoLookup=async (id) => {
    if(!videoAllowed)return {ok:false,message:'پخش رسمی یوتیوب در تنظیمات کانال فعال نیست.'};
    try {
      const items=id ? [await youtubeData.video(id,maxSeconds,bounded)].filter(Boolean) : ranked(term,await youtubeData.search(term,maxSeconds,bounded,fetchImpl===globalThis.fetch));
      return items.length ? {ok:true,items} : {ok:false,message:'ویدیوی مرتبط، عمومی و قابل جاسازی در محدودهٔ زمانی کانال پیدا نشد.'};
    } catch(e) { return {ok:false,message:youtubeData.errorMessage(e)}; }
  };
  if (link?.video) return provider==='audio' ? {ok:false,message:'لینک یوتیوب فقط در پلیر رسمی قابل استفاده است.'} : videoLookup(link.video);
  if (provider==='youtube' && link?.audius) return {ok:false,message:'لینک Audius را در حالت صوتی وارد کنید.'};
  if (provider==='youtube') return videoLookup();
  if (link?.audius) {
    try {
      const data=await audiusMetadata('resolve',{url:link.audius},bounded);
      const item=audioTrack(data,maxSeconds);
      return item?{ok:true,items:[item]}:{ok:false,message:'این لینک قطعهٔ عمومی قابل پخش در محدودهٔ زمانی کانال نیست.'};
    } catch(e) { return {ok:false,message:audioError(e.providerStatus)}; }
  }
  term=term.slice(0,200);
  const own=channelId ? library.files(channelId).filter(t=>t.duration_sec<=maxSeconds) : [];
  const local=ranked(term,own);
  if(local.length)return {ok:true,items:local};
  let tracks;
  try {
    tracks=await audiusSearch(term,maxSeconds,bounded);
    // Retry an alternate normalization only on a successful empty/irrelevant
    // response, never if the provider denied or rate-limited the request.
    const normalized=clean(term);
    if(!ranked(term,tracks).length && normalized && normalized!==term.toLowerCase() && !deadline.aborted)
      tracks=[...tracks,...await audiusSearch(normalized,maxSeconds,bounded)];
  } catch(e) {
    if(provider==='auto' && videoAllowed && youtubeData.configured())return videoLookup();
    return {ok:false,message:explainVideoFallback(audioError(e.providerStatus))};
  }
  const unique=[...new Map(tracks.map(t=>[t.audio_id,t])).values()];
  const first=ranked(term,unique);
  if(first.length)return {ok:true,items:first};
  if(provider==='auto' && videoAllowed && youtubeData.configured())return videoLookup();
  return {ok:false,message:explainVideoFallback(unique.length?
    'نسخهٔ مطمئنی پیدا نشد. آهنگ اشتباه وارد صف نشد. نام خواننده را هم بنویسید.':
    'نسخهٔ صوتی قابل پخش در محدودهٔ زمانی کانال پیدا نشد. می‌توانید فایل مجاز خود را از کتابخانه اضافه کنید.')};
}

async function requestSong(channelId, query, requestedBy, { source = 'chat', bypassLimits = false, fetchImpl, provider = 'auto' } = {}) {
  const settings = getSettings(channelId);
  if (!isFeatureEnabled(settings, 'song_queue')) return { ok: false, message: 'صف آهنگ در این کانال غیرفعال است.' };
  // Reject full queues and already-limited viewers before consuming provider
  // search quota. addResolved repeats the checks after the asynchronous lookup.
  const cfg=settings.song, active=queueOf(channelId);
  if(active.length>=cfg.queue_cap)return {ok:false,message:'صف آهنگ پر است. کمی بعد دوباره تلاش کن.'};
  if(!bypassLimits){
    const user=String(requestedBy||'').toLowerCase();
    const mine=active.filter(s=>String(s.requested_by||'').toLowerCase()===user);
    if(mine.length>=cfg.per_user_limit)return {ok:false,message:`@${requestedBy} ظرفیت درخواست‌های شما پر است.`};
    const last=lastRequestAt.get(`${channelId}:${user}`)||0;
    const wait=Math.ceil((cfg.user_cooldown_sec*1000-(Date.now()-last))/1000);
    if(wait>0)return {ok:false,message:`@${requestedBy} برای درخواست بعدی ${wait} ثانیه صبر کن.`};
  }
  const found = await searchAudio(query, settings.song.max_duration_sec, fetchImpl, channelId, provider);
  if (!found.ok) return found;
  const item=found.items[0];
  if(item.video_id&&!getSettings(channelId).song.youtube_enabled)return {ok:false,message:'پخش رسمی یوتیوب در تنظیمات کانال غیرفعال شده است.'};
  return addResolved(channelId, item, requestedBy, { source, bypassLimits });
}

// Site search lets the streamer pick the exact result; the pick is
// re-verified against the audio service, never trusted from the client.
async function addByAudioId(channelId, audioId, requestedBy, { fetchImpl = globalThis.fetch } = {}) {
  if (!/^[a-zA-Z0-9_-]{3,40}$/.test(String(audioId || ''))) return { ok: false, message: 'شناسه آهنگ معتبر نیست.' };
  if(library.local(audioId)){
    const item=library.file(channelId,audioId);
    return item ? addResolved(channelId,item,requestedBy,{source:'dashboard',bypassLimits:true})
      : {ok:false,message:'فایل آهنگ در این کانال پیدا نشد.'};
  }
  try {
    const data=await audiusMetadata('tracks/'+encodeURIComponent(audioId),{},fetchImpl);
    const item=audioTrack(data,getSettings(channelId).song.max_duration_sec);
    if (!item || item.audio_id!==audioId)
      return { ok:false,message:'این نسخه قابل پخش نیست یا از سقف زمانی کانال بلندتر است.' };
    return addResolved(channelId,item,requestedBy,{source:'dashboard',bypassLimits:true});
  } catch(e) { return {ok:false,message:audioError(e.providerStatus)}; }
}

async function addByVideoId(channelId, id, requestedBy, {fetchImpl=globalThis.fetch}={}) {
  if(!youtube.VIDEO_ID.test(String(id||'')))return {ok:false,message:'شناسه ویدیو معتبر نیست.'};
  const settings=getSettings(channelId);
  if(!settings.song.youtube_enabled)return {ok:false,message:'پخش رسمی یوتیوب در تنظیمات کانال فعال نیست.'};
  try {
    const item=await youtubeData.video(id,settings.song.max_duration_sec,fetchImpl);
    if(!getSettings(channelId).song.youtube_enabled)return {ok:false,message:'پخش رسمی یوتیوب در تنظیمات کانال غیرفعال شده است.'};
    return item ? addResolved(channelId,item,requestedBy,{source:'dashboard',bypassLimits:true})
      : {ok:false,message:'این ویدیو عمومی یا قابل جاسازی نیست یا از سقف زمانی کانال بلندتر است.'};
  } catch(e) { return {ok:false,message:youtubeData.errorMessage(e)}; }
}

function enqueuePlaylist(id,key,revision,requestedBy){
  const {httpError}=require('./errors');
  const playlist=library.list(id,key);
  if(playlist.revision!==revision)throw httpError(409,'فهرست تغییر کرده است. دوباره بررسی کنید.');
  const active=queueOf(id);
  const items=playlist.items.filter(item=>!active.some(t=>t.audio_id===item.audio_id));
  if(!items.length)throw httpError(409,'فهرست خالی است یا همهٔ آهنگ‌ها در صف هستند.');
  const cfg=getSettings(id).song;
  if(items.length+active.length>cfg.queue_cap)throw httpError(409,'ظرفیت صف برای کل پلی‌لیست کافی نیست.');
  if(items.some(t=>t.duration_sec>cfg.max_duration_sec || (library.local(t.audio_id)&&!library.file(id,t.audio_id))))
    throw httpError(422,'زمان یا دسترسی یکی از قطعه‌ها مجاز نیست. صف تغییر نکرد.');
  return db.transaction(()=>items.map(item=>{
    const added=addResolved(id,item,requestedBy,{source:'playlist',bypassLimits:true});
    if(!added.ok)throw httpError(422,added.message);
    return added.song.id;
  }))();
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
  if (!row || !['queued','playing'].includes(row.status)) return { ok: false, message: 'این آهنگ دیگر در صف نیست' };
  if (row.status === 'playing') return control(channelId, 'skip');
  db.prepare("UPDATE songs SET status = 'skipped' WHERE id = ?").run(songId);
  return { ok: true, view: view(channelId) };
}

function reorder(channelId, ids) {
  const clean = (Array.isArray(ids) ? ids : []).map(Number).filter(Number.isSafeInteger);
  const queued = queueOf(channelId).filter((s) => s.status === 'queued');
  const known = new Set(queued.map((s) => s.id));
  const ordered = [...new Set(clean.filter((id) => known.has(id)))];
  for (const s of queued) if (!ordered.includes(s.id)) ordered.push(s.id);
  const upd = db.prepare('UPDATE songs SET position = ? WHERE id = ? AND channel_id = ?');
  db.transaction(()=>ordered.forEach((id, i) => upd.run(i + 1, id, channelId)))();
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
  if (getSettings(channelId).song.mode==='off' || !st.player_id || st.player_id !== playerId || st.claim_expires_at <= Date.now() || !isFeatureEnabled(getSettings(channelId),'song_queue')) return { ok: false, reason: 'not_claimed', view: view(channelId) };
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
  enqueuePlaylist, view, queueOf, historyOf, currentOf, ensureCurrent, addResolved, requestSong, searchAudio, addByAudioId, addByVideoId, relevance,
  finishCurrent, control, removeSong, reorder, claim, release, playerEnded,
  voteSkip, wrongSong, CLAIM_TTL_MS,
};
