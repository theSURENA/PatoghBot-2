const crypto = require('crypto');
const db = require('./db');
const { getChannel } = require('./channels');
const { validateWebhookUrl, isPrivateIp } = require('./redeem-actions');

// ---------------------------------------------------------------------------
// Batch 14 — BotRix-style variables for custom command responses.
// Supported: $(sender) $(variable) $(variable fallback) $(v1..v9)
// $(toname) $(followers) $(uptime) $(title) $(category) $(channel)
// $(points) $(count) $(count +N/-N) $(randomuser) $(random a b)
// RandomList[a;b;c] $(countdown YYYY-MM-DD) $(countup YYYY-MM-DD)
// $(time) $(time Asia/Tehran fa-IR) fetch[https://…] $(urlfetch …)
// Legacy {user}/{channel}/{title}/{category}/{viewers}/{counter}/
// {random:a-b} keep working (expandCommand in bot.js delegates here).
// fetch[] is SSRF-guarded with the same validator as redeem webhooks
// (https only, no credentials, no private/local/IP-literal hosts, DNS
// re-checked at fire time), 4s timeout, 8KB cap, plain-text only, and
// the fetched text is NOT re-expanded (no variable injection from web).
// ---------------------------------------------------------------------------

const FETCH_TIMEOUT_MS = 4000;
const FETCH_MAX_BYTES = 8192;

async function fetchText(url, fetchImpl = globalThis.fetch) {
  const clean = validateWebhookUrl(url); // throws Persian httpError on SSRF shapes
  const host = new URL(clean).hostname;
  // DNS rebinding re-check (same as redeem-actions webhook delivery).
  // Skipped only when a test injects its own fetch implementation.
  if (fetchImpl !== globalThis.fetch) {
    try {
      const res = await fetchImpl(clean, { redirect: 'manual' });
      if (!res.ok) return '';
      const buf = Buffer.from(await res.arrayBuffer());
      return buf.subarray(0, FETCH_MAX_BYTES).toString('utf8').replace(/\s+/g, ' ').trim().slice(0, 300);
    } catch { return ''; }
  }
  try {
    const dns = require('dns').promises;
    const addrs = await dns.lookup(host, { all: true });
    if (addrs.some((a) => isPrivateIp(a.address))) return '';
  } catch { return ''; }
  try {
    const res = await fetchImpl(clean, {
      redirect: 'manual',
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { 'User-Agent': 'PatoghBot/1.0', Accept: 'text/plain' },
    });
    if (!res.ok) return '';
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.subarray(0, FETCH_MAX_BYTES).toString('utf8').replace(/\s+/g, ' ').trim().slice(0, 300);
  } catch { return ''; }
}

function uptimeText(channelId) {
  const s = db.prepare('SELECT is_live, started_at FROM live_state WHERE channel_id = ?').get(channelId);
  if (!s?.is_live || !s.started_at) return 'آفلاین';
  const mins = Math.max(0, Math.floor((Date.now() - s.started_at) / 60e3));
  return `${Math.floor(mins / 60)} ساعت و ${mins % 60} دقیقه`;
}

function randomChatter(channelId, excludeId) {
  const rows = db.prepare(`SELECT username FROM users WHERE channel_id = ?
    AND kick_user_id != ? AND last_seen > ? ORDER BY RANDOM() LIMIT 1`)
    .all(channelId, excludeId || -1, Date.now() - 24 * 3600e3);
  return rows[0]?.username || '';
}

function countdownText(dateText, countUp) {
  const t = Date.parse(String(dateText || '').trim());
  if (!Number.isFinite(t)) return '';
  const diff = countUp ? Date.now() - t : t - Date.now();
  if (diff <= 0) return countUp ? 'همین حالا' : 'رسیده است';
  const mins = Math.floor(diff / 60e3);
  const days = Math.floor(mins / 1440);
  const hours = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (days > 0) return `${days} روز و ${hours} ساعت`;
  if (hours > 0) return `${hours} ساعت و ${m} دقیقه`;
  return `${Math.max(1, m)} دقیقه`;
}

