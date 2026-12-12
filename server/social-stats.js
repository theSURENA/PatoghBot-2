// Follower/member counts for the streamer's social handles.
// Best-effort public sources only; never fabricate a number — when every
// source fails the result stays available:false («آمار در دسترس نیست»).
// Sources (probed from the dev VM 2026-12-11; the production IP may be
// treated differently by each platform, hence stale-on-error caching):
//   telegram  t.me page extra (exact) — verified working
//   youtube   channel-page subtitle «@handle • 12.3M subscribers» (rounded;
//             the old subscriberCountText field is gone from most pages,
//             kept as a fallback) — fixed 2026-12-11
//   x         syndication.twitter.com timeline embed __NEXT_DATA__
//             followers_count (exact; 30 req/15min/IP, hence long cache),
//             then the server-rendered profile page verified_followers
//             count (rounded) when syndication rate-limits (429 observed
//             from the dev VM) — fallback added 2026-12-11
//   instagram web_profile_info (exact, but datacenter IPs usually 429 —
//             observed), then a best-effort public mirror page (rounded
//             text, verified working)
//   discord   public invite API approximate_member_count (no auth) —
//             verified working; username-only accounts have no count
const SUCCESS_TTL_MS = 6 * 3600e3;
const FAILURE_TTL_MS = 5 * 60e3;
// Batch 19: a stale number may ride out an outage, but not forever —
// after a week of failures the honest «آمار در دسترس نیست» returns.
const STALE_MAX_MS = 7 * 24 * 3600e3;
const cache = new Map();
const { log } = require('./log');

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
  if (platform === 'discord') return `https://discord.gg/${handle}`;
  if (platform === 'twitch') return `https://twitch.tv/${handle}`;
  return '';
}

function parseTelegramExtra(html) {
  const match = /<div class="tgme_page_extra">\s*([\d\s,]+)\s*(subscribers|members)/i.exec(html);
  if (!match) return null;
  const num = Number(match[1].replace(/[^\d]/g, ''));
  return Number.isFinite(num) && num >= 0 ? num : null;
}

function parseYouTubeSubscribers(html, handle = '') {
  const text = String(html || '');
  const clean = (v) => String(v).trim().replace(/\s*subscribers?$/i, ' مشترک');
  // Current channel header: "subtitle":{"content":"@handle • 12.3M subscribers"}
  // (with bidi marks around the parts). Anchor to the requested handle when
  // known so a recommended channel's subtitle is never picked up; for
  // channel/<id> handles the first subtitle is the channel's own header.
  const bare = String(handle || '').replace(/^@/, '');
  if (bare && !/^(channel|c|user)\//i.test(bare)) {
    const esc = bare.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const anchored = new RegExp(`"subtitle":\{"content":"[^"]*?@${esc}[^"]*?([0-9][0-9.,]*\\s*[KMB]? subscribers?)`, 'i').exec(text);
    if (anchored) return clean(anchored[1]);
  } else {
    const first = /"subtitle":\{"content":"[^"]*?([0-9][0-9.,]*\s*[KMB]? subscribers?)"/.exec(text);
    if (first) return clean(first[1]);
  }
  const m = /"subscriberCountText":\{"(?:simpleText|accessibility":\{[^}]+\},"simpleText)":"([^"]+)"/.exec(text)
    || /"subscriberCountText":\{"simpleText":"([^"]+)"/.exec(text);
  if (!m) return null;
  return clean(m[1]);
}

// Server-rendered X profile page: the verified_followers link carries the
// rounded count («1.2M»). Anchored to the requested handle in the href.
function parseXProfileFollowers(html, handle) {
  const esc = String(handle || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!esc) return null;
  const m = new RegExp(`href="/${esc}/(?:verified_)?followers"[\\s\\S]{0,1600}?>([0-9][0-9.,]*\\s*[KMB]?)<`, 'i').exec(String(html || ''));
  return m ? m[1].replace(/\s+/g, '') : null;
}

