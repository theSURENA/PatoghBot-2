const CACHE_TTL_MS = 10 * 60e3;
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

async function fetchOne(platform, rawHandle) {
  const handle = String(rawHandle || '').trim().replace(/^@+/, '');
  if (!handle) {
    return { platform, handle: '', url: '', available: false, text: 'تنظیم‌نشده', count: null, fetched_at: null };
  }
  const url = buildUrl(platform, handle);
  const key = `${platform}:${handle.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;

  let result = { platform, handle, url, available: false, text: 'آمار در دسترس نیست', count: null, fetched_at: Date.now() };
  try {
    if (platform === 'telegram') {
      const res = await fetch(`https://t.me/${encodeURIComponent(handle)}`, {
        headers: HEADERS,
        signal: AbortSignal.timeout(4500),
      });
      if (res.ok) {
        const html = await res.text();
        const count = parseTelegramExtra(html);
        if (count !== null) {
          result = {
            platform,
            handle,
            url,
            available: true,
            count,
            text: `${count.toLocaleString('en-US')} عضو`,
            fetched_at: Date.now(),
          };
        }
      }
    } else if (platform === 'youtube') {
      const res = await fetch(url, {
        headers: HEADERS,
        signal: AbortSignal.timeout(4500),
      });
      if (res.ok) {
        const html = await res.text();
        const subText = parseYouTubeSubscribers(html);
        if (subText) {
          result = {
            platform,
            handle,
            url,
            available: true,
            count: null,
            text: subText,
            fetched_at: Date.now(),
          };
        }
      }
    } else {
      // Instagram & X usually require authenticated APIs; probe lightly without fabricating data.
      const res = await fetch(url, {
        headers: HEADERS,
        signal: AbortSignal.timeout(3500),
      });
      if (res.ok) {
        const html = await res.text();
        const meta = /<meta[^>]+name="description"[^>]+content="([^"]+)"/i.exec(html);
        const match = meta ? /([\d,.]+[KMkm]?)\s+Followers/i.exec(meta[1]) : null;
        if (match) {
          result = {
            platform,
            handle,
            url,
            available: true,
            count: null,
            text: `${match[1]} دنبال‌کننده`,
            fetched_at: Date.now(),
          };
        }
      }
    }
  } catch {}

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
