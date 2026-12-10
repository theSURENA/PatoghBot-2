// Round-4 §15 — tokens and keys encrypted at rest (AES-256-GCM).
//
// The sealing key comes ONLY from ENCRYPTION_KEY (Fly secret, set by the
// site owner): a 32-byte key as base64/base64url/hex, or any passphrase
// (stretched with scrypt). When ENCRYPTION_KEY is not set, sealing is
// INACTIVE and values are stored exactly as today (plaintext) — nothing
// breaks, nothing silently changes. Set the secret to turn sealing on;
// existing plaintext rows keep working (open() passes them through) and
// are sealed on their next refresh/re-login.
//
// Sealed values look like: enc:v1:<iv-b64url>:<tag-b64url>:<ct-b64url>
// Tampered ciphertext throws instead of returning garbage.
const crypto = require('crypto');

const PREFIX = 'enc:v1:';

function keyFromEnv() {
  const raw = String(process.env.ENCRYPTION_KEY || '').trim();
  if (!raw) return null;
  // 32 raw bytes as base64/base64url (44 chars with padding) or hex (64 chars).
  const asB64 = raw.replace(/-/g, '+').replace(/_/g, '/');
  try {
    const buf = Buffer.from(/^[0-9a-fA-F]{64}$/.test(raw) ? raw : asB64, /^[0-9a-fA-F]{64}$/.test(raw) ? 'hex' : 'base64');
    if (buf.length === 32) return buf;
  } catch { /* fall through to passphrase */ }
  // Any other string is a passphrase: stretch it (fixed salt namespace so
  // the same passphrase always yields the same key on this app).
  return crypto.scryptSync(raw, 'patoghbot-enc-v1', 32);
}

let cachedKey = null;
let cachedKeyResolved = false;
function sealingKey() {
  if (!cachedKeyResolved) {
    cachedKeyResolved = true;
    try { cachedKey = keyFromEnv(); } catch { cachedKey = null; }
  }
  return cachedKey;
}

function sealingActive() {
  return !!sealingKey();
}

function seal(value) {
  const plain = String(value ?? '');
  if (!plain) return plain;
  const key = sealingKey();
  if (!key) return plain;
  if (plain.startsWith(PREFIX)) return plain;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  const b64u = (b) => Buffer.from(b).toString('base64url');
  return `${PREFIX}${b64u(iv)}:${b64u(tag)}:${b64u(ct)}`;
}

function open(value) {
  const raw = String(value ?? '');
  if (!raw || !raw.startsWith(PREFIX)) return raw; // legacy plaintext passes through
  const key = sealingKey();
  if (!key) throw new Error('مقدار رمزنگاری‌شده بدون کلید رمزنگاری قابل خواندن نیست');
  const parts = raw.slice(PREFIX.length).split(':');
  if (parts.length !== 3) throw new Error('ساختار مقدار رمزنگاری‌شده نامعتبر است');
  const [ivB, tagB, ctB] = parts.map((p) => Buffer.from(p, 'base64url'));
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, ivB);
  decipher.setAuthTag(tagB);
  return Buffer.concat([decipher.update(ctB), decipher.final()]).toString('utf8');
}

module.exports = { seal, open, sealingActive, active: sealingActive, PREFIX };
