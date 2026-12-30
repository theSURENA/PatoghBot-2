// Batch 11 — channel-points redeem actions. Fictional names/ids only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-batch11-'));
process.env.DB_PATH = path.join(dir, 'test.db');
globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({}) });

const express = require('express');
const db = require('./db');
const session = require('./session');
const routes = require('./routes');
const actions = require('./redeem-actions');
const overlay = require('./overlay');

const C = 9301;
const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, scopes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
  .run(C, 'fictional-chan', 'fictional-chan', 'token-x', now + 3600e3,
    'user:read channel:read channel:write chat:write events:subscribe moderation:ban moderation:chat_message:manage channel:rewards:read channel:rewards:write', now);
const owner = session.createSession(C);

const app = express();
app.use('/api/channel-points/media', express.json({ limit: '12mb' }));
app.use(express.json());
app.use('/api', routes.api);
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  res.status(err.httpStatus || err.status || 500).json({ error: 'request_failed', message: err.message });
});
const server = http.createServer(app);
test.before(() => new Promise((resolve) => server.listen(0, '127.0.0.1', resolve)));
test.after(() => new Promise((resolve) => server.close(resolve)));

function request(method, pathname, body) {
  return new Promise((resolve, reject) => {
    const text = body === undefined ? '' : JSON.stringify(body);
    const req = http.request({
      hostname: '127.0.0.1', port: server.address().port, path: pathname, method,
      headers: {
        Cookie: `pb_session=${encodeURIComponent(owner)}`,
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

test('validateConfig: chain normalized, bad input rejected in Persian', () => {
  const cfg = actions.validateConfig({
    trigger: 'accept', gap_ms: 99999,
    steps: [
      { type: 'sound', source: { kind: 'builtin', value: 'coin' }, volume: 2 },
      { type: 'text', template: '{user} {reward}', position: 'nope', animation_in: 'bounce' },
    ],
  });
  assert.equal(cfg.trigger, 'accept');
  assert.equal(cfg.gap_ms, 10000);
  assert.equal(cfg.steps[0].volume, 1);
  assert.equal(cfg.steps[1].position, 'center');
  assert.equal(cfg.steps[1].animation_in, 'bounce');
  assert.throws(() => actions.validateConfig({ steps: [{ type: 'nope' }] }), /معتبر نیست/);
  assert.throws(() => actions.validateConfig({ steps: [{ type: 'image', source: { kind: 'url', value: 'http://x.example/a.gif' } }] }), /https/);
  assert.throws(() => actions.validateConfig({ steps: Array.from({ length: 13 }, () => ({ type: 'text', template: 'x' })) }), /حداکثر/);
  assert.throws(() => actions.validateConfig({ steps: [{ type: 'text', template: '  ' }] }), /لازم است/);
});

test('webhook SSRF guard: private/local/IP targets rejected, public https ok', () => {
  for (const bad of [
    'https://localhost/hook', 'https://127.0.0.1/hook', 'https://192.168.1.5/hook',
    'https://10.0.0.9/hook', 'https://172.16.0.2/hook', 'https://169.254.169.254/latest',
    'https://service.internal/hook', 'https://printer.local/hook', 'http://example.com/hook',
    'https://user:pass@example.com/hook', 'https://[::1]/hook',
  ]) {
    assert.throws(() => actions.validateWebhookUrl(bad), undefined, bad);
  }
  assert.equal(actions.validateWebhookUrl('https://hooks.example.com/redeem'), 'https://hooks.example.com/redeem');
  assert.equal(actions.isPrivateIp('8.8.8.8'), false);
  assert.equal(actions.isPrivateIp('100.64.1.1'), true);
});

test('template rendering resolves all variables', () => {
  assert.equal(
    actions.renderTemplate('{user} گرفت {reward} با {cost} — {input}',
      { user: 'DemoViewer', reward: 'هایدریت', cost: 500, input: 'آب بخور' }),
    'DemoViewer گرفت هایدریت با 500 — آب بخور');
});

test('legacy sound mapping migrates to chain step 1', () => {
  db.prepare('INSERT INTO channel_points_sounds (channel_id, reward_id, sound_key, updated_at) VALUES (?, ?, ?, ?)')
    .run(C, 'reward-legacy', 'fanfare', now);
  const cfg = actions.getAction(C, 'reward-legacy');
  assert.equal(cfg.steps.length, 1);
  assert.equal(cfg.steps[0].type, 'sound');
  assert.equal(cfg.steps[0].source.value, 'fanfare');
  assert.equal(actions.actionsOf(C)['reward-legacy'].steps[0].source.value, 'fanfare');
  // Unknown free-text key still migrates (never playable before either).
  db.prepare('INSERT INTO channel_points_sounds (channel_id, reward_id, sound_key, updated_at) VALUES (?, ?, ?, ?)')
    .run(C, 'reward-legacy-2', 'my custom sound', now);
  assert.equal(actions.getAction(C, 'reward-legacy-2').migrated_from_sound, 'my custom sound');
});

test('set/get action via API; overview carries actions; clear removes', async () => {
  const put = await request('PUT', '/api/channel-points/rewards/reward-1/actions', {
    trigger: 'arrival', gap_ms: 500,
    steps: [
      { type: 'sound', source: { kind: 'builtin', value: 'ding' } },
      { type: 'text', template: '{user} {reward} {input}' },
      { type: 'chat', template: '🎉 {user}' },
    ],
  });
  assert.equal(put.status, 200);
  assert.equal(put.body.action.steps.length, 3);
  const got = await request('GET', '/api/channel-points/rewards/reward-1/actions');
  assert.equal(got.body.action.steps[1].template, '{user} {reward} {input}');
  const bad = await request('PUT', '/api/channel-points/rewards/reward-1/actions', {
    steps: [{ type: 'webhook', url: 'https://127.0.0.1/x' }],
  });
  assert.equal(bad.status, 400);
});

test('media upload: caps + mime enforced, served by unguessable id', async () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString('base64');
  const ok = await request('POST', '/api/channel-points/media',
    { kind: 'image', mime: 'image/png', name: 'x.png', data_base64: png });
  assert.equal(ok.status, 200);
  assert.match(ok.body.media.id, /^[a-f0-9]{32}$/);
  assert.equal(actions.mediaById(ok.body.media.id).mime, 'image/png');
  const badMime = await request('POST', '/api/channel-points/media',
    { kind: 'image', mime: 'text/html', data_base64: png });
  assert.equal(badMime.status, 400);
  const big = Buffer.alloc(2 * 1024 * 1024 + 10).toString('base64');
  const tooBig = await request('POST', '/api/channel-points/media',
    { kind: 'image', mime: 'image/png', data_base64: big });
  assert.equal(tooBig.status, 400);
  assert.equal(actions.mediaById('not-an-id'), null);
});

test('run: arrival trigger queues once, dedupe, overlay slice in order', async () => {
  actions.setAction(C, 'reward-2', {
    trigger: 'arrival', gap_ms: 700,
    steps: [
      { type: 'text', template: '{user} {reward}' },
      { type: 'image', source: { kind: 'url', value: 'https://cdn.example.com/a.gif' } },
    ],
  });
  const r1 = actions.runForRedemption(C,
    { id: 'red-1', reward_id: 'reward-2', reward_title: 'جایزه نمونه', username: 'DemoViewer', input: '', cost: 100 }, 'arrival');
  assert.equal(r1.status, 'queued');
  // Same redemption again (webhook redelivery / accept after arrival): no re-run.
  assert.equal(actions.runForRedemption(C,
    { id: 'red-1', reward_id: 'reward-2', reward_title: 'جایزه نمونه', username: 'DemoViewer' }, 'accept'), null);
  const r2 = actions.runForRedemption(C,
    { id: 'red-2', reward_id: 'reward-2', reward_title: 'جایزه نمونه', username: 'SampleFan' }, 'arrival');
  assert.ok(r2.run_id > r1.run_id);
  const slice = actions.runsAfter(C, 0, Date.now() - 60000);
  const mine = slice.runs.filter((x) => x.reward_id === 'reward-2');
  assert.equal(mine.length, 2);
  assert.equal(mine[0].steps[0].text, 'DemoViewer جایزه نمونه');
  assert.equal(mine[0].gap_ms, 700);
  // Cursor at head: nothing replays.
  assert.equal(actions.runsAfter(C, slice.cursor, Date.now() - 60000).runs.length, 0);
  // Stale runs never pop.
  assert.equal(actions.runsAfter(C, 0, Date.now() + 60000).runs.length, 0);
});

test('accept trigger: arrival does not play, accept does', () => {
  actions.setAction(C, 'reward-3', {
    trigger: 'accept', steps: [{ type: 'text', template: '{user}' }],
  });
  assert.equal(actions.runForRedemption(C,
    { id: 'red-3', reward_id: 'reward-3', reward_title: 'x', username: 'DemoViewer' }, 'arrival'), null);
  const run = actions.runForRedemption(C,
    { id: 'red-3', reward_id: 'reward-3', reward_title: 'x', username: 'DemoViewer' }, 'accept');
  assert.equal(run.status, 'queued');
});

test('paused bot: run logged skipped_paused, nothing queued to overlay', () => {
  const { updateSettings } = require('./channels');
  updateSettings(C, { bot_enabled: false, muted: true });
  try {
    const run = actions.runForRedemption(C,
      { id: 'red-paused', reward_id: 'reward-2', reward_title: 'جایزه نمونه', username: 'DemoViewer' }, 'arrival');
    assert.equal(run.status, 'skipped_paused');
    const slice = actions.runsAfter(C, 0, Date.now() - 60000);
    assert.equal(slice.runs.some((x) => x.username === 'DemoViewer' && x.run_id === run.run_id), false);
    assert.ok(actions.recentRuns(C).some((x) => x.status === 'skipped_paused'));
  } finally {
    updateSettings(C, { bot_enabled: true, muted: false });
  }
});

test('webhook + chat side effects fire in chain order; DNS-private blocked', async () => {
  const calls = [];
  actions._setSayForTest(async (channelId, text) => { calls.push(['chat', text]); });
  actions._setLookupForTest(async () => [{ address: '93.184.216.34' }]);
  actions._setFetchForTest(async (url, opts) => {
    calls.push(['webhook', url, JSON.parse(opts.body).user]);
    return { ok: true, status: 200 };
  });
  actions.setAction(C, 'reward-4', {
    trigger: 'arrival',
    steps: [
      { type: 'chat', template: 'سلام {user}', delay_ms: 0, duration_ms: 500 },
      { type: 'webhook', url: 'https://hooks.example.com/redeem', delay_ms: 0, duration_ms: 500 },
    ],
  });
  actions.runForRedemption(C,
    { id: 'red-4', reward_id: 'reward-4', reward_title: 'x', username: 'DemoViewer' }, 'arrival');
  await new Promise((r) => setTimeout(r, 1200));
  assert.deepEqual(calls, [['chat', 'سلام DemoViewer'], ['webhook', 'https://hooks.example.com/redeem', 'DemoViewer']]);

  // DNS rebinding to a private address must not fire.
  calls.length = 0;
  actions._setLookupForTest(async () => [{ address: '10.1.2.3' }]);
  actions.runForRedemption(C,
    { id: 'red-5', reward_id: 'reward-4', reward_title: 'x', username: 'SampleFan' }, 'arrival');
  await new Promise((r) => setTimeout(r, 1200));
  assert.equal(calls.some(([kind]) => kind === 'webhook'), false);
  actions._setSayForTest(null);
  actions._setLookupForTest(null);
  actions._setFetchForTest(null);
});

test('overlay data carries redeem runs with cursor', async () => {
  const token = overlay.rotate(C);
  const first = await overlay.data(token, null, null, null);
  assert.deepEqual(first.redeem_runs, []);
  actions.runForRedemption(C,
    { id: 'red-6', reward_id: 'reward-2', reward_title: 'جایزه نمونه', username: 'DemoViewer' }, 'arrival');
  const next = await overlay.data(token, first.event_cursor, first.donation_cursor, first.redeem_cursor);
  assert.equal(next.redeem_runs.length, 1);
  assert.equal(next.redeem_runs[0].steps[0].text, 'DemoViewer جایزه نمونه');
});

test('UI: chat-like list, builder, preview, redeem overlay page wired', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'dashboard.html'), 'utf8');
  const js = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'dashboard.js'), 'utf8');
  assert.match(html, /id="cpEditor"/);
  assert.match(html, /id="cpPreviewStage"/);
  assert.match(html, /redeem-render\.js\?v=2/);
  assert.match(html, /app\.css\?v=29/);
  assert.match(html, /dashboard\.js\?v=27/);
  assert.match(js, /cp-chat-row/);
  assert.match(js, /openCpEditor/);
  assert.match(js, /previewCpActions/);
  const page = fs.readFileSync(path.join(__dirname, '..', 'public', 'redeem-overlay.html'), 'utf8');
  assert.match(page, /redeem-overlay\.js\?v=3/);
  assert.match(page, /overlay\.css\?v=9/);
  assert.match(page, /redeem-render\.js\?v=3/);
});

