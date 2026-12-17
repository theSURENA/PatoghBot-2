// Stateless moderator proof cookie.
//
// bot_mod_status lives in channel settings (SQLite). On ephemeral hosts
// (Vercel) a verified channel lands on a fresh instance whose settings
// say "unknown", so the setup gate blocks the streamer again after every
// login. Once verification succeeds we issue an HMAC-signed cookie bound
// to the channel id; any instance can validate it without shared storage.
const crypto = require('crypto');

const COOKIE = 'pb_mod_proof';
const TTL_MS = 180 * 24 * 3600e3;

function key() {
  return String(process.env.OAUTH_STATE_SECRET || process.env.ENCRYPTION_KEY || process.env.ADMIN_KEY || '').trim();
}

function sign(channelId, exp) {
  const payload = Buffer.from(JSON.stringify({ c: Number(channelId), exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', key()).update('mod-proof:' + payload).digest('base64url');
  return payload + '.' + sig;
}

function issue(res, req, channelId) {
  if (!key() || !channelId) return;
  const secure = String(req?.get?.('x-forwarded-proto') || '').includes('https') || req?.secure;
  res.setHeader('Set-Cookie',
    `${COOKIE}=${sign(channelId, Date.now() + TTL_MS)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(TTL_MS / 1000)}${secure ? '; Secure' : ''}`);
}

function has(req, channelId) {
  if (!key() || !channelId) return false;
  try {
    const raw = String(req?.get?.('cookie') || '');
    const match = raw.split(';').map((p) => p.trim()).find((p) => p.startsWith(COOKIE + '='));
    if (!match) return false;
    const token = match.slice(COOKIE.length + 1);
    const i = token.lastIndexOf('.');
    if (i <= 0) return false;
    const payload = token.slice(0, i), sig = token.slice(i + 1);
    const expected = crypto.createHmac('sha256', key()).update('mod-proof:' + payload).digest('base64url');
    const a = Buffer.from(sig), b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return Number(data.c) === Number(channelId) && typeof data.exp === 'number' && data.exp > Date.now();
  } catch { return false; }
}

module.exports = { issue, has, COOKIE };
