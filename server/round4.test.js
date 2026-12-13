// Round-4 tests: token sealing (§15), social links/commands (§9),
// private OBS monitor tokens (§13), shared demo data (§15).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('node:child_process');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-round4-'));
process.env.DB_PATH = path.join(dir, 'test.db');
// Sealing key must be set BEFORE requiring server/secrets.js (it caches).
process.env.ENCRYPTION_KEY = 'round4-test-key-not-a-real-secret';

const secrets = require('./secrets');
const social = require('./social');
const demoData = require('./demo-data');
const db = require('./db');
const monitor = require('./monitor');

// monitor.data is async and loads the emote list from kick.com/emotes/<slug>
// (cached 5 min, 5s timeout). Stub that one endpoint so the monitor tests
// never touch the network; everything else keeps the real fetch.
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, ...rest) => {
  if (String(url).includes('/emotes/')) {
    return { ok: true, json: async () => ([{ slug: 'testchan', emotes: [{ id: '111', name: 'KEKW' }] }]) };
  }
  return realFetch(url, ...rest);
};

test('secrets: seal/open round-trip, tamper throws, legacy plaintext passes through', () => {
  assert.equal(secrets.active(), true);
  const sealed = secrets.seal('tok_abc123');
  assert.ok(sealed.startsWith('enc:v1:'), 'sealed value must carry the enc:v1: prefix');
  assert.notEqual(sealed, 'tok_abc123');
  assert.equal(secrets.open(sealed), 'tok_abc123');
  assert.equal(secrets.open('tok_plain_legacy'), 'tok_plain_legacy');
  assert.equal(secrets.seal(''), '');
  assert.equal(secrets.seal(sealed), sealed, 'sealing an already-sealed value is a no-op');
  // Tamper a MIDDLE char of the ciphertext segment (after the last ':'):
  // the final base64url char of a short ciphertext carries only 2
  // significant bits, so replacing the last chars can decode to identical
  // bytes (~1 in 256 runs) and GCM auth still verifies. A middle char
  // always changes the decoded bytes, so open() must throw.
  const ctStart = sealed.lastIndexOf(':') + 1;
  const mid = ctStart + Math.floor((sealed.length - ctStart) / 2);
  const replacement = sealed[mid] === 'A' ? 'B' : 'A';
  const tampered = sealed.slice(0, mid) + replacement + sealed.slice(mid + 1);
  assert.throws(() => secrets.open(tampered), /auth|Unsupported|Invalid|bad decrypt/i);
});

test('secrets: inactive without ENCRYPTION_KEY (child process, no key set)', () => {
  const out = execFileSync(process.execPath, ['-e',
    "const s=require('./server/secrets');console.log(JSON.stringify({active:s.active(),v:s.seal('abc'),o:s.open('abc')}));"],
    { cwd: path.join(__dirname, '..'), env: { ...process.env, ENCRYPTION_KEY: '' }, encoding: 'utf8' });
  const r = JSON.parse(out);
  assert.equal(r.active, false);
  assert.equal(r.v, 'abc', 'without a key, seal() stores plaintext (no silent breakage)');
  assert.equal(r.o, 'abc');
});

test('social: cleanHandle accepts bare ids, strips @ and URLs, rejects junk', () => {
  assert.equal(social.cleanHandle('  @sample_user '), 'sample_user');
  assert.equal(social.cleanHandle('https://instagram.com/sample_user/'), 'sample_user');
  assert.equal(social.cleanHandle('https://x.com/sample_channel'), 'sample_channel');
  assert.equal(social.cleanHandle('https://t.me/PatoghKickBot'), 'PatoghKickBot');
  assert.equal(social.cleanHandle('https://youtube.com/@sample_channel'), 'sample_channel');
  assert.equal(social.cleanHandle(''), '');
  assert.throws(() => social.cleanHandle('bad handle!'), /معتبر نیست/);
  assert.throws(() => social.cleanHandle('a'.repeat(61)), /معتبر نیست/);
  const cleaned = social.cleanSocial({ instagram: '@a', x: 'https://x.com/b', telegram: '', youtube: 'c' });
  assert.deepEqual(cleaned, {
    instagram: [{ label: '', handle: 'a' }],
    x: [{ label: '', handle: 'b' }],
    telegram: [],
    youtube: [{ label: '', handle: 'c' }],
    discord: [],
    twitch: [],
  });
});