test('uploaded voice can be listed, saved, reloaded and queued; cross-channel and wrong-type references fail', async () => {
  const local = Buffer.from('local-audio-test').toString('base64');
  const upload = await request('POST', '/api/channel-points/media', {kind:'sound',mime:'audio/webm',name:'sample.webm',data_base64:local});
  assert.equal(upload.status,200);
  const mid=upload.body.media.id;
  const list=await request('GET','/api/channel-points/media');
  assert.ok(list.body.items.some(m=>m.id===mid && m.name==='sample.webm' && m.size===Buffer.from(local,'base64').length));
  assert.equal(actions.listMedia(C+99).some(m=>m.id===mid),false);
  assert.throws(()=>actions.setAction(C+99,'foreign-media',{steps:[{type:'sound',source:{kind:'upload',value:mid}}]}),/کانال/);
  const wrong=await request('PUT','/api/channel-points/rewards/local-media/actions',{steps:[{type:'image',source:{kind:'upload',value:mid}}]});
  assert.equal(wrong.status,400);
  const saved=await request('PUT','/api/channel-points/rewards/local-media/actions',{trigger:'accept',gap_ms:1200,steps:[{type:'sound',source:{kind:'upload',value:mid},volume:.3,duration_ms:6200}]});
  assert.equal(saved.status,200);
  const read=await request('GET','/api/channel-points/rewards/local-media/actions');
  assert.deepEqual(read.body.action,saved.body.action);
  const run=actions.runForRedemption(C,{id:'local-media-01',reward_id:'local-media',username:'fixture-viewer'},'accept');
  assert.equal(run.status,'queued');
  const queued=actions.runsAfter(C,0,Date.now()-60000).runs.find(x=>x.run_id===run.run_id);
  assert.equal(queued.steps[0].media_url,'/api/redeem-media/'+mid);
  assert.equal(queued.steps[0].volume,.3);
});
