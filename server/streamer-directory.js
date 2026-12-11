// Persian streamer directory for the admin panel (owner request 2026-12-11):
// who is actually streaming on Kick (language=fa live list) plus the
// twitchfarsi.com directory. Public channel info only, shown ONLY in the
// admin panel, stored in SQLite — never hardcoded in code/fixtures.
//
// Sources (probed from the VM 2026-12-11):
// - Kick: GET https://web.kick.com/api/v1/livestreams?limit=100&
//   sort=viewer_count_desc&language=fa → 200 JSON with channel slug/
//   username/profile_pic, viewer_count, category, title, start_time.
//   (kick.com/api/v1/livestreams 404s; the browse page HTML ignores the
//   languages=fa filter in its server render, so the API route is used.)
// - twitchfarsi.com/streamers → 200 HTML, top cards (rd-ch-card) with
//   profile links; each profile page links the streamer's platforms
//   (kick/twitch/instagram/…). Profiles are fetched once per new entry.
//
// Rate discipline: Kick sync at most every 5 min (DB-backed last-attempt
// check, so process restarts cannot hammer it), twitchfarsi daily or on
// manual admin refresh, single-flight, timeouts, stale-on-error (a failed
// fetch never deletes or un-lives existing rows).
const db = require('./db');
const { log } = require('./log');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const KICK_LIVE_URL = 'https://web.kick.com/api/v1/livestreams?limit=100&sort=viewer_count_desc&language=fa';
const TF_DIRECTORY_URL = 'https://twitchfarsi.com/streamers';
const KICK_MIN_INTERVAL_MS = 5 * 60e3;
const TF_MIN_INTERVAL_MS = 24 * 3600e3;
const FETCH_TIMEOUT_MS = 12e3;
const TF_PROFILE_CAP = 25; // max profile pages fetched per twitchfarsi sync
const SLUG_RE = /^[a-z0-9_-]{2,40}$/;

let fetchImpl = (...args) => fetch(...args);
let profileDelayMs = 300;
const inFlight = { kick: null, twitchfarsi: null };
let timers = [];

function cleanSlug(v) {
  const s = String(v || '').trim().toLowerCase();
  return SLUG_RE.test(s) ? s : '';
}

function parseJson(text, fallback) {
  try { return JSON.parse(text); } catch { return fallback; }
}

