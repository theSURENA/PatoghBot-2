// YouTube search without an API key (batch 12).
//
// Primary: the public Innertube search endpoint the youtube.com web
// client itself uses (browser UA, no key of ours — the `key` query
// param is YouTube's own public web-client key, shipped in every
// page). Fallback: parse ytInitialData out of the search results
// page. If both fail the caller gets { ok:false } and must say so
// honestly — nothing is ever fake-queued.
//
// Best-match scoring is pure and unit-tested: title similarity to the
// query, official/topic channel boost, penalties for live/shorts/
// compilations/loops/covers unless the query asks for them, and a
// duration sanity window.

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
// Innertube web-client calls work without a key (verified live
// 2026-12-12); no key is hardcoded or derived — secret scanners
// flag YouTube's public web-client key literal as a false positive.
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

function parseVideoId(input) {
  const s = String(input || '').trim();
  if (VIDEO_ID.test(s)) return s;
  let url;
  try { url = new URL(s); } catch { return null; }
  const host = url.hostname.replace(/^www\.|^m\.|^music\./, '');
  if (host === 'youtu.be') {
    const id = url.pathname.split('/').filter(Boolean)[0] || '';
    return VIDEO_ID.test(id) ? id : null;
  }
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const v = url.searchParams.get('v') || '';
    if (VIDEO_ID.test(v)) return v;
    const parts = url.pathname.split('/').filter(Boolean);
    if (['shorts', 'embed', 'live', 'v'].includes(parts[0]) && VIDEO_ID.test(parts[1] || '')) return parts[1];
  }
  return null;
}

// Persian/Arabic-insensitive normalization for matching: unify yeh/kaf,
// drop diacritics/tatweel, ZWNJ -> space, strip punctuation, fold case.
function normalize(text) {
  return String(text || '')
    .replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/ة/g, 'ه')
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/‌/g, ' ')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const PENALTY_TERMS = [
  // [term, penalty] — skipped when the query itself contains the term.
  ['live', 60], ['زنده', 40], ['shorts', 50], ['شورت', 40],
  ['compilation', 45], ['میکس', 30], ['mix', 25], ['playlist', 45],
  ['1 hour', 55], ['one hour', 55], ['یک ساعت', 55], ['loop', 40],
  ['slowed', 35], ['reverb', 30], ['nightcore', 35], ['sped up', 35],
  ['cover', 30], ['کاور', 30], ['karaoke', 40], ['کارائوکه', 40],
  ['instrumental', 30], ['بیکلام', 30], ['بی کلام', 30],
  ['reaction', 45], ['ری اکشن', 45], ['tutorial', 40], ['آموزش', 40],
  ['full album', 40], ['آلبوم کامل', 40], ['remix', 20], ['ریمیکس', 20],
];

function scoreResult(query, item, { maxDurationSec = 600 } = {}) {
  const q = normalize(query);
  const title = normalize(item.title);
  const channel = normalize(item.channel_title);
  if (!q || !title) return -Infinity;
  const qTokens = [...new Set(q.split(' ').filter(Boolean))];
  const titleTokens = new Set(title.split(' ').filter(Boolean));
  let score = 0;
  // Token coverage of the query inside the title (the main signal).
  const hit = qTokens.filter((t) => titleTokens.has(t) || title.includes(t)).length;
  score += (hit / qTokens.length) * 100;
  // Exact phrase and prefix bonuses.
  if (title.includes(q)) score += 40;
  if (title.startsWith(q)) score += 15;
  // Artist named in the channel counts too.
  const channelHit = qTokens.filter((t) => channel.includes(t)).length;
  score += (channelHit / qTokens.length) * 25;
  // Official audio / topic channels are the cleanest source.
  if (/- topic$/.test(channel) || channel.endsWith(' topic')) score += 45;
  if (/\bvevo\b/.test(channel)) score += 30;
  if (title.includes('official audio') || title.includes('official music video')
    || title.includes('official video') || title.includes('موزیک ویدیو رسمی')
    || title.includes('آهنگ رسمی')) score += 25;
  if (item.verified) score += 8;
  // Penalties for things a song request almost never wants.
  for (const [term, penalty] of PENALTY_TERMS) {
    if (title.includes(term) && !q.includes(term)) score -= penalty;
  }
  if (item.is_live) score -= 80;
  // Duration sanity: unknown duration is allowed but not preferred;
  // over the cap is excluded by the caller, very short is likely a clip.
  const d = Number(item.duration_sec) || 0;
  if (d > 0 && d < 45) score -= 35;
  if (d > 0 && d >= 90 && d <= maxDurationSec) score += 10;
  // Popularity, gently (log scale, capped).
  const views = Number(item.view_count) || 0;
  if (views > 0) score += Math.min(12, Math.log10(views));
  // YouTube's own ranking as a tie-breaker.
  if (Number.isInteger(item.rank)) score += Math.max(0, 10 - item.rank);
  return score;
}

