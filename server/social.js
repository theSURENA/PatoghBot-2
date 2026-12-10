// Round-4 §9 — social links: the streamer stores their Instagram, X,
// Telegram and YouTube ids; the site builds the !insta / !x / !telegram /
// !youtube commands from them automatically. Follower counts are NEVER
// invented here: when no real public source is available the dashboard
// shows the link and «آمار در دسترس نیست» (see socialStats()).
const { getSettings } = require('./channels');

const NETWORKS = [
  { key: 'instagram', label: 'اینستاگرام', prefix: 'https://instagram.com/', commands: ['insta', 'اینستا'] },
  { key: 'x', label: 'ایکس', prefix: 'https://x.com/', commands: ['x', 'ایکس'] },
  { key: 'telegram', label: 'تلگرام', prefix: 'https://t.me/', commands: ['telegram', 'تلگرام'] },
  { key: 'youtube', label: 'یوتیوب', prefix: 'https://youtube.com/@', commands: ['youtube', 'یوتیوب'] },
];

const HANDLE_RE = /^[A-Za-z0-9._-]{1,60}$/;

// A handle is the bare id (no @, no URL, no spaces). Returns the cleaned
// handle or '' when the input is empty; throws on an invalid handle.
function cleanHandle(raw) {
  let v = String(raw ?? '').trim().replace(/^@/, '');
  if (!v) return '';
  for (const n of NETWORKS) {
    if (v.toLowerCase().startsWith(n.prefix)) v = v.slice(n.prefix.length);
  }
  v = v.replace(/\/+$/, '').split(/[/?#]/)[0];
  if (!HANDLE_RE.test(v)) throw new Error('آیدی شبکه اجتماعی معتبر نیست (فقط حروف، عدد، نقطه، _ و -)');
  return v;
}

function cleanSocial(input) {
  const src = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const out = {};
  for (const n of NETWORKS) out[n.key] = cleanHandle(src[n.key]);
  return out;
}

function socialLinks(settings) {
  const social = (settings && settings.social) || {};
  return NETWORKS.map((n) => {
    const handle = String(social[n.key] || '').trim();
    return { key: n.key, label: n.label, handle, url: handle ? `${n.prefix}${handle}` : null, commands: n.commands };
  });
}

// No public follower-count source is wired: never invent a number. The
// dashboard renders the link + «آمار در دسترس نیست» for every network.
function socialStats(settings) {
  return socialLinks(settings).map((l) => ({ ...l, followers: null, stats_available: false }));
}

// The bot's social commands: name -> reply. Only networks with a saved id
// answer; a missing id stays silent (the command is not listed either).
function socialCommandReplies(settings) {
  const out = new Map();
  for (const l of socialLinks(settings)) {
    if (!l.url) continue;
    for (const name of l.commands) out.set(name, `${l.label}: ${l.url}`);
  }
  return out;
}

function socialCommandsFor(settings) {
  return socialLinks(settings)
    .filter((l) => l.url)
    .map((l) => ({ key: `social_${l.key}`, name: l.commands[0], label: l.label, url: l.url, commands: l.commands }));
}

module.exports = { NETWORKS, cleanHandle, cleanSocial, socialLinks, socialStats, socialCommandReplies, socialCommandsFor };
