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
// - twitchfarsi.com/streamers → Livewire component (channels-component,
//   data.amount cards). POST /livewire/update with updates {amount: N}
//   returns ALL cards in one response (probed 2026-12-11: amount=8000 →
//   4,529 unique cards = the whole directory; cards carry follower
//   counts). Each profile page links the streamer's platforms
//   (kick/twitch/instagram/…); profiles are enriched in polite background
//   chunks, prioritised by follower count, re-verified weekly.
// - twitchfarsi.com/online-streamers («استریم‌های فارسی در حال پخش»,
//   probed 2026-12-11): the Persian live list across platforms. Each
//   rd-card links BOTH the twitchfarsi profile and the platform channel
//   (kick.com/<slug> for most cards), so one polite fetch verifies the
//   Kick slug of every currently-live Persian streamer directly — no
//   per-profile fetch. There is NO /kick, /fa or /persian section (all
//   302 to home) and /streamers has no platform filter (component data:
//   amount/search/sorting only); /online-streamers is the Persian live
//   section. Twitch follower counts are kept only as an internal
//   enrichment-ordering signal and are never shown in the admin UI.
// - Kick completeness: pagination.next_cursor + &after=<cursor> walks
//   past the top-100 (probed: 108 fa live total). Rows accumulate
//   forever; absent-from-live only flips is_live off, never deletes.
//
// Rate discipline: Kick sync at most every 5 min (DB-backed last-attempt
// check, so process restarts cannot hammer it), twitchfarsi daily or on
// manual admin refresh, single-flight, timeouts, stale-on-error (a failed
// fetch never deletes or un-lives existing rows).
const db = require('./db');
const knownBots = require('./known-bots');
const { log } = require('./log');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const KICK_LIVE_URL = 'https://web.kick.com/api/v1/livestreams?limit=100&sort=viewer_count_desc&language=fa';
const TF_DIRECTORY_URL = 'https://twitchfarsi.com/streamers';
const TF_LIVE_URL = 'https://twitchfarsi.com/online-streamers';
const TF_LIVE_MIN_INTERVAL_MS = 15 * 60e3;
const KICK_MIN_INTERVAL_MS = 5 * 60e3;
const WEEK_MS = 7 * 24 * 3600e3;
const TF_MIN_INTERVAL_MS = WEEK_MS; // full-directory cycle is weekly
const FULL_MIN_INTERVAL_MS = WEEK_MS;
const FETCH_TIMEOUT_MS = 30e3; // full twitchfarsi payload is several MB
const TF_FULL_AMOUNT = 10000; // > whole directory; raised if cap is hit
const TF_MAX_AMOUNT = 40000;
const RAID_REFRESH_MS = 30000;
const ENRICH_CHUNK = 300; // profile pages per background chunk
const ENRICH_INTERVAL_MS = 5 * 60e3;
const ENRICH_CONCURRENCY = 3; // parallel profile fetches, starts staggered
const ENRICH_MIN_GAP_MS = 4 * 60e3; // DB-backed: restarts cannot re-burst
const CROSS_MATCH_RECENT_MS = 90 * 24 * 3600e3; // kick slug seen live recently
const PROFILE_STALE_MS = WEEK_MS;
const SLUG_RE = /^[a-z0-9_-]{2,40}$/;
// Owner orders 2026-12-13/14: the site owner's own channel and his
// Khamseh bot account (aghayekhamseh) never appear in the streamer
// directory. Excluded at parse, upsert, list and guest index; existing
// rows are deleted at startup (below).
const EXCLUDED_SLUGS = new Set(['thesurena', 'aghayekhamseh']);
const isExcluded = (slug) => EXCLUDED_SLUGS.has(cleanSlug(slug));

let fetchImpl = (...args) => fetch(...args);
let profileDelayMs = 200; // min gap between profile-fetch starts
const inFlight = { kick: null, twitchfarsi: null, tfLive: null, full: null, enrich: null };
let timers = [];

function cleanSlug(v) {
  const s = String(v || '').trim().toLowerCase();
  return SLUG_RE.test(s) ? s : '';
}

function parseJson(text, fallback) {
  try { return JSON.parse(text); } catch { return fallback; }
}