function rankResults(query, items, { maxDurationSec = 600, limit = 8 } = {}) {
  return items
    .filter((it) => it && VIDEO_ID.test(it.video_id || ''))
    .filter((it) => !(Number(it.duration_sec) > maxDurationSec))
    .map((it) => ({ ...it, score: Math.round(scoreResult(query, it, { maxDurationSec }) * 10) / 10 }))
    .filter((it) => it.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

function parseDurationText(text) {
  const parts = String(text || '').replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)%16)).trim().split(':').map((p) => Number(p));
  if (!parts.length || parts.some((p) => !Number.isFinite(p))) return null;
  return parts.reduce((acc, p) => acc * 60 + p, 0);
}

function parseViewText(text) {
  const s = String(text || '').replace(/[,٬\s]/g, '');
  const m = /([\d.]+)([KMB])?/i.exec(s);
  if (!m) return 0;
  const mult = { K: 1e3, M: 1e6, B: 1e9 }[(m[2] || '').toUpperCase()] || 1;
  return Math.round(Number(m[1]) * mult) || 0;
}

const runsText = (node) => (node?.runs || []).map((r) => r.text || '').join('')
  || node?.simpleText || '';

function collectVideoRenderers(node, out, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 32) return;
  if (node.videoRenderer) out.push(node.videoRenderer);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach((v) => collectVideoRenderers(v, out, depth + 1));
    else if (value && typeof value === 'object') collectVideoRenderers(value, out, depth + 1);
  }
}

function rendererToItem(vr, rank) {
  const thumbs = vr.thumbnail?.thumbnails || [];
  const badges = (vr.ownerBadges || []).map((b) => b.metadataBadgeRenderer?.style || '');
  return {
    video_id: vr.videoId,
    title: runsText(vr.title).trim(),
    channel_title: runsText(vr.ownerText || vr.longBylineText).trim(),
    duration_sec: parseDurationText(vr.lengthText?.simpleText),
    thumbnail: thumbs.length ? thumbs[thumbs.length - 1].url : `https://i.ytimg.com/vi/${vr.videoId}/hqdefault.jpg`,
    view_count: parseViewText(vr.viewCountText?.simpleText || runsText(vr.viewCountText)),
    is_live: (vr.badges || []).some((b) => /LIVE/i.test(b.metadataBadgeRenderer?.label || ''))
      || !vr.lengthText,
    verified: badges.some((s) => /VERIFIED|ARTIST/i.test(s)),
    rank,
  };
}

async function innertubeSearch(query, fetchImpl) {
  const res = await fetchImpl('https://www.youtube.com/youtubei/v1/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': UA, 'Accept-Language': 'fa-IR,fa;q=0.9,en;q=0.8' },
    body: JSON.stringify({
      context: { client: { clientName: 'WEB', clientVersion: '2.20241201.00.00', hl: 'fa' } },
      query,
    }),
    signal: AbortSignal.timeout(7500),
  });
  if (!res.ok) throw new Error(`innertube ${res.status}`);
  const data = await res.json();
  const renderers = [];
  collectVideoRenderers(data, renderers);
  return renderers.map(rendererToItem).filter((it) => it.title);
}

