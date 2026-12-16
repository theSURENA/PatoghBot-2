// Social links: the streamer stores their Instagram, X, Telegram, YouTube
// and Discord accounts; the site builds the !insta / !x / !telegram /
// !youtube / !discord commands from them automatically. Each platform holds
// a LIST of accounts ({ label, handle, kind? }) so a streamer can register
// several accounts per platform; the first one is the primary. The legacy
// single-string shape ({ instagram: 'name' }) is migrated losslessly by
// normalizeSocial() on read (and rewritten in the DB at startup, db.js).
// Follower counts are NEVER invented here: when no real public source is
// available the dashboard shows the link and «آمار در دسترس نیست»
// (see social-stats.js for the real fetchers).

const NETWORKS = [
  { key: 'instagram', label: 'اینستاگرام', prefix: 'https://instagram.com/', commands: ['insta', 'اینستا', 'instagram', 'اینستاگرام'] },
  { key: 'x', label: 'ایکس', prefix: 'https://x.com/', commands: ['x', 'ایکس', 'توییتر', 'twitter'] },
  { key: 'telegram', label: 'تلگرام', prefix: 'https://t.me/', commands: ['telegram', 'تلگرام', 'tg'] },
  { key: 'youtube', label: 'یوتیوب', prefix: 'https://youtube.com/@', commands: ['youtube', 'یوتیوب', 'yt'] },
  // Discord has no profile-by-username URL: an account is either a server
  // invite (code or discord.gg link -> member count via the public invite
  // API) or a username entered with a leading @ (name only, no count).
  { key: 'discord', label: 'دیسکورد', prefix: 'https://discord.gg/', commands: ['discord', 'دیسکورد'] },
  // Batch 19: Twitch was missing entirely (stored handles were silently
  // dropped). Follower count comes from TwitchTracker's public summary
  // (labelled); Twitch's own API needs the streamer's OAuth.
  { key: 'twitch', label: 'توییچ', prefix: 'https://twitch.tv/', commands: ['twitch', 'توییچ'] },
];
const NETWORK_BY_KEY = Object.fromEntries(NETWORKS.map((n) => [n.key, n]));
const MAX_ACCOUNTS_PER_PLATFORM = 5;
const MAX_LABEL_LEN = 30;

const HANDLE_RE = /^[A-Za-z0-9._-]{1,60}$/;
const YOUTUBE_PATH_RE = /^(channel|c|user)\/[A-Za-z0-9._-]{1,60}$/i;
const DISCORD_INVITE_RE = /^[A-Za-z0-9-]{2,32}$/;
const DISCORD_USERNAME_RE = /^[A-Za-z0-9._]{2,32}$/;

function invalidHandle() {
  return new Error('آیدی شبکه اجتماعی معتبر نیست (فقط حروف، عدد، نقطه، _ و -)');
}