async function fetchRaw(url, { json = false, method = 'GET', body = null, cookie = '', referer = '' } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const headers = { 'User-Agent': UA, Accept: json ? 'application/json' : 'text/html,application/xhtml+xml' };
    if (body !== null) headers['Content-Type'] = 'application/json';
    if (cookie) headers.Cookie = cookie;
    if (referer) headers.Referer = referer;
    if (method === 'POST') headers['X-Livewire'] = 'true';
    const res = await fetchImpl(url, { method, headers, body, signal: ctrl.signal, redirect: 'follow' });
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    const text = await res.text();
    let setCookie = [];
    try { setCookie = res.headers?.getSetCookie ? res.headers.getSetCookie() : []; } catch { setCookie = []; }
    return { text, setCookie };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchText(url, opts = {}) {
  return (await fetchRaw(url, opts)).text;
}

function cookieHeader(setCookie) {
  return (setCookie || []).map((c) => String(c).split(';')[0]).filter(Boolean).join('; ');
}

// ---------- parsers (pure, unit-tested with fictional fixtures) ----------

function parseKickLivestreams(payload) {
  const list = Array.isArray(payload?.data) ? payload.data : payload?.data?.livestreams;
  if (!Array.isArray(list)) throw new Error('kick livestreams: unexpected shape');
  const items = [];
  for (const s of list) {
    const slug = cleanSlug(s?.channel?.slug);
    if (!slug || isExcluded(slug)) continue;
    const lang = s.language_code || s.language;
    if (lang && !/^fa(?:-|$)/i.test(lang)) continue;
    const preview = s.thumbnail?.src || s.thumbnail?.url || s.thumbnail;
    const avatar = s.broadcaster_user?.profile_picture || s.channel.profile_pic;
    const started = Date.parse(s.started_at || s.start_time);
    items.push({
      slug,
      display_name: String(s.broadcaster_user?.username || s.channel.username || slug).slice(0, 80),
      avatar_url: /^https:\/\//.test(String(avatar || '')) ? String(avatar).slice(0, 500) : null,
      thumbnail: typeof preview==='string' && /^https:\/\//i.test(preview) && preview.length<=2048 ? preview : null,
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
    if (!tfSlug || seen.has(tfSlug) || isExcluded(tfSlug)) continue;
    seen.add(tfSlug);
    const nameM = /class="nm"[^>]*>([\s\S]*?)<\/div>/.exec(inner);
    const flM = /class="fl"[^>]*>([\s\S]*?)<\/div>/.exec(inner);
    const flDigits = flM ? stripTags(flM[1]).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[^0-9]/g, '') : '';
    const imgM = /<img[^>]+class="av"[^>]+src="([^"]+)"/.exec(inner) || /<img[^>]+src="([^"]+)"/.exec(inner);
    entries.push({
      tf_slug: tfSlug,
      display_name: (nameM ? stripTags(nameM[1]) : tfSlug).slice(0, 80) || tfSlug,
      avatar_url: imgM && /^https:\/\//.test(imgM[1]) ? decodeEntities(imgM[1]).slice(0, 500) : null,
      profile_url: `https://twitchfarsi.com/${tfSlug}`,
      followers: flDigits ? Number(flDigits) : null,
    });
  }
  return entries;
}

// Livewire v3 bootstrap data from the /streamers page: CSRF token + the
// channels-component snapshot. Setting data.amount via an update returns
// that many cards at once — the whole directory in one response.
function extractLivewire(html) {
  const text = String(html || '');
  const csrfM = /<meta name="csrf-token" content="([^"]+)"/.exec(text);
  let snapshot = '';
  const snapRe = /wire:snapshot="([^"]+)"/g;
  let m;
  while ((m = snapRe.exec(text)) !== null) {
    const decoded = decodeEntities(m[1]);
    if (decoded.includes('channels-component')) { snapshot = decoded; break; }
  }
  return { csrf: csrfM ? csrfM[1] : '', snapshot };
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


// twitchfarsi /online-streamers live cards: <article class="rd-card"> with
// a twitchfarsi profile link, platform links (kick/twitch/youtube), a
// viewer count («N بیننده») and the channel name/category. This is the
// direct tf-profile -> Kick-slug mapping for everyone live right now.
function faDigitsToNumber(text) {
  const digits = String(text || '')
    .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/[^0-9]/g, '');
  return digits ? Number(digits) : null;
}

function parseTfLiveCards(html) {
  const cards = [];
  const seen = new Set();
  const cardRe = /<article[^>]+class="[^"]*\brd-card\b[^"]*"[^>]*>([\s\S]*?)<\/article>/g;
  let m;
  while ((m = cardRe.exec(String(html || ''))) !== null) {
    const inner = m[1];
    // Profile link is twitchfarsi.com/<slug> with no further path segment
    // (category links are /<slug>/<category> and must not win).
    const tfM = /href="https:\/\/twitchfarsi\.com\/([A-Za-z0-9_-]+)"/.exec(inner);
    const tfSlug = tfM ? cleanSlug(tfM[1]) : '';
    if (!tfSlug || seen.has(tfSlug)) continue;
    seen.add(tfSlug);
    const { links, kick_slug: kickSlug } = parseProfileLinks(inner);
    if (isExcluded(tfSlug) || isExcluded(kickSlug)) continue;
    const watchM = /class="rd-watching"[^>]*>([\s\S]*?)<\/span>/.exec(inner);
    const nameM = /class="ch"[^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/.exec(inner);
    const catM = /class="sub"[^>]*>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/.exec(inner);
    const avM = /<a[^>]+class="av"[^>]*>\s*<img[^>]+src="([^"]+)"/.exec(inner);
    cards.push({
      tf_slug: tfSlug,
      display_name: (nameM ? stripTags(nameM[1]) : tfSlug).slice(0, 80) || tfSlug,
      avatar_url: avM && /^https:\/\//.test(avM[1]) ? decodeEntities(avM[1]).slice(0, 500) : null,
      profile_url: `https://twitchfarsi.com/${tfSlug}`,
      kick_slug: kickSlug || '',
      links,
      viewers: watchM ? faDigitsToNumber(stripTags(watchM[1])) : null,
      category: catM ? stripTags(catM[1]).slice(0, 100) || null : null,
    });
  }
  return cards;
}

// ---------- storage ----------

function syncState(source) {
  return db.prepare('SELECT * FROM directory_sync_state WHERE source = ?').get(source)
    || { source, last_attempt_at: null, last_success_at: null, last_error: null, item_count: 0 };
}

function recordSync(source, { ok, error = null, itemCount = null, now = Date.now(), backoffUntil = undefined }) {
  const prev = syncState(source);
  db.prepare(`INSERT INTO directory_sync_state (source, last_attempt_at, last_success_at, last_error, item_count, backoff_until)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(source) DO UPDATE SET last_attempt_at = excluded.last_attempt_at,
      last_success_at = excluded.last_success_at, last_error = excluded.last_error,
      item_count = excluded.item_count, backoff_until = excluded.backoff_until`)
    .run(source, now, ok ? now : prev.last_success_at, ok ? null : String(error || 'خطای نامشخص').slice(0, 300),
      itemCount === null ? prev.item_count : itemCount,
      backoffUntil === undefined ? (prev.backoff_until ?? null) : backoffUntil);
}

