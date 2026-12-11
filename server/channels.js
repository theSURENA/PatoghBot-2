const db = require('./db');
const adminStore = require('./admin-store');
const { DEFAULT_FILTERS, parseFilters } = require('./moderation-filter');
const socialModule = require('./social');

const DAY = 86400e3;
const DEFAULT_FEATURES = {
  greeting: true,
  filters: true,
  timers: true,
  donofa_thanks: true,
  loyalty: true,
  raffles_polls: true,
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
  // Social accounts: a list of { label, handle } per platform (first =
  // primary); empty list means unset. Legacy single strings migrate via
  // social.normalizeSocial (see server/social.js).
  social: { instagram: [], x: [], telegram: [], youtube: [], discord: [] },
  cockpit_layout: { hidden: [], chat_wide: false },
  moderation_filters: DEFAULT_FILTERS,
  builtin_overrides: {},
  bot_proof_sent_at: 0,
};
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
    const merged = {
      ...DEFAULT_SETTINGS,
      ...stored,
      features: parseFeatures(stored.features),
      admin_disabled_features: parseAdminDisabled(stored.admin_disabled_features),
      moderation_filters: parseFilters(stored.moderation_filters),
      social: normalizeSocial(stored.social),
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

function recordKnownStreamer(kickUserId, slug, username) {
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

module.exports = {
  DAY,
  DEFAULT_FEATURES,
  dayKey,
  dayStart,
  parseKickTime,
  parseFeatures,
  normalizeSocial,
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
