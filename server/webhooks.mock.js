// Signs deliveries exactly as Kick does and feeds them straight to the real
// handler, in-process — no live channel and no running server needed.
// Run with: npm run mock (needs a channel connected in the DB, i.e. log in
// with Kick first; set DB_PATH to test against another database file).
// The handler verifies against Kick's public key, so the mock stubs the
// public-key fetch with an ephemeral keypair generated here, exactly like
// server/webhook-delivery.test.js does.
const crypto = require('crypto');
const db = require('./db');

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = publicKey.export({ type: 'spki', format: 'pem' });
globalThis.fetch = async (url) => {
  if (String(url).includes('/public-key')) {
    return { ok: true, status: 200, json: async () => ({ data: { public_key: pem } }) };
  }
  return { ok: true, status: 200, json: async () => ({}) };
};

const { handle } = require('./webhooks');

function sign(id, ts, body) {
  return crypto.sign('sha256', Buffer.concat([Buffer.from(`${id}.${ts}.`), body]), privateKey).toString('base64');
}

async function send(id, type, payload, { tamper = false } = {}) {
  const ts = new Date().toISOString();
  const body = Buffer.from(JSON.stringify(payload));
  const res = { code: 200 };
  res.status = (c) => { res.code = c; return res; };
  res.end = () => res;
  const req = {
    get: (h) => ({
      'Kick-Event-Message-Id': id,
      'Kick-Event-Message-Timestamp': ts,
      'Kick-Event-Signature': tamper ? 'AAAA' : sign(id, ts, body),
      'Kick-Event-Type': type,
    }[h]),
    body,
  };
  await handle(req, res);
  return { status: res.code, id, type };
}

(async () => {
  const channel = db.prepare('SELECT id, slug FROM channels LIMIT 1').get();
  if (!channel) {
    console.log('no channel connected yet; log in with Kick first');
    process.exitCode = 1;
    return;
  }
  const now = new Date().toISOString();
  const chat = {
    message_id: `mock-${Date.now()}`,
    broadcaster: { user_id: channel.id },
    sender: { user_id: 999999, username: 'mock_viewer', identity: { badges: [], username_color: '#53FC18' } },
    content: 'test from mock',
    created_at: now,
  };

  // The summary the report asks for, with the exact result of each step.
  const results = [];
  results.push(['valid signature', await send(chat.message_id, 'chat.message.sent', chat)]);
  results.push(['duplicate id', await send(chat.message_id, 'chat.message.sent', chat)]);
  results.push(['invalid signature', await send(`mock-bad-${Date.now()}`, 'chat.message.sent', chat, { tamper: true })]);

  const counts = db.prepare('SELECT COUNT(*) AS n FROM chat_messages WHERE id = ?').get(chat.message_id);
  console.log(JSON.stringify({ results, stored_messages: counts.n }, null, 2));
})();
