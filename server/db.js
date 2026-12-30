const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const config = require('./config');
const social = require('./social');

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true, mode: 0o700 });

// Keep token-bearing SQLite data private on disk too. New WAL/SHM files
// inherit the private DB mode; restrict existing sidecars on a restart.
// A shared-host ownership mismatch warns without silently disabling the
// already working database. The host operator still must fix ownership.
function restrictStorage(file) {
  let fd;
  try {
    fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
    const st = fs.fstatSync(fd);
    if (!st.isFile()) throw new Error('Expected a regular database file');
    if (st.mode & 0o077) fs.fchmodSync(fd, 0o600);
  } catch (error) {
    if (error.code !== 'ENOENT') console.warn('[database] Could not restrict a data-file permission; check database ownership and mode on the host.');
  } finally { if (fd !== undefined) fs.closeSync(fd); }
}
if (config.dbPath !== ':memory:') restrictStorage(config.dbPath);
const db = new Database(config.dbPath);
if (config.dbPath !== ':memory:') restrictStorage(config.dbPath);
db.pragma('journal_mode = WAL');
if (config.dbPath !== ':memory:') {
  restrictStorage(config.dbPath + '-wal');
  restrictStorage(config.dbPath + '-shm');
}
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS channels (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL,
  username TEXT NOT NULL,
  plan TEXT NOT NULL DEFAULT 'free',
  plan_expires_at INTEGER,
  pro_claimed_at INTEGER,
  access_token TEXT,
  refresh_token TEXT,
  token_expires_at INTEGER,
  settings TEXT NOT NULL DEFAULT '{}',
  scopes TEXT,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS bot_account (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  kick_user_id INTEGER NOT NULL,
  username TEXT NOT NULL,
  access_token TEXT,
  refresh_token TEXT,
  token_expires_at INTEGER,
  scopes TEXT,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  -- No REFERENCES clause on purpose: a moderator who has not picked a
  -- channel yet logs in with channel_id 0 (routes.js OAuth callback), and
  -- 0 is not a channel row — the old FK made multi-channel moderator
  -- login fail with SQLITE_CONSTRAINT_FOREIGNKEY.
  channel_id INTEGER NOT NULL,
  role TEXT NOT NULL DEFAULT 'owner',
  kick_user_id INTEGER,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS moderators (
  channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  kick_user_id INTEGER NOT NULL,
  username TEXT NOT NULL,
  access_token TEXT,
  refresh_token TEXT,
  token_expires_at INTEGER,
  added_at INTEGER NOT NULL,
  PRIMARY KEY (channel_id, kick_user_id)
);
CREATE TABLE IF NOT EXISTS oauth_states (
  state TEXT PRIMARY KEY,
  verifier TEXT NOT NULL,
  role TEXT NOT NULL,
  redirect TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS oauth_failures (
  id TEXT PRIMARY KEY,
  error_code TEXT NOT NULL,
  error_description TEXT NOT NULL,
  fail_stage TEXT,
  provider_side INTEGER NOT NULL DEFAULT 0,
  redirect_uri TEXT,
  state_diag TEXT,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS qr_codes (
  code TEXT PRIMARY KEY,
  channel_id INTEGER,
  poll_token TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS users (
  channel_id INTEGER NOT NULL,
  kick_user_id INTEGER NOT NULL,
  username TEXT NOT NULL,
  color TEXT,
  points INTEGER NOT NULL DEFAULT 0,
  experience INTEGER NOT NULL DEFAULT 0,
  streak_days INTEGER NOT NULL DEFAULT 0,
  streak_day TEXT,
  watch_tickets INTEGER NOT NULL DEFAULT 0,
  watch_minutes INTEGER NOT NULL DEFAULT 0,
  watch_progress_ms INTEGER NOT NULL DEFAULT 0,
  first_seen INTEGER NOT NULL,
  last_seen INTEGER NOT NULL,
  returned_at INTEGER,
  PRIMARY KEY (channel_id, kick_user_id)
);
CREATE INDEX IF NOT EXISTS users_points ON users(channel_id, points DESC);
CREATE TABLE IF NOT EXISTS point_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id INTEGER NOT NULL,
  kick_user_id INTEGER NOT NULL,
  delta INTEGER NOT NULL,
  type TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS point_transactions_user ON point_transactions(channel_id, kick_user_id, id DESC);
CREATE TABLE IF NOT EXISTS reward_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  cost_points INTEGER NOT NULL CHECK (cost_points > 0),
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS reward_items_channel ON reward_items(channel_id, enabled, id);
CREATE TABLE IF NOT EXISTS reward_redemptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  reward_id INTEGER NOT NULL,
  kick_user_id INTEGER NOT NULL,
  username TEXT NOT NULL,
  reward_name TEXT NOT NULL,
  cost_points INTEGER NOT NULL CHECK (cost_points > 0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'fulfilled', 'cancelled')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS reward_redemptions_channel ON reward_redemptions(channel_id, id DESC);
CREATE TABLE IF NOT EXISTS stream_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id INTEGER NOT NULL,
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  peak_viewers INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS session_participants (
  session_id INTEGER NOT NULL,
  kick_user_id INTEGER NOT NULL,
  PRIMARY KEY (session_id, kick_user_id)
);
CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  channel_id INTEGER NOT NULL,
  sender_id INTEGER NOT NULL,
  username TEXT NOT NULL,
  color TEXT,
  badges TEXT NOT NULL DEFAULT '[]',
  content TEXT NOT NULL,
  reply_to_id TEXT,
  reply_to_username TEXT,
  reply_to_content TEXT,
  flagged INTEGER NOT NULL DEFAULT 0,
  flag_reason TEXT,
  pinned INTEGER NOT NULL DEFAULT 0,
  deleted INTEGER NOT NULL DEFAULT 0,
  is_command INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS chat_by_sender ON chat_messages(channel_id,sender_id,deleted);
CREATE INDEX IF NOT EXISTS chat_channel_time ON chat_messages(channel_id, created_at);
CREATE TABLE IF NOT EXISTS commands (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  response TEXT NOT NULL,
  aliases TEXT NOT NULL DEFAULT '[]',
  enabled INTEGER NOT NULL DEFAULT 1,
  cooldown_sec INTEGER NOT NULL DEFAULT 10,
  user_cooldown_sec INTEGER NOT NULL DEFAULT 0,
  required_role TEXT NOT NULL DEFAULT 'all',
  live_only INTEGER NOT NULL DEFAULT 0,
  uses INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  UNIQUE (channel_id, name)
);
CREATE TABLE IF NOT EXISTS timers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  message TEXT NOT NULL,
  interval_sec INTEGER NOT NULL DEFAULT 900,
  enabled INTEGER NOT NULL DEFAULT 1,
  last_sent INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS foreign_keys (channel_id INTEGER PRIMARY KEY REFERENCES channels(id) ON DELETE CASCADE, hash TEXT UNIQUE NOT NULL);
CREATE TABLE IF NOT EXISTS donations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id INTEGER NOT NULL,
  external_id TEXT NOT NULL,
  donor TEXT NOT NULL,
  amount INTEGER NOT NULL,
  message TEXT,
  created_at INTEGER NOT NULL,
  goal_id TEXT,
  UNIQUE (channel_id, external_id)
);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id INTEGER NOT NULL,
  type TEXT NOT NULL,
  username TEXT,
  amount INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS events_channel_type ON events(channel_id, type, created_at);
CREATE TABLE IF NOT EXISTS songs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  requested_by TEXT,
  status TEXT NOT NULL DEFAULT 'queued',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS live_state (
  channel_id INTEGER PRIMARY KEY,
  is_live INTEGER NOT NULL DEFAULT 0,
  title TEXT,
  category_id INTEGER,
  category_name TEXT,
  category_thumb TEXT,
  viewers INTEGER NOT NULL DEFAULT 0,
  started_at INTEGER,
  updated_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS recent_categories (
  channel_id INTEGER NOT NULL,
  category_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  thumb TEXT,
  use_count INTEGER NOT NULL DEFAULT 1,
  used_at INTEGER NOT NULL,
  PRIMARY KEY (channel_id, category_id)
);
CREATE TABLE IF NOT EXISTS favorite_categories (
  channel_id INTEGER NOT NULL,
  category_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  thumb TEXT,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (channel_id, category_id)
);
CREATE TABLE IF NOT EXISTS raffles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  keyword TEXT NOT NULL DEFAULT 'شرکت',
  status TEXT NOT NULL DEFAULT 'open',
  winner_id INTEGER,
  winner_username TEXT,
  created_at INTEGER NOT NULL,
  ended_at INTEGER
);
CREATE TABLE IF NOT EXISTS raffle_entries (
  raffle_id INTEGER NOT NULL REFERENCES raffles(id) ON DELETE CASCADE,
  kick_user_id INTEGER NOT NULL,
  username TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (raffle_id, kick_user_id)
);
CREATE TABLE IF NOT EXISTS polls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id INTEGER NOT NULL,
  question TEXT NOT NULL,
  options TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  created_at INTEGER NOT NULL,
  ended_at INTEGER
);
CREATE TABLE IF NOT EXISTS poll_votes (
  poll_id INTEGER NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  kick_user_id INTEGER NOT NULL,
  username TEXT NOT NULL,
  option_index INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (poll_id, kick_user_id)
);
CREATE TABLE IF NOT EXISTS processed_webhooks (
  message_id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS usage (
  channel_id INTEGER NOT NULL,
  day TEXT NOT NULL,
  bot_messages INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (channel_id, day)
);
CREATE TABLE IF NOT EXISTS viewer_samples (
  channel_id INTEGER NOT NULL,
  at INTEGER NOT NULL,
  viewers INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS viewer_samples_channel_time ON viewer_samples(channel_id, at);
CREATE TABLE IF NOT EXISTS telegram_links (
  channel_id INTEGER PRIMARY KEY,
  chat_id TEXT NOT NULL UNIQUE,
  linked_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS telegram_link_codes (
  code TEXT PRIMARY KEY,
  channel_id INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS donofa_keys (
  channel_id INTEGER PRIMARY KEY,
  api_key TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  last_backfill_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS donation_settings (
  channel_id INTEGER PRIMARY KEY,
  goal_title TEXT,
  goal_target INTEGER NOT NULL DEFAULT 0,
  thanks_text TEXT NOT NULL DEFAULT '',
  min_alert_amount INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS overlay_tokens (
  channel_id INTEGER PRIMARY KEY REFERENCES channels(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS monitor_tokens (
  channel_id INTEGER PRIMARY KEY REFERENCES channels(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  level TEXT NOT NULL,
  source TEXT NOT NULL,
  channel_id INTEGER,
  message TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
-- Batch 12: song player state. One row per channel; the claim columns
-- guarantee exactly one active player (browser source or site) so the
-- same track never plays twice at once.
CREATE TABLE IF NOT EXISTS song_state (
  channel_id INTEGER PRIMARY KEY REFERENCES channels(id) ON DELETE CASCADE,
  paused INTEGER NOT NULL DEFAULT 0,
  volume INTEGER NOT NULL DEFAULT 80,
  current_song_id INTEGER,
  player_id TEXT,
  player_kind TEXT,
  claim_expires_at INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS song_skip_votes (
  channel_id INTEGER NOT NULL,
  song_id INTEGER NOT NULL,
  username TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (channel_id, song_id, username)
);
`);

// Existing databases predate the moderator columns on sessions; add them if missing.
for (const col of ['role TEXT NOT NULL DEFAULT \'owner\'', 'kick_user_id INTEGER']) {
  const name = col.split(' ')[0];
  const has = db.prepare('PRAGMA table_info(sessions)').all().some((c) => c.name === name);
  if (!has) db.exec(`ALTER TABLE sessions ADD COLUMN ${col}`);
}

// Existing databases have sessions.channel_id REFERENCES channels(id): a
// moderator with more than one channel could never log in, because the
// "no channel picked yet" session uses channel_id 0 and 0 is not a channel
// row (SQLITE_CONSTRAINT_FOREIGNKEY in the OAuth callback). Rebuild the
// table once without the FK, keeping every row. Fresh databases already
// get the FK-free definition above, so this is a no-op for them.
if (db.prepare('PRAGMA foreign_key_list(sessions)').all().some((f) => f.table === 'channels')) {
  db.exec('PRAGMA foreign_keys = OFF');
  db.exec(`
    BEGIN;
    ALTER TABLE sessions RENAME TO sessions_old;
    CREATE TABLE sessions (
      token TEXT PRIMARY KEY,
      channel_id INTEGER NOT NULL,
      role TEXT NOT NULL DEFAULT 'owner',
      kick_user_id INTEGER,
      expires_at INTEGER NOT NULL
    );
    INSERT INTO sessions (token, channel_id, role, kick_user_id, expires_at)
      SELECT token, channel_id, role, kick_user_id, expires_at FROM sessions_old;
    DROP TABLE sessions_old;
    COMMIT;
  `);
  db.exec('PRAGMA foreign_keys = ON');
}

// Migrate columns added to existing user, chat and command tables.
for (const [table, col] of [
  ['moderators', 'permissions TEXT'],
  ['moderators', 'edit_commands INTEGER NOT NULL DEFAULT 1'],
  ['moderators', 'manage_raffle INTEGER NOT NULL DEFAULT 1'],
  ['timers', 'rotation INTEGER NOT NULL DEFAULT 0'],
  ['reward_redemptions', 'speech TEXT'],
  ['raffles', 'rules TEXT'],
  ['raffles', 'winners TEXT'],
  ['channels', 'scopes TEXT'],
  ['bot_account', 'scopes TEXT'],
  ['chat_messages', 'reply_to_id TEXT'],
  ['chat_messages', 'reply_to_username TEXT'],
  ['chat_messages', 'reply_to_content TEXT'],
  ['chat_messages', 'flag_reason TEXT'],
  ['chat_messages', 'widget_chat_public INTEGER NOT NULL DEFAULT 0'],
  ['users', 'watch_minutes INTEGER NOT NULL DEFAULT 0'],
  ['users', 'watch_progress_ms INTEGER NOT NULL DEFAULT 0'],
  ['users', 'experience INTEGER NOT NULL DEFAULT 0'],
  ['commands', "aliases TEXT NOT NULL DEFAULT '[]'"],
  ['commands', 'user_cooldown_sec INTEGER NOT NULL DEFAULT 0'],
  ['timers', 'live_only INTEGER NOT NULL DEFAULT 1'],
  ['timers', 'min_messages INTEGER NOT NULL DEFAULT 0'],
  ['commands', 'min_messages INTEGER NOT NULL DEFAULT 0'],
  ['commands', "required_role TEXT NOT NULL DEFAULT 'all'"],
  ['commands', 'live_only INTEGER NOT NULL DEFAULT 0'],
  ['recent_categories', 'use_count INTEGER NOT NULL DEFAULT 1'],
  ['oauth_failures', 'fail_stage TEXT'],
  ['oauth_failures', 'provider_side INTEGER NOT NULL DEFAULT 0'],
  ['oauth_failures', 'redirect_uri TEXT'],
  ['oauth_failures', 'state_diag TEXT'],
  ['telegram_links', 'owner_tg_user_id TEXT'],
  ['telegram_link_codes', "role TEXT NOT NULL DEFAULT 'owner'"],
  ['telegram_link_codes', 'kick_user_id INTEGER'],
  ['moderators', 'telegram_user_id TEXT'],
  ['moderators', 'telegram_linked_at INTEGER'],
  ['channels', 'chatroom_id INTEGER'],
  ['channels', 'avatar_url TEXT'],
  ['channels', 'followers_count INTEGER NOT NULL DEFAULT 0'],
  ['channels', 'followers_updated_at INTEGER'],
  // Batch 7 item 5: plan expiry + one-time verified-streamer Pro claim.
  ['channels', 'plan_expires_at INTEGER'],
  ['channels', 'pro_claimed_at INTEGER'],
  ['donations', 'goal_id TEXT'],
  ['donations', 'original_amount TEXT'],
  ['donations', 'currency TEXT'],
  ['donations', 'rate_toman REAL'],
  ['donations', 'rate_source TEXT'],
  ['donations', 'rate_at INTEGER'],

  // 0 = the source carried no donation timestamp; created_at is 0 then and
  // the UI says «زمان نامشخص» instead of showing the fetch/connect time.
  ['donations', 'time_known INTEGER NOT NULL DEFAULT 1'],
  ['donofa_keys', 'last_backfill_at INTEGER NOT NULL DEFAULT 0'],
  // Batch 12: real YouTube song queue. Legacy title-only rows keep
  // video_id NULL and are shown as unplayable history, never faked.
  ['songs', 'video_id TEXT'],
  ['songs', 'audio_id TEXT'],
  ['songs', 'duration_sec INTEGER'],
  ['songs', 'thumbnail TEXT'],
  ['songs', 'channel_title TEXT'],
  ['songs', 'position REAL NOT NULL DEFAULT 0'],
  ['songs', 'played_at INTEGER'],
  ['songs', 'source TEXT NOT NULL DEFAULT \'chat\''],
  // Batch 14: Reymit as a second donation source beside Donofa.
  ['donations', "source TEXT NOT NULL DEFAULT 'donofa'"],
  ['donation_settings', "platform TEXT NOT NULL DEFAULT 'donofa'"],
  // Batch 28: monitor token also stored sealed so the owner panel can
  // always show the real dock link (hash-only meant the SPA kept a demo
  // token and the dock hung on «در حال بارگذاری»).
  ['monitor_tokens', 'token_sealed TEXT'],
]) {
  const name = col.split(' ')[0];
  const has = db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === name);
  if (!has) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col}`);
}

// Social accounts migration: legacy settings.social held one bare string per
// platform ({ instagram: 'name' }); it is now a list of { label, handle }
// per platform (plus Discord). Rewrite stored settings once, losslessly —
// normalizeSocial also runs on every read, so this only makes the stored
// shape match; a row that fails to parse is left untouched.
try {
  const rows = db.prepare('SELECT id, settings FROM channels').all();
  const rewrite = db.prepare('UPDATE channels SET settings = ? WHERE id = ?');
  for (const row of rows) {
    try {
      const stored = JSON.parse(row.settings || '{}');
      if (!stored || typeof stored !== 'object' || Array.isArray(stored)) continue;
      const next = social.normalizeSocial(stored.social);
      if (JSON.stringify(stored.social ?? null) !== JSON.stringify(next)) {
        stored.social = next;
        rewrite.run(JSON.stringify(stored), row.id);
      }
    } catch { /* leave the row as-is; readSettings already fails soft */ }
  }
} catch { /* channels table shape differs; read-time normalization covers it */ }

db.exec(`
CREATE TABLE IF NOT EXISTS known_streamers (
  kick_user_id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL,
  username TEXT NOT NULL,
  first_seen INTEGER NOT NULL,
  last_seen INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS session_chatter_stats (
  session_id INTEGER NOT NULL,
  kick_user_id INTEGER NOT NULL,
  username TEXT NOT NULL,
  message_count INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (session_id, kick_user_id)
);
CREATE INDEX IF NOT EXISTS session_chatter_top ON session_chatter_stats(session_id, message_count DESC, updated_at ASC);
CREATE TABLE IF NOT EXISTS clip_moments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id INTEGER NOT NULL,
  requested_by TEXT,
  label TEXT,
  stream_title TEXT,
  offset_sec INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS clip_moments_channel ON clip_moments(channel_id, created_at DESC);
CREATE TABLE IF NOT EXISTS chat_reminders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id INTEGER NOT NULL,
  message TEXT NOT NULL,
  fire_at INTEGER NOT NULL,
  created_by TEXT,
  fired INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS chat_reminders_due ON chat_reminders(fired, fire_at);
CREATE INDEX IF NOT EXISTS moderators_tg_user ON moderators(telegram_user_id);
CREATE INDEX IF NOT EXISTS telegram_links_owner_tg ON telegram_links(owner_tg_user_id);
INSERT OR IGNORE INTO known_streamers (kick_user_id, slug, username, first_seen, last_seen)
  SELECT id, slug, username, created_at, created_at FROM channels WHERE access_token IS NOT NULL;

CREATE TABLE IF NOT EXISTS admin_sessions (
  token TEXT PRIMARY KEY,
  actor TEXT NOT NULL DEFAULT 'مالک سایت',
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT,
  details TEXT,
  ip TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS admin_audit_time ON admin_audit_logs(id DESC);
CREATE TABLE IF NOT EXISTS global_feature_flags (
  key TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  enabled INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS global_commands (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  response TEXT NOT NULL,
  aliases TEXT NOT NULL DEFAULT '[]',
  enabled INTEGER NOT NULL DEFAULT 1,
  cooldown_sec INTEGER NOT NULL DEFAULT 10,
  required_role TEXT NOT NULL DEFAULT 'all',
  uses INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS plan_configs (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  price_toman INTEGER,
  bot_messages_per_day INTEGER NOT NULL,
  max_commands INTEGER NOT NULL,
  max_timers INTEGER NOT NULL,
  features TEXT NOT NULL DEFAULT '[]',
  description TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS help_articles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'عمومی',
  keywords TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS support_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id INTEGER,
  asker_name TEXT NOT NULL DEFAULT 'کاربر',
  source TEXT NOT NULL DEFAULT 'support',
  question TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open',
  admin_answer TEXT,
  article_id INTEGER,
  created_at INTEGER NOT NULL,
  answered_at INTEGER
);
CREATE INDEX IF NOT EXISTS support_questions_status ON support_questions(status, id DESC);
CREATE TABLE IF NOT EXISTS site_announcement (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  title TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  audience TEXT NOT NULL DEFAULT 'all',
  active INTEGER NOT NULL DEFAULT 1,
  updated_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS admin_broadcasts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  message TEXT NOT NULL,
  plan_filter TEXT NOT NULL DEFAULT 'all',
  target_count INTEGER NOT NULL DEFAULT 0,
  sent_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  actor TEXT NOT NULL DEFAULT 'مالک سایت',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS bug_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id INTEGER NOT NULL,
  channel_slug TEXT NOT NULL DEFAULT '',
  sender_id INTEGER,
  sender_username TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  context TEXT NOT NULL DEFAULT '[]',
  stream_state TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  created_at INTEGER NOT NULL,
  resolved_at INTEGER,
  resolved_by TEXT
);
CREATE INDEX IF NOT EXISTS bug_reports_status ON bug_reports(status, id DESC);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id INTEGER NOT NULL,
  actor TEXT NOT NULL DEFAULT '',
  actor_role TEXT NOT NULL DEFAULT 'owner',
  action TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS audit_log_channel ON audit_log(channel_id, id DESC);
CREATE TABLE IF NOT EXISTS directory_streamers (
  slug TEXT PRIMARY KEY,
  display_name TEXT NOT NULL DEFAULT '',
  avatar_url TEXT,
  sources TEXT NOT NULL DEFAULT '[]',
  kick_url TEXT,
  platform_links TEXT NOT NULL DEFAULT '{}',
  first_seen INTEGER NOT NULL,
  last_seen_live INTEGER,
  last_viewers INTEGER,
  last_category TEXT,
  last_title TEXT,
  is_live INTEGER NOT NULL DEFAULT 0,
  live_checked_at INTEGER,
  tf_followers INTEGER,
  profile_checked_at INTEGER,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS directory_streamers_live ON directory_streamers(is_live DESC, last_viewers DESC);
CREATE TABLE IF NOT EXISTS directory_sync_state (
  source TEXT PRIMARY KEY,
  last_attempt_at INTEGER,
  last_success_at INTEGER,
  last_error TEXT,
  item_count INTEGER NOT NULL DEFAULT 0,
  backoff_until INTEGER
);
CREATE TABLE IF NOT EXISTS api_metrics (
  day TEXT PRIMARY KEY,
  total_requests INTEGER NOT NULL DEFAULT 0,
  api_requests INTEGER NOT NULL DEFAULT 0,
  tg_requests INTEGER NOT NULL DEFAULT 0,
  webhook_requests INTEGER NOT NULL DEFAULT 0,
  auth_requests INTEGER NOT NULL DEFAULT 0,
  admin_requests INTEGER NOT NULL DEFAULT 0,
  error_requests INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);
`);

// Batch 5 columns for pre-existing directory tables (fresh DBs get them
// from the CREATE TABLE above).
for (const col of ['tf_followers INTEGER', 'profile_checked_at INTEGER', 'manual_badge INTEGER NOT NULL DEFAULT 0', 'last_thumbnail TEXT']) {
  const name = col.split(' ')[0];
  const has = db.prepare('PRAGMA table_info(directory_streamers)').all().some((c) => c.name === name);
  if (!has) db.exec(`ALTER TABLE directory_streamers ADD COLUMN ${col}`);
}
// Batch 7: rate-limit backoff for the profile enrichment queue.
{
  const has = db.prepare('PRAGMA table_info(directory_sync_state)').all().some((c) => c.name === 'backoff_until');
  if (!has) db.exec('ALTER TABLE directory_sync_state ADD COLUMN backoff_until INTEGER');
}

// Batch 8: Kick native channel points. History is webhook-fed (and merged
// from the Kick redemptions API); reward definitions stay on Kick, only
// the local sound mapping is ours. kick_redemption_id is Kick's ULID.
db.exec(`
CREATE TABLE IF NOT EXISTS channel_point_redemptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id INTEGER NOT NULL,
  kick_redemption_id TEXT NOT NULL,
  reward_id TEXT NOT NULL DEFAULT '',
  reward_title TEXT NOT NULL DEFAULT '',
  username TEXT NOT NULL DEFAULT '',
  user_id INTEGER,
  input TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
  redeemed_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (channel_id, kick_redemption_id)
);
CREATE INDEX IF NOT EXISTS channel_point_redemptions_channel ON channel_point_redemptions(channel_id, status, redeemed_at DESC);
CREATE TABLE IF NOT EXISTS channel_points_sounds (
  channel_id INTEGER NOT NULL,
  reward_id TEXT NOT NULL,
  sound_key TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (channel_id, reward_id)
);
CREATE TABLE IF NOT EXISTS channel_points_icons (
  channel_id INTEGER NOT NULL,
  reward_id TEXT NOT NULL,
  icon_key TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (channel_id, reward_id)
);
CREATE TABLE IF NOT EXISTS channel_points_migrations (
  channel_id INTEGER NOT NULL,
  source_reward_id TEXT NOT NULL,
  cloned_reward_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (channel_id, source_reward_id)
);
CREATE TABLE IF NOT EXISTS channel_points_manageability (
  channel_id INTEGER NOT NULL,
  reward_id TEXT NOT NULL,
  can_manage INTEGER NOT NULL CHECK (can_manage IN (0, 1)),
  source TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (channel_id, reward_id)
);
`);

// Batch 14: Reymit token (sealed at rest like the Donofa key) + BotRix-style
// engagement: point drops, predictions, viewer queue.
db.exec(`
CREATE TABLE IF NOT EXISTS reymit_keys (
  channel_id INTEGER PRIMARY KEY,
  api_token TEXT NOT NULL,
  slug TEXT,
  updated_at INTEGER NOT NULL,
  last_sync_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS point_drops (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id INTEGER NOT NULL,
  amount INTEGER NOT NULL,
  claim_command TEXT NOT NULL DEFAULT 'دریافت',
  max_claims INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'ended')),
  created_by TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS point_drop_claims (
  drop_id INTEGER NOT NULL,
  channel_id INTEGER NOT NULL,
  kick_user_id INTEGER NOT NULL,
  username TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (drop_id, kick_user_id)
);
CREATE TABLE IF NOT EXISTS predictions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  options TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'locked', 'resolved', 'cancelled')),
  winning_option INTEGER,
  created_by TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  resolved_at INTEGER
);
CREATE TABLE IF NOT EXISTS prediction_bets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  prediction_id INTEGER NOT NULL,
  channel_id INTEGER NOT NULL,
  kick_user_id INTEGER NOT NULL,
  username TEXT NOT NULL,
  option_index INTEGER NOT NULL,
  amount INTEGER NOT NULL,
  payout INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  UNIQUE (prediction_id, kick_user_id)
);
CREATE TABLE IF NOT EXISTS queue_state (
  channel_id INTEGER PRIMARY KEY,
  is_open INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS queue_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id INTEGER NOT NULL,
  kick_user_id INTEGER NOT NULL,
  username TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'called', 'removed')),
  created_at INTEGER NOT NULL,
  UNIQUE (channel_id, kick_user_id)
);
`);


// Batch 15 part 1: Studio widget instances. Config is the versioned
// WidgetConfig JSON (token stripped); the Browser Source token lives
// only as a sha256 hash + last-4 hint, shown once at create/rotate.
db.exec(`
CREATE TABLE IF NOT EXISTS widget_instances (
  id TEXT PRIMARY KEY,
  channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  name TEXT NOT NULL,
  config TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  token_hint TEXT NOT NULL DEFAULT '',
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS widget_instances_channel ON widget_instances(channel_id, updated_at DESC);
CREATE TABLE IF NOT EXISTS widget_test_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id INTEGER NOT NULL,
  widget_id TEXT,
  event_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS widget_test_events_channel ON widget_test_events(channel_id, id);
`);

// Batch 19: donation id aliases. The same donation can arrive from two
// Donofa paths carrying two different id strings (id vs transaction_id);
// when the duplicate row is merged away its external_id is recorded here
// so the next poll exact-matches the kept row instead of re-inserting
// the pair (the screenshot bug: every donation listed twice).
db.exec(`
CREATE TABLE IF NOT EXISTS donation_aliases (
  channel_id INTEGER NOT NULL,
  external_id TEXT NOT NULL,
  donation_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (channel_id, external_id)
);
`);

// Durable central bot account: seed this instance's bot_account row from
// the sealed env blob so ephemeral hosts never lose PATOGHbot
// between instances/logins. No-op when the env var is absent (VPS).
try { require('./bot-account').materialize(db); } catch { /* never block startup */ }

module.exports = db;
