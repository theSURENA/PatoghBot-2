// Batch 8 — Kick channel points. All names/ids are fictional; Kick's API
// is mocked through channel-points' injectable api (no network).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-batch8-points-'));
process.env.DB_PATH = path.join(dir, 'test.db');
globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({}) });

const express = require('express');
const db = require('./db');
const session = require('./session');
const routes = require('./routes');
const channelPoints = require('./channel-points');
const webhooks = require('./webhooks');
const config = require('./config');
const socialStats = require('./social-stats');

const C = 9201;
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, scopes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
  .run(C, 'fictional-chan', 'fictional-chan', 'token-x', now + 3600e3, 'user:read channel:read', now);
const owner = session.createSession(C);
db.prepare("INSERT INTO moderators(channel_id,kick_user_id,username,added_at) VALUES(?,?,'fixture_access',0)").run(C,4343);
const moderator = session.createSession(C, 'moderator', 4343);

const app = express();
app.use(express.json());
app.use('/api', routes.api);
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  res.status(err.httpStatus || err.status || 500).json({ error: 'request_failed', message: err.message, code: err.code || null });
});
const server = http.createServer(app);
test.before(() => new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)));
test.after(() => new Promise((resolve) => server.close(resolve)));

function request(method, pathname, token, body) {
  return new Promise((resolve, reject) => {
    const text = body === undefined ? '' : JSON.stringify(body);
    const req = http.request({
      hostname: '127.0.0.1', port: server.address().port, path: pathname, method,
      headers: {
        ...(token ? { Cookie: `pb_session=${encodeURIComponent(token)}` } : {}),
        ...(text ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(text) } : {}),
      },
    }, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (part) => { data += part; });
      res.on('end', () => resolve({ status: res.statusCode, body: data ? JSON.parse(data) : {} }));
    });
    req.on('error', reject);
    if (text) req.write(text);
    req.end();
  });
}

// In-memory fake Kick rewards API (OpenAPI shapes).
function fakeKick() {
  const rewards = new Map();
  const calls = [];
  let seq = 0;
  const api = async (pathName, opts = {}) => {
    calls.push({ path: pathName, method: opts.method || 'GET', body: opts.body, query: opts.query });
    const method = opts.method || 'GET';
    if (pathName === '/public/v1/channels/rewards' && method === 'GET') {
      return { data: [...rewards.values()] };
    }
    if (pathName === '/public/v1/channels/rewards' && method === 'POST') {
      seq += 1;
      const reward = { id: `REWARD${seq}`, is_paused: false, ...opts.body };
      rewards.set(reward.id, reward);
      return { data: reward };
    }
    const m = /^\/public\/v1\/channels\/rewards\/([^/]+)$/.exec(pathName);
    if (m && method === 'PATCH') {
      const reward = rewards.get(m[1]);
      if (!reward) { const e = new Error('not found'); e.upstreamStatus = 404; throw e; }
      Object.assign(reward, opts.body);
      return { data: reward };
    }
    if (m && method === 'DELETE') {
      if (!rewards.delete(m[1])) { const e = new Error('not found'); e.upstreamStatus = 404; throw e; }
      return null;
    }
    if (pathName === '/public/v1/channels/rewards/redemptions' && method === 'GET') {
      return {
        data: [{
          reward: { id: 'REWARD1', title: 'جایزه نمونه', cost: 500, can_manage: true },
          redemptions: [{
            id: 'REDEMPTION1', status: 'pending', user_input: 'متن نمونه',
            redeemed_at: new Date(now - 5 * 60e3).toISOString(),
            redeemer: { user_id: 777001 },
          }],
        }],
        pagination: { next_cursor: '' },
      };
    }
    if (pathName.endsWith('/redemptions/accept') || pathName.endsWith('/redemptions/reject')) {
      const id = opts.body.ids[0];
      if (id === 'NOTOWNED1') return { data: [{ id, reason: 'NOT_OWNED' }] };
      if (id === 'GONE1') return { data: [{ id, reason: 'NOT_FOUND' }] };
      if (id === 'FORBIDDEN1') { const e = new Error('forbidden'); e.upstreamStatus = 403; throw e; }
      return { data: [] };
    }
    throw new Error(`unexpected fake Kick call ${method} ${pathName}`);
  };
  return { api, calls, rewards };
}

test('اسکوپ چنل‌پوینت در ورود پیش‌فرض (دسترسی کامل) است — بچ ۱۰', () => {
  assert.ok(config.kick.moderationScopes.includes('channel:rewards:read'));
  assert.ok(config.kick.moderationScopes.includes('channel:rewards:write'));
  assert.ok(config.kick.basicScopes.includes('channel:rewards:read'));
  assert.ok(config.kick.scopes.includes('moderation:ban'));
});

