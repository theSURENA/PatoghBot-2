// Fix batch 3 — Persian streamer directory (admin «استریمرهای کیک») +
// honest streamer counting. All slugs/names here are fictional fixtures.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-dir-'));
process.env.DB_PATH = path.join(dir, 'test.db');
process.env.ADMIN_KEY = 'directory-test-owner-key';
process.env.PATOGH_DIRECTORY_SYNC = 'off';

const express = require('express');
const db = require('./db');
const directory = require('./streamer-directory');
const adminRoutes = require('./admin-routes');
directory._setProfileDelayForTest(0);

const now = Date.now();
// Registered channels: one real streamer (recorded session), one bare
// login that never streamed, one known only via the public directory.
db.prepare('INSERT INTO channels (id, slug, username, plan, created_at) VALUES (?, ?, ?, ?, ?)')
  .run(2001, 'fictional_live_one', 'FictionalLiveOne', 'free', now);
db.prepare('INSERT INTO channels (id, slug, username, plan, created_at) VALUES (?, ?, ?, ?, ?)')
  .run(2002, 'fictional_never_streamed', 'FictionalNever', 'free', now);
db.prepare('INSERT INTO channels (id, slug, username, plan, created_at) VALUES (?, ?, ?, ?, ?)')
  .run(2003, 'fictional_dir_member', 'FictionalDirMember', 'pro', now);
db.prepare('INSERT INTO stream_sessions (channel_id, started_at, ended_at) VALUES (?, ?, ?)')
  .run(2001, now - 7200e3, now - 3600e3);

const KICK_PAYLOAD = {
  data: {
    livestreams: [
      {
        id: 'ls-1', title: 'استریم ساختگی یک', viewer_count: 321, language: 'fa',
        start_time: new Date(now - 1800e3).toISOString(),
        channel: { id: 11, slug: 'fictional_live_one', username: 'FictionalLiveOne', profile_pic: 'https://files.kick.com/fictional/a.webp' },
        category: { id: 15, name: 'Just Chatting', slug: 'just-chatting' },
      },
      {
        id: 'ls-2', title: 'Fictional stream two', viewer_count: 54, language: 'fa',
        start_time: new Date(now - 900e3).toISOString(),
        channel: { id: 12, slug: 'fictional_kick_only', username: 'FictionalKickOnly', profile_pic: null },
        category: { id: 1, name: 'Counter-Strike 2', slug: 'counter-strike-2' },
      },
      {
        id: 'ls-3', title: 'Not Persian', viewer_count: 9999, language: 'en',
        channel: { id: 13, slug: 'fictional_english', username: 'FictionalEnglish', profile_pic: null },
        category: { id: 15, name: 'Just Chatting', slug: 'just-chatting' },
      },
    ],
    pagination: {},
  },
};

const TF_DIRECTORY_HTML = `<!doctype html><html><body>
  <a class="rd-ch-card" href="https://twitchfarsi.com/fictional_tf_name" wire:navigate>
    <img class="av" src="https://static-cdn.jtvnw.net/fictional/avatar.png" alt="x">
    <div class="nm">Fictional Tf Name</div>
    <div class="fl">۱٬۰۰۰ دنبال‌کننده</div>
  </a>
  <a class="rd-ch-card" href="https://twitchfarsi.com/fictional_dir_member" wire:navigate>
    <img class="av" src="https://static-cdn.jtvnw.net/fictional/avatar2.png" alt="x">
    <div class="nm">Fictional Dir Member</div>
    <div class="fl">۲٬۰۰۰ دنبال‌کننده</div>
  </a>
</body></html>`;

const TF_PROFILE_HTML = `<!doctype html><html><body>
  <a href="https://kick.com/fictional_dir_member">Kick</a>
  <a href="https://twitch.tv/fictional_dir_member">Twitch</a>
  <a href="https://kick.com/browse">Browse</a>
</body></html>`;
const TF_PROFILE_NO_KICK = `<!doctype html><html><body>
  <a href="https://twitch.tv/fictional_tf_name">Twitch</a>
  <a href="https://instagram.com/fictional_tf_name">Instagram</a>
</body></html>`;