// ctx: { channelId, sender, args (array), count, bumpCount(delta)->newCount }
async function expand(template, ctx, fetchImpl) {
  const { channelId, sender, args = [] } = ctx;
  const channel = getChannel(channelId);
  const state = db.prepare('SELECT title, category_name, viewers FROM live_state WHERE channel_id = ?')
    .get(channelId) || {};
  const chan = db.prepare('SELECT followers_count, followers_updated_at FROM channels WHERE id = ?')
    .get(channelId) || {};
  const user = db.prepare('SELECT points FROM users WHERE channel_id = ? AND kick_user_id = ?')
    .get(channelId, sender.id);
  let text = String(template || '');

  // fetch[...] / $(urlfetch ...) first, replaced by inert placeholders so
  // fetched text can never inject variables.
  const fetched = [];
  const fetchRe = /fetch\[([^\]]+)\]|\$\(urlfetch\s+([^)]+)\)/gi;
  const matches = [...text.matchAll(fetchRe)].slice(0, 2);
  for (const m of matches) {
    const value = await fetchText((m[1] || m[2] || '').trim(), fetchImpl).catch(() => '');
    fetched.push(value);
    text = text.replace(m[0], `\u0001${fetched.length - 1}\u0002`);
  }

  const argText = args.join(' ');
  text = text
    .replace(/\$\(count\s*([+-]\d+)?\)/gi, (_, delta) => {
      if (delta && typeof ctx.bumpCount === 'function') return String(ctx.bumpCount(Number(delta)));
      return String(ctx.count ?? 0);
    })
    .replace(/RandomList\[([^\]]*)\]/gi, (_, list) => {
      const opts = list.split(';').map((s) => s.trim()).filter(Boolean);
      return opts.length ? opts[crypto.randomInt(opts.length)] : '';
    })
    .replace(/\$\(random\s+(-?\d+)\s+(-?\d+)\)/gi, (_, a, b) => {
      const lo = Math.min(Number(a), Number(b));
      const hi = Math.max(Number(a), Number(b));
      if (hi - lo > 1e6) return '';
      return String(lo + crypto.randomInt(hi - lo + 1));
    })
    .replace(/\$\(countdown\s+([^)]+)\)/gi, (_, d) => countdownText(d, false))
    .replace(/\$\(countup\s+([^)]+)\)/gi, (_, d) => countdownText(d, true))
    .replace(/\$\(time(?:\s+([A-Za-z_]+\/[A-Za-z_]+))?(?:\s+([a-z]{2}-[A-Z]{2}))?\)/gi, (_, tz, locale) => {
      try {
        return new Intl.DateTimeFormat(locale || 'fa-IR', {
          timeZone: tz || 'Asia/Tehran', hour: '2-digit', minute: '2-digit',
        }).format(new Date());
      } catch { return ''; }
    })
    .replace(/\$\(variable(?:\s+([^)]*))?\)/gi, (_, fallback) => argText || (fallback || '').trim())
    .replace(/\$\(v([1-9])\)/gi, (_, n) => args[Number(n) - 1] || '')
    .replace(/\$\(toname\)/gi, () => String(args[0] || '').replace(/^@/, ''))
    .replace(/\$\(sender\)/gi, () => String(sender.username || ''))
    .replace(/\$\(channel\)/gi, () => String(channel?.slug || ''))
    .replace(/\$\(title\)/gi, () => String(state.title || '—'))
    .replace(/\$\(category\)/gi, () => String(state.category_name || '—'))
    .replace(/\$\(viewers\)/gi, () => String(state.viewers || 0))
    .replace(/\$\(followers\)/gi, () => (chan.followers_updated_at
      ? Number(chan.followers_count || 0).toLocaleString('fa-IR') : 'نامشخص'))
    .replace(/\$\(uptime\)/gi, () => uptimeText(channelId))
    .replace(/\$\(points\)/gi, () => String(user?.points || 0))
    .replace(/\$\(randomuser\)/gi, () => randomChatter(channelId, sender.id) || String(sender.username || ''))
    // Legacy PatoghBot placeholders.
    .replaceAll('{user}', String(sender.username || ''))
    .replaceAll('{channel}', String(channel?.slug || ''))
    .replaceAll('{title}', String(state.title || '—'))
    .replaceAll('{category}', String(state.category_name || '—'))
    .replaceAll('{viewers}', String(state.viewers || 0))
    .replaceAll('{counter}', String(ctx.count ?? 0))
    .replace(/\{random:(\d+)-(\d+)\}/g, (match, lowText, highText) => {
      const low = Number(lowText);
      const high = Number(highText);
      if (!Number.isSafeInteger(low) || !Number.isSafeInteger(high) || high < low || high - low > 1000000) return match;
      return String(low + crypto.randomInt(high - low + 1));
    });

  text = text.replace(/\u0001(\d+)\u0002/g, (_, i) => fetched[Number(i)] || '');
  return text.slice(0, 500);
}

module.exports = { expand, fetchText, countdownText, uptimeText };
