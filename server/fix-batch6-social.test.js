// Fix batch 6A (2026-12-11): social stats verified/fixed, Discord added,
// several accounts per platform with lossless migration from the legacy
// single-string shape. Fictional fixtures only; network is stubbed.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-fixbatch6-'));
const dbPath = path.join(dir, 'test.db');
process.env.DB_PATH = dbPath;
process.env.ADMIN_KEY = 'fixbatch6-admin-key';

const OWNER = 9101;
const MOD = 9303;

// Seed a pre-migration database: legacy settings.social single strings.
{
  const Database = require('better-sqlite3');
  const seed = new Database(dbPath);
  seed.exec(`CREATE TABLE channels (
    id INTEGER PRIMARY KEY, slug TEXT NOT NULL, username TEXT NOT NULL,
    plan TEXT NOT NULL DEFAULT 'free', access_token TEXT, refresh_token TEXT,
    token_expires_at INTEGER, settings TEXT NOT NULL DEFAULT '{}',
    scopes TEXT, created_at INTEGER NOT NULL
  );`);
  seed.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, settings, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(OWNER, 'ownerchan', 'ownerchan', 'tok-owner', Date.now() + 3600e3,
      JSON.stringify({ social: { instagram: 'legacy_ig', x: '', telegram: 'legacy_tg', youtube: '' } }), Date.now());
  seed.close();
}

// Stub every public stats source; tests never touch the network.
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  if (u.startsWith('http://127.0.0.1:')) return realFetch(url, opts);
  if (u.startsWith('https://t.me/')) {
    return { ok: true, status: 200, text: async () => '<div class="tgme_page_extra">12 345 subscribers</div>' };
  }
  if (u.startsWith('https://www.youtube.com/')) {
    return { ok: true, status: 200, text: async () => '{"subtitle":{"content":"@samplechan • 12.3K subscribers"}}' };
  }
  if (u.startsWith('https://discord.com/api/v9/invites/')) {
    return { ok: true, status: 200, json: async () => ({ approximate_member_count: 4321, approximate_presence_count: 321 }) };
  }
  if (u.startsWith('https://syndication.twitter.com/')) {
    return { ok: false, status: 429, text: async () => 'Rate limit exceeded', json: async () => null };
  }
  if (u.startsWith('https://x.com/')) {
    const handle = u.split('/').pop();
    return { ok: true, status: 200, text: async () => `<a href="/${handle}/verified_followers"><div><span>1.2M</span> <span>Followers</span></div></a>` };
  }
  if (u.startsWith('https://dumpor.io/')) {
    return { ok: true, status: 200, text: async () => '<span>Followers</span><dl><dd>9.8K</dd></dl>' };
  }
  return { ok: false, status: 429, text: async () => '', json: async () => null };
};

const express = require('express');
const db = require('./db');
const session = require('./session');
const channels = require('./channels');
const social = require('./social');
const socialStats = require('./social-stats');
const routes = require('./routes');

db.prepare('INSERT INTO moderators (channel_id, kick_user_id, username, added_at) VALUES (?, ?, ?, ?)')
  .run(OWNER, MOD, 'modchan', Date.now());