async function pageSearch(query, fetchImpl) {
  const res = await fetchImpl(`https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&hl=fa`, {
    headers: { 'User-Agent': UA, 'Accept-Language': 'fa-IR,fa;q=0.9,en;q=0.8' },
    signal: AbortSignal.timeout(7500),
  });
  if (!res.ok) throw new Error(`search page ${res.status}`);
  const html = await res.text();
  const m = /var ytInitialData = (\{.+?\});<\/script>/s.exec(html);
  if (!m) throw new Error('ytInitialData missing');
  const renderers = [];
  collectVideoRenderers(JSON.parse(m[1]), renderers);
  return renderers.map(rendererToItem).filter((it) => it.title);
}

// -> { ok:true, items:[ranked] } | { ok:false, error }
async function search(query, { fetchImpl = globalThis.fetch, maxDurationSec = 600, limit = 8, firstPlayable = false } = {}) {
  const q = String(query || '').trim().slice(0, 150);
  if (!q) return { ok: false, error: 'empty_query', items: [] };
  let lastError = null;
  for (const attempt of [innertubeSearch, pageSearch]) {
    try {
      const raw = await attempt(q, fetchImpl);
      if (raw.length && firstPlayable) {
        const first = raw.find(it => VIDEO_ID.test(it.video_id || '') && !it.is_live && it.duration_sec > 0 && it.duration_sec <= maxDurationSec);
        return {ok:true,items:first ? [first] : []};
      }
      if (raw.length) return { ok: true, items: rankResults(q, raw, { maxDurationSec, limit }) };
      lastError = new Error('no results');
    } catch (e) { lastError = e; }
  }
  return { ok: false, error: String(lastError?.message || 'youtube_unreachable'), items: [] };
}

// Metadata for a pasted URL: Innertube player details, oEmbed fallback.
async function videoInfo(videoId, { fetchImpl = globalThis.fetch } = {}) {
  if (!VIDEO_ID.test(videoId || '')) return { ok: false, error: 'bad_id' };
  try {
    const res = await fetchImpl('https://www.youtube.com/youtubei/v1/player', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': UA },
      body: JSON.stringify({
        context: { client: { clientName: 'WEB', clientVersion: '2.20241201.00.00', hl: 'fa' } },
        videoId,
      }),
      signal: AbortSignal.timeout(7500),
    });
    if (res.ok) {
      const d = (await res.json())?.videoDetails;
      if (d?.title) {
        return {
          ok: true,
          item: {
            video_id: videoId,
            title: d.title,
            channel_title: d.author || '',
            duration_sec: Number(d.lengthSeconds) || null,
            thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            view_count: Number(d.viewCount) || 0,
            is_live: !!d.isLiveContent,
            verified: false,
          },
        };
      }
    }
  } catch { /* fall through to oEmbed */ }
  try {
    const res = await fetchImpl(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
      { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10000) },
    );
    if (res.ok) {
      const d = await res.json();
      if (d?.title) {
        return {
          ok: true,
          item: {
            video_id: videoId, title: d.title, channel_title: d.author_name || '',
            duration_sec: null, thumbnail: d.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
            view_count: 0, is_live: false, verified: false,
          },
        };
      }
    }
  } catch { /* honest failure below */ }
  return { ok: false, error: 'youtube_unreachable' };
}

function fmtDuration(sec) {
  const s = Number(sec) || 0;
  if (!s) return '';
  const m = Math.floor(s / 60);
  const r = String(s % 60).padStart(2, '0');
  return m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

module.exports = {
  parseVideoId, normalize, scoreResult, rankResults, search, videoInfo,
  parseDurationText, fmtDuration, VIDEO_ID,
};
