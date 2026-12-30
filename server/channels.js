const db = require('./db');
const adminStore = require('./admin-store');
const { DEFAULT_FILTERS, parseFilters } = require('./moderation-filter');
const socialModule = require('./social');
const knownBots = require('./known-bots');

const DAY = 86400e3;
const DEFAULT_FEATURES = {
  greeting: true,
  filters: true,
  timers: true,
  donofa_thanks: true,
  loyalty: true,
  raffles_polls: true,
  live_rates: true,
  song_queue: true,
  // Batch 14 (BotRix-style engagement).
  point_drops: true,
  predictions: true,
  viewer_queue: true,
};
const CHANNEL_STANDALONE_FEATURES = new Set(['song_queue', 'telegram_bot', 'ai_support', 'tts']);
const DEFAULT_SETTINGS = {
  prefix: '!',
  bot_name: 'PatoghBot',
  greeting: '',
  banned_words: [],
  muted: false,
  bot_enabled: true,
  features: DEFAULT_FEATURES,
  admin_disabled_features: [],
  stream_safe: false,
  streamer_usernames: [],
  presence_coins: 5,
  presence_interval_min: 5,
  daily_bonus: 0,
  // Social accounts: a list of { label, handle } per platform (first =
  // primary); empty list means unset. Legacy single strings migrate via
  // social.normalizeSocial (see server/social.js).
  social: { instagram: [], x: [], telegram: [], youtube: [], discord: [], twitch: [] },
  cockpit_layout: { hidden: [], chat_wide: false },
  moderation_filters: DEFAULT_FILTERS,
  builtin_overrides: {},
  bot_proof_sent_at: 0,
  // First-login onboarding tour: epoch ms of its one showing (0 = never).
  onboarding_tour_seen_at: 0,
  // Batch 12: YouTube song queue. mode: where audio plays —
  // 'browser' (OBS Browser Source), 'site' (dashboard/cockpit player),
  // 'both' (either may claim; still one active player), 'off'.
  song: {
    mode: 'site',
    max_duration_sec: 600,
    queue_cap: 50,
    per_user_limit: 3,
    user_cooldown_sec: 30,
    skip_votes_needed: 3,
    show_card: true,
    card_position: 'bottom-right',
    video_visible: false,
    youtube_enabled: false,
  },
};

const SONG_MODES = ['browser', 'site', 'both', 'off'];
const SONG_CARD_POSITIONS = ['bottom-right', 'bottom-left', 'top-right', 'top-left'];
function normalizeSongSettings(raw) {
  const base = DEFAULT_SETTINGS.song;
  const s = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const int = (v, fallback, min, max) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };
  return {
    mode: SONG_MODES.includes(s.mode) ? s.mode : base.mode,
    max_duration_sec: int(s.max_duration_sec, base.max_duration_sec, 60, 3600),
    queue_cap: int(s.queue_cap, base.queue_cap, 1, 200),
    per_user_limit: int(s.per_user_limit, base.per_user_limit, 1, 20),
    user_cooldown_sec: int(s.user_cooldown_sec, base.user_cooldown_sec, 0, 600),
    skip_votes_needed: int(s.skip_votes_needed, base.skip_votes_needed, 1, 50),
    show_card: s.show_card !== false,
    card_position: SONG_CARD_POSITIONS.includes(s.card_position) ? s.card_position : base.card_position,
    video_visible: s.video_visible === true,
    youtube_enabled: s.youtube_enabled === true,
  };
}
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit' });

// Days are counted in Tehran time (UTC+03:30, no DST).
const dayKey = (ts = Date.now()) => dayFormat.format(new Date(ts));
const dayStart = (ts = Date.now()) => Date.parse(`${dayKey(ts)}T00:00:00+03:30`);

// Kick timestamps -> epoch ms (batch 7). Kick sends ISO with an offset
// ("2026-12-11T17:26:56+00:00"); a naive "YYYY-MM-DD HH:mm:ss" must be
// read as UTC (Kick's source zone), never as this server's local zone
// (FRA) — Date.parse on a naive string would shift the stored epoch by
// the server offset and every client would then show a wrong chat clock,
// however correctly it formats in the viewer's device timezone. Clients
// always receive epoch ms and format device-locally.
function parseKickTime(v) {
  if (v === null || v === undefined || v === '') return NaN;
  if (typeof v === 'number' || /^\d{9,16}$/.test(String(v).trim())) {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return NaN;
    return n < 1e12 ? n * 1000 : n;
  }
  const str = String(v).trim();
  const naive = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)$/.exec(str);
  return Date.parse(naive ? `${naive[1]}T${naive[2]}Z` : str);
}