test('بدون اسکوپ: وضعیت صادقانه ۲۰۰، بدون جایزه ساختگی و بدون تماس با Kick', async () => {
  let called = 0;
  channelPoints._setApiForTest(async () => { called += 1; throw new Error('must not be called'); });
  const res = await request('GET', '/api/channel-points', owner);
  assert.equal(res.status, 200);
  assert.equal(res.body.scope_ok, false);
  assert.deepEqual(res.body.rewards, []);
  assert.match(res.body.guidance, /channel:rewards:read/);
  assert.match(res.body.guidance, /Developer Portal/);
  assert.equal(called, 0);
});

test('CRUD جایزه با Kick جعلی + ماتریس دسترسی مادریتور', async () => {
  db.prepare('UPDATE channels SET scopes = ? WHERE id = ?')
    .run('user:read channel:read channel:rewards:read channel:rewards:write', C);
  const fake = fakeKick();
  channelPoints._setApiForTest(fake.api);

  // Moderator cannot create (structural), owner can.
  const denied = await request('POST', '/api/channel-points/rewards', moderator, { title: 'x', cost: 10 });
  assert.equal(denied.status, 403);
  const created = await request('POST', '/api/channel-points/rewards', owner, {
    title: 'جایزه نمونه', description: 'توضیح', cost: 500, background_color: '#B5F23D',
    is_user_input_required: true, enabled: true,
  });
  assert.equal(created.status, 200);
  assert.equal(created.body.reward.id, 'REWARD1');
  assert.equal(created.body.reward.enabled, true);
  assert.equal(created.body.reward.background_color, '#B5F23D');
  assert.deepEqual(fake.calls.slice(-2).map(c=>c.method), ['POST','GET']); assert.equal(fake.calls.at(-2).body.is_enabled, true);

  // Validation: bad cost / color never reach Kick.
  assert.equal((await request('POST', '/api/channel-points/rewards', owner, { title: 'x', cost: 0 })).status, 400);
  assert.equal((await request('POST', '/api/channel-points/rewards', owner, { title: 'x', cost: 5, background_color: 'red' })).status, 400);
  const beforeInvalid = fake.calls.length;
  for (const invalid of ['', null, '#123', '#ZZ0000', ['#123456'], 100]) {
    assert.equal((await request('PATCH', '/api/channel-points/rewards/REWARD1', owner, { background_color: invalid })).status, 400);
  }
  assert.equal(fake.calls.length, beforeInvalid);
  assert.equal((await request('PATCH', '/api/channel-points/rewards/REWARD1', moderator, { background_color: '#010203' })).status, 403);
  assert.equal(fake.calls.length, beforeInvalid);
  const recolored = await request('PATCH', '/api/channel-points/rewards/REWARD1', owner, { background_color: '#1122aA' });
  assert.equal(recolored.status, 200);
  assert.equal(recolored.body.reward.background_color, '#1122aA');
  assert.deepEqual(fake.calls.slice(-2).map(c => c.method), ['PATCH', 'GET']);
  assert.equal(fake.calls.at(-2).body.background_color, '#1122aA');


  // Moderator toggle is operational; field edit + delete are owner-only.
  const toggled = await request('PATCH', '/api/channel-points/rewards/REWARD1', moderator, { enabled: false });
  assert.equal(toggled.status, 200);
  assert.equal(toggled.body.reward.enabled, false);
  assert.equal((await request('PATCH', '/api/channel-points/rewards/REWARD1', moderator, { cost: 999 })).status, 403);
  assert.equal((await request('DELETE', '/api/channel-points/rewards/REWARD1', moderator)).status, 403);

  // Overview merges Kick pending (grouped shape) into the queue + history.
  const overview = await request('GET', '/api/channel-points', moderator);
  assert.equal(overview.status, 200);
  assert.equal(overview.body.scope_ok, true);
  assert.equal(overview.body.rewards.length, 1);
  assert.equal(overview.body.rewards[0].background_color, '#1122aA');
  assert.equal(overview.body.pending.length, 1);
  assert.equal(overview.body.pending[0].username, 'کاربر #777001');
  assert.equal(overview.body.pending[0].input, 'متن نمونه');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM channel_point_redemptions WHERE channel_id = ?').get(C).n, 1);

  // Sound mapping (moderator operational), visible on the reward.
  const sound = await request('PUT', '/api/channel-points/rewards/REWARD1/sound', moderator, { sound_key: 'ding' });
  assert.equal(sound.status, 200);
  assert.equal(sound.body.sound, 'ding');
  const after = await request('GET', '/api/channel-points', owner);
  assert.equal(after.body.rewards[0].sound, 'ding');
  assert.equal(after.body.sounds.REWARD1, 'ding');
  const cleared = await request('PUT', '/api/channel-points/rewards/REWARD1/sound', owner, { sound_key: '' });
  assert.equal(cleared.body.sound, null);

  // Owner delete works and drops the sound mapping row.
  await request('PUT', '/api/channel-points/rewards/REWARD1/sound', owner, { sound_key: 'pop' });
  assert.equal((await request('DELETE', '/api/channel-points/rewards/REWARD1', owner)).status, 200);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM channel_points_sounds WHERE channel_id = ?').get(C).n, 0);
});

