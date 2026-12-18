// Durable central PATOGHbot account for serverless/ephemeral hosts.
//
// On an ephemeral host every instance has its own throwaway SQLite file, so a bot
// account connected through the admin panel lived only on the instance
// that handled the OAuth callback; the next login/request landing on
// another instance saw "bot not connected" and moderator checks failed.
// The durable copy is a sealed blob in the PATOGH_BOT_ACCOUNT_SEALED env
// var (AES-256-GCM via server/secrets.js, key = ENCRYPTION_KEY): every
// instance materializes it into its local bot_account row at startup,
// so all existing readers work unchanged on an ephemeral host and on a VPS (where
// the DB row alone also keeps working when the env var is absent).
const secrets = require('./secrets');
const knownBots = require('./known-bots');

const ENV_NAME = 'PATOGH_BOT_ACCOUNT_SEALED';

function envBot() {
  const raw = String(process.env[ENV_NAME] || '').trim();
  if (!raw || !secrets.sealingActive()) return null;
  try {
    const data = JSON.parse(secrets.open(raw));
    if (!data || !knownBots.isBotAccountUsername(data.username)) return null;
    if (!data.access_token && !data.refresh_token) return null;
    return {
      kick_user_id: Number(data.kick_user_id) || null,
      username: String(data.username),
      access_token: data.access_token || null,
      refresh_token: data.refresh_token || null,
      token_expires_at: Number(data.token_expires_at) || null,
      scopes: data.scopes || null,
      updated_at: Number(data.updated_at) || 0,
    };
  } catch { return null; }
}

// Sealed blob for the admin to paste into the host env.
// Tokens inside stay encrypted; the blob is useless without ENCRYPTION_KEY.
function sealBotRow(row) {
  if (!row?.access_token && !row?.refresh_token) return null;
  if (!secrets.sealingActive()) return null;
  const open = (v) => { try { return v ? secrets.open(v) : null; } catch { return null; } };
  return secrets.seal(JSON.stringify({
    kick_user_id: row.kick_user_id,
    username: row.username,
    access_token: open(row.access_token),
    refresh_token: open(row.refresh_token),
    token_expires_at: row.token_expires_at,
    scopes: row.scopes || null,
    updated_at: row.updated_at || Date.now(),
  }));
}

// Seed/refresh the local row from the env blob. A newer local row (fresh
// reconnect or token refresh on this instance) is never overwritten by an
// older env copy; an empty/wrong local row always yields to the env copy.
function materialize(db) {
  const env = envBot();
  if (!env) return null;
  try {
    const local = db.prepare('SELECT * FROM bot_account WHERE id = 1').get() || null;
    const localValid = knownBots.validBotRow(local);
    if (localValid?.access_token && Number(local.updated_at || 0) >= env.updated_at) return local;
    db.prepare(`INSERT INTO bot_account (id, kick_user_id, username, access_token, refresh_token, token_expires_at, scopes, updated_at)
      VALUES (1, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET kick_user_id = excluded.kick_user_id, username = excluded.username,
        access_token = excluded.access_token, refresh_token = excluded.refresh_token,
        token_expires_at = excluded.token_expires_at, scopes = excluded.scopes, updated_at = excluded.updated_at`)
      .run(env.kick_user_id, env.username, secrets.seal(env.access_token), secrets.seal(env.refresh_token),
        env.token_expires_at, env.scopes, env.updated_at || Date.now());
    return db.prepare('SELECT * FROM bot_account WHERE id = 1').get() || null;
  } catch { return null; }
}

function getRow(db) {
  materialize(db);
  try { return db.prepare('SELECT * FROM bot_account WHERE id = 1').get() || null; } catch { return null; }
}

function connected(db) {
  const row = getRow(db);
  return !!(row?.access_token && knownBots.validBotRow(row));
}

module.exports = { ENV_NAME, envBot, sealBotRow, materialize, getRow, connected };