function parseFeatures(raw, fallback = DEFAULT_FEATURES) {
  const base = { ...DEFAULT_FEATURES, ...(fallback || {}) };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const out = {};
  for (const k of Object.keys(DEFAULT_FEATURES)) {
    out[k] = raw[k] === undefined ? base[k] : raw[k] === true;
  }
  return out;
}

function parseAdminDisabled(raw) {
  if (!Array.isArray(raw)) return [];
  return [...new Set(raw.map((k) => String(k || '').trim()).filter(Boolean))];
}

function isBotEnabled(settings) {
  if (!adminStore.isFlagEnabled('kick_chat_bot')) return false;
  if (Array.isArray(settings?.admin_disabled_features) && settings.admin_disabled_features.includes('kick_chat_bot')) return false;
  if (!settings) return true;
  return settings.bot_enabled !== false && settings.muted !== true;
}

function isFeatureEnabled(settings, key) {
  if (!adminStore.isFlagEnabled(key)) return false;
  if (Array.isArray(settings?.admin_disabled_features) && settings.admin_disabled_features.includes(key)) return false;
  if (!CHANNEL_STANDALONE_FEATURES.has(key) && !isBotEnabled(settings)) return false;
  return settings?.features?.[key] !== false;
}

function getChannel(id) {
  return db.prepare('SELECT * FROM channels WHERE id = ?').get(id) || null;
}

function publicChannel(row) {
  return { id: row.id, slug: row.slug, username: row.username, plan: row.plan };
}

// Social shape/migration lives in social.js (list per platform, legacy
// single string -> one-element list). Kept exported for existing callers.
const normalizeSocial = socialModule.normalizeSocial;

function readSettings(id) {
  const row = db.prepare('SELECT settings FROM channels WHERE id = ?').get(id);
  if (!row) {
    return {
      settings: {
        ...DEFAULT_SETTINGS,
        features: { ...DEFAULT_FEATURES },
        admin_disabled_features: [],
        moderation_filters: parseFilters(undefined),
        social: socialModule.normalizeSocial(null),
      },
      error: 'کانال پیدا نشد',
    };
  }
  try {
    const stored = JSON.parse(row.settings || '{}');
    // A pairing code proves chat delivery, never the role of the bot.
    if (stored?.bot_mod_method === 'code') {
      stored.bot_mod_status = 'unknown';
      stored.bot_setup_pending = true;
      delete stored.bot_mod_method;
      delete stored.bot_verified_at;
    }
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) {
      return {
        settings: {
          ...DEFAULT_SETTINGS,
          features: { ...DEFAULT_FEATURES },
          admin_disabled_features: [],
          moderation_filters: parseFilters(undefined),
          social: socialModule.normalizeSocial(null),
        },
        error: 'ساختار تنظیمات ذخیره شده معتبر نیست',
      };
    }
    if (stored.bot_mod_id && stored.bot_mod_status === 'verified') {
      const current = db.prepare('SELECT kick_user_id,username,access_token FROM bot_account WHERE id=1').get();
      if (current && (knownBots.botIdentityProblem(current,id) || Number(current.kick_user_id)!==stored.bot_mod_id)) {
        stored.bot_mod_status = 'unknown';
        stored.bot_setup_pending = true;
      }
    }
    const merged = {
      ...DEFAULT_SETTINGS,
      ...stored,
      features: parseFeatures(stored.features),
      admin_disabled_features: parseAdminDisabled(stored.admin_disabled_features),
      moderation_filters: parseFilters(stored.moderation_filters),
      social: normalizeSocial(stored.social),
      song: normalizeSongSettings(stored.song),
      presence_coins: [5, 10].includes(Number(stored.presence_coins)) ? Number(stored.presence_coins) : 5,
      presence_interval_min: [5, 10].includes(Number(stored.presence_interval_min)) ? Number(stored.presence_interval_min) : 5,
    };
    if (stored.bot_enabled !== undefined && stored.muted === undefined) {
      merged.muted = stored.bot_enabled === false;
      merged.bot_enabled = stored.bot_enabled !== false;
    } else if (stored.muted !== undefined && stored.bot_enabled === undefined) {
      merged.muted = stored.muted === true;
      merged.bot_enabled = !merged.muted;
    } else {
      merged.muted = merged.muted === true || merged.bot_enabled === false;
      merged.bot_enabled = !merged.muted;
    }
    return { settings: merged, error: null };
  } catch {
    return {
      settings: {
        ...DEFAULT_SETTINGS,
        features: { ...DEFAULT_FEATURES },
        admin_disabled_features: [],
        moderation_filters: parseFilters(undefined),
        social: socialModule.normalizeSocial(null),
      },
      error: 'تنظیمات بارگذاری نشد، دوباره تلاش کنید',
    };
  }
}

function getSettings(id) {
  return readSettings(id).settings;
}

