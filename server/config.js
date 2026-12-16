const env = process.env;
const clean = (v) => String(v || '').trim().replace(/^['"]|['"]$/g, '');
// Hosts that must never appear in a generated link: shelved builds and
// Google-hosted preview domains (a streamer hit a Google region error
// from an ai.studio link — every link must derive from this site's host).
const isInvalidHost = (u) => /(^|\.)(freemilk\.app|l\.meta\.ai|ai\.studio)$/i.test(u);

function unwrapRedirectTarget(raw) {
  let current = clean(raw);
  for (let i = 0; i < 3 && current; i += 1) {
    try {
      const parsed = new URL(current);
      if (/^l\.meta\.ai$/i.test(parsed.hostname)) {
        const target = parsed.searchParams.get('u');
        if (!target) return '';
        current = clean(target);
        continue;
      }
    } catch {
      return current;
    }
    break;
  }
  return current;
}

function cleanUrlOverride(raw) {
  const v = unwrapRedirectTarget(raw).replace(/\/+$/, '');
  if (!v) return '';
  try {
    const parsed = new URL(v);
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.hash) return '';
    if (isInvalidHost(parsed.hostname)) return '';
    if (parsed.pathname.length > 1) parsed.pathname = parsed.pathname.replace(/\/+$/, '');
    return parsed.toString().replace(/\/+$/, '');
  } catch {
    return '';
  }
}

function sanitizeScopes(raw) {
  const parts = String(raw || '')
    .trim()
    .split(/\s+/)
    .filter((s) => s && s !== 'subscriptions:read');
  return [...new Set(parts)].join(' ');
}

const rawKickRedirectOverride = clean(env.KICK_REDIRECT_URI);
const publicUrl = cleanUrlOverride(env.PUBLIC_URL);
const kickRedirectUri = cleanUrlOverride(rawKickRedirectOverride);
const kickRedirectOverrideInvalid = Boolean(rawKickRedirectOverride && !kickRedirectUri);

// Batch 10 (user order 2026-12-12): the FIRST login requests full access —
// moderation + channel-points scopes included — so new features never need a
// re-login for more access. The app owner enabled every scope in the Kick
// developer portal; there is one login and it is the full-access one.
const REWARDS_SCOPES = 'channel:rewards:read channel:rewards:write';
const FULL_SCOPES = `user:read channel:read channel:write chat:write events:subscribe moderation:chat_message:manage moderation:ban ${REWARDS_SCOPES} streamkey:read kicks:read ads:read ads:write`;
const DEFAULT_SCOPES = FULL_SCOPES;
const MODERATION_SCOPES = FULL_SCOPES;
const MINIMAL_SCOPES = 'user:read channel:read';

module.exports = {
  port: Number(env.PORT) || 3000,
  // Uses configured PUBLIC_URL if explicitly set, otherwise request-derived origin in routes/QR.
  publicUrl,
  dbPath: env.DB_PATH || './data/patoghbot.db',
  adminKey: env.ADMIN_KEY || '',
  // Secret for the signed pb_oauth login-state cookie (server/oauth-state.js).
  // Optional: falls back to ADMIN_KEY, then KICK_CLIENT_SECRET.
  oauthStateSecret: clean(env.OAUTH_STATE_SECRET),
  kick: {
    clientId: clean(env.KICK_CLIENT_ID),
    clientSecret: clean(env.KICK_CLIENT_SECRET),
    redirectUri: kickRedirectUri,
    redirectOverrideInvalid: kickRedirectOverrideInvalid,
    redirectRawOverride: kickRedirectOverrideInvalid ? rawKickRedirectOverride.slice(0, 200) : '',
    authUrl: 'https://id.kick.com/oauth/authorize',
    tokenUrl: 'https://id.kick.com/oauth/token',
    apiBase: 'https://api.kick.com',
    // Always the full set: a stale KICK_SCOPES env from before batch 10 must
    // not silently shrink the first-login grant back to the basic five.
    scopes: sanitizeScopes(`${clean(env.KICK_SCOPES)} ${FULL_SCOPES}`),
    fullScopes: FULL_SCOPES,
    basicScopes: DEFAULT_SCOPES,
    moderationScopes: MODERATION_SCOPES,
    rewardsScopes: REWARDS_SCOPES,
    minimalScopes: MINIMAL_SCOPES,
  },
  donofa: {
    // Inside Iran api.donofa.ir, outside Iran api.donofa.com (both answer the
    // same v2 API); override with DONOFA_API_BASE when the deploy needs it.
    base: cleanUrlOverride(env.DONOFA_API_BASE) || 'https://api.donofa.ir',
    wsUrl: 'wss://ws.donofa.com/app/AF5Ed2JK',
  },
  telegram: {
    token: env.TELEGRAM_BOT_TOKEN || '',
    miniAppUrl: cleanUrlOverride(env.TELEGRAM_MINI_APP_URL),
  },
};