test('parsers: kick livestreams (fa only) + twitchfarsi cards + profile links', () => {
  const items = directory.parseKickLivestreams(KICK_PAYLOAD);
  assert.equal(items.length, 2, 'non-fa stream filtered out');
  assert.equal(items[0].slug, 'fictional_live_one');
  assert.equal(items[0].viewers, 321);
  assert.equal(items[0].category, 'Just Chatting');
  assert.ok(items[0].started_at > 0);
  assert.throws(() => directory.parseKickLivestreams({ data: {} }));

  const entries = directory.parseTwitchFarsiDirectory(TF_DIRECTORY_HTML);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].tf_slug, 'fictional_tf_name');
  assert.equal(entries[0].display_name, 'Fictional Tf Name');
  assert.match(entries[0].avatar_url, /^https:\/\//);

  const links = directory.parseProfileLinks(TF_PROFILE_HTML);
  assert.equal(links.kick_slug, 'fictional_dir_member');
  assert.equal(links.links.twitch, 'https://twitch.tv/fictional_dir_member');
  assert.equal(directory.parseProfileLinks(TF_PROFILE_NO_KICK).kick_slug, '');
});

test('kick sync upserts live rows; a later empty live list marks them offline, never deletes', async () => {
  directory._setFetchForTest(async () => ({ ok: true, status: 200, text: async () => JSON.stringify(KICK_PAYLOAD) }));
  const r1 = await directory.syncKick({ force: true });
  assert.equal(r1.ok, true);
  assert.equal(r1.count, 2);
  let list = directory.listDirectory({});
  assert.equal(list.counts.live_now, 2);
  assert.equal(list.items[0].slug, 'fictional_live_one', 'live sorted by viewers desc');
  assert.equal(list.items[0].registered_channel_id, 2001, 'registered badge data');
  assert.deepEqual(list.items[0].sources, ['kick']);

  directory._setFetchForTest(async () => ({
    ok: true, status: 200,
    text: async () => JSON.stringify({ data: { livestreams: [], pagination: {} } }),
  }));
  const r2 = await directory.syncKick({ force: true });
  assert.equal(r2.ok, true);
  list = directory.listDirectory({});
  assert.equal(list.counts.live_now, 0);
  assert.equal(list.counts.total, 2, 'rows kept after going offline');
  assert.ok(list.items.find((i) => i.slug === 'fictional_live_one').last_seen_live > 0);
});

test('failed kick fetch keeps last-good data and records the error honestly', async () => {
  directory._setFetchForTest(async () => ({ ok: false, status: 403, text: async () => 'blocked' }));
  const r = await directory.syncKick({ force: true });
  assert.equal(r.ok, false);
  const list = directory.listDirectory({});
  assert.equal(list.counts.total, 2, 'data preserved on failure');
  assert.match(list.sync.kick.last_error, /403/);
  assert.ok(list.sync.kick.last_success_at > 0, 'last success still recorded');
});

test('twitchfarsi sync: profile links learned once, kick slug keys the row, sources merge', async () => {
  let profileFetches = 0;
  directory._setFetchForTest(async (url) => {
    if (url === 'https://twitchfarsi.com/streamers') return { ok: true, status: 200, text: async () => TF_DIRECTORY_HTML };
    profileFetches += 1;
    if (url.endsWith('/fictional_dir_member')) return { ok: true, status: 200, text: async () => TF_PROFILE_HTML };
    return { ok: true, status: 200, text: async () => TF_PROFILE_NO_KICK };
  });
  const r = await directory.syncTwitchFarsi({ force: true });
  assert.equal(r.ok, true);
  assert.equal(r.count, 2);
  // Batch 5: profiles are learned by the enrichment queue, not inline.
  const en = await directory.enrichProfiles();
  assert.equal(en.count, 2);
  assert.equal(profileFetches, 2);

  const list = directory.listDirectory({});
  const member = list.items.find((i) => i.slug === 'fictional_dir_member');
  assert.ok(member, 'row keyed by kick slug');
  assert.equal(member.kick_url, 'https://kick.com/fictional_dir_member');
  assert.equal(member.registered_channel_id, 2003);
  assert.deepEqual(member.sources, ['twitchfarsi']);
  const tfOnly = list.items.find((i) => i.slug === 'fictional_tf_name');
  assert.equal(tfOnly, undefined, 'unverified row kept in DB but never listed');

  // Fresh profiles are not refetched (weekly re-verification only).
  profileFetches = 0;
  const r2 = await directory.syncTwitchFarsi({ force: true });
  assert.equal(r2.ok, true);
  const en2 = await directory.enrichProfiles();
  assert.equal(en2.count, 0);
  assert.equal(profileFetches, 0, 'profiles not refetched');

  // Kick live appearance merges sources on the same row.
  directory.upsertKickLive([{
    slug: 'fictional_dir_member', display_name: 'FictionalDirMember', avatar_url: null,
    viewers: 77, category: 'Just Chatting', title: 'live now', started_at: now,
  }], Date.now());
  const merged = directory.listDirectory({}).items.find((i) => i.slug === 'fictional_dir_member');
  assert.deepEqual([...merged.sources].sort(), ['kick', 'twitchfarsi']);
  assert.equal(merged.is_live, true);
  assert.equal(merged.viewers, 77);
});

