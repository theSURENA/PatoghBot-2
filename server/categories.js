const kick = require('./kick');
const db = require('./db');
const { log } = require('./log');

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

async function defaults(channelId) {
  const recent = db.prepare('SELECT category_id, name, thumb FROM recent_categories WHERE channel_id = ? ORDER BY used_at DESC LIMIT 8')
    .all(channelId)
    .map((r) => ({ id: r.category_id, name: r.name, thumbnail: r.thumb, viewers: null }));
  let list = [];
  try {
    list = await popular();
  } catch (e) {
    log('warn', 'categories', e.message, channelId);
  }
  return { recent, popular: list };
}

// thumb is the proxied path the client received from this server, so it is stored as is.
function rememberCategory(channelId, id, name, thumb) {
  const safeThumb = typeof thumb === 'string' && thumb.startsWith('/img?u=') ? thumb : null;
  db.prepare(`INSERT INTO recent_categories (channel_id, category_id, name, thumb, used_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(channel_id, category_id) DO UPDATE SET name = excluded.name, thumb = excluded.thumb, used_at = excluded.used_at`)
    .run(channelId, id, name, safeThumb, Date.now());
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

module.exports = { imageUrl, search, popular, defaults, rememberCategory, imageProxy };