function updateSettings(id, patch) {
  const current = readSettings(id);
  if (current.error) throw new Error(current.error);
  const cleanPatch = { ...patch };
  if (cleanPatch.features !== undefined) {
    cleanPatch.features = parseFeatures(cleanPatch.features, current.settings.features);
  }
  if (cleanPatch.admin_disabled_features !== undefined) {
    cleanPatch.admin_disabled_features = parseAdminDisabled(cleanPatch.admin_disabled_features);
  }
  if (cleanPatch.social !== undefined) {
    cleanPatch.social = normalizeSocial(cleanPatch.social, current.settings.social);
  }
  if (cleanPatch.song !== undefined) {
    cleanPatch.song = normalizeSongSettings({ ...current.settings.song, ...(cleanPatch.song || {}) });
  }
  if (cleanPatch.bot_enabled !== undefined) {
    cleanPatch.bot_enabled = cleanPatch.bot_enabled === true;
    cleanPatch.muted = !cleanPatch.bot_enabled;
  } else if (cleanPatch.muted !== undefined) {
    cleanPatch.muted = cleanPatch.muted === true;
    cleanPatch.bot_enabled = !cleanPatch.muted;
  }
  const next = { ...current.settings, ...cleanPatch };
  db.prepare('UPDATE channels SET settings = ? WHERE id = ?').run(JSON.stringify(next), id);
  return next;
}

function setChannelAdminFeature(channelId, featureKey, enabled) {
  const cur = getSettings(channelId);
  const disabled = new Set(cur.admin_disabled_features || []);
  if (enabled) disabled.delete(featureKey);
  else disabled.add(featureKey);
  return updateSettings(channelId, { admin_disabled_features: [...disabled] });
}

const NEVER_STREAMER_SLUGS = new Set(['thesurena', 'aghayekhamseh']);
function recordKnownStreamer(kickUserId, slug, username) {
  // Known bots and owner-excluded accounts are never streamers.
  if (knownBots.isKnownBotUsername(slug) || knownBots.isKnownBotUsername(username)) return;
  if (NEVER_STREAMER_SLUGS.has(String(slug || '').trim().toLowerCase())) return;
  if (NEVER_STREAMER_SLUGS.has(String(username || '').trim().toLowerCase())) return;
  const id = Number(kickUserId);
  if (!Number.isSafeInteger(id) || id <= 0) return;
  const cleanSlug = String(slug || username || id).trim().slice(0, 80);
  const cleanName = String(username || slug || id).trim().slice(0, 80);
  const now = Date.now();
  db.prepare(`INSERT INTO known_streamers (kick_user_id, slug, username, first_seen, last_seen)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(kick_user_id) DO UPDATE SET slug = excluded.slug, username = excluded.username, last_seen = excluded.last_seen`)
    .run(id, cleanSlug, cleanName, now, now);
}

function isKnownStreamer(kickUserId, username) {
  if (knownBots.isKnownBotUsername(username)) return false;
  if (NEVER_STREAMER_SLUGS.has(String(username || '').trim().replace(/^@/, '').toLowerCase())) return false;
  const id = Number(kickUserId);
  const cleanName = String(username || '').trim().replace(/^@/, '').toLowerCase();
  if (Number.isSafeInteger(id) && id > 0) {
    const byId = db.prepare('SELECT 1 FROM known_streamers WHERE kick_user_id = ?').get(id);
    if (byId) return true;
  }
  if (cleanName) {
    const byName = db.prepare('SELECT 1 FROM known_streamers WHERE LOWER(slug) = ? OR LOWER(username) = ? LIMIT 1').get(cleanName, cleanName);
    if (byName) return true;
  }
  return false;
}

function setChatroomId(channelId, rawId) {
  const cid = Number(rawId);
  if (!Number.isSafeInteger(cid) || cid <= 0) return null;
  const row = db.prepare('SELECT id FROM channels WHERE id = ?').get(channelId);
  if (!row) return null;
  db.prepare('UPDATE channels SET chatroom_id = ? WHERE id = ?').run(cid, channelId);
  return cid;
}

try { db.prepare("DELETE FROM known_streamers WHERE LOWER(slug) IN ('thesurena','aghayekhamseh') OR LOWER(username) IN ('thesurena','aghayekhamseh')").run(); } catch { /* table may not exist in unit DBs */ }
module.exports = {
  DAY,
  DEFAULT_FEATURES,
  dayKey,
  dayStart,
  parseKickTime,
  parseFeatures,
  normalizeSocial,
  normalizeSongSettings,
  isBotEnabled,
  isFeatureEnabled,
  getChannel,
  publicChannel,
  getSettings,
  readSettings,
  updateSettings,
  setChannelAdminFeature,
  setChatroomId,
  recordKnownStreamer,
  isKnownStreamer,
};