test('registered counting: bare login is not a streamer', () => {
  const stats = directory.registeredStats();
  assert.equal(stats.registered, 3);
  assert.equal(stats.streamers, 2, 'session evidence + directory presence count');
  assert.equal(stats.never_streamed, 1);
});

// ---------- admin endpoints ----------

const app = express();
app.use(express.json());
app.use('/admin', adminRoutes);
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  res.status(err.httpStatus || err.status || 500).json({ error: 'request_failed', message: err.message });
});
const server = http.createServer(app);
test.before(() => new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)));
test.after(() => new Promise((resolve) => server.close(resolve)));

function httpCall(method, pathname, { body, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? '' : JSON.stringify(body);
    const req = http.request({
      hostname: '127.0.0.1', port: server.address().port, path: pathname, method,
      headers: {
        ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
        ...headers,
      },
    }, (res) => {
      let raw = '';
      res.on('data', (c) => { raw += c; });
      res.on('end', () => {
        let json = null;
        try { json = JSON.parse(raw); } catch {}
        resolve({ status: res.statusCode, raw, json });
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

test('admin directory endpoints: auth-gated, counts honest, manual refresh audit-logged', async () => {
  const noAuth = await httpCall('GET', '/admin/api/directory');
  assert.equal(noAuth.status, 403);

  const login = await httpCall('POST', '/admin/api/login', { body: { admin_key: process.env.ADMIN_KEY } });
  assert.equal(login.status, 200);
  const auth = { Authorization: `Bearer ${login.json.token}` };

  const list = await httpCall('GET', '/admin/api/directory', { headers: auth });
  assert.equal(list.status, 200);
  assert.equal(list.json.counts.total, 3, 'verified only');
  assert.equal(list.json.counts.registered, 2);
  assert.ok(list.json.sync.kick && list.json.sync.twitchfarsi);

  const search = await httpCall('GET', '/admin/api/directory?q=kick_only', { headers: auth });
  assert.equal(search.json.items.length, 1);
  assert.equal(search.json.items[0].slug, 'fictional_kick_only');

  const slug = search.json.items[0].slug;
  for (const enabled of [true,false]) {
    const result = await httpCall('POST','/admin/api/directory/badge',{headers:auth,body:{slug,enabled}});
    assert.equal(result.status,200);
    const saved = await httpCall('GET','/admin/api/directory?q=kick_only',{headers:auth});
    assert.equal(saved.json.items[0].manual_badge,enabled);
    const guest = directory.guestFields(slug,{ownerSlug:'fixture_other_channel'});
    assert.equal(guest.guest_streamer,true);
    assert.equal(!!guest.guest_endorsed,enabled);
    assert.equal(directory.guestFields(slug,{ownerSlug:slug}).guest_streamer,false);
  }

  const ov = await httpCall('GET', '/admin/api/overview', { headers: auth });
  assert.equal(ov.json.streamers.total, 3, 'legacy total = registered accounts');
  assert.equal(ov.json.streamers.registered, 3);
  assert.equal(ov.json.streamers.actual_streamers, 2);
  assert.equal(ov.json.streamers.never_streamed, 1);
  assert.equal(ov.json.streamers.directory_total, 3, 'verified only');

  const streamers = await httpCall('GET', '/admin/api/streamers?limit=10', { headers: auth });
  const bySlug = Object.fromEntries(streamers.json.items.map((i) => [i.slug, i]));
  assert.equal(bySlug.fictional_live_one.ever_streamed, true);
  assert.equal(bySlug.fictional_never_streamed.ever_streamed, false);
  assert.equal(bySlug.fictional_dir_member.ever_streamed, true);
  assert.equal(streamers.json.counts.never_streamed, 1);

  directory._setFetchForTest(async (url) => {
    if (String(url).includes('web.kick.com')) {
      return { ok: true, status: 200, text: async () => JSON.stringify(KICK_PAYLOAD) };
    }
    return { ok: false, status: 503, text: async () => 'down' };
  });
  const refresh = await httpCall('POST', '/admin/api/directory/refresh', { headers: auth, body: { source: 'kick' } });
  assert.equal(refresh.status, 200);
  assert.equal(refresh.json.ok, true);
  assert.equal(refresh.json.counts.live_now, 2);
  const audit = db.prepare("SELECT * FROM admin_audit_logs WHERE action = 'directory_refresh' ORDER BY id DESC LIMIT 1").get();
  assert.ok(audit, 'manual refresh audit-logged');
  directory._setFetchForTest(null);
});