const app = express();
app.set('trust proxy', true);
app.use(express.json());
app.use('/api', routes.api);
// Same error shape as server/index.js (httpError -> its status).
app.use((err, req, res, next) => {
  const status = err.httpStatus || err.status || 500;
  res.status(status).json({ error: 'error', message: status >= 500 ? 'خطای داخلی سرور' : err.message });
});
const server = http.createServer(app);
let base = '';
test.before(() => new Promise((resolve) => {
  server.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${server.address().port}`; resolve(); });
}));
test.after(() => new Promise((resolve) => server.close(resolve)));

const ownerCookie = () => `pb_session=${session.createSession(OWNER, 'owner', null)}`;
const modCookie = () => `pb_session=${session.createSession(OWNER, 'moderator', MOD)}`;
async function reqJson(method, p, body, cookie) {
  const res = await fetch(`${base}${p}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}

// ---- migration ----

test('DB migration: legacy single strings become one-element lists, losslessly', () => {
  const stored = JSON.parse(db.prepare('SELECT settings FROM channels WHERE id = ?').get(OWNER).settings);
  assert.deepEqual(stored.social, {
    instagram: [{ label: '', handle: 'legacy_ig' }],
    x: [],
    telegram: [{ label: '', handle: 'legacy_tg' }],
    youtube: [],
    discord: [],
    twitch: [],
  });
  const settings = channels.getSettings(OWNER);
  assert.equal(settings.social.instagram[0].handle, 'legacy_ig');
  assert.deepEqual(settings.social.discord, []);
});

test('normalizeSocial: mixed legacy/new shapes, fallback keeps other platforms', () => {
  const out = social.normalizeSocial(
    { instagram: [{ label: 'اصلی', handle: 'main_ig' }, 'second.ig'] },
    { telegram: 'keep_tg', discord: [{ handle: 'code1', kind: 'invite' }] },
  );
  assert.deepEqual(out.instagram, [
    { label: 'اصلی', handle: 'main_ig' },
    { label: '', handle: 'second.ig' },
  ]);
  assert.deepEqual(out.telegram, [{ label: '', handle: 'keep_tg' }]);
  assert.deepEqual(out.discord, [{ label: '', handle: 'code1', kind: 'invite' }]);
  assert.deepEqual(out.x, []);
});

// ---- Discord parsing ----

test('discord: invite link/code vs username parsing and URLs', () => {
  assert.deepEqual(social.cleanDiscordAccount('https://discord.gg/AbC-123'), { label: '', handle: 'AbC-123', kind: 'invite' });
  assert.deepEqual(social.cleanDiscordAccount('discord.com/invite/xyz9'), { label: '', handle: 'xyz9', kind: 'invite' });
  assert.deepEqual(social.cleanDiscordAccount('barecode'), { label: '', handle: 'barecode', kind: 'invite' });
  assert.deepEqual(social.cleanDiscordAccount('@some.user'), { label: '', handle: 'some.user', kind: 'user' });
  assert.deepEqual(social.cleanDiscordAccount('https://discord.com/users/123456789012345678'),
    { label: '', handle: '123456789012345678', kind: 'user' });
  assert.throws(() => social.cleanDiscordAccount('bad code!'), /دیسکورد/);
  assert.equal(social.accountUrl('discord', { handle: 'AbC-123', kind: 'invite' }), 'https://discord.gg/AbC-123');
  assert.equal(social.accountUrl('discord', { handle: 'some.user', kind: 'user' }), null);
  assert.equal(socialStats.parseDiscordInvite({ approximate_member_count: 4321 }), 4321);
  assert.equal(socialStats.parseDiscordInvite({}), null);
  assert.equal(socialStats.parseDiscordInvite(null), null);
});

test('youtube channel/ path handles survive cleaning (was truncated to "channel")', () => {
  assert.equal(social.cleanHandle('https://youtube.com/channel/UCsample123', 'youtube'), 'channel/UCsample123');
  assert.equal(social.accountUrl('youtube', { handle: 'channel/UCsample123' }), 'https://www.youtube.com/channel/UCsample123');
});

// ---- command replies ----

test('command reply: primary command lists every account of the platform', () => {
  const settings = {
    social: {
      instagram: [{ label: 'اصلی', handle: 'main_ig' }, { label: 'دوم', handle: 'second.ig' }],
      discord: [{ label: '', handle: 'invitecode', kind: 'invite' }],
      x: [],
    },
  };
  const replies = social.socialCommandReplies(settings);
  assert.equal(replies.get('insta'), 'اینستاگرام: اصلی https://instagram.com/main_ig | دوم https://instagram.com/second.ig');
  assert.equal(replies.get('اینستا'), replies.get('insta'));
  assert.equal(replies.get('discord'), 'دیسکورد: https://discord.gg/invitecode');
  assert.equal(replies.get('دیسکورد'), 'دیسکورد: https://discord.gg/invitecode');
  assert.equal(replies.has('x'), false);
  const cmds = social.socialCommandsFor(settings);
  assert.deepEqual(cmds.map((c) => c.key).sort(), ['social_discord', 'social_instagram']);
});

// ---- stats fetchers ----

test('stats parsers: YouTube subtitle, X profile fallback, honest failures', async () => {
  assert.equal(
    socialStats.parseYouTubeSubscribers('{"subtitle":{"content":"@samplechan • 12.3K subscribers"}}', 'samplechan'),
    '12.3K مشترک',
  );
  assert.equal(
    socialStats.parseYouTubeSubscribers('{"subtitle":{"content":"@otherchan • 9M subscribers"}}', 'samplechan'),
    null,
    'a recommended channel subtitle must not be picked up',
  );
  assert.equal(
    socialStats.parseXProfileFollowers('<a href="/SampleHandle/verified_followers"><span>1.2M</span></a>', 'samplehandle'),
    '1.2M',
  );

  socialStats.clearCache();
  const x = await socialStats.fetchOne('x', 'samplehandle');
  assert.equal(x.available, true, 'syndication 429 falls back to the profile page');
  assert.equal(x.text, '1.2M دنبال‌کننده');
  const yt = await socialStats.fetchOne('youtube', 'samplechan');
  assert.equal(yt.available, true);
  assert.equal(yt.text, '12.3K مشترک');
  const dc = await socialStats.fetchOne('discord', { handle: 'invitecode', kind: 'invite' });
  assert.equal(dc.available, true);
  assert.equal(dc.count, 4321);
  const dcUser = await socialStats.fetchOne('discord', { handle: 'some.user', kind: 'user' });
  assert.equal(dcUser.available, false, 'username-only Discord has no count');
  assert.equal(dcUser.count, null);
  assert.equal(dcUser.fetched_at, null);
});

// ---- multi-account CRUD + permissions + audit ----

test('PUT /settings: moderator saves several accounts per platform + Discord; audit recorded', async () => {
  const res = await reqJson('PUT', '/api/settings', {
    social: {
      instagram: [{ label: 'اصلی', handle: 'main_ig' }, { label: 'دوم', handle: 'second.ig' }],
      x: [{ label: '', handle: 'samplehandle' }],
      telegram: [{ label: '', handle: 'sample_tg' }],
      youtube: [{ label: '', handle: 'samplechan' }],
      discord: [{ label: 'سرور', handle: 'discord.gg/invitecode' }, { label: '', handle: '@some.user' }],
    },
  }, modCookie());
  assert.equal(res.status, 200);
  assert.deepEqual(res.json.social.instagram, [
    { label: 'اصلی', handle: 'main_ig' },
    { label: 'دوم', handle: 'second.ig' },
  ]);
  assert.deepEqual(res.json.social.discord, [
    { label: 'سرور', handle: 'invitecode', kind: 'invite' },
    { label: '', handle: 'some.user', kind: 'user' },
  ]);
  const audit = db.prepare("SELECT actor_role, action FROM audit_log WHERE channel_id = ? AND action = 'social_edit' ORDER BY id DESC LIMIT 1").get(OWNER);
  assert.equal(audit.actor_role, 'moderator');
});

test('PUT /settings: invalid handle and too many accounts are rejected, nothing saved', async () => {
  const bad = await reqJson('PUT', '/api/settings', { social: { instagram: [{ handle: 'bad handle!' }] } }, ownerCookie());
  assert.equal(bad.status, 400);
  const many = await reqJson('PUT', '/api/settings', {
    social: { instagram: [1, 2, 3, 4, 5, 6].map((i) => ({ handle: `acc${i}` })) },
  }, ownerCookie());
  assert.equal(many.status, 400);
  assert.equal(channels.getSettings(OWNER).social.instagram.length, 2, 'previous accounts untouched');
});

test('GET /social/stats: per-account numbers, Discord invite count, username honest', async () => {
  socialStats.clearCache();
  const res = await reqJson('GET', '/api/social/stats', undefined, modCookie());
  assert.equal(res.status, 200);
  const byKey = Object.fromEntries(res.json.items.map((n) => [n.key, n]));
  assert.equal(byKey.instagram.accounts.length, 2);
  assert.equal(byKey.instagram.accounts[0].stats_available, true);
  assert.match(byKey.instagram.accounts[0].stats_text, /9\.8K/);
  assert.equal(byKey.instagram.accounts[1].stats_available, true);
  assert.equal(byKey.x.accounts[0].stats_text, '1.2M دنبال‌کننده');
  assert.equal(byKey.telegram.accounts[0].followers, 12345);
  assert.equal(byKey.youtube.accounts[0].stats_text, '12.3K مشترک');
  assert.equal(byKey.discord.accounts[0].followers, 4321);
  assert.equal(byKey.discord.accounts[0].stats_text, '4,321 عضو');
  assert.equal(byKey.discord.accounts[1].stats_available, false);
  assert.equal(byKey.discord.accounts[1].followers, null);
  // Primary mirrors the first account for older consumers.
  assert.equal(byKey.discord.followers, 4321);
  assert.equal(byKey.instagram.handle, 'main_ig');
});

// ---- import/export backward compatibility ----

test('settings export/import: new list shape round-trips; legacy file imports losslessly', async () => {
  const exported = await reqJson('GET', '/api/settings/export', undefined, ownerCookie());
  assert.equal(exported.status, 200);
  assert.equal(exported.json.settings.social.instagram.length, 2);
  assert.equal(exported.json.settings.social.discord[0].kind, 'invite');

  const legacy = {
    format: 'patoghbot-settings',
    version: 1,
    settings: {
      prefix: '!', bot_name: 'PatoghBot', greeting: '', banned_words: [],
      social: { instagram: 'legacy_ig', x: '', telegram: 'legacy_tg', youtube: '' },
    },
    commands: [],
    timers: [],
  };
  const imported = await reqJson('PUT', '/api/settings/import', legacy, ownerCookie());
  assert.equal(imported.status, 200);
  assert.deepEqual(imported.json.settings.social.instagram, [{ label: '', handle: 'legacy_ig' }]);
  assert.deepEqual(imported.json.settings.social.telegram, [{ label: '', handle: 'legacy_tg' }]);
  assert.deepEqual(imported.json.settings.social.discord, [], 'old file without Discord clears it like any replace-import');
});

// ---- dashboard wiring ----

test('dashboard UI: multi-account editor, Discord, asset versions', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'dashboard.html'), 'utf8');
  const js = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'dashboard.js'), 'utf8');
  assert.match(html, /id="socialAccounts"/);
  assert.match(html, /!دیسکورد/);
  assert.equal(html.includes('id="setInstagram"'), false, 'dead duplicate social inputs removed');
  assert.equal(html.includes('id="socInstagram"'), false);
  assert.match(html, /app\.css\?v=28/);
  assert.match(html, /dashboard\.js\?v=27/);
  assert.match(js, /collectSocial/);
  assert.match(js, /key: 'discord'/);
  assert.match(js, /social-add-btn/);
  // Polish: URL on its own line under the platform heading, and the
  // freshness label only when a count/stats_text was actually obtained.
  const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'app.css'), 'utf8');
  assert.match(js, /'ltr social-url'/);
  assert.match(css, /\.social-url\{display:block/);
  assert.equal((js.match(/if \(value && a\.fetched_at\)/g) || []).length, 2,
    'list + grid both gate «آمار گرفته‌شده» on a real value');
  assert.equal(js.includes('if (a.fetched_at)'), false);
});
