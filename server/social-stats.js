// Follower/member counts for the streamer's social handles.
// Best-effort public sources only; never fabricate a number — when every
// source fails the result stays available:false («آمار در دسترس نیست»).
// Sources (probed 2026-12-11):
//   telegram  t.me page extra (exact)
//   youtube   subscriberCountText on the channel page (rounded text)
//   x         syndication.twitter.com timeline embed __NEXT_DATA__
//             followers_count (exact; 30 req/15min/IP, hence long cache)
//   instagram web_profile_info (exact, but datacenter IPs usually 429),
//             then a best-effort public mirror page (rounded text)
const SUCCESS_TTL_MS = 6 * 3600e3;
const FAILURE_TTL_MS = 5 * 60e3;
const cache = new Map();

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9',
};

function buildUrl(platform, rawHandle) {
  const handle = String(rawHandle || '').trim().replace(/^@+/, '');
  if (!handle) return '';
  if (platform === 'instagram') return `https://www.instagram.com/${handle}/`;
  if (platform === 'x') return `https://x.com/${handle}`;
  if (platform === 'telegram') return `https://t.me/${handle}`;
  if (platform === 'youtube') {
    if (/^(channel\/|c\/|user\/)/i.test(handle)) return `https://www.youtube.com/${handle}`;
    return `https://www.youtube.com/@${handle}`;
  }
  return '';
}

function parseTelegramExtra(html) {
  const match = /<div class="tgme_page_extra">\s*([\d\s,]+)\s*(subscribers|members)/i.exec(html);
  if (!match) return null;
  const num = Number(match[1].replace(/[^\d]/g, ''));
  return Number.isFinite(num) && num >= 0 ? num : null;
}

function parseYouTubeSubscribers(html) {
  const m = /"subscriberCountText":\{"(?:simpleText|accessibility":\{[^}]+\},"simpleText)":"([^"]+)"/.exec(html)
    || /"subscriberCountText":\{"simpleText":"([^"]+)"/.exec(html);
  if (!m) return null;
  return String(m[1]).trim();
}

function ok(platform, handle, url, count, text) {
  return { platform, handle, url, available: true, count, text, fetched_at: Date.now() };
}

async function fetchInstagram(handle, url) {
  if (!/^[A-Za-z0-9._]{1,30}$/.test(handle)) return null;
  // Official endpoint instagram.com itself calls; exact count when it answers.
  for (const host of ['i.instagram.com', 'www.instagram.com']) {
    try {
      const res = await fetch(`https://${host}/api/v1/users/web_profile_info/?username=${encodeURIComponent(handle)}`, {
        headers: { ...HEADERS, 'x-ig-app-id': '936619743392459', Accept: 'application/json' },
        signal: AbortSignal.timeout(4500),
      });
      if (!res.ok) continue;
      const data = await res.json().catch(() => null);
      const count = data?.data?.user?.edge_followed_by?.count;
      if (Number.isFinite(count) && count >= 0) {
        return ok('instagram', handle, url, count, `${count.toLocaleString('en-US')} دنبال‌کننده`);
      }
    } catch { /* try next source */ }
  }
  // Best-effort public mirror with server-rendered stats (rounded text).
  try {
    const res = await fetch(`https://dumpor.io/v/${encodeURIComponent(handle)}`, {
      headers: HEADERS,
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok) {
      const html = await res.text();
      const m = /<span>Followers<\/span>[\s\S]*?<dd[^>]*>\s*([0-9][0-9.,]*\s*[KMkm]?)\s*<\/dd>/.exec(html);
      if (m) return ok('instagram', handle, url, null, `${m[1].replace(/\s+/g, '')} دنبال‌کننده`);
    }
  } catch { /* unavailable */ }
  return null;
}

async function fetchX(handle, url) {
  if (!/^[A-Za-z0-9_]{1,15}$/.test(handle)) return null;
  try {
    const res = await fetch(`https://syndication.twitter.com/srv/timeline-profile/screen-name/${encodeURIComponent(handle)}`, {
      headers: HEADERS,
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const html = await res.text();
    const script = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html);
    if (!script) return null;
    const data = JSON.parse(script[1]);
    const entries = data?.props?.pageProps?.timeline?.entries || [];
    for (const entry of entries) {
      const user = entry?.content?.tweet?.user;
      if (user && String(user.screen_name || '').toLowerCase() === handle.toLowerCase()
        && Number.isFinite(user.followers_count)) {
        const count = user.followers_count;
        return ok('x', handle, url, count, `${count.toLocaleString('en-US')} دنبال‌کننده`);
      }
    }
  } catch { /* unavailable */ }
  return null;
}

async function fetchOne(platform, rawHandle) {
  const handle = String(rawHandle || '').trim().replace(/^@+/, '');
  if (!handle) {
    return { platform, handle: '', url: '', available: false, text: 'تنظیم‌نشده', count: null, fetched_at: null };
  }
  const url = buildUrl(platform, handle);
  const key = `${platform}:${handle.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit) {
    const ttl = hit.value.available ? SUCCESS_TTL_MS : FAILURE_TTL_MS;
    if (Date.now() - hit.at < ttl) return hit.value;
  }

  let result = null;
  try {
    if (platform === 'telegram') {
      const res = await fetch(`https://t.me/${encodeURIComponent(handle)}`, {
        headers: HEADERS,
        signal: AbortSignal.timeout(4500),
      });
      if (res.ok) {
        const count = parseTelegramExtra(await res.text());
        if (count !== null) result = ok(platform, handle, url, count, `${count.toLocaleString('en-US')} عضو`);
      }
    } else if (platform === 'youtube') {
      const res = await fetch(url, {
        headers: HEADERS,
        signal: AbortSignal.timeout(4500),
      });
      if (res.ok) {
        const subText = parseYouTubeSubscribers(await res.text());
        if (subText) result = ok(platform, handle, url, null, subText);
      }
    } else if (platform === 'instagram') {
      result = await fetchInstagram(handle, url);
    } else if (platform === 'x') {
      result = await fetchX(handle, url);
    }
  } catch {}

  if (!result) {
    // Stale real number beats a blank; only fall to unavailable with no history.
    if (hit?.value?.available) {
      cache.set(key, { at: Date.now(), value: hit.value });
      return hit.value;
    }
    result = { platform, handle, url, available: false, text: 'آمار در دسترس نیست', count: null, fetched_at: Date.now() };
  }
  cache.set(key, { at: Date.now(), value: result });
  return result;
}

async function fetchChannelSocialStats(social = {}) {
  const platforms = ['instagram', 'x', 'telegram', 'youtube'];
  const entries = await Promise.all(platforms.map(async (p) => [p, await fetchOne(p, social?.[p] || '')]));
  return Object.fromEntries(entries);
}

function clearCache() {
  cache.clear();
}

module.exports = {
  buildUrl,
  fetchOne,
  fetchChannelSocialStats,
  clearCache,
};