// Discord public invite payload -> approximate member count (or null).
function parseDiscordInvite(data) {
  const count = data && data.approximate_member_count;
  return Number.isFinite(count) && count >= 0 ? Math.round(count) : null;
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
      if (!res.ok) { log('warn', 'social-stats', `instagram ${host} ${res.status} for @${handle}`); continue; }
      const data = await res.json().catch(() => null);
      const count = data?.data?.user?.edge_followed_by?.count;
      if (Number.isFinite(count) && count >= 0) {
        return ok('instagram', handle, url, count, `${count.toLocaleString('en-US')} دنبال‌کننده`);
      }
    } catch { /* try next source */ }
  }
  // Profile page meta description («12.3K Followers, …») — sometimes
  // answers when the API 429s datacenter IPs.
  try {
    const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(6000) });
    if (res.ok) {
      const html = await res.text();
      const m = /([0-9][0-9.,]*\s*[KMB]?)\s+Followers/i.exec(html);
      if (m) return ok('instagram', handle, url, null, `${m[1].replace(/\s+/g, '')} دنبال‌کننده`);
    } else {
      log('warn', 'social-stats', `instagram profile ${res.status} for @${handle}`);
    }
  } catch (e) { log('warn', 'social-stats', `instagram profile: ${e.message}`); }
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
    if (!res.ok) throw new Error(`syndication ${res.status}`);
    const html = await res.text();
    const script = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html);
    if (!script) throw new Error('syndication shape');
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
    throw new Error('syndication no user');
  } catch { /* fall through to the profile page */ }
  // Syndication rate-limits shared/datacenter IPs hard (429); the public
  // profile page is server-rendered with a rounded follower count.
  try {
    const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(6000) });
    if (!res.ok) return null;
    const rounded = parseXProfileFollowers(await res.text(), handle);
    if (rounded) return ok('x', handle, url, null, `${rounded} دنبال‌کننده`);
  } catch { /* unavailable */ }
  return null;
}