// Stamp last_attempt_at without touching success/error — the DB-backed
// guard that stops process restarts (Fly trial cycles) from re-bursting
// a polite background queue.
function touchSyncAttempt(source, now = Date.now()) {
  db.prepare(`INSERT INTO directory_sync_state (source, last_attempt_at) VALUES (?, ?)
    ON CONFLICT(source) DO UPDATE SET last_attempt_at = excluded.last_attempt_at`).run(source, now);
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
  items = items.filter((it) => !isExcluded(it.slug));
  const tx = db.transaction(() => {
    db.prepare('UPDATE directory_streamers SET is_live = 0, live_checked_at = ? WHERE is_live = 1 AND kick_url IS NOT NULL').run(now);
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
      db.prepare('UPDATE directory_streamers SET platform_links = ?, last_thumbnail = ? WHERE slug = ?')
        .run(JSON.stringify(links), it.thumbnail || null, it.slug);
    }
  });
  tx();
  refreshGuestIndex();
  return items.length;
}

// One twitchfarsi directory entry (+ optional profile links). Keyed by the
// Kick slug when known; a row first stored under its twitchfarsi slug is
// renamed/merged once the Kick slug is learned.
function upsertTwitchFarsiEntry(entry, profileLinks = {}, now = Date.now(), { profileCheckedAt = null } = {}) {
  const kickSlug = cleanSlug(profileLinks.kick ? String(profileLinks.kick).split('/').pop() : '');
  if (isExcluded(entry.tf_slug) || isExcluded(kickSlug)) return null;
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
      db.prepare(`UPDATE directory_streamers SET sources = ?, platform_links = ?, first_seen = MIN(first_seen, ?),
          tf_followers = COALESCE(?, tf_followers, ?), profile_checked_at = COALESCE(?, profile_checked_at, ?)
          WHERE slug = ?`)
        .run(mergeSources({ sources: JSON.stringify([...parseJson(row.sources, []), ...parseJson(tfRow.sources, [])]) }, ['twitchfarsi']),
          JSON.stringify(mergedLinks), tfRow.first_seen, entry.followers ?? null, tfRow.tf_followers,
          profileCheckedAt, tfRow.profile_checked_at, kickSlug);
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
          platform_links = ?, tf_followers = COALESCE(?, tf_followers),
          profile_checked_at = COALESCE(?, profile_checked_at), updated_at = ? WHERE slug = ?`)
        .run(entry.display_name, entry.avatar_url, mergeSources(row, ['twitchfarsi']),
          kickSlug ? `https://kick.com/${kickSlug}` : null, JSON.stringify(mergedLinks),
          entry.followers ?? null, profileCheckedAt, now, slug);
    } else {
      db.prepare(`INSERT INTO directory_streamers
        (slug, display_name, avatar_url, sources, kick_url, platform_links, first_seen, is_live, tf_followers, profile_checked_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`)
        .run(slug, entry.display_name, entry.avatar_url, JSON.stringify(['twitchfarsi']),
          kickSlug ? `https://kick.com/${kickSlug}` : null, JSON.stringify(mergedLinks), now,
          entry.followers ?? null, profileCheckedAt, now);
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
      'SELECT slug, is_live, last_viewers, manual_badge FROM directory_streamers WHERE kick_url IS NOT NULL',
    ).all();
    const next = new Map();
    for (const r of rows) {
      const slug = cleanSlug(r.slug);
      if (slug && !isExcluded(slug) && !knownBots.isKnownBotUsername(slug)) {
        next.set(slug, { manual: Boolean(r.manual_badge), live: Boolean(r.is_live), viewers: Number(r.last_viewers) || 0 });
      }
    }
    guestIndex = next;
  } catch (e) {
    log('warn', 'directory', `guest badge index refresh failed (keeping previous): ${e.message}`);
  }
  return guestIndex.size;
}

function guestInfo(username) {
  const slug = cleanSlug(String(username || '').replace(/^@/, ''));
  // Excluded accounts and known bots never get the guest-streamer badge.
  if (!slug || isExcluded(slug) || knownBots.isKnownBotUsername(slug)) return null;
  const hit = guestIndex.get(slug);
  return hit ? { slug, live: hit.live, viewers: hit.viewers } : null;
}

// Chat-payload fields for one sender. The channel owner is never a guest
// in their own chat (matched by Kick user id and by slug); moderators who
// stream elsewhere still get the badge.
function guestFields(username, { senderId = null, ownerId = null, ownerSlug = '', knownStreamer = false } = {}) {
  const off = { guest_streamer: false, guest_live: false, guest_viewers: null, guest_slug: null };
  if (senderId !== null && ownerId !== null && Number(senderId) > 0 && Number(senderId) === Number(ownerId)) return off;
  const info = guestInfo(username);
  if (!info) {
    // A verified known streamer (live evidence) visiting another channel
    // also carries «استریمر مهمان», even if not in the directory yet.
    const slug = cleanSlug(String(username || '').replace(/^@/, ''));
    if (knownStreamer && slug && !isExcluded(slug) && !knownBots.isKnownBotUsername(slug)
      && !(ownerSlug && slug === cleanSlug(ownerSlug))) {
      return { guest_streamer: true, guest_live: false, guest_viewers: null, guest_slug: slug };
    }
    return off;
  }
  if (ownerSlug && info.slug === cleanSlug(ownerSlug)) return off;
  return {
    guest_streamer: true,
    guest_live: info.live,
    ...(guestIndex.get(info.slug)?.manual ? { guest_endorsed: true } : {}),
    guest_viewers: info.live ? info.viewers : null,
    guest_slug: info.slug,
  };
}