test('صف: مادریتور تأیید می‌کند؛ خطاهای Kick صادقانه نگاشت می‌شوند', async () => {
  const fake = fakeKick();
  channelPoints._setApiForTest(fake.api);
  const accepted = await request('POST', '/api/channel-points/redemptions/REDEMPTION1/accept', moderator);
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.status, 'accepted');
  assert.equal(
    db.prepare('SELECT status FROM channel_point_redemptions WHERE channel_id = ? AND kick_redemption_id = ?').get(C, 'REDEMPTION1').status,
    'accepted',
  );
  // Accept call shape: POST .../redemptions/accept { ids: [...] }
  const call = fake.calls.find((c) => c.path.endsWith('/accept'));
  assert.deepEqual(call.body, { ids: ['REDEMPTION1'] });

  const notOwned = await request('POST', '/api/channel-points/redemptions/NOTOWNED1/reject', moderator);
  assert.equal(notOwned.status, 409);
  assert.match(notOwned.body.message, /Kick اجازه‌ی تعیین تکلیف/);
  const gone = await request('POST', '/api/channel-points/redemptions/GONE1/accept', owner);
  assert.equal(gone.status, 404);
  const forbidden = await request('POST', '/api/channel-points/redemptions/FORBIDDEN1/accept', owner);
  assert.equal(forbidden.status, 403);
  assert.match(forbidden.body.message, /channel:rewards:read/);
});

test('وب‌هوک درخواست: ذخیره idempotent و به‌روزرسانی وضعیت', async () => {
  const payload = {
    broadcaster: { user_id: C, username: 'fictional-chan' },
    redeemer: { user_id: 777002, username: 'FictionalViewer' },
    reward: { id: 'REWARD9', title: 'جایزه وب‌هوک', cost: 100 },
    id: 'WEBHOOK1',
    status: 'pending',
    user_input: 'سلام نمونه',
    redeemed_at: new Date(now - 60e3).toISOString(),
  };
  await webhooks.dispatch('channel.reward.redemption.updated', payload);
  await webhooks.dispatch('channel.reward.redemption.updated', { ...payload, status: 'accepted' });
  const rows = db.prepare('SELECT * FROM channel_point_redemptions WHERE channel_id = ? AND kick_redemption_id = ?').all(C, 'WEBHOOK1');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, 'accepted');
  assert.equal(rows[0].username, 'FictionalViewer');
  assert.equal(rows[0].reward_title, 'جایزه وب‌هوک');
  assert.equal(rows[0].input, 'سلام نمونه');
});

test('آمار از تاریخچه ذخیره‌شده: امروز/هفته/برترین‌ها', () => {
  const DAY = 86400e3;
  const seed = (id, title, username, at) => channelPoints.storeRedemption(C, {
    kick_redemption_id: id, reward_id: 'R', reward_title: title, username, status: 'accepted', redeemed_at: at,
  });
  seed('STAT1', 'جایزه الف', 'ViewerA', now - 3600e3);
  seed('STAT2', 'جایزه الف', 'ViewerA', now - 2 * DAY);
  seed('STAT3', 'جایزه ب', 'ViewerB', now - 3 * DAY);
  seed('STAT4', 'جایزه الف', 'ViewerB', now - 30 * DAY);
  const stats = channelPoints.statsOf(C, now);
  assert.ok(stats.today >= 1);
  assert.ok(stats.week >= 3);
  assert.equal(stats.top_rewards[0].title, 'جایزه الف');
  assert.ok(stats.top_redeemers.some((r) => r.username === 'ViewerA'));
});

test('داده نمایشی کاملاً ساختگی و برچسب‌دار است', () => {
  const demo = channelPoints.demoData(now);
  assert.equal(demo.demo, true);
  assert.ok(demo.rewards.every((r) => r.title.includes('نمایشی')));
  assert.ok(demo.pending.every((r) => ['DemoViewer', 'SampleFan'].includes(r.username)));
});

test('دلیل نبود آمار شبکه اجتماعی از سرور تا پاسخ API می‌رسد', async () => {
  const settings = { social: { instagram: [{ label: '', handle: 'fictional.handle' }] } };
  db.prepare('UPDATE channels SET settings = ? WHERE id = ?').run(JSON.stringify(settings), C);
  const original = socialStats.fetchChannelSocialStats;
  socialStats.fetchChannelSocialStats = async () => ({
    instagram: [{ available: false, count: null, text: null, reason: 'دلیل آزمایشی نبود آمار', fetched_at: null }],
  });
  try {
    const res = await request('GET', '/api/social/stats', owner);
    assert.equal(res.status, 200);
    const insta = res.body.items.find((i) => i.key === 'instagram');
    assert.equal(insta.stats_reason, 'دلیل آزمایشی نبود آمار');
    assert.equal(insta.accounts[0].stats_reason, 'دلیل آزمایشی نبود آمار');
    assert.equal(insta.stats_available, false);
  } finally {
    socialStats.fetchChannelSocialStats = original;
  }
});

test.after(() => channelPoints._setApiForTest(null));
