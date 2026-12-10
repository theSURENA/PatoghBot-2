const kick = require('./kick');
const db = require('./db');
const { log } = require('./log');
const { httpError } = require('./errors');

// Kick public data is cached briefly; thumbnails are fetched by the server and served from this domain.
const cache = new Map();
const images = new Map();

const imageUrl = (raw) => (raw ? `/img?u=${encodeURIComponent(raw)}` : null);

async function cached(key, ttlMs, load) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value;
  const value = await load();
  cache.set(key, { value, at: Date.now() });
  return value;
}

// Popular categories are ranked by the viewers of the live streams in them (v2 livestreams).
async function popularRaw() {
  return cached('popular', 60e3, async () => {
    const data = await kick.publicApi('/public/v2/livestreams', { limit: 100 });
    const agg = new Map();
    for (const s of data.data || []) {
      if (!s.category?.id) continue;
      const a = agg.get(s.category.id) || { id: s.category.id, name: s.category.name, thumbnail: s.category.thumbnail, viewers: 0 };
      a.viewers += s.viewer_count || 0;
      agg.set(a.id, a);
    }
    return [...agg.values()].sort((a, b) => b.viewers - a.viewers);
  });
}

const toView = (c, viewers = null) => ({ id: c.id, name: c.name, thumbnail: imageUrl(c.thumbnail), viewers });

async function search(q) {
  const name = String(q || '').trim().slice(0, 100);
  if (name.length < 3) return [];
  const data = await cached(`search:${name.toLowerCase()}`, 120e3, () =>
    kick.publicApi('/public/v2/categories', { name, limit: 10 }));
  const live = await popularRaw().catch(() => []);
  const viewersById = new Map(live.map((c) => [c.id, c.viewers]));
  return (data.data || []).map((c) => toView(c, viewersById.get(c.id) ?? null));
}

async function popular(limit = 12) {
  return (await popularRaw()).slice(0, limit).map((c) => toView(c, c.viewers));
}

function favoritesOf(channelId) {
  return db.prepare('SELECT category_id, name, thumb, created_at FROM favorite_categories WHERE channel_id = ? ORDER BY created_at DESC LIMIT 24')
    .all(channelId)
    .map((r) => ({ id: r.category_id, name: r.name, thumbnail: r.thumb, viewers: null, favorite: true }));
}