// ---------- sync ----------

async function fetchLiveList(cursor) {
  const url = KICK_LIVE_URL + (cursor ? '&after='+encodeURIComponent(cursor) : '');
  const response = await fetchImpl(url, {signal:AbortSignal.timeout(10000)});
  if (!response.ok) throw Error('HTTP '+response.status);
  return JSON.parse(await response.text());
}

// Finish the entire cursor chain before publishing. A broken page cannot
// turn the remaining channels offline, even when a provider repeats a cursor.
async function readLivePages(official) {
  const bySlug = new Map(), cursors = new Set();
  let cursor;
  do {
    const payload = official
      ? await require('./kick').publicApi('/public/v2/livestreams', {
          language_code:'fa', limit:1000, ...(cursor ? {cursor} : {})
        })
      : await fetchLiveList(cursor);
    for (const item of parseKickLivestreams(payload)) bySlug.set(item.slug, item);
    cursor = (payload.pagination || payload.data?.pagination)?.next_cursor;
    if (cursor && (typeof cursor !== 'string' || cursors.has(cursor))) throw Error('invalid live cursor');
    if (cursor) {
      cursors.add(cursor);
      if (profileDelayMs > 0) await new Promise(r=>setTimeout(r,profileDelayMs));
    }
  } while (cursor);
  return [...bySlug.values()];
}