async function fetchText(url, { json = false } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, {
      headers: { 'User-Agent': UA, Accept: json ? 'application/json' : 'text/html,application/xhtml+xml' },
      signal: ctrl.signal,
      redirect: 'follow',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

// ---------- parsers (pure, unit-tested with fictional fixtures) ----------

function parseKickLivestreams(payload) {
  const list = payload?.data?.livestreams;
  if (!Array.isArray(list)) throw new Error('kick livestreams: unexpected shape');
  const items = [];
  for (const s of list) {
    const slug = cleanSlug(s?.channel?.slug);
    if (!slug) continue;
    if (s.language && s.language !== 'fa') continue;
    const started = s.start_time ? Date.parse(s.start_time) : NaN;
    items.push({
      slug,
      display_name: String(s.channel.username || slug).slice(0, 80),
      avatar_url: /^https:\/\//.test(String(s.channel.profile_pic || '')) ? String(s.channel.profile_pic).slice(0, 500) : null,
      viewers: Math.max(0, Number(s.viewer_count) || 0),
      category: s.category?.name ? String(s.category.name).slice(0, 100) : null,
      title: s.title ? String(s.title).slice(0, 300) : null,
      started_at: Number.isFinite(started) ? started : null,
    });
  }
  return items;
}

function decodeEntities(text) {
  return String(text || '')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');
}

function stripTags(html) {
  return decodeEntities(String(html || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

// twitchfarsi directory cards: <a class="rd-ch-card" href=".../<slug>">
//   <img class="av" src="..."><div class="nm">Name</div>…</a>
function parseTwitchFarsiDirectory(html) {
  const entries = [];
  const seen = new Set();
  const cardRe = /<a[^>]+class="[^"]*rd-ch-card[^"]*"[^>]*href="https:\/\/twitchfarsi\.com\/([A-Za-z0-9_-]+)"[^>]*>([\s\S]*?)<\/a>|<a[^>]+href="https:\/\/twitchfarsi\.com\/([A-Za-z0-9_-]+)"[^>]*class="[^"]*rd-ch-card[^"]*"[^>]*>([\s\S]*?)<\/a>/g;
  let m;
  while ((m = cardRe.exec(String(html || ''))) !== null) {
    const tfSlug = cleanSlug(m[1] || m[3]);
    const inner = m[2] || m[4] || '';
    if (!tfSlug || seen.has(tfSlug)) continue;
    seen.add(tfSlug);
    const nameM = /class="nm"[^>]*>([\s\S]*?)<\/div>/.exec(inner);
    const imgM = /<img[^>]+class="av"[^>]+src="([^"]+)"/.exec(inner) || /<img[^>]+src="([^"]+)"/.exec(inner);
    entries.push({
      tf_slug: tfSlug,
      display_name: (nameM ? stripTags(nameM[1]) : tfSlug).slice(0, 80) || tfSlug,
      avatar_url: imgM && /^https:\/\//.test(imgM[1]) ? decodeEntities(imgM[1]).slice(0, 500) : null,
      profile_url: `https://twitchfarsi.com/${tfSlug}`,
    });
  }
  return entries;
}

const PLATFORM_HOSTS = {
  'kick.com': 'kick',
  'twitch.tv': 'twitch',
  'instagram.com': 'instagram',
  'youtube.com': 'youtube',
  'aparat.com': 'aparat',
};
const PLATFORM_RESERVED = new Set(['browse', 'categories', 'category', 'following', 'settings', 'login', 'signup', 'search', 'videos', 'video', 'channel', 'c', 'user', 'users', 'about', 'privacy', 'terms', 'images', 'assets', 'static', 'embed', 'live', 'watch', 'results', 'feed', 'explore', 'reels', 'p', 'tv', 'accounts', 'direct']);

// Platform links from a twitchfarsi profile page. First plausible profile
// link per platform wins; reserved paths are skipped.
function parseProfileLinks(html) {
  const links = {};
  const hrefRe = /href="(https:\/\/(?:www\.)?(kick\.com|twitch\.tv|instagram\.com|youtube\.com|aparat\.com)\/(@?[A-Za-z0-9_.-]+)[^"]*)"/g;
  let m;
  while ((m = hrefRe.exec(String(html || ''))) !== null) {
    const platform = PLATFORM_HOSTS[m[2]];
    const handle = m[3].replace(/^@/, '').toLowerCase();
    if (!platform || links[platform] || PLATFORM_RESERVED.has(handle) || !SLUG_RE.test(handle)) continue;
    links[platform] = `https://${m[2]}/${handle}`;
  }
  return { links, kick_slug: links.kick ? cleanSlug(links.kick.split('/').pop()) : '' };
}

// ---------- storage ----------

function syncState(source) {
  return db.prepare('SELECT * FROM directory_sync_state WHERE source = ?').get(source)
    || { source, last_attempt_at: null, last_success_at: null, last_error: null, item_count: 0 };
}

function recordSync(source, { ok, error = null, itemCount = null, now = Date.now() }) {
  const prev = syncState(source);
  db.prepare(`INSERT INTO directory_sync_state (source, last_attempt_at, last_success_at, last_error, item_count)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(source) DO UPDATE SET last_attempt_at = excluded.last_attempt_at,
      last_success_at = excluded.last_success_at, last_error = excluded.last_error,
      item_count = excluded.item_count`)
    .run(source, now, ok ? now : prev.last_success_at, ok ? null : String(error || 'خطای نامشخص').slice(0, 300),
      itemCount === null ? prev.item_count : itemCount);
}

function getRow(slug) {
  return db.prepare('SELECT * FROM directory_streamers WHERE slug = ?').get(slug) || null;
}

function mergeSources(row, add) {
  const set = new Set(row ? parseJson(row.sources, []) : []);
  for (const s of add) set.add(s);
  return JSON.stringify([...set]);
}

// A successful Kick live fetch is authoritative for who is live NOW:
// everyone not in the list goes offline (rows are kept, never deleted).
function upsertKickLive(items, now = Date.now()) {
  const tx = db.transaction(() => {
    db.prepare('UPDATE directory_streamers SET is_live = 0, live_checked_at = ? WHERE kick_url IS NOT NULL').run(now);
    const upsert = db.prepare(`INSERT INTO directory_streamers
      (slug, display_name, avatar_url, sources, kick_url, platform_links, first_seen,
       last_seen_live, last_viewers, last_category, last_title, is_live, live_checked_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
      ON CONFLICT(slug) DO UPDATE SET
        display_name = excluded.display_name,
        avatar_url = COALESCE(excluded.avatar_url, directory_streamers.avatar_url),
        sources = excluded.sources,
        kick_url = excluded.kick_url,
        last_seen_live = excluded.last_seen_live,
        last_viewers = excluded.last_viewers,
        last_category = excluded.last_category,
        last_title = excluded.last_title,
        is_live = 1,
        live_checked_at = excluded.live_checked_at,
        updated_at = excluded.updated_at`);
    for (const it of items) {
      const row = getRow(it.slug);
      const links = row ? parseJson(row.platform_links, {}) : {};
      if (!links.kick) links.kick = `https://kick.com/${it.slug}`;
      upsert.run(
        it.slug, it.display_name, it.avatar_url, mergeSources(row, ['kick']),
        `https://kick.com/${it.slug}`, JSON.stringify(links),
        row ? row.first_seen : now, now, it.viewers, it.category, it.title, now, now,
      );
      // platform_links only set on insert above; refresh merged links too.
      db.prepare('UPDATE directory_streamers SET platform_links = ? WHERE slug = ?')
        .run(JSON.stringify(links), it.slug);
    }
  });
  tx();
  refreshGuestIndex();
  return items.length;
}

// One twitchfarsi directory entry (+ optional profile links). Keyed by the
// Kick slug when known; a row first stored under its twitchfarsi slug is
// renamed/merged once the Kick slug is learned.
function upsertTwitchFarsiEntry(entry, profileLinks = {}, now = Date.now()) {
  const kickSlug = cleanSlug(profileLinks.kick ? String(profileLinks.kick).split('/').pop() : '');
  const links = { twitchfarsi: entry.profile_url, ...profileLinks };
  const tx = db.transaction(() => {
    let row = kickSlug ? getRow(kickSlug) : null;
    const tfRow = getRow(entry.tf_slug);
    if (!row && tfRow && kickSlug && kickSlug !== entry.tf_slug) {
      // Rename the twitchfarsi-keyed row to its Kick slug, keeping history.
      db.prepare('UPDATE directory_streamers SET slug = ? WHERE slug = ?').run(kickSlug, entry.tf_slug);
      row = getRow(kickSlug);
    } else if (row && tfRow && kickSlug !== entry.tf_slug) {
      // Both exist: merge sources/links into the Kick row, drop the dup.
      const mergedLinks = { ...parseJson(tfRow.platform_links, {}), ...parseJson(row.platform_links, {}), ...links };
      db.prepare('UPDATE directory_streamers SET sources = ?, platform_links = ?, first_seen = MIN(first_seen, ?) WHERE slug = ?')
        .run(mergeSources({ sources: JSON.stringify([...parseJson(row.sources, []), ...parseJson(tfRow.sources, [])]) }, ['twitchfarsi']),
          JSON.stringify(mergedLinks), tfRow.first_seen, kickSlug);
      db.prepare('DELETE FROM directory_streamers WHERE slug = ?').run(entry.tf_slug);
      return kickSlug;
    } else if (!row) {
      row = tfRow;
    }
    const slug = kickSlug || entry.tf_slug;
    const mergedLinks = { ...(row ? parseJson(row.platform_links, {}) : {}), ...links };
    if (row) {
      db.prepare(`UPDATE directory_streamers SET
          display_name = CASE WHEN display_name = '' OR display_name = slug THEN ? ELSE display_name END,
          avatar_url = COALESCE(avatar_url, ?), sources = ?, kick_url = COALESCE(?, kick_url),
          platform_links = ?, updated_at = ? WHERE slug = ?`)
        .run(entry.display_name, entry.avatar_url, mergeSources(row, ['twitchfarsi']),
          kickSlug ? `https://kick.com/${kickSlug}` : null, JSON.stringify(mergedLinks), now, slug);
    } else {
      db.prepare(`INSERT INTO directory_streamers
        (slug, display_name, avatar_url, sources, kick_url, platform_links, first_seen, is_live, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`)
        .run(slug, entry.display_name, entry.avatar_url, JSON.stringify(['twitchfarsi']),
          kickSlug ? `https://kick.com/${kickSlug}` : null, JSON.stringify(mergedLinks), now, now);
    }
    return slug;
  });
  const slug = tx();
  refreshGuestIndex();
  return slug;
}

// ---------- guest-streamer badge index («استریمر مهمان») ----------
// Cockpit + dock chat mark senders who are themselves Persian Kick
// streamers (directory rows with a known Kick slug) with a guest badge.
// Lookup must be free per chat message, so the directory is mirrored in
// memory: slug -> { live, viewers }. Refreshed at startup and after every
// sync/upsert; a failed refresh keeps the previous index.
let guestIndex = new Map();

function refreshGuestIndex() {
  try {
    const rows = db.prepare(
      'SELECT slug, is_live, last_viewers FROM directory_streamers WHERE kick_url IS NOT NULL',
    ).all();
    const next = new Map();
    for (const r of rows) {
      const slug = cleanSlug(r.slug);
      if (slug) next.set(slug, { live: Boolean(r.is_live), viewers: Number(r.last_viewers) || 0 });
    }
    guestIndex = next;
  } catch (e) {
    log('warn', 'directory', `guest badge index refresh failed (keeping previous): ${e.message}`);
  }
  return guestIndex.size;
}

function guestInfo(username) {
  const slug = cleanSlug(String(username || '').replace(/^@/, ''));
  if (!slug) return null;
  const hit = guestIndex.get(slug);
  return hit ? { slug, live: hit.live, viewers: hit.viewers } : null;
}

// Chat-payload fields for one sender. The channel owner is never a guest
// in their own chat (matched by Kick user id and by slug); moderators who
// stream elsewhere still get the badge.
function guestFields(username, { senderId = null, ownerId = null, ownerSlug = '' } = {}) {
  const off = { guest_streamer: false, guest_live: false, guest_viewers: null, guest_slug: null };
  if (senderId !== null && ownerId !== null && Number(senderId) > 0 && Number(senderId) === Number(ownerId)) return off;
  const info = guestInfo(username);
  if (!info) return off;
  if (ownerSlug && info.slug === cleanSlug(ownerSlug)) return off;
  return {
    guest_streamer: true,
    guest_live: info.live,
    guest_viewers: info.live ? info.viewers : null,
    guest_slug: info.slug,
  };
}

// ---------- sync ----------

async function syncKick({ force = false } = {}) {
  if (inFlight.kick) return inFlight.kick;
  const run = (async () => {
    const now = Date.now();
    const state = syncState('kick');
    if (!force && state.last_attempt_at && now - state.last_attempt_at < KICK_MIN_INTERVAL_MS) {
      return { ok: true, skipped: true, source: 'kick' };
    }
    try {
      const text = await fetchText(KICK_LIVE_URL, { json: true });
      const items = parseKickLivestreams(JSON.parse(text));
      upsertKickLive(items, Date.now());
      recordSync('kick', { ok: true, itemCount: items.length });
      log('info', 'directory', `kick live sync ok: ${items.length} fa streams live`);
      return { ok: true, source: 'kick', count: items.length };
    } catch (e) {
      recordSync('kick', { ok: false, error: e.message });
      log('warn', 'directory', `kick live sync failed (keeping last-good data): ${e.message}`);
      return { ok: false, source: 'kick', error: e.message };
    }
  })();
  inFlight.kick = run;
  try { return await run; } finally { inFlight.kick = null; }
}

function findByProfileUrl(profileUrl) {
  const rows = db.prepare('SELECT * FROM directory_streamers WHERE instr(platform_links, ?) > 0').all(profileUrl);
  return rows.find((r) => parseJson(r.platform_links, {}).twitchfarsi === profileUrl) || null;
}

async function syncTwitchFarsi({ force = false } = {}) {
  if (inFlight.twitchfarsi) return inFlight.twitchfarsi;
  const run = (async () => {
    const now = Date.now();
    const state = syncState('twitchfarsi');
    if (!force && state.last_success_at && now - state.last_success_at < TF_MIN_INTERVAL_MS) {
      return { ok: true, skipped: true, source: 'twitchfarsi' };
    }
    try {
      const html = await fetchText(TF_DIRECTORY_URL);
      const entries = parseTwitchFarsiDirectory(html);
      if (!entries.length) throw new Error('twitchfarsi directory: no cards parsed');
      let profiles = 0;
      for (const entry of entries) {
        let links = {};
        const known = findByProfileUrl(entry.profile_url) || getRow(entry.tf_slug);
        const knownLinks = known ? parseJson(known.platform_links, {}) : {};
        const enriched = known && knownLinks.twitchfarsi === entry.profile_url && Object.keys(knownLinks).length > 1;
        if (!enriched && profiles < TF_PROFILE_CAP) {
          profiles += 1;
          try {
            const profileHtml = await fetchText(entry.profile_url);
            links = parseProfileLinks(profileHtml).links;
          } catch (e) {
            log('warn', 'directory', `twitchfarsi profile fetch failed (entry kept): ${e.message}`);
          }
          if (profileDelayMs > 0) await new Promise((r) => setTimeout(r, profileDelayMs));
        }
        upsertTwitchFarsiEntry(entry, links, Date.now());
      }
      recordSync('twitchfarsi', { ok: true, itemCount: entries.length });
      log('info', 'directory', `twitchfarsi sync ok: ${entries.length} directory entries (${profiles} profiles fetched)`);
      return { ok: true, source: 'twitchfarsi', count: entries.length, profiles_fetched: profiles };
    } catch (e) {
      recordSync('twitchfarsi', { ok: false, error: e.message });
      log('warn', 'directory', `twitchfarsi sync failed (keeping last-good data): ${e.message}`);
      return { ok: false, source: 'twitchfarsi', error: e.message };
    }
  })();
  inFlight.twitchfarsi = run;
  try { return await run; } finally { inFlight.twitchfarsi = null; }
}

async function syncAll({ force = false, source = 'all' } = {}) {
  const results = [];
  if (source === 'all' || source === 'kick') results.push(await syncKick({ force }));
  if (source === 'all' || source === 'twitchfarsi') results.push(await syncTwitchFarsi({ force }));
  return results;
}

function start() {
  refreshGuestIndex();
  if (String(process.env.PATOGH_DIRECTORY_SYNC || '').toLowerCase() === 'off') return;
  const kickLoop = () => {
    syncKick().catch(() => {});
    const jitter = Math.floor(Math.random() * 60e3);
    const t = setTimeout(kickLoop, KICK_MIN_INTERVAL_MS + jitter);
    t.unref();
    timers.push(t);
  };
  const tfLoop = () => {
    syncTwitchFarsi().catch(() => {});
    const t = setTimeout(tfLoop, 3600e3);
    t.unref();
    timers.push(t);
  };
  // First checks shortly after boot; the DB last-attempt guards inside the
  // sync functions keep restarts from hammering either source.
  const t1 = setTimeout(kickLoop, 15e3); t1.unref();
  const t2 = setTimeout(tfLoop, 45e3); t2.unref();
  timers.push(t1, t2);
}

function stop() {
  for (const t of timers) clearTimeout(t);
  timers = [];
}

// ---------- read side (admin panel) ----------

function formatRow(r) {
  return {
    slug: r.slug,
    display_name: r.display_name || r.slug,
    avatar_url: r.avatar_url || null,
    sources: parseJson(r.sources, []),
    kick_url: r.kick_url || null,
    platform_links: parseJson(r.platform_links, {}),
    is_live: Boolean(r.is_live),
    viewers: r.is_live ? (Number(r.last_viewers) || 0) : null,
    category: r.last_category || null,
    title: r.last_title || null,
    first_seen: r.first_seen,
    last_seen_live: r.last_seen_live || null,
    live_checked_at: r.live_checked_at || null,
    registered_channel_id: r.registered_channel_id || null,
    registered_plan: r.registered_plan || null,
  };
}

function listDirectory({ q = '', limit = 300 } = {}) {
  const n = Math.max(1, Math.min(500, Number(limit) || 300));
  const rows = db.prepare(`
    SELECT d.*, c.id AS registered_channel_id, c.plan AS registered_plan
    FROM directory_streamers d
    LEFT JOIN channels c ON lower(c.slug) = d.slug
    ORDER BY d.is_live DESC, COALESCE(d.last_viewers, 0) DESC, d.display_name ASC
  `).all();
  const needle = String(q || '').trim().toLowerCase();
  const filtered = needle
    ? rows.filter((r) => `${r.slug} ${r.display_name}`.toLowerCase().includes(needle))
    : rows;
  const counts = {
    live_now: rows.filter((r) => r.is_live).length,
    total: rows.length,
    registered: rows.filter((r) => r.registered_channel_id).length,
  };
  return {
    items: filtered.slice(0, n).map(formatRow),
    total: filtered.length,
    counts,
    sync: { kick: syncState('kick'), twitchfarsi: syncState('twitchfarsi') },
  };
}

// «Streamer» = evidence of actually streaming: a recorded stream session,
// a live/started live_state, or presence in the public directory. A bare
// login (registered channel, never streamed) does NOT count.
const EVER_STREAMED_SQL = `(
  EXISTS (SELECT 1 FROM stream_sessions ss WHERE ss.channel_id = c.id)
  OR EXISTS (SELECT 1 FROM live_state ls WHERE ls.channel_id = c.id AND (ls.is_live = 1 OR ls.started_at IS NOT NULL))
  OR EXISTS (SELECT 1 FROM directory_streamers d WHERE d.slug = lower(c.slug))
)`;

function registeredStats() {
  const row = db.prepare(`
    SELECT COUNT(*) AS registered,
      COALESCE(SUM(CASE WHEN ${EVER_STREAMED_SQL} THEN 1 ELSE 0 END), 0) AS streamers
    FROM channels c
  `).get();
  const registered = Number(row.registered) || 0;
  const streamers = Number(row.streamers) || 0;
  return { registered, streamers, never_streamed: registered - streamers };
}

// Warm the guest index at load so chat badges work before the first sync.
refreshGuestIndex();

module.exports = {
  start,
  stop,
  syncKick,
  syncTwitchFarsi,
  syncAll,
  listDirectory,
  registeredStats,
  guestInfo,
  guestFields,
  refreshGuestIndex,
  EVER_STREAMED_SQL,
  parseKickLivestreams,
  parseTwitchFarsiDirectory,
  parseProfileLinks,
  upsertKickLive,
  upsertTwitchFarsiEntry,
  syncState,
  KICK_MIN_INTERVAL_MS,
  TF_MIN_INTERVAL_MS,
  // Test hooks (fictional fixtures only).
  _setFetchForTest(fn) { fetchImpl = fn || ((...args) => fetch(...args)); },
  _setProfileDelayForTest(ms) { profileDelayMs = Number(ms) || 0; },
};