// A handle is the bare id (no @, no URL, no spaces). Returns the cleaned
// handle or '' when the input is empty; throws on an invalid handle.
// Platform-aware: YouTube also accepts channel/<id>, c/<name>, user/<name>;
// Discord is handled by cleanDiscordAccount (invite vs username).
function cleanHandle(raw, platform = '') {
  let v = String(raw ?? '').trim();
  if (!v) return '';
  if (platform === 'discord') return cleanDiscordAccount(v).handle;
  v = v.replace(/^@/, '');
  // Strip a pasted profile URL down to the handle (keep YouTube path forms).
  const urlMatch = /^(?:https?:\/\/)?(?:www\.)?(instagram\.com|x\.com|twitter\.com|t\.me|telegram\.me|youtube\.com|twitch\.tv)\/(.+)$/i.exec(v);
  if (urlMatch) {
    let rest = urlMatch[2].replace(/\/+$/, '').split(/[?#]/)[0];
    if (/youtube\.com$/i.test(urlMatch[1])) {
      rest = rest.replace(/^@/, '');
      if (YOUTUBE_PATH_RE.test(rest)) return rest;
      v = rest.split('/')[0];
    } else {
      v = rest.split('/')[0].replace(/^@/, '');
    }
  } else if (platform === 'youtube') {
    v = v.replace(/\/+$/, '').split(/[?#]/)[0];
    if (YOUTUBE_PATH_RE.test(v)) return v;
    v = v.split('/')[0];
  } else {
    v = v.replace(/\/+$/, '').split(/[/?#]/)[0];
  }
  if (!HANDLE_RE.test(v)) throw invalidHandle();
  return v;
}

// Discord entry forms:
//   discord.gg/<code> | discord.com/invite/<code> | bare <code>  -> invite
//   discord.com/users/<numeric id>                               -> user (link)
//   @<username>                                                  -> user (name only)
// A bare token is an invite code: that is what a streamer shares in chat,
// and only an invite carries a public member count.
function cleanDiscordAccount(raw) {
  const v = String(raw ?? '').trim();
  if (!v) return { label: '', handle: '', kind: 'invite' };
  const inviteUrl = /^(?:https?:\/\/)?(?:www\.)?(?:discord\.gg|discord(?:app)?\.com\/invite)\/([A-Za-z0-9-]+)\/?(?:[?#].*)?$/i.exec(v);
  if (inviteUrl) return { label: '', handle: inviteUrl[1], kind: 'invite' };
  const userUrl = /^(?:https?:\/\/)?(?:www\.)?discord(?:app)?\.com\/users\/(\d{5,25})\/?(?:[?#].*)?$/i.exec(v);
  if (userUrl) return { label: '', handle: userUrl[1], kind: 'user' };
  if (v.startsWith('@')) {
    const name = v.slice(1);
    if (!DISCORD_USERNAME_RE.test(name)) throw new Error('نام کاربری دیسکورد معتبر نیست');
    return { label: '', handle: name, kind: 'user' };
  }
  if (!DISCORD_INVITE_RE.test(v)) {
    throw new Error('دیسکورد: لینک یا کد دعوت سرور را بنویسید، یا نام کاربری را با @ شروع کنید');
  }
  return { label: '', handle: v, kind: 'invite' };
}

function cleanLabel(raw) {
  return String(raw ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, MAX_LABEL_LEN);
}

// One account from any accepted input shape: 'handle' or { label, handle }.
// Strict: throws on an invalid handle (routes turn that into a 400).
function cleanAccount(platform, raw) {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const label = cleanLabel(raw.label);
    if (platform === 'discord') {
      // Stored shape carries kind explicitly; re-derive it from the handle
      // only when the caller did not say (fresh form input).
      if (raw.kind === 'user' && raw.handle) {
        const handle = String(raw.handle).trim().replace(/^@/, '');
        if (!DISCORD_USERNAME_RE.test(handle) && !/^\d{5,25}$/.test(handle)) throw invalidHandle();
        return { label, handle, kind: 'user' };
      }
      if (raw.kind === 'invite' && raw.handle) {
        const handle = String(raw.handle).trim();
        if (!DISCORD_INVITE_RE.test(handle)) throw invalidHandle();
        return { label, handle, kind: 'invite' };
      }
      const acc = cleanDiscordAccount(raw.handle);
      return acc.handle ? { ...acc, label } : null;
    }
    const handle = cleanHandle(raw.handle, platform);
    return handle ? { label, handle } : null;
  }
  if (platform === 'discord') {
    const acc = cleanDiscordAccount(raw);
    return acc.handle ? acc : null;
  }
  const handle = cleanHandle(raw, platform);
  return handle ? { label: '', handle } : null;
}

// Lenient twin of cleanAccount for stored/legacy data: never throws, keeps
// anything that still looks like a handle, drops the rest.
function normalizeAccount(platform, raw) {
  try {
    return cleanAccount(platform, raw);
  } catch {
    return null;
  }
}

function dedupeAccounts(accounts) {
  const seen = new Set();
  const out = [];
  for (const acc of accounts) {
    if (!acc || !acc.handle) continue;
    const k = `${acc.kind || ''}:${acc.handle.toLowerCase()}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(acc);
    if (out.length >= MAX_ACCOUNTS_PER_PLATFORM) break;
  }
  return out;
}

// Strict validation for writes (PUT /settings, settings import). Accepts the
// legacy single string per platform and the new list; always returns every
// platform key. Throws with a Persian message on the first invalid entry.
function cleanSocial(input) {
  const src = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const out = {};
  for (const n of NETWORKS) {
    const raw = src[n.key];
    const list = Array.isArray(raw) ? raw : raw === undefined || raw === null || raw === '' ? [] : [raw];
    if (list.length > MAX_ACCOUNTS_PER_PLATFORM) {
      throw new Error(`برای هر شبکه حداکثر ${MAX_ACCOUNTS_PER_PLATFORM} حساب می‌توانید ثبت کنید`);
    }
    out[n.key] = dedupeAccounts(list.map((item) => cleanAccount(n.key, item)));
  }
  return out;
}

// Lossless migration/normalization for stored settings: legacy string ->
// one-element list, missing platform -> fallback (partial patches keep the
// other platforms), unknown junk -> dropped account, never a throw.
function normalizeSocial(raw, fallback = null) {
  const out = {};
  for (const n of NETWORKS) {
    const fb = fallback && typeof fallback === 'object' ? fallback[n.key] : undefined;
    const value = raw && typeof raw === 'object' && !Array.isArray(raw) && raw[n.key] !== undefined
      ? raw[n.key]
      : fb;
    const list = Array.isArray(value) ? value : value === undefined || value === null || value === '' ? [] : [value];
    out[n.key] = dedupeAccounts(list.map((item) => normalizeAccount(n.key, item)));
  }
  return out;
}

function accountUrl(platform, account) {
  if (!account || !account.handle) return null;
  if (platform === 'discord') {
    if (account.kind === 'invite') return `https://discord.gg/${account.handle}`;
    if (/^\d{5,25}$/.test(account.handle)) return `https://discord.com/users/${account.handle}`;
    return null; // username-only: Discord has no public profile URL for it
  }
  if (platform === 'youtube' && YOUTUBE_PATH_RE.test(account.handle)) {
    return `https://www.youtube.com/${account.handle}`;
  }
  const n = NETWORK_BY_KEY[platform];
  return n ? `${n.prefix}${account.handle}` : null;
}

function accountDisplay(platform, account) {
  const url = accountUrl(platform, account);
  if (url) return url;
  return account && account.handle ? `@${account.handle}` : '';
}

// Per-network view: accounts[] plus primary handle/url kept for older
// consumers (dashboard demo data, command catalog).
function socialLinks(settings) {
  const social = normalizeSocial(settings && settings.social);
  return NETWORKS.map((n) => {
    const accounts = social[n.key].map((acc) => ({
      label: acc.label || '',
      handle: acc.handle,
      ...(n.key === 'discord' ? { kind: acc.kind || 'invite' } : {}),
      url: accountUrl(n.key, acc),
    }));
    const primary = accounts[0] || null;
    return {
      key: n.key,
      label: n.label,
      handle: primary ? primary.handle : '',
      url: primary ? primary.url : null,
      accounts,
      commands: n.commands,
    };
  });
}

// No counts are invented here; real numbers are merged in by
// /api/social/stats from social-stats.js.
function socialStats(settings) {
  return socialLinks(settings).map((l) => ({
    ...l,
    accounts: l.accounts.map((a) => ({ ...a, followers: null, stats_text: null, stats_available: false, fetched_at: null })),
    followers: null,
    stats_text: null,
    stats_available: false,
    fetched_at: null,
  }));
}

// The bot's social commands: name -> reply. Only networks with a saved
// account answer. One account keeps the classic «برچسب: لینک» reply;
// several accounts are listed in the same single message (label or @handle
// first) so viewers see every account without extra commands to learn.
function socialCommandReplies(settings) {
  const out = new Map();
  for (const l of socialLinks(settings)) {
    l.accounts = l.accounts.filter(a => a.url);
    if (!l.accounts.length) continue;
    let reply;
    if (l.accounts.length === 1) {
      reply = `${l.label}: ${accountDisplay(l.key, l.accounts[0])}`;
    } else {
      const parts = l.accounts.map((a) => {
        const name = a.label || `@${a.handle}`;
        return `${name} ${accountDisplay(l.key, a)}`;
      });
      reply = `${l.label}: ${parts.join(' | ')}`;
    }
    for (const name of l.commands) out.set(name, reply);
  }
  return out;
}

function socialCommandsFor(settings) {
  return socialLinks(settings)
    .filter((l) => l.accounts.some(a => a.url))
    .map((l) => ({
      key: `social_${l.key}`,
      name: l.commands[0],
      label: l.label,
      url: l.url || accountDisplay(l.key, l.accounts[0]),
      accounts: l.accounts,
      commands: l.commands,
    }));
}

module.exports = {
  NETWORKS,
  MAX_ACCOUNTS_PER_PLATFORM,
  cleanHandle,
  cleanDiscordAccount,
  cleanAccount,
  cleanSocial,
  normalizeSocial,
  accountUrl,
  socialLinks,
  socialStats,
  socialCommandReplies,
  socialCommandsFor,
};