async function syncKick({ force = false, forRaid = false } = {}) {
  if (inFlight.kick) return inFlight.kick;
  const run = (async () => {
    const now = Date.now();
    const state = syncState('kick');
    if (!force && state.last_attempt_at && now - state.last_attempt_at < (forRaid ? RAID_REFRESH_MS : KICK_MIN_INTERVAL_MS)) {
      return { ok: true, skipped: true, source: 'kick' };
    }
    try {
      let items;
      if (forRaid && require('./config').kick.clientId) {
        try { items = await readLivePages(true); } catch { /* public list below */ }
      }
      if (!items) items = await readLivePages(false);
      upsertKickLive(items, Date.now());
      if (!forRaid) crossMatchKickSlugs();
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

// Whole twitchfarsi directory in one Livewire update (amount raised if
// the cap is hit). Falls back to the first-page cards if Livewire data is
// missing — partial, but honest, and never destructive.
async function fetchTwitchFarsiAll() {
  const page = await fetchRaw(TF_DIRECTORY_URL);
  const firstPage = parseTwitchFarsiDirectory(page.text);
  const { csrf, snapshot } = extractLivewire(page.text);
  if (!csrf || !snapshot) return { entries: firstPage, complete: false };
  const cookie = cookieHeader(page.setCookie);
  let amount = TF_FULL_AMOUNT;
  let snap = snapshot;
  for (;;) {
    const body = JSON.stringify({
      _token: csrf,
      components: [{ snapshot: snap, updates: { amount }, calls: [] }],
    });
    const res = await fetchRaw('https://twitchfarsi.com/livewire/update', {
      method: 'POST', body, cookie, referer: TF_DIRECTORY_URL, json: true,
    });
    const comp = JSON.parse(res.text)?.components?.[0];
    const entries = parseTwitchFarsiDirectory(comp?.effects?.html || '');
    if (!entries.length) return { entries: firstPage, complete: false };
    if (entries.length < amount || amount >= TF_MAX_AMOUNT) {
      return { entries, complete: entries.length < amount };
    }
    snap = comp.snapshot || snap;
    amount = Math.min(TF_MAX_AMOUNT, amount * 2);
  }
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
      const { entries, complete } = await fetchTwitchFarsiAll();
      if (!entries.length) throw new Error('twitchfarsi directory: no cards parsed');
      for (const entry of entries) upsertTwitchFarsiEntry(entry, {}, Date.now());
      crossMatchKickSlugs();
      recordSync('twitchfarsi', { ok: true, itemCount: entries.length });
      log('info', 'directory', `twitchfarsi sync ok: ${entries.length} directory entries (complete=${complete})`);
      return { ok: true, source: 'twitchfarsi', count: entries.length, complete };
    } catch (e) {
      recordSync('twitchfarsi', { ok: false, error: e.message });
      log('warn', 'directory', `twitchfarsi sync failed (keeping last-good data): ${e.message}`);
      return { ok: false, source: 'twitchfarsi', error: e.message };
    }
  })();
  inFlight.twitchfarsi = run;
  try { return await run; } finally { inFlight.twitchfarsi = null; }
}


// ---------- instant cross-match (no profile fetches) ----------
// A twitchfarsi entry whose slug equals a Kick slug is already the same
// DB row (slug is the PK), so the remaining gap is entries whose tf slug
// differs from their Kick slug. Rule (conservative, exact only):
//   key(name) = lowercase, trim, strip leading @, spaces -> underscores;
//   the result must be a valid slug, otherwise no match.
// A candidate (no kick_url yet) is auto-verified only when its keyed
// display name matches exactly ONE Kick slug seen live in the fa list
// within 90 days (by slug or by keyed Kick display name) AND no other
// candidate claims that same Kick slug. Anything ambiguous is left for
// profile enrichment. Cross-matched rows are NOT marked profile-checked:
// the profile fetch later confirms (or corrects) and adds social links.
function nameKey(name) {
  const k = String(name || '').trim().replace(/^@/, '').toLowerCase().replace(/\s+/g, '_');
  return SLUG_RE.test(k) ? k : '';
}

function crossMatchKickSlugs(now = Date.now()) {
  const kickRows = db.prepare(`SELECT slug, display_name FROM directory_streamers
    WHERE kick_url IS NOT NULL AND (is_live = 1 OR last_seen_live >= ?)`).all(now - CROSS_MATCH_RECENT_MS);
  const byKey = new Map(); // key -> Set of kick slugs
  for (const r of kickRows) {
    for (const k of [r.slug, nameKey(r.display_name)]) {
      if (!k) continue;
      if (!byKey.has(k)) byKey.set(k, new Set());
      byKey.get(k).add(r.slug);
    }
  }
  const candidates = db.prepare(`SELECT * FROM directory_streamers
    WHERE kick_url IS NULL AND instr(sources, '"twitchfarsi"') > 0`).all();
  const claims = new Map(); // kick slug -> candidate rows
  for (const row of candidates) {
    const key = nameKey(row.display_name);
    const hits = key && key !== row.slug ? [...(byKey.get(key) || [])] : [];
    if (hits.length !== 1) continue; // no match or ambiguous key: skip
    if (!claims.has(hits[0])) claims.set(hits[0], []);
    claims.get(hits[0]).push(row);
  }
  let verified = 0;
  for (const [kickSlug, rows] of claims) {
    if (rows.length !== 1) continue; // two candidates, one slug: ambiguous
    const row = rows[0];
    const links = parseJson(row.platform_links, {});
    upsertTwitchFarsiEntry({
      tf_slug: row.slug,
      display_name: row.display_name || row.slug,
      avatar_url: row.avatar_url,
      profile_url: links.twitchfarsi || `https://twitchfarsi.com/${row.slug}`,
      followers: row.tf_followers,
    }, { kick: `https://kick.com/${kickSlug}` }, now);
    verified += 1;
  }
  if (verified) log('info', 'directory', `cross-match verified ${verified} entries against the Kick fa live list`);
  return verified;
}

// ---------- twitchfarsi Persian live list (/online-streamers) ----------
// One polite fetch every 15 min (DB-guarded). Every card that links a
// Kick channel verifies that streamer immediately (authoritative link
// published by the directory itself, so the profile is marked checked);
// cards without a Kick link only record their other platform links and
// stay in the enrichment queue. Live status itself stays owned by the
// Kick fa sync — this source only stamps last_seen_live/viewers/category.
async function syncTfLive({ force = false } = {}) {
  if (inFlight.tfLive) return inFlight.tfLive;
  const run = (async () => {
    const now = Date.now();
    const state = syncState('tf-live');
    if (!force && state.last_attempt_at && now - state.last_attempt_at < TF_LIVE_MIN_INTERVAL_MS) {
      return { ok: true, skipped: true, source: 'tf-live' };
    }
    touchSyncAttempt('tf-live', now);
    try {
      const cards = parseTfLiveCards(await fetchText(TF_LIVE_URL));
      if (!cards.length) throw new Error('twitchfarsi live list: no cards parsed');
      let kickVerified = 0;
      const at = Date.now();
      for (const card of cards) {
        const entry = {
          tf_slug: card.tf_slug,
          display_name: card.display_name,
          avatar_url: card.avatar_url,
          profile_url: card.profile_url,
          followers: null,
        };
        upsertTwitchFarsiEntry(entry, card.links, at,
          { profileCheckedAt: card.kick_slug ? at : null });
        if (card.kick_slug) {
          kickVerified += 1;
          db.prepare(`UPDATE directory_streamers SET last_seen_live = ?,
              last_viewers = CASE WHEN is_live = 1 THEN last_viewers ELSE COALESCE(?, last_viewers) END,
              last_category = COALESCE(?, last_category)
              WHERE slug = ?`).run(at, card.viewers, card.category, card.kick_slug);
        }
      }
      recordSync('tf-live', { ok: true, itemCount: cards.length });
      log('info', 'directory', `tf-live sync ok: ${cards.length} Persian live cards, ${kickVerified} with Kick channel`);
      return { ok: true, source: 'tf-live', count: cards.length, kick_verified: kickVerified };
    } catch (e) {
      recordSync('tf-live', { ok: false, error: e.message });
      log('warn', 'directory', `tf-live sync failed (keeping last-good data): ${e.message}`);
      return { ok: false, source: 'tf-live', error: e.message };
    }
  })();
  inFlight.tfLive = run;
  try { return await run; } finally { inFlight.tfLive = null; }
}

// Profile enrichment queue: learn each twitchfarsi entry's platform links
// (above all its Kick slug) in polite background chunks — never-checked
// first, biggest channels first, then weekly re-verification of the
// stalest. A profile with no Kick link is marked checked and shown as
// «وضعیت نامشخص» — no slug is ever invented.
function profilesPending(now = Date.now()) {
  const row = db.prepare(`SELECT COUNT(*) AS n FROM directory_streamers
    WHERE instr(sources, '"twitchfarsi"') > 0
      AND (profile_checked_at IS NULL OR profile_checked_at < ?)`).get(now - PROFILE_STALE_MS);
  return Number(row.n) || 0;
}

async function enrichProfiles({ limit = ENRICH_CHUNK, force = false } = {}) {
  if (inFlight.enrich) return inFlight.enrich;
  const run = (async () => {
    const now = Date.now();
    const state = syncState('profiles');
    if (!force && state.backoff_until && state.backoff_until > now) {
      return { ok: true, skipped: true, source: 'profiles', count: 0, kick_found: 0, backoff_until: state.backoff_until, pending: profilesPending() };
    }
    if (!force && state.last_attempt_at && now - state.last_attempt_at < ENRICH_MIN_GAP_MS) {
      return { ok: true, skipped: true, source: 'profiles', count: 0, kick_found: 0, pending: profilesPending() };
    }
    touchSyncAttempt('profiles', now);
    // Unverified first (that is the whole point of the queue), then
    // never-checked, biggest channels first (internal ordering signal
    // only — never displayed), stale re-verification last.
    const rows = db.prepare(`SELECT * FROM directory_streamers
      WHERE instr(sources, '"twitchfarsi"') > 0
        AND (profile_checked_at IS NULL OR profile_checked_at < ?)
      ORDER BY (kick_url IS NOT NULL) ASC, (profile_checked_at IS NOT NULL) ASC,
        COALESCE(tf_followers, 0) DESC
      LIMIT ?`).all(now - PROFILE_STALE_MS, Math.max(1, limit));
    let checked = 0;
    let kickFound = 0;
    let failures = 0;
    let backoffUntil = null;
    let backoffError = null;
    let nextIdx = 0;
    // Global stagger: request starts are at least profileDelayMs apart
    // across all workers, so concurrency never becomes a burst.
    let lastStart = 0;
    let gate = Promise.resolve();
    const waitTurn = () => {
      gate = gate.then(async () => {
        const wait = lastStart + profileDelayMs - Date.now();
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        lastStart = Date.now();
      });
      return gate;
    };
    const worker = async () => {
      while (nextIdx < rows.length && !backoffUntil && failures < 5) {
        const row = rows[nextIdx];
        nextIdx += 1;
        const links = parseJson(row.platform_links, {});
        const profileUrl = links.twitchfarsi || `https://twitchfarsi.com/${row.slug}`;
        const tfSlug = cleanSlug(profileUrl.split('/').pop()) || row.slug;
        const entry = {
          tf_slug: tfSlug,
          display_name: row.display_name || tfSlug,
          avatar_url: row.avatar_url,
          profile_url: profileUrl,
          followers: row.tf_followers,
        };
        await waitTurn();
        if (backoffUntil) break;
        try {
          const html = await fetchText(profileUrl);
          // A profile without a Kick link must not un-verify a row whose
          // Kick slug is already known (cross-match / live list): keep
          // the known link unless the profile itself names a Kick slug.
          const found = {
            ...(row.kick_url ? { kick: row.kick_url } : {}),
            ...parseProfileLinks(html).links,
          };
          upsertTwitchFarsiEntry(entry, found, Date.now(), { profileCheckedAt: Date.now() });
          checked += 1;
          failures = 0;
          if (found.kick) kickFound += 1;
        } catch (e) {
          if (e.status === 404) {
            // Profile gone: mark checked so it leaves the queue until stale.
            upsertTwitchFarsiEntry(entry, row.kick_url ? { kick: row.kick_url } : {}, Date.now(), { profileCheckedAt: Date.now() });
            checked += 1;
            failures = 0;
          } else if (e.status === 429 || (e.status >= 500 && e.status < 600)) {
            // Rate-limited / server trouble: stop the whole chunk and
            // back off (DB-backed, so restarts honour it too).
            backoffUntil = Date.now() + (e.status === 429 ? 30 : 10) * 60e3;
            backoffError = e.message;
            log('warn', 'directory', `profile enrichment backing off after ${e.message}`);
          } else {
            failures += 1;
            log('warn', 'directory', `twitchfarsi profile fetch failed (will retry): ${e.message}`);
          }
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(ENRICH_CONCURRENCY, rows.length || 1) }, worker));
    recordSync('profiles', {
      ok: !backoffUntil,
      error: backoffError,
      itemCount: checked,
      backoffUntil,
    });
    if (checked || backoffUntil) {
      log('info', 'directory', `profile enrichment: ${checked} checked, ${kickFound} with Kick link, ${profilesPending()} pending${backoffUntil ? ' (backing off)' : ''}`);
    }
    return {
      ok: !backoffUntil, source: 'profiles', count: checked, kick_found: kickFound,
      pending: profilesPending(), backoff_until: backoffUntil,
    };
  })();
  inFlight.enrich = run;
  try { return await run; } finally { inFlight.enrich = null; }
}

// Weekly full-directory cycle: Kick live chain + whole twitchfarsi list +
// enrichment continues in background chunks. DB-backed guard so restarts
// cannot re-trigger it; manual admin refresh bypasses with force.
async function syncFull({ force = false } = {}) {
  if (inFlight.full) return inFlight.full;
  const run = (async () => {
    const now = Date.now();
    const state = syncState('full');
    if (!force && state.last_success_at && now - state.last_success_at < FULL_MIN_INTERVAL_MS) {
      return { ok: true, skipped: true, source: 'full' };
    }
    const kick = await syncKick({ force: true });
    const tf = await syncTwitchFarsi({ force: true });
    const tfLive = await syncTfLive({ force: true });
    const ok = kick.ok && tf.ok && tfLive.ok;
    const total = db.prepare('SELECT COUNT(*) AS n FROM directory_streamers').get().n;
    recordSync('full', { ok, error: ok ? null : [kick, tf, tfLive].filter((r) => !r.ok).map((r) => `${r.source}: ${r.error}`).join(' · '), itemCount: total });
    enrichProfiles({ force }).catch(() => {});
    log('info', 'directory', `full sync ${ok ? 'ok' : 'partial'}: directory total ${total}, profiles pending ${profilesPending()}`);
    return { ok, source: 'full', count: total, kick, twitchfarsi: tf, tf_live: tfLive, profiles_pending: profilesPending() };
  })();
  inFlight.full = run;
  try { return await run; } finally { inFlight.full = null; }
}

async function syncAll({ force = false, source = 'all' } = {}) {
  if (source === 'full') return [await syncFull({ force })];
  const results = [];
  if (source === 'all' || source === 'kick') results.push(await syncKick({ force }));
  if (source === 'all' || source === 'tf-live') results.push(await syncTfLive({ force }));
  if (source === 'all' || source === 'twitchfarsi') results.push(await syncTwitchFarsi({ force }));
  return results;
}

function start() {
  refreshGuestIndex();
  // Verify against already-accumulated Kick live data right away, so a
  // deploy shows the cross-matched count without waiting for a sync.
  try { crossMatchKickSlugs(); } catch (e) { log('warn', 'directory', `cross-match at start failed: ${e.message}`); }
  if (String(process.env.PATOGH_DIRECTORY_SYNC || '').toLowerCase() === 'off') return;
  const kickLoop = () => {
    syncKick().catch(() => {});
    const jitter = Math.floor(Math.random() * 60e3);
    const t = setTimeout(kickLoop, KICK_MIN_INTERVAL_MS + jitter);
    t.unref();
    timers.push(t);
  };
  const tfLoop = () => {
    // Weekly full cycle (DB-guarded) + Persian live list + profile
    // enrichment chunks while a backlog exists. Kick live status keeps
    // its own 5-minute loop above.
    syncFull().catch(() => {});
    syncTfLive().catch(() => {});
    enrichProfiles().catch(() => {});
    const t = setTimeout(tfLoop, ENRICH_INTERVAL_MS);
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
    first_seen: r.first_seen,
    last_seen_live: r.last_seen_live || null,
    live_checked_at: r.live_checked_at || null,
    // «تایید شده» = Kick channel known. Twitch follower counts are an
    // internal ordering signal only and never leave the server.
    manual_badge: !!r.manual_badge,
    verified: Boolean(r.kick_url),
    last_viewers: r.last_viewers ?? null,
    profile_checked_at: r.profile_checked_at || null,
    registered_channel_id: r.registered_channel_id || null,
    registered_plan: r.registered_plan || null,
  };
}

// Manual verification must never mark a channel as live or reset the live list.
async function addVerifiedChannel(input) {
  const {httpError} = require('./errors');
  const slug = String(input ?? '').trim().replace(/^@/, '').toLowerCase();
  if (!SLUG_RE.test(slug) || slug.length > 25 || isExcluded(slug) || knownBots.isKnownBotUsername(slug))
    throw httpError(400, 'شناسهٔ کانال مجاز نیست.');
  let reply;
  try {
    reply = await require('./kick').publicApi('/public/v1/channels', {slug});
  } catch {
    throw httpError(502, 'اعتبارسنجی کانال در کیک انجام نشد. دوباره تلاش کنید.');
  }
  if (!Array.isArray(reply?.data)) throw httpError(502, 'پاسخ کیک معتبر نیست.');
  const channel = reply.data.find(c => String(c?.slug || '').toLowerCase() === slug);
  if (!channel || !Number.isSafeInteger(Number(channel.broadcaster_user_id)) || Number(channel.broadcaster_user_id) < 1)
    throw httpError(404, 'کانال با این شناسه در کیک تأیید نشد.');
  const now = Date.now();
  const previous = getRow(slug);
  db.prepare(`INSERT INTO directory_streamers(slug,display_name,sources,kick_url,first_seen,updated_at)
    VALUES (?,?,?,?,?,?) ON CONFLICT(slug) DO UPDATE SET
    sources=excluded.sources, kick_url=excluded.kick_url, updated_at=excluded.updated_at`)
    .run(slug,slug,mergeSources(previous,['manual']), 'https://kick.com/'+slug, now, now);
  refreshGuestIndex();
  return formatRow(getRow(slug));
}

// Streamer-approval health check: verified vs pending, golden ticks, and
// inconsistencies (a manual badge on an unverified/excluded/bot row must
// never happen — badge endpoint guards it, this proves it).
function approvalsCheck() {
  const { counts, sync } = listDirectory({ limit: 1 });
  const bad = db.prepare(
    'SELECT slug FROM directory_streamers WHERE manual_badge = 1 AND kick_url IS NULL LIMIT 20',
  ).all().map((r) => r.slug);
  const excludedBadged = db.prepare(
    'SELECT slug FROM directory_streamers WHERE manual_badge = 1',
  ).all().map((r) => r.slug).filter((slug) => isExcluded(slug) || knownBots.isKnownBotUsername(slug));
  return {
    ok: bad.length === 0 && excludedBadged.length === 0,
    verified: counts.verified,
    pending_unknown: counts.unknown,
    profiles_pending: counts.profiles_pending,
    manual_badges: counts.manual_badges,
    live_now: counts.live_now,
    issues: [
      ...bad.map((slug) => ({ slug, issue: 'manual_badge_without_verification' })),
      ...excludedBadged.map((slug) => ({ slug, issue: 'manual_badge_on_excluded_or_bot' })),
    ],
    sync,
    checked_at: Date.now(),
  };
}

function listDirectory({ q = '', limit = 300 } = {}) {
  const n = Math.max(1, Math.min(500, Number(limit) || 300));
  // Directory = Persian streamers with evidence only (confirmed kick_url).
  // Unverified rows stay for cross-matching but are never listed/badged.
  // SQL-side filter/limit keeps this fast as the raw table grows.
  const needle = String(q || '').trim().toLowerCase();
  const excl = [...EXCLUDED_SLUGS];
  const where = ['d.kick_url IS NOT NULL', `d.slug NOT IN (${excl.map(() => '?').join(',')})`];
  const params = [...excl];
  if (needle) { where.push('(lower(d.slug) LIKE ? OR lower(d.display_name) LIKE ?)'); params.push(`%${needle}%`, `%${needle}%`); }
  const rows = db.prepare(`
    SELECT d.*, c.id AS registered_channel_id, c.plan AS registered_plan
    FROM directory_streamers d
    LEFT JOIN channels c ON lower(c.slug) = d.slug
    WHERE ${where.join(' AND ')}
    ORDER BY d.is_live DESC, COALESCE(d.last_viewers, 0) DESC, COALESCE(d.last_seen_live, 0) DESC, d.display_name ASC
    LIMIT ?
  `).all(...params, n);
  const agg = db.prepare(`
    SELECT COUNT(*) AS total,
      COALESCE(SUM(CASE WHEN kick_url IS NOT NULL THEN 1 ELSE 0 END), 0) AS verified,
      COALESCE(SUM(CASE WHEN kick_url IS NOT NULL AND is_live = 1 THEN 1 ELSE 0 END), 0) AS live_now,
      COALESCE(SUM(CASE WHEN kick_url IS NOT NULL AND last_seen_live >= ? THEN 1 ELSE 0 END), 0) AS seen_live_week,
      COALESCE(SUM(CASE WHEN kick_url IS NOT NULL AND manual_badge = 1 THEN 1 ELSE 0 END), 0) AS manual_badges
    FROM directory_streamers WHERE slug NOT IN (${excl.map(() => '?').join(',')})
  `).get(Date.now() - WEEK_MS, ...excl);
  const totalAll = Number(agg.total) || 0;
  const verified = Number(agg.verified) || 0;
  const pending = profilesPending();
  const profilesState = syncState('profiles');
  const backoffLeftMs = profilesState.backoff_until && profilesState.backoff_until > Date.now()
    ? profilesState.backoff_until - Date.now() : 0;
  const ratePerMin = ENRICH_CHUNK / (ENRICH_INTERVAL_MS / 60e3);
  const counts = {
    live_now: Number(agg.live_now) || 0,
    total: verified,
    registered: rows.filter((r) => r.registered_channel_id).length,
    with_kick_slug: verified,
    verified,
    unknown: totalAll - verified,
    seen_live_week: Number(agg.seen_live_week) || 0,
    manual_badges: Number(agg.manual_badges) || 0,
    profiles_pending: pending,
    enrichment: {
      pending,
      checked: verified,
      rate_per_min: ratePerMin,
      eta_minutes: pending ? Math.ceil(pending / ratePerMin + backoffLeftMs / 60e3) : 0,
      backoff_until: backoffLeftMs ? profilesState.backoff_until : null,
      last_chunk_at: profilesState.last_attempt_at || null,
      last_chunk_checked: profilesState.item_count || 0,
    },
  };
  return {
    items: rows.map(formatRow),
    total: verified,
    counts,
    sync: {
      kick: syncState('kick'),
      tf_live: syncState('tf-live'),
      twitchfarsi: syncState('twitchfarsi'),
      full: syncState('full'),
      profiles: profilesState,
    },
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
  const botExcl = knownBots.knownBotExclusionSql('c.slug');
  const row = db.prepare(`
    SELECT COUNT(*) AS registered,
      COALESCE(SUM(CASE WHEN ${EVER_STREAMED_SQL} AND ${botExcl.sql} THEN 1 ELSE 0 END), 0) AS streamers
    FROM channels c
  `).get(...botExcl.params);
  const registered = Number(row.registered) || 0;
  const streamers = Number(row.streamers) || 0;
  return { registered, streamers, never_streamed: registered - streamers };
}

// Startup cleanup: remove excluded rows stored before the exclusion.
try {
  const del = db.prepare('DELETE FROM directory_streamers WHERE slug IN (?)');
  for (const slug of EXCLUDED_SLUGS) del.run(slug);
} catch { /* table may not exist in unit-test DBs */ }
// Warm the guest index at load so chat badges work before the first sync.
refreshGuestIndex();

module.exports = {
  start,
  stop,
  syncKick,
  syncTwitchFarsi,
  syncTfLive,
  crossMatchKickSlugs,
  nameKey,
  syncFull,
  enrichProfiles,
  profilesPending,
  syncAll,
  listDirectory,
  approvalsCheck,
  addVerifiedChannel,
  registeredStats,
  guestInfo,
  guestFields,
  refreshGuestIndex,
  EVER_STREAMED_SQL,
  EXCLUDED_SLUGS,
  isExcluded,
  parseKickLivestreams,
  readLivePages,
  parseTwitchFarsiDirectory,
  parseTfLiveCards,
  parseProfileLinks,
  extractLivewire,
  fetchTwitchFarsiAll,
  upsertKickLive,
  upsertTwitchFarsiEntry,
  syncState,
  ENRICH_CHUNK,
  ENRICH_INTERVAL_MS,
  TF_LIVE_MIN_INTERVAL_MS,
  KICK_MIN_INTERVAL_MS,
  TF_MIN_INTERVAL_MS,
  FULL_MIN_INTERVAL_MS,
  WEEK_MS,
  // Test hooks (fictional fixtures only).
  _setFetchForTest(fn) { fetchImpl = fn || ((...args) => fetch(...args)); },
  _setProfileDelayForTest(ms) { profileDelayMs = Number(ms) || 0; },
};