function toggleFavorite(channelId, { id, name, thumb } = {}) {
  const catId = Number(id);
  if (!Number.isInteger(catId) || catId < 1) throw httpError(400, 'شناسه کتگوری نامعتبر است');
  const existing = db.prepare('SELECT 1 FROM favorite_categories WHERE channel_id = ? AND category_id = ?').get(channelId, catId);
  if (existing) {
    db.prepare('DELETE FROM favorite_categories WHERE channel_id = ? AND category_id = ?').run(channelId, catId);
    return { favorited: false, favorites: favoritesOf(channelId) };
  }
  const cleanName = String(name || '').trim().slice(0, 100);
  if (!cleanName) throw httpError(400, 'نام کتگوری لازم است');
  const safeThumb = typeof thumb === 'string' && thumb.startsWith('/img?u=') ? thumb : null;
  db.prepare('INSERT INTO favorite_categories (channel_id, category_id, name, thumb, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(channelId, catId, cleanName, safeThumb, Date.now());
  return { favorited: true, favorites: favoritesOf(channelId) };
}

async function defaults(channelId) {
  const favorites = favoritesOf(channelId);
  const favIds = new Set(favorites.map((f) => f.id));
  const recentRows = db.prepare('SELECT category_id, name, thumb, use_count, used_at FROM recent_categories WHERE channel_id = ? ORDER BY used_at DESC LIMIT 12')
    .all(channelId);
  const recent = recentRows.slice(0, 8).map((r) => ({
    id: r.category_id,
    name: r.name,
    thumbnail: r.thumb,
    viewers: null,
    favorite: favIds.has(r.category_id),
    use_count: r.use_count || 1,
  }));
  const suggested = [...recentRows]
    .sort((a, b) => (b.use_count || 1) - (a.use_count || 1) || b.used_at - a.used_at)
    .slice(0, 8)
    .map((r) => ({
      id: r.category_id,
      name: r.name,
      thumbnail: r.thumb,
      viewers: null,
      favorite: favIds.has(r.category_id),
      use_count: r.use_count || 1,
    }));
  let list = [];
  try {
    list = (await popular()).map((c) => ({ ...c, favorite: favIds.has(c.id) }));
  } catch (e) {
    log('warn', 'categories', e.message, channelId);
  }
  return { favorites, suggested, trending: list, recent, popular: list };
}

// thumb is the proxied path the client received from this server, so it is stored as is.
function rememberCategory(channelId, id, name, thumb) {
  const safeThumb = typeof thumb === 'string' && thumb.startsWith('/img?u=') ? thumb : null;
  db.prepare(`INSERT INTO recent_categories (channel_id, category_id, name, thumb, use_count, used_at) VALUES (?, ?, ?, ?, 1, ?)
    ON CONFLICT(channel_id, category_id) DO UPDATE SET name = excluded.name, thumb = COALESCE(excluded.thumb, recent_categories.thumb), use_count = recent_categories.use_count + 1, used_at = excluded.used_at`)
    .run(channelId, id, name, safeThumb, Date.now());
}

const STANDARD_KICK_EMOTES = [
  { id: '37226', name: 'KEKW' },
  { id: '37228', name: 'PogU' },
  { id: '37229', name: 'PepeLaugh' },
  { id: '37230', name: 'Sadge' },
  { id: '37231', name: 'LULW' },
  { id: '37232', name: 'catJAM' },
  { id: '37233', name: 'HYPERS' },
  { id: '37234', name: 'FeelsStrongMan' },
  { id: '37235', name: 'PepeHands' },
  { id: '37236', name: 'monkaS' },
  { id: '37239', name: 'EZ' },
  { id: '37240', name: 'Clap' },
  { id: '37242', name: 'modCheck' },
  { id: '37243', name: 'GIGACHAD' },
  { id: '37244', name: 'AYAYA' },
  { id: '37246', name: 'catKISS' },
];

async function channelEmotes(slug) {
  const cleanSlug = String(slug || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  if (!cleanSlug) return STANDARD_KICK_EMOTES.map((e) => ({ ...e, subscriber_only: false, scope: 'global' }));
  try {
    return await cached(`emotes:${cleanSlug}`, 300e3, async () => {
      const collected = [];
      const seen = new Set();
      const pushEmote = (em, scope) => {
        const eid = String(em?.id || '');
        const ename = String(em?.name || '').trim();
        if (!/^\d{1,20}$/.test(eid) || !ename || seen.has(eid)) return;
        seen.add(eid);
        collected.push({
          id: eid,
          name: ename,
          subscriber_only: !!em?.subscribers_only,
          scope,
        });
      };

      // LIVE-VERIFIED 2026-12-11: the api/v2 channels emotes endpoint and
      // api/v1/emotes/global both 404 (even for channels that exist), so the
      // picker used to fall back to the 16 hardcoded emotes only. The page
      // endpoint below answers 200 and returns channel + Global + Emojis
      // sets in one call:
      //   GET https://kick.com/emotes/{slug} ->
      //   [ {slug, emotes: [...]}, {name: 'Global', emotes: [...]},
      //     {name: 'Emojis', emotes: [...]} ]
      // Each emote is {id, channel_id (null for global/emoji),
      // name, subscribers_only}; images are files.kick.com/emotes/<id>/fullsize.
      const res = await fetch(`https://kick.com/emotes/${encodeURIComponent(cleanSlug)}`, {
        signal: AbortSignal.timeout(5000),
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const data = await res.json().catch(() => []);
        const sets = Array.isArray(data) ? data : (Array.isArray(data?.data) ? data.data : []);
        for (const set of sets) {
          if (!Array.isArray(set?.emotes)) continue;
          const scope = set?.name === 'Global' ? 'global'
            : (set?.name === 'Emojis' || set?.id === 'Emoji') ? 'emoji' : 'channel';
          for (const em of set.emotes) pushEmote(em, scope);
        }
      }

      for (const fallback of STANDARD_KICK_EMOTES) {
        if (seen.has(fallback.id)) continue;
        seen.add(fallback.id);
        collected.push({ ...fallback, subscriber_only: false, scope: 'global' });
      }
      return collected.slice(0, 500);
    });
  } catch {
    return STANDARD_KICK_EMOTES.map((e) => ({ ...e, subscriber_only: false, scope: 'global' }));
  }
}

async function imageProxy(req, res) {
  let url;
  try {
    url = new URL(String(req.query.u || ''));
  } catch {
    return res.status(400).end();
  }
  if (url.protocol !== 'https:' || !/(^|\.)kick\.com$/i.test(url.hostname)) return res.status(400).end();

  let img = images.get(url.href);
  if (!img || Date.now() - img.at > 86400e3) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!r.ok) return res.status(502).end();
      img = { type: r.headers.get('content-type') || 'image/webp', buf: Buffer.from(await r.arrayBuffer()), at: Date.now() };
      if (images.size >= 300) images.delete(images.keys().next().value);
      images.set(url.href, img);
    } catch {
      return res.status(502).end();
    }
  }
  res.set('Content-Type', img.type).set('Cache-Control', 'public, max-age=86400').send(img.buf);
}

module.exports = { imageUrl, search, popular, defaults, favoritesOf, toggleFavorite, rememberCategory, channelEmotes, imageProxy };