test('social: links and command replies only exist for saved ids; followers never invented', () => {
  const settings = { social: { instagram: 'sample_user', x: '', telegram: 'PatoghKickBot', youtube: '' } };
  const links = social.socialLinks(settings);
  assert.equal(links.find((l) => l.key === 'instagram').url, 'https://instagram.com/sample_user');
  assert.equal(links.find((l) => l.key === 'x').url, null);
  const stats = social.socialStats(settings);
  for (const s of stats) {
    assert.equal(s.followers, null, 'follower counts are never invented');
    assert.equal(s.stats_available, false);
  }
  const replies = social.socialCommandReplies(settings);
  assert.equal(replies.get('insta'), 'اینستاگرام: https://instagram.com/sample_user');
  assert.equal(replies.get('اینستا'), 'اینستاگرام: https://instagram.com/sample_user');
  assert.equal(replies.get('تلگرام'), 'تلگرام: https://t.me/PatoghKickBot');
  assert.equal(replies.has('x'), false, 'no saved id -> command stays silent');
  assert.equal(replies.has('یوتیوب'), false);
  const cmds = social.socialCommandsFor(settings);
  assert.deepEqual(cmds.map((c) => c.key).sort(), ['social_instagram', 'social_telegram']);
});

test('monitor: rotate/status/data/revoke, wrong token gives nothing', async () => {
  db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)').run(4242, 'testchan', 'testchan', Date.now());
  db.prepare(`INSERT INTO live_state (channel_id, is_live, title, category_name, viewers, started_at, updated_at)
    VALUES (?, 1, ?, ?, ?, ?, ?)`).run(4242, 'تست زنده', 'Just Chatting', 12, Date.now(), Date.now());
  assert.deepEqual(monitor.status(4242), { enabled: false, updated_at: null, token: null, url: null });
  const token = monitor.rotate(4242);
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(monitor.status(4242).enabled, true);
  const snap = await monitor.data(token);
  assert.ok(snap, 'valid token returns a snapshot');
  assert.equal(snap.channel.slug, 'testchan');
  assert.equal(snap.live, true);
  assert.equal(snap.title, 'تست زنده');
  assert.equal(snap.viewers, 12);
  assert.equal(snap.goal.target, 0);
  assert.equal(JSON.stringify(snap).includes('tok_'), false, 'snapshot must never contain a token');
  assert.equal(await monitor.data('not-a-valid-token'), null);
  // Tamper the last char, but pick a replacement that is guaranteed to
  // differ: a 32-byte token is 43 base64url chars and the last char only
  // carries 4 significant bits, so ~1 in 16 tokens already end in 'A' —
  // replacing the last char with 'A' would then be a no-op and the
  // "wrong" token would still return the snapshot (same class of flake
  // as the secrets tamper test fixed in 1406f0de).
  const wrongToken = token.slice(0, -1) + (token.endsWith('A') ? 'B' : 'A');
  assert.equal(await monitor.data(wrongToken), null, 'wrong token gives nothing');
  monitor.revoke(4242);
  assert.equal(monitor.status(4242).enabled, false);
  assert.equal(await monitor.data(token), null, 'revoked token gives nothing');
});

test('demo-data: one deterministic dataset, same values on every build', () => {
  const now = 1796000000000;
  const a = demoData.buildDemoData(now);
  const b = demoData.buildDemoData(now);
  assert.deepEqual(a, b, 'same input -> identical dataset (no per-page invented numbers)');
  assert.equal(a.status.viewers, 348);
  assert.equal(a.goal.current, 2450000);
  assert.equal(a.goal.target, 4000000);
  assert.equal(a.goal.source, 'demo');
  assert.equal(a.donations[0].amount, 350000);
  assert.equal(a.status.is_live, true);
});
