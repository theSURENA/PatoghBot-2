// Durable central bot account + stateless mod proof (Vercel ephemeral DB).
process.env.ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || 'test-encryption-key-for-bot-account';
process.env.OAUTH_STATE_SECRET = process.env.OAUTH_STATE_SECRET || 'test-oauth-state-secret';
const assert = require('assert');
const secrets = require('./secrets');
const botAccount = require('./bot-account');
const modProof = require('./mod-proof');

// seal -> env -> parse round-trip, wrong username rejected
const row = { kick_user_id: 123, username: 'PATOGHbot', access_token: secrets.seal('acc'), refresh_token: secrets.seal('ref'), token_expires_at: Date.now() + 3600e3, scopes: 'chat:write', updated_at: Date.now() };
const sealed = botAccount.sealBotRow(row);
assert.ok(sealed && sealed.startsWith('enc:v1:'));
process.env[botAccount.ENV_NAME] = sealed;
const env = botAccount.envBot();
assert.equal(env.username, 'PATOGHbot');
assert.equal(env.access_token, 'acc');
process.env[botAccount.ENV_NAME] = secrets.seal(JSON.stringify({ username: 'someoneelse', access_token: 'x' }));
assert.equal(botAccount.envBot(), null);
delete process.env[botAccount.ENV_NAME];

// mod proof cookie: bound to channel, tamper rejected
let cookie = '';
const res = { setHeader: (k, v) => { cookie = v; } };
const req = { get: (h) => (h === 'cookie' ? cookie.split(';')[0] : 'https') };
modProof.issue(res, req, 42);
assert.ok(modProof.has(req, 42));
assert.ok(!modProof.has(req, 43));
const bad = { get: (h) => (h === 'cookie' ? cookie.split(';')[0] + 'x' : 'https') };
assert.ok(!modProof.has(bad, 42));

console.log('bot-account.test.js ok');
