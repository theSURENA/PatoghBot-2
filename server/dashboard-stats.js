'use strict';

// §8 — dashboard completeness helpers. Pure logic only: routes.js feeds real
// rows in, this module shapes them. Nothing here invents a number: an
// unavailable source stays null and the UI says «در دسترس نیست».

// Kick's public channel payload carries the follower total under
// followers_count (older shapes used followersCount). Anything else —
// missing, negative, non-numeric — is unknown, not zero.
function parseFollowersCount(data) {
  if (!data || typeof data !== 'object') return null;
  const raw = data.followers_count ?? data.followersCount ?? data.followers;
  const n = Number(raw);
  if (raw === null || raw === undefined || raw === '' || !Number.isFinite(n) || n < 0) return null;
  return Math.floor(n);
}

// One upstream read per channel per TTL window, shared by every dashboard
// load. A failed read is cached briefly too, so a Kick outage cannot turn
// every dashboard refresh into a fresh upstream call — and it resolves to
// null (unknown), never to a made-up count.
function createFollowersCache(fetchCount, { ttlMs = 5 * 60e3, failTtlMs = 60e3, now = Date.now } = {}) {
  const cache = new Map();
  return async function followersOf(slug) {
    const key = String(slug || '').toLowerCase();
    if (!key) return { count: null, checked_at: null };
    const hit = cache.get(key);
    if (hit && hit.expires_at > now()) return { count: hit.count, checked_at: hit.checked_at };
    let count = null;
    try {
      count = parseFollowersCount(await fetchCount(key));
    } catch {
      count = null;
    }
    const checkedAt = now();
    cache.set(key, { count, checked_at: checkedAt, expires_at: checkedAt + (count === null ? failTtlMs : ttlMs) });
    return { count, checked_at: checkedAt };
  };
}

const EVENT_LABELS = {
  follow: 'فالو کرد',
  sub: 'ساب گرفت',
  renew: 'سابش را تمدید کرد',
  gift: 'ساب هدیه داد',
  raid: 'رید آورد',
  kicks: 'کیکس هدیه داد',
  reward: 'جایزه گرفت',
  ban: 'بن شد',
  donation: 'دونیت کرد',
};

// Latest channel events (follow/sub/gift/raid/…) merged with donations into
// one timeline. Donations carry money, so they are owner-only: a moderator
// payload must not contain them at all.
function mergeRecentEvents(events, donations, { owner = false, limit = 20 } = {}) {
  const items = (events || []).map((e) => ({
    type: e.type,
    label: EVENT_LABELS[e.type] || e.type,
    username: e.username || 'ناشناس',
    amount: Number(e.amount) || 0,
    at: Number(e.created_at ?? e.at) || 0,
  }));
  if (owner) {
    for (const d of donations || []) {
      items.push({
        type: 'donation',
        label: EVENT_LABELS.donation,
        username: d.donor || 'ناشناس',
        amount: Number(d.amount) || 0,
        at: Number(d.created_at ?? d.at) || 0,
      });
    }
  }
  return items.sort((a, b) => b.at - a.at).slice(0, limit);
}

// The «وضعیت اتصال» card: Kick, Telegram, Donofa — each with an honest state
// and the last time it actually synced/was checked. Green only when the
// connection is really up; unknown or missing is never dressed as connected.
function connectionCard({ kick = {}, telegram = {}, donofa = {}, owner = true } = {}) {
  const card = [];

  const kickState = !kick.connected
    ? 'off'
    : kick.heartbeat_status === 'error'
      ? 'down'
      : kick.scopes_complete === false
        ? 'warn'
        : 'ok';
  card.push({
    id: 'kick',
    title: 'Kick',
    state: kickState,
    detail: !kick.connected
      ? 'کانال متصل نیست'
      : kick.heartbeat_status === 'error'
        ? 'بررسی اشتراک رویدادها خطا داد'
        : kick.scopes_complete === false
          ? 'اتصال قدیمی است؛ یک بار ورود دوباره لازم است'
          : 'متصل',
    last_sync_at: kick.checked_at || null,
    href: '/app/#/connections',
  });

  if (!owner) return card;

  card.push({
    id: 'telegram',
    title: 'تلگرام',
    state: !telegram.enabled ? 'off' : telegram.linked ? 'ok' : 'warn',
    detail: !telegram.enabled
      ? 'ربات تلگرام روی سرور تنظیم نشده'
      : telegram.linked
        ? 'متصل'
        : 'هنوز متصل نشده',
    last_sync_at: telegram.linked_at || null,
    href: '/app/#/telegram',
  });

  const donofaState = !donofa.configured
    ? 'off'
    : donofa.status === 'disconnected'
      ? 'down'
      : donofa.status === 'reconnecting'
        ? 'warn'
        : 'ok';
  card.push({
    id: 'donofa',
    title: 'Donofa',
    state: donofaState,
    detail: !donofa.configured
      ? 'کلید ثبت نشده'
      : donofa.status === 'goal_missing'
        ? 'کلید معتبر است؛ هدفی در Donofa ساخته نشده'
        : donofa.status === 'disconnected'
          ? (donofa.error || 'ارتباط برقرار نشد')
          : donofa.status === 'reconnecting'
            ? 'در حال اتصال دوباره'
            : 'متصل',
    last_sync_at: donofa.last_sync_at || null,
    href: '/app/#/connections',
  });

  return card;
}

module.exports = { parseFollowersCount, createFollowersCache, mergeRecentEvents, connectionCard, EVENT_LABELS };