// Twitch's own API needs the streamer's OAuth; TwitchTracker's public
// summary carries followers_total (probed 2026-12-12, labelled in UI
// via the fetched_at age like every other rounded source).
async function fetchTwitch(handle, url) {
  if (!/^[A-Za-z0-9_]{2,25}$/.test(handle)) return null;
  try {
    const res = await fetch(`https://twitchtracker.com/api/channels/summary/${encodeURIComponent(handle.toLowerCase())}`, {
      headers: { ...HEADERS, Accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) { log('warn', 'social-stats', `twitch ${res.status} for @${handle}`); return null; }
    const data = await res.json().catch(() => null);
    const count = Number(data?.followers_total);
    if (Number.isFinite(count) && count >= 0) {
      return ok('twitch', handle, url, Math.round(count), `${Math.round(count).toLocaleString('en-US')} دنبال‌کننده`);
    }
  } catch (e) { log('warn', 'social-stats', `twitch: ${e.message}`); }
  return null;
}

async function fetchDiscordInvite(code, url) {
  if (!/^[A-Za-z0-9-]{2,32}$/.test(code)) return null;
  try {
    const res = await fetch(`https://discord.com/api/v9/invites/${encodeURIComponent(code)}?with_counts=true`, {
      headers: { ...HEADERS, Accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return null;
    const count = parseDiscordInvite(await res.json().catch(() => null));
    if (count !== null) return ok('discord', code, url, count, `${count.toLocaleString('en-US')} عضو`);
  } catch { /* unavailable */ }
  return null;
}

// rawAccount: a bare handle string, or a stored account { handle, kind }
// (Discord kind 'user' has no public count and is never fetched).
async function fetchOne(platform, rawAccount, { force = false } = {}) {
  const account = rawAccount && typeof rawAccount === 'object' ? rawAccount : { handle: rawAccount };
  const handle = String(account.handle || '').trim().replace(/^@+/, '');
  if (platform === 'discord' && account.kind === 'user') {
    return {
      platform, handle, url: /^\d{5,25}$/.test(handle) ? `https://discord.com/users/${handle}` : '',
      available: false, text: 'آمار در دسترس نیست', count: null, fetched_at: null,
      reason: 'برای یوزرنیم شخصی دیسکورد آمار عمومی وجود ندارد — لینک دعوت سرور را بگذارید تا تعداد عضوها نمایش داده شود',
    };
  }
  if (!handle) {
    return { platform, handle: '', url: '', available: false, text: 'تنظیم‌نشده', count: null, fetched_at: null };
  }
  const url = buildUrl(platform, handle);
  const key = `${platform}:${account.kind || ''}:${handle.toLowerCase()}`;
  const hit = cache.get(key);
  if (hit && !force) {
    const ttl = hit.value.available ? SUCCESS_TTL_MS : FAILURE_TTL_MS;
    if (Date.now() - hit.at < ttl) return hit.value;
  }
  // force (explicit refresh/retry): bypass the failure cache entirely
  // and re-fetch even a fresh success — the button must actually refresh.

  let result = null;
  let reason = null;
  try {
    if (platform === 'telegram') {
      const res = await fetch(`https://t.me/${encodeURIComponent(handle)}`, {
        headers: HEADERS,
        signal: AbortSignal.timeout(4500),
      });
      if (res.ok) {
        const count = parseTelegramExtra(await res.text());
        if (count !== null) result = ok(platform, handle, url, count, `${count.toLocaleString('en-US')} عضو`);
        else reason = 'این آیدی تلگرام کانال/گروه عمومی نیست (حساب شخصی آمار عمومی ندارد) یا پیدا نشد';
      } else {
        log('warn', 'social-stats', `telegram ${res.status} for @${handle}`);
        reason = res.status === 404 ? 'آیدی تلگرام پیدا نشد' : null;
      }
    } else if (platform === 'youtube') {
      const res = await fetch(url, {
        // Consent cookie: EU datacenter IPs (Fly FRA) otherwise get the
        // consent interstitial with no subscriber subtitle at all.
        headers: { ...HEADERS, Cookie: 'CONSENT=YES+cb; SOCS=CAI' },
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const subText = parseYouTubeSubscribers(await res.text(), handle);
        if (subText) result = ok(platform, handle, url, null, subText);
        else log('warn', 'social-stats', `youtube parse failed for @${handle}`);
      } else {
        log('warn', 'social-stats', `youtube ${res.status} for @${handle}`);
        reason = res.status === 404 ? 'کانال یوتیوب پیدا نشد' : null;
      }
    } else if (platform === 'instagram') {
      result = await fetchInstagram(handle, url);
    } else if (platform === 'x') {
      result = await fetchX(handle, url);
    } else if (platform === 'discord') {
      result = await fetchDiscordInvite(handle, url);
      if (!result) reason = 'دعوت دیسکورد پیدا نشد یا آمار عضو ندارد — لینک دعوت سرور (discord.gg/…) را بررسی کنید؛ نام کاربری شخصی را با @ بنویسید';
    } else if (platform === 'twitch') {
      result = await fetchTwitch(handle, url);
      if (!result) reason = 'آمار توییچ از منبع عمومی گرفته نشد — نام کاربری را بررسی کنید';
    }
  } catch (e) {
    log('warn', 'social-stats', `${platform} @${handle}: ${e.message}`);
  }

  if (!result) {
    // Stale real number beats a blank; only fall to unavailable with no history.
    if (hit?.value?.available && Date.now() - hit.at < STALE_MAX_MS) {
      // Serve stale but keep the original timestamp: age stays honest
      // and the number eventually expires instead of living forever.
      return hit.value;
    }
    result = {
      platform, handle, url, available: false, text: 'آمار در دسترس نیست', count: null, fetched_at: Date.now(),
      reason: reason || 'منبع آمار پاسخ نداد — ممکن است از آی‌پی سرور محدود شده باشد یا آیدی پیدا نشود؛ چند دقیقه دیگر دوباره تلاش کنید',
    };
  }
  cache.set(key, { at: Date.now(), value: result });
  return result;
}

// Returns { platform: [result per account, same order as stored] }.
// Accounts of one platform are fetched sequentially (rate limits), the
// platforms in parallel. Legacy single-string values are accepted.
async function fetchChannelSocialStats(social = {}, { force = false } = {}) {
  const platforms = ['instagram', 'x', 'telegram', 'youtube', 'discord', 'twitch'];
  const entries = await Promise.all(platforms.map(async (p) => {
    const raw = social?.[p];
    const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
    // Accounts in parallel with a small cap (was fully sequential: five
    // Instagram accounts could hang the card for over a minute).
    const results = new Array(list.length);
    let next = 0;
    const workers = Array.from({ length: Math.min(3, list.length) }, async () => {
      while (next < list.length) {
        const i = next; next += 1;
        results[i] = await fetchOne(p, list[i], { force });
      }
    });
    await Promise.all(workers);
    return [p, results];
  }));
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
  parseTelegramExtra,
  parseYouTubeSubscribers,
  parseXProfileFollowers,
  parseDiscordInvite,
  fetchTwitch,
};
