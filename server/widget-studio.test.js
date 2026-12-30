require('../test-support/offline.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const express = require('express');

process.env.ENCRYPTION_KEY = randomBytes(32).toString('base64url');
const db = require('./db');
const session = require('./session');
const legacy = require('./widgets');
const { registry, settings } = require('../public/widget-engine/registry.mjs');

function channel(name) {
  return db
    .prepare('INSERT INTO channels (slug, username, created_at) VALUES (?, ?, ?)')
    .run(name, name, Date.now()).lastInsertRowid;
}

// Populate a pre-existing Browser Source before loading the studio migration.
const existing = channel('DemoStreamer');
const old = legacy.create(existing, {
  schemaVersion: 1,
  type: 'alerts',
  enabled: true,
  name: 'هشدارهای من',
  scene: { width: 640, height: 200 },
  position: {},
  design: {},
  settings: {},
});
const before = legacy.get(existing, old.widget.id);
const { api } = require('./routes');

async function fixture(t) {
  const app = express();
  app.use(require('./compress').compress());
  app.use(express.json());
  app.use('/api/widget-source', require('./widget-studio').source);
  app.use('/api', api);
  app.use((err, req, res, next) => res.status(err.httpStatus || err.status || 500).json({}));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  const origin = 'http://127.0.0.1:' + server.address().port;
  function client(id, role = 'owner', kind = 'W00') {
    const cookie = id ? 'pb_session=' + session.createSession(id, role) : '';
    return async (path = '', body, status = 200, headers = {}) => {
      const res = await fetch(origin + '/api/widget-studio/' + kind + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { Cookie: cookie, 'Content-Type': 'application/json', 'X-Patogh-Widget': '1', ...headers },
        body: JSON.stringify(body),
      });
      assert.equal(res.status, status, 'status for ' + (path || 'read') + ': ' + res.status);
      return res.json();
    };
  }
  async function events(url, status = 200) {
    // Don't include even temporary credentials in assertion output or query strings.
    assert.ok(/^\/widget-engine\/#[-_A-Za-z0-9]{43}$/.test(url), 'private fragment link expected');
    const res = await fetch(origin + '/api/widget-source/events', {
      headers: { Authorization: 'Bearer ' + url.split('#')[1] },
      signal: AbortSignal.timeout(5000),
    });
    assert.equal(res.status, status);
    if (!res.ok) return;
    assert.match(res.headers.get('Content-Type'), /^text\/event-stream/);
    assert.match(res.headers.get('Cache-Control'), /no-store/);
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    t.after(() => reader.cancel().catch(() => {}));
    let buffer = '';
    return async function next(type) {
      for (;;) {
        const end = buffer.indexOf('\n\n');
        if (end < 0) {
          const { done, value } = await reader.read();
          assert.ok(!done, 'stream ended before ' + type);
          buffer += value;
          continue;
        }
        const data = buffer
          .slice(0, end)
          .split('\n')
          .find((line) => line.startsWith('data:'));
        buffer = buffer.slice(end + 2);
        if (!data) continue;
        const message = JSON.parse(data.slice(5));
        if (message.type === type) return message;
      }
    };
  }
  return { client, events, origin };
}

test('all registered widgets render from empty and partial settings, with strict validation on writes', () => {
  assert.ok(registry.has('W00'));
  for (const [id, widget] of registry) {
    for (const input of [{}, { enabled: true }, { mode: 'light', textSize: 24 }]) {
      const config = settings(id, input);
      assert.equal(config.width, widget.width);
      assert.equal(config.height, widget.height);
      const result = widget.render(config, null, String);
      assert.doesNotMatch(JSON.stringify(result), /undefined/);
      assert.ok(result.title);
    }
  }
  for (const invalid of [
    { enabled: 'true' },
    { timeZone: 'bad zone' },
    { textSize: 73 },
    { title: 'x'.repeat(65) },
    { accent: 'url(external)' },
    { unknown: 1 },
    { offsetY: 1.5 },
  ])
    assert.throws(() => settings('W00', invalid, true), TypeError);
});

test('studio is owner scoped and rejects cross-site form writes, invalid config and stale revisions', async (t) => {
  const { client } = await fixture(t);
  const owner = client(existing);
  const other = client(channel('TestViewer2'));
  const moderator = client(existing, 'moderator');
  await client()('/open', {}, 401);
  await moderator('/open', {}, 403);
  await owner('/open', {}, 400, { 'X-Patogh-Widget': '' });
  const initial = await owner('/open', {});
  assert.ok(initial.config.enabled);
  assert.equal((await owner('/open', {})).id, initial.id);
  const second = await other('/open', {});
  assert.notEqual(second.id, initial.id);
  assert.ok((await owner('/link', {})).url !== (await other('/link', {})).url);
  await moderator('/link', {}, 403);
  await moderator('/rotate', { confirmed: true }, 403);
  const { revision, config } = initial;
  await owner('/save', { revision, config: { ...config, textSize: 99 } }, 400);
  const edited = { ...config, title: 'درود به همه', accent: '#E0A040' };
  const saved = await owner('/save', { revision, config: edited });
  assert.ok(saved.revision > revision);
  await owner('/save', { revision, config }, 409);
  const readback = await client(existing)();
  assert.deepEqual(readback.config, edited);
  assert.equal(readback.revision, saved.revision);
  assert.deepEqual((await other()).config, second.config);
  // Simulate a lost POST response. A retry is one test on this channel only.
  const event = { id: randomUUID() };
  await owner('/test', event);
  await owner('/test', event);
  const queued = db.prepare('SELECT widget_id, payload FROM widget_queue_events').all();
  assert.equal(queued.length, 1);
  assert.equal(queued[0].widget_id, initial.id);
  assert.equal(JSON.parse(queued[0].payload).source, 'test');
  assert.equal(db.prepare('SELECT count(*) AS n FROM events').get().n, 0);
  assert.equal(db.prepare('SELECT count(*) AS n FROM donations').get().n, 0);
  assert.deepEqual(legacy.get(existing, old.widget.id), before);
  assert.ok(legacy.renderConfig(old.token, 'alerts'));
});

test('history retains twenty revisions across soft deletion, restore and a new device', async (t) => {
  const { client } = await fixture(t);
  const id = channel('GuestUser');
  const owner = client(id);
  const initial = await owner('/open', {});
  let { revision } = initial;
  for (let i = 0; i < 22; i++) {
    const next = await owner('/save', { revision, config: { ...initial.config, textSize: 12 + i } });
    assert.ok(next.revision > revision);
    revision = next.revision;
  }
  const { versions } = await owner('/history');
  assert.ok(new Set(versions.map((v) => v.revision)).size >= 20);
  const prior = versions.find((v) => v.config.textSize === 18);
  assert.ok(prior);
  await owner('/delete', { revision });
  const removed = await client(id)('/open', {});
  assert.ok(removed.deletedAt);
  assert.equal(removed.id, initial.id);
  await owner('/restore', { revision: removed.revision });
  const restored = await owner();
  assert.ok(!restored.deletedAt);
  assert.equal(restored.config.textSize, 33);
  await owner('/save', { revision: restored.revision, config: prior.config });
  assert.deepEqual((await client(id)()).config, prior.config);
});

test('a live source gets patches, immediate revocation, and a snapshot only with the current link', async (t) => {
  const { client, events } = await fixture(t);
  const id = channel('ViewerOne');
  const owner = client(id);
  const { revision, config } = await owner('/open', {});
  const { url } = await owner('/link', {});
  assert.ok((await client(id)('/link', {})).url === url, 'stable link on another device');
  assert.ok(!JSON.stringify(await owner()).includes(url.split('#')[1]));
  const next = await events(url);
  const snapshot = await next('snapshot');
  assert.equal(snapshot.revision, revision);
  assert.deepEqual(snapshot.config, config);
  const edited = { ...config, title: 'خوش آمدید' };
  const saved = await owner('/save', { revision, config: edited });
  const patch = await next('patch');
  assert.equal(patch.revision, saved.revision);
  assert.deepEqual(patch.patch, { title: edited.title });
  await owner('/rotate', { confirmed: false }, 400);
  assert.ok((await owner('/link', {})).url === url);
  const rotated = await owner('/rotate', { confirmed: true });
  assert.ok(rotated.url !== url, 'rotation issued a different link');
  await next('revoked');
  await events(url, 401);
  const reconnect = await events(rotated.url);
  assert.deepEqual((await reconnect('snapshot')).config, edited);
  assert.ok(legacy.renderConfig(old.token, 'alerts'));
});

test('catalog and scene retain settings and separate links across fresh owner sessions', async (t) => {
  const { client } = await fixture(t);
  const id = channel('CatalogFixture');
  const links = new Set();
  for (const [kind] of registry) {
    const api = client(id, 'owner', kind);
    const { config, revision } = await api('/open', {});
    config.title = 'تغییر آزمایشی ' + kind;
    config.theme = 'T6';
    if (kind === 'scene')
      config.layers = [
        {
          name: 'هدف',
          kind: 'W05',
          config: settings('W05'),
          x: 20,
          y: 40,
          w: 600,
          h: 120,
          locked: false,
          hidden: false,
          group: 0,
        },
      ];
    await api('/save', { config, revision });
    const read = await client(id, 'owner', kind)();
    assert.deepEqual(read.config, config, kind);
    const { url } = await api('/link', {});
    assert(!links.has(url));
    links.add(url);
  }
  assert.equal(links.size, 59);
});
test('provider delivery feeds the unified source, totals never double count tests or retries', async (t) => {
  const { client, events } = await fixture(t);
  const id = channel('EventFixture');
  const alert = client(id, 'owner', 'W01'),
    goal = client(id, 'owner', 'W05');
  await goal('/open', {});
  await alert('/open', {});
  const read = await events((await alert('/link', {})).url);
  await read('snapshot');
  const triggers = require('./flows/triggers');
  for (let i = 0; i < 2; i++)
    triggers.emit(id, 'donation', 'sample', {
      provider: 'reymit',
      name: 'بینندهٔ نمونه',
      amount: 1700,
      uid: 987,
    });
  const { event } = await read('event');
  assert.equal(event.amount.value, 1700);
  assert.equal(event.actor.uid, undefined);
  await goal('/test', { id: require('node:crypto').randomUUID() });
  assert.equal((await goal()).total, 1700);
  assert.equal((await alert()).queue.pending, 0);
});
test('a filtered token cannot see other events or rotate the unified link', async (t) => {
  const { client, events } = await fixture(t);
  const id = channel('FilterFixture'),
    api = client(id, 'owner', 'W01');
  await api('/open', {});
  const both = await api('/link', {});
  const follow = await api('/filtered-link', { event: 'follow' });
  assert.notEqual(follow.url, both.url);
  const reader = await events(follow.url);
  await reader('snapshot');
  const triggers = require('./flows/triggers');
  triggers.emit(id, 'donation', 'demo-first', { amount: 60000 });
  triggers.emit(id, 'follow', 'demo-second', {});
  assert.equal((await reader('event')).event.kind, 'follow');
  await api('/filtered-link', { event: 'follow', confirmed: true });
  await reader('revoked');
  await events(follow.url, 401);
  assert.equal((await api('/link', {})).url, both.url);
});
test('saved layers follow the owner source and event list survives a renderer restart', async (t) => {
  const { client, events } = await fixture(t);
  const id = channel('StudioLayers'),
    scene = client(id, 'owner', 'scene'),
    feed = client(id, 'owner', 'W07');
  const a = await scene('/open', {}),
    f = await feed('/open', {});
  a.config.layers = [
    {
      kind: 'W07',
      name: 'رویداد',
      config: f.config,
      x: 0,
      y: 0,
      w: 400,
      h: 600,
      hidden: false,
      locked: false,
      group: 0,
    },
  ];
  await scene('/save', { revision: a.revision, config: a.config });
  const watch = await events((await scene('/link', {})).url);
  await watch('snapshot');
  await feed('/save', { revision: 1, config: { ...f.config, title: 'تغییر زنده' } });
  assert.equal((await watch('layers')).config.layers[0].config.title, 'تغییر زنده');
  require('./flows/triggers').emit(id, 'donation', 'sample', { amount: 300000, message: 'متن خصوصی' });
  const reader = await events((await feed('/link', {})).url);
  const { recent } = await reader('snapshot');
  assert.equal(recent[0].amount.value, 300000);
  assert(!recent[0].message);
});

test('reviewed alerts require an owner decision before playback', async (t) => {
  const { client, events } = await fixture(t);
  const id = channel('ReviewFixture'),
    api = client(id, 'owner', 'W01');
  const { config, revision } = await api('/open', {});
  config.rules.donation.review = true;
  await api('/save', { revision, config });
  const reader = await events((await api('/link', {})).url);
  await reader('snapshot');
  require('./flows/triggers').emit(id, 'donation', 'sample', { amount: 300000, message: 'پیام آزمایشی' });
  const state = await api('/status');
  assert.equal(state.waiting.length, 1);
  assert.equal(state.queue.sending, 0);
  const seq = state.waiting[0].seq;
  await api('/review', { seq, approve: true });
  assert.equal((await reader('event')).seq, seq);
  await api('/review', { seq, approve: true }, 409);
});
test('chat moves are bounded, AI chooses a legal cell, repeated letters are consumed once', () => {
  const { turn, chatMove, wordResult } = require('../public/widget-engine/interactions.mjs');
  assert.equal(turn('---------', 0), '×---○----');
  assert.equal(chatMove('---------', '!move a۱'), '×---○----');
  assert.equal(chatMove('×---○----', '!move a1'), '×---○----');
  assert.deepEqual(wordResult('پاتوق', 'ااااا'), ['miss', 'hit', 'miss', 'miss', 'miss']);
});

test('owner poll results populate the overlay without voter identities', async (t) => {
  const { client, events } = await fixture(t);
  const id = channel('PollFixture'),
    api = client(id, 'owner', 'W19');
  await api('/open', {});
  const reader = await events((await api('/link', {})).url);
  await reader('snapshot');
  const polls = require('./raffles-polls');
  polls.createPoll(id, { question: 'انتخاب کن', options: ['اول', 'دوم'] });
  await reader('interaction');
  polls.votePoll(id, 987654, 'PrivateSample', 2);
  const { value } = await reader('interaction');
  assert.equal(value.choices[1].votes, 1);
  assert.doesNotMatch(JSON.stringify(value), /PrivateSample|987654/);
});
test('profile theme is inherited live without replacing saved settings or source links', async (t) => {
  const { client, events } = await fixture(t);
  const id = channel('ProfileFixture'),
    api = client(id, 'owner', 'W08'),
    profile = client(id, 'owner', 'W45');
  const original = await api('/open', {});
  const { url } = await api('/link', {});
  const watch = await events(url);
  await watch('snapshot');
  const { config, revision } = await profile('/open', {});
  await profile('/save', { revision, config: { ...config, theme: 'T5' } });
  assert.equal((await watch('profile')).theme, 'T5');
  assert.deepEqual((await api()).config, original.config);
  assert.equal((await api('/link', {})).url, url);
});
test('profile transfer exports no credentials or custom scripts and cannot overwrite existing sources', async (t) => {
  const { client } = await fixture(t);
  const a = channel('CopySource'),
    b = channel('CopyTarget');
  const api = client(a, 'owner', 'W32'),
    other = client(b, 'owner', 'W05');
  const { config, revision } = await api('/open', {});
  await api('/save', {
    config: { ...config, customJs: 'Patogh.render.text("private")', title: 'نمونه' },
    revision,
  });
  const { url } = await api('/link', {});
  await client(a, 'owner', 'W05')('/open', {});
  const saved = await other('/open', {});
  const old = (await other('/link', {})).url;
  const out = await client(a, 'owner', 'profiles')('/export');
  assert.equal(JSON.stringify(out).includes(url.split('#')[1]), false);
  assert.equal(JSON.stringify(out).includes('private'), false);
  const copy = client(b, 'owner', 'profiles');
  await client(b, 'moderator', 'profiles')('/import', out, 403);
  const result = await copy('/import', out);
  assert.deepEqual(result.added, ['W32']);
  assert.deepEqual(result.kept, ['W05']);
  assert.deepEqual((await other()).config, saved.config);
  assert.equal((await other('/link', {})).url, old);
  assert.equal((await client(b, 'owner', 'W32')()).config.title, 'نمونه');
  assert.deepEqual((await copy('/import', out)).added, []);
});

test('all seven timer links, five goal links and simulated donation adjustments remain independent', async (t) => {
  const { client } = await fixture(t),
    id = channel('TimeFixture');
  const { timerText, prayerTimes, cities } = require('../public/widget-engine/timers.mjs');
  const slots = [
    'W05',
    'W05b',
    'W05c',
    'W05d',
    'W05e',
    'W17a',
    'W17b',
    'W17c',
    'W17d',
    'W17e',
    'W17f',
    'W17g',
  ];
  for (const slot of slots) await client(id, 'owner', slot)('/open', {});
  const extra = client(id, 'owner', 'W05e');
  const { config, revision } = await extra();
  config.options.source = 'دستی';
  config.options.count = 2500;
  await extra('/save', { config, revision });
  for (let n = 0; n < 2; n++) require('./flows/triggers').emit(id, 'donation', 'sample', { amount: 10000 });
  const timer = await client(id, 'owner', 'W17b')();
  assert.equal(timer.total, 10000);
  assert.equal((await client(id, 'owner', 'W17c')()).total, 0);
  assert.equal((await client(id, 'owner', 'W05')()).total, 10000);
  assert.equal((await extra()).total, 0);
  assert.equal((await extra()).config.options.count, 2500);
  const now = Date.UTC(2026, 2, 20);
  assert.equal(timerText(timer.config, now, timer.total), '02:47:40');
  const stop = settings('W17c');
  stop.options.elapsed = 11;
  stop.options.start = now - 10000;
  assert.equal(timerText(stop, now), '00:00:21');
  stop.options.start = 0;
  assert.equal(timerText(stop, now + 3600000), '00:00:11');
  const work = settings('W17f');
  work.options.start = now;
  assert.equal(timerText(work, now + 25 * 60000), 'استراحت 00:05:00');
  for (const city of Object.keys(cities)) {
    const [dawn, dusk] = prayerTimes(now, city, 'مؤسسهٔ ژئوفیزیک تهران');
    assert(dawn < dusk && dawn > now && dusk < now + 86400000);
  }
  const west = prayerTimes(now, 'تبریز', 'جعفری'),
    east = prayerTimes(now, 'مشهد', 'جعفری');
  assert(west.every((v, i) => v > east[i]));
});

test('switching orientation preserves edits, selection alignment respects locks and scene input is bounded', () => {
  const { flipLayers, alignLayers, snapDelta } = require('../app-src/src/pages/widgetStudio/layout.mjs');
  const config = settings('scene');
  const base = {
    kind: 'W05',
    name: 'هدف',
    config: settings('W05'),
    x: 120,
    y: 300,
    w: 600,
    h: 120,
    locked: false,
    hidden: false,
    group: 0,
  };
  config.layers = [base, { ...base, locked: true, x: 240 }];
  const portrait = flipLayers(config.layers, 1920, 1080);
  portrait[0].x = 100;
  portrait[0].angle = 32;
  const wide = flipLayers(portrait, 1080, 1920);
  assert.equal(wide[0].x, 120);
  assert.equal(wide[0].w, 600);
  assert.equal(wide[0].other.angle, 32);
  assert.equal(flipLayers(wide, 1920, 1080)[0].x, 100);
  const output = alignLayers(wide, [0, 1], 'right', 1920, 1080);
  assert.equal(output[1].x, 240);
  assert.equal(output[0].x, 1320);
  assert.equal(snapDelta(120, 600, 1920, 541, true), 540);
  config.layers = output;
  assert.deepEqual(settings('scene', config, true), config);
  output[0].opacity = 101;
  assert.throws(() => settings('scene', config, true));
});
test('conditional ranges choose one winner, validate ownership and persist with their sound', async (t) => {
  const { variation, initialFields, variantFields, accepts } = require('../public/widget-engine/catalog.mjs');
  const { client } = await fixture(t);
  const owner = client(channel('DemoVariants'), 'owner', 'W02');
  const { config, revision } = await owner('/open', {});
  const o = config.options;
  const evt = { kind: 'donation', amount: { value: 500000 }, actor: { tier: 3 }, count: 4, months: 5 };
  assert.equal(variation(o, evt).layout, 'تمام‌صفحه');
  const base = initialFields(variantFields);
  o.variants = [
    { ...base, from: 1 },
    { ...base, from: 3, to: 6, sound: 'بلور آرام' },
  ];
  for (const metric of ['سطح', 'ماه', 'تعداد']) {
    o.matchBy = metric;
    assert.equal(variation(o, evt).from, 3);
    assert.equal(variation({ ...o, rule: 'اولین تطبیق' }, evt).from, 1);
  }
  assert.equal(accepts('W02', config, { ...evt, count: 0 }), false);
  o.variants[0].media = 'image:' + 'a'.repeat(32);
  await owner('/save', { revision, config }, 400);
  o.variants[0].media = '';
  await owner('/save', { revision, config });
  assert.equal(variation((await owner()).config.options, evt).sound, 'بلور آرام');
});
test('intermediate motion points survive saves, reject unordered times and keep legacy endpoints', async (t) => {
  const { keyframes, initialFields, frameFields } = require('../public/widget-engine/catalog.mjs');
  const { client } = await fixture(t);
  const owner = client(channel('DemoMotion'), 'owner', 'W33');
  const { config, revision } = await owner('/open', {});
  const o = config.options;
  assert.deepEqual(
    keyframes(o).map((f) => f.offset),
    [0, 1],
  );
  const mid = initialFields(frameFields);
  o.frames = [mid, mid];
  await owner('/save', { revision, config }, 400);
  o.frames = [mid, { ...mid, at: 80, x: -332 }];
  await owner('/save', { revision, config });
  const frames = keyframes((await owner()).config.options);
  assert.deepEqual(
    frames.map((f) => f.offset),
    [0, 0.5, 0.8, 1],
  );
  assert.match(frames[2].transform, /-332px/);
});
test('drawing tickets expire, cannot read the stream, and only relay validated strokes to live layers', async (t) => {
  const { client, events, origin } = await fixture(t);
  const id = channel('DemoInk'),
    api = client(id, 'owner', 'W31'),
    scene = client(id, 'owner', 'scene');
  const { config } = await api('/open', {});
  const s = await scene('/open', {});
  s.config.layers = [
    { kind: 'W31', config, name: 'خط', x: 0, y: 0, w: 1200, h: 800, hidden: false, locked: false, group: 0 },
  ];
  await scene('/save', { revision: s.revision, config: s.config });
  const watch = await events((await scene('/link', {})).url);
  await watch('snapshot');
  const { url } = await api('/link', {});
  const solo = await events(url);
  await solo('snapshot');
  const line = { tool: 'قلم', thickness: 6, color: '#ffaa55', opacity: 0.5, points: [12, 4500, 9800, 2111] };
  const post = async (url, data) => {
    const res = await fetch(origin + '/api/widget-source/ink', {
      method: 'POST',
      headers: { Authorization: 'Ink ' + url.split('#')[1], 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return res.status;
  };
  const key = (await api('/guest', {})).url;
  await events(key.replace('draw.html', ''), 401);
  assert.equal(await post(url, line), 401);
  assert.equal(await post(key, { ...line, points: [1, 2, -1, 4] }), 400);
  assert.equal(await post(key, { ...line, message: 'متن' }), 400);
  assert.equal(await post(key, { clear: true }), 403);
  assert.equal(await post(key, { ...line, tool: 'پاک‌کن' }), 403);
  assert.equal(await post(key, line), 200);
  assert.deepEqual((await solo('ink')).line, line);
  assert.deepEqual((await watch('ink')).line, line);
  await api('/ink', { clear: true });
  assert.deepEqual((await watch('ink')).line, { clear: true });
  const second = (await api('/guest', {})).url;
  assert.equal(await post(key, line), 401);
  await api('/guest', { revoke: true });
  assert.equal(await post(second, line), 401);
  const final = await api('/guest', {});
  const clock = t.mock.method(Date, 'now', () => final.until + 1);
  try {
    assert.equal(await post(final.url, line), 401);
  } finally {
    clock.mock.restore();
  }
  assert.ok((await api('/link', {})).url === url);
});
test('goal restarts keep all donations and restore the correction including later contributions', async (t) => {
  const { goal, resetGoal, restoreGoal, thresholds } = require('../public/widget-engine/goals.mjs');
  const { client } = await fixture(t);
  const id = channel('DemoCorrections'),
    owner = client(id, 'owner', 'W05');
  const { config } = await owner('/open', {});
  const emit = (key, amount) => require('./flows/triggers').emit(id, 'donation', key, { amount });
  emit('first', 300000);
  assert.equal(goal(config.options, (await owner()).total).pct, 30);
  assert.deepEqual(thresholds(config.options), [30, 60, 100]);
  config.options.count = -50000;
  await owner('/save', { config, revision: 1 });
  const corrected = await owner();
  assert.equal(goal(corrected.config.options, corrected.total).pct, 25);
  Object.assign(config.options, resetGoal(config.options, corrected.total));
  await owner('/save', { config, revision: 2 });
  assert.equal(goal((await owner()).config.options, corrected.total).pct, 0);
  emit('second', 50000);
  assert.equal(goal(config.options, (await owner()).total).pct, 5);
  assert.equal(restoreGoal(config.options, Date.now() + 31 * 86400000), null);
  Object.assign(config.options, restoreGoal((await owner()).config.options));
  await owner('/save', { config, revision: 3 });
  const restored = await owner();
  assert.equal(restored.total, 350000);
  assert.equal(goal(restored.config.options, restored.total).pct, 30);
});
test('labels use the Saturday Tehran boundary and only return public aggregates for the current account', async (t) => {
  const { labels, boundary } = require('./widget-labels');
  const { client, events } = await fixture(t);
  const id = channel('DemoPeriods'),
    owner = client(id, 'owner', 'W06');
  const { config, revision } = await owner('/open', {});
  const o = config.options;
  o.label = 'برترین حامیان';
  o.period = 'هفته';
  const midnight = Date.parse('2026-04-04T00:00:00+03:30');
  assert.equal(boundary(id, 'هفته', midnight), midnight);
  const add = (name, amount, at, channel = id) =>
    db
      .prepare(
        'INSERT INTO donations(channel_id,external_id,donor,amount,message,created_at,time_known) VALUES (?,?,?,?,?,?,1)',
      )
      .run(channel, randomUUID(), name, amount, 'خصوصی', at);
  add('الف', 1000, midnight - 1);
  add('الف', 50, midnight);
  add('ب', 40, midnight);
  add('ب', 20, midnight + 1);
  add('پ', 9999, midnight, channel('DemoOtherPeriod'));
  assert.deepEqual(labels(id, o, midnight + 2), [
    { name: 'ب', amount: 60, count: 2 },
    { name: 'الف', amount: 50, count: 1 },
  ]);
  assert.deepEqual(labels(id, { ...o, period: 'امروز' }, midnight + 86400000), []);
  o.period = 'همهٔ زمان‌ها';
  await owner('/save', { config, revision });
  const read = await events((await owner('/link', {})).url);
  const state = (await read('snapshot')).interaction;
  assert.equal(state[0].amount, 1050);
  assert.ok(!JSON.stringify(state).includes('خصوصی'));
});
test('season schedules accept Jalali leap days and respect both midnight boundaries in Tehran', async (t) => {
  const { validDay, inSeason } = require('../public/widget-engine/timers.mjs');
  assert.ok(validDay('۱۴۰۳/۱۲/۳۰'));
  assert.ok(!validDay('۱۴۰۴/۱۲/۳۰'));
  const { client } = await fixture(t);
  const api = client(channel('DemoDates'), 'owner', 'W37');
  const { config, revision } = await api('/open', {});
  const o = config.options;
  o.firstDay = '۱۴۰۵/۰۱/۰۱';
  o.lastDay = '1404/12/29';
  await api('/save', { config, revision }, 400);
  o.lastDay = '1405/01/02';
  await api('/save', { config, revision });
  const saved = (await api()).config.options;
  const start = Date.parse('2026-03-21T00:00:00+03:30');
  assert.ok(!inSeason(saved, start - 1));
  assert.ok(inSeason(saved, start));
  assert.ok(inSeason(saved, start + 2 * 86400000 - 1));
  assert.ok(!inSeason(saved, start + 2 * 86400000));
});

test('gallery save → reload → browser source snapshot retains its URL and isolates other goals', async (t) => {
  const {client,events}=await fixture(t);
  const channelId=channel('gallery-'+randomUUID());
  const primary=client(channelId,'owner','W05'),other=client(channelId,'owner','W05b');
  const before=await primary('/open',{}),untouched=await other('/open',{});
  const first=(await primary('/link',{})).url;
  const {chooseDesign,collectionFor,applySkinToConfig}=require('../app-src/src/pages/widgetStudio/design/themes.mjs');
  const t1=collectionFor('W05').find(v=>v.id==='art-orchard');
  const config=applySkinToConfig(chooseDesign('W05',before.config,t1),'linen');
  config.options.count=650000;
  await primary('/save',{config,revision:before.revision});
  const loaded=await client(channelId,'owner','W05')();
  assert.deepEqual(loaded.config,config);
  assert.deepEqual((await other()).config,untouched.config);
  assert.ok((await primary('/link',{})).url===first);
  for(let i=0;i<2;i++){
    const read=await events(first);
    const snapshot=await read('snapshot');
    assert.deepEqual(snapshot.config,loaded.config);
    assert.equal(snapshot.total,0);
    assert.equal(snapshot.config.options.count,650000);
  }
});

test('chat reaches cockpit snapshot, private dock and widget SSE; reconnect restores eligible messages only', async t=>{
  const {client,events,origin}=await fixture(t);
  const a=channel('fixture_chat_a'),b=channel('fixture_chat_b');
  db.prepare('INSERT INTO stream_sessions(channel_id,started_at) VALUES(?,?)').run(a,Date.now()-300000);
  const owner=client(a,'owner','W09'),other=client(b,'owner','W09');
  await owner('/open',{});await other('/open',{});
  const aLink=(await owner('/link',{})).url,bLink=(await other('/link',{})).url;
  const stream=await events(aLink);
  const start=await stream('snapshot');
  assert.deepEqual(start.chatRecent,[]);
  const hooks=require('./webhooks'),{getChannel}=require('./channels');
  const monitor=require('./monitor'),aToken=monitor.rotate(a),bToken=monitor.rotate(b);
  const post=async (id,msg,content='message fixture',badge=[],at=new Date().toISOString())=>hooks.onChat(getChannel(id),{
    message_id:msg,content,created_at:at,
    sender:{user_id:id+9000,username:'viewer_fixture',identity:{badges:badge}},
  });
  const originalAt=new Date(Date.now()-120000).toISOString();
  await post(a,'audit-visible','visible marker',[],originalAt);
  const push=await stream('activity');
  assert.equal(push.event.message,'visible marker');
  assert.equal(push.event.at,originalAt);
  assert.ok(push.event.actor.badges.includes('top_chatter'));
  await post(a,'audit-visible','visible marker');
  await post(b,'audit-private-b','other marker');
  // Simulate arrival while the OBS source is disconnected, then reconnect.
  const missedAt=new Date(Date.now()-60000).toISOString();
  await post(a,'audit-missed','missed marker',[],missedAt);
  const pair=require('./mod-pair-code').createModPairCode(a);
  await post(a,'audit-pair',pair.code,['moderator'].map(type=>({type})));
  db.prepare('UPDATE chat_messages SET deleted=1 WHERE channel_id=? AND id=?').run(a,'audit-visible');
  require('./realtime').publish(a,'chat_update',{id:'audit-visible',deleted:true});
  assert.equal((await stream('chatRemove')).id,push.event.id);
  const reconnect=await events(aLink);
  const snap=await reconnect('snapshot');
  assert.deepEqual(snap.chatRecent.map(e=>e.message),['missed marker']);
  assert.equal(snap.chatRecent[0].at,missedAt);
  assert.ok(snap.chatRecent[0].actor.badges.includes('top_chatter'));
  assert.doesNotMatch(JSON.stringify(snap.chatRecent),/other marker/);
  const foreign=await events(bLink);
  assert.deepEqual((await foreign('snapshot')).chatRecent.map(e=>e.message),['other marker']);
  const dock=monitor.chatData(aToken);
  assert.ok(dock.chat.some(m=>m.id==='audit-missed'));
  assert.ok(!dock.chat.some(m=>m.id==='audit-visible'||m.id==='audit-private-b'));
  assert.deepEqual(monitor.chatData(bToken).chat.map(m=>m.id),['audit-private-b']);
  monitor.rotate(a);
  assert.equal(monitor.chatData(aToken),null);
  const r=await fetch(origin+'/api/cockpit',{headers:{Cookie:'pb_session='+session.createSession(a)}});
  assert.equal(r.status,200);
  const cockpit=await r.json();
  assert.ok(Number.isFinite(cockpit.chat_snapshot_at));
  assert.ok(cockpit.chat.some(m=>m.id==='audit-missed'));
  assert.ok(!cockpit.chat.some(m=>m.id==='audit-private-b'||m.id==='audit-visible'));
});

test('W10 follows eligible channel pins, reconnects and clears on delete', async t => {
  const { client, events } = await fixture(t);
  const id = channel('SyntheticPinChannel');
  const owner = client(id, 'owner', 'W10');
  const { config } = await owner('/open', {});
  const { accepts } = require('../public/widget-engine/catalog.mjs');
  const chat = { kind: 'chat', message: 'fixture' };
  assert.equal(accepts('W10', config, chat), false);
  assert.equal(accepts('W10', { ...config, options: { keyword: 'fix' } }, chat), true);
  const { url } = await owner('/link', {});
  const next = await events(url);
  assert.equal((await next('snapshot')).interaction, null);
  db.prepare(`INSERT INTO chat_messages (id,channel_id,sender_id,username,content,created_at,pinned,widget_chat_public)
    VALUES ('fixture-pin',?,42,'SyntheticViewer','fixture',?,1,1)`).run(id, Date.now());
  const realtime = require('./realtime');
  realtime.publish(id, 'pinned', chat);
  assert.equal((await next('interaction')).value.message, 'fixture');
  const again = await events(url);
  assert.equal((await again('snapshot')).interaction.message, 'fixture');
  db.prepare("UPDATE chat_messages SET deleted=1 WHERE id='fixture-pin'").run();
  realtime.publish(id, 'chat_update', { id: 'fixture-pin', deleted: true });
  assert.equal((await again('interaction')).value, null);
});

test('health reports queue playback timestamps without credentials or payloads', async t => {
  const { client } = await fixture(t);
  const id = channel('FixtureHealthProbe');
  await client(id, 'owner', 'W39')('/open', {});
  const diagnostics = client(id, 'owner', 'diagnostics');
  const initial = (await diagnostics('/health')).items.find(row => row.kind === 'W39');
  assert.equal(initial.lastPlayedAt, null);
  assert.equal(initial.connected, false);
  assert.equal(initial.linked, false);
  const source = db.prepare("SELECT id FROM widget_sources WHERE channel_id=? AND kind='W39'").get(id);
  db.prepare('INSERT OR IGNORE INTO widget_queue_state(widget_id) VALUES(?)').run(source.id);
  const now = Date.now();
  db.prepare(`INSERT INTO widget_queue_events(widget_id,event_id,event_at,priority,protected,status,finished_at)
    VALUES(?,'fixture',?,0,0,'played',?)`).run(source.id, now, now);
  const result = (await diagnostics('/health')).items.find(row => row.kind === 'W39');
  assert.equal(result.lastPlayedAt, now);
  assert.deepEqual(Object.keys(result).sort(), ['connected','kind','lastPlayedAt','lastSeen','linked','queue']);
});

test('saved library separates initializing from a confirmed write and preserves isolated channels', async t=>{
  const {client}=await fixture(t);
  const a=channel('SavedLibraryA'),b=channel('SavedLibraryB');
  const owner=client(a,'owner','W09'),library=client(a,'owner','library');
  await client(a,'moderator','library')('',undefined,403);
  const original=await owner('/open',{});
  const initialized=(await library()).items.find(w=>w.kind==='W09');
  assert.equal(initialized.saved,false);
  assert.equal(initialized.id,original.id);
  const saved=await owner('/save',{revision:original.revision,config:{...original.config,title:'چت من',textSize:28}});
  const confirmed=await owner();
  assert.equal(confirmed.revision,saved.revision);
  assert.equal(confirmed.config.title,'چت من');
  const item=(await library()).items.find(w=>w.kind==='W09');
  assert.equal(item.saved,true);assert.equal(item.revision,saved.revision);
  assert.equal(item.theme,confirmed.config.theme);assert.equal(item.updatedAt,confirmed.updatedAt);
  assert.equal(item.enabled,confirmed.config.enabled);
  assert.ok(!('config' in item)&&!('token' in item)&&!('sealed_link' in item));
  assert.equal((await client(b,'owner','library')()).items.length,0);
  await owner('/save',{revision:saved.revision,config:{...confirmed.config,textSize:999}},400);
  assert.equal((await owner()).revision,saved.revision);
  await owner('/delete',{revision:saved.revision});
  const deleted=(await library()).items.find(w=>w.kind==='W09');
  assert.ok(deleted.deletedAt);
  await owner('/restore',{revision:deleted.revision});
  assert.equal((await owner()).id,original.id);
  assert.equal((await owner()).config.textSize,28);
});

test('chat badge settings validate; server session leader is independent of untrusted badge/operator roles',()=>{
  const {makeEvent}=require('./widget-events');
  for(const kind of ['W09','W38']){
    const cfg=settings(kind);cfg.layout={...cfg.layout,roles:false,showTopChatter:true,badgeMode:'both'};
    assert.equal(settings(kind,cfg,true).layout.showTopChatter,true);
    assert.equal(settings(kind,cfg,true).layout.badgeMode,'both');
    assert.throws(()=>settings(kind,{...cfg,layout:{...cfg.layout,badgeMode:'fake'}},true));
    assert.throws(()=>settings(kind,{...cfg,layout:{...cfg.layout,showTopChatter:'true'}},true));
  }
  const make=data=>makeEvent(1,'chat','test',{uid:2,name:'fixture',badges:[],...data});
  const event=make({displayBadges:['broadcaster','subscriber'],topChatterId:2});
  assert.equal(event.operator,false);
  assert.deepEqual(event.actor.badges,['broadcaster','subscriber','top_chatter']);
  assert.ok(!make({badges:['top_chatter'],topChatterId:3}).actor.badges.includes('top_chatter'));
  assert.ok(!make({displayBadges:['bot'],topChatterId:2}).actor.badges.includes('top_chatter'));
});

test('goal source change rejects stale old-source counter and retains existing history',async t=>{
  const {client}=await fixture(t);
  const channelId=channel('goal_source_fixture');
  const owner=client(channelId,'owner','W05');
  const original=await owner('/open',{});
  const originalConfig=original.config;
  const otherSource=originalConfig.options.source==='فالو'?'ساب':'فالو';
  const row=db.prepare("SELECT id FROM widget_sources WHERE channel_id=? AND kind='W05'").get(channelId);
  db.prepare('INSERT INTO widget_totals VALUES(?,?,?)').run(row.id,'fixture_event',7);
  const draft={...originalConfig,options:{...originalConfig.options,source:otherSource,baseline:0,count:0}};
  await owner('/save',{revision:original.revision,config:draft,goalExpectedTotal:0},409);
  assert.equal((await owner()).config.options.source,originalConfig.options.source);
  draft.options.baseline=7;
  await owner('/save',{revision:original.revision,config:draft,goalExpectedTotal:7});
  assert.equal((await owner()).config.options.source,otherSource);
  assert.equal((await owner()).config.options.baseline,7);
  assert.equal(db.prepare('SELECT SUM(value) n FROM widget_totals WHERE source=?').get(row.id).n,7);
});

test('W46 social settings are isolated, strictly validated and persist public labels without external links',async t=>{
  const {client,events}=await fixture(t);
  const a=channel('social_owner_fixture'),b=channel('social_other_fixture');
  const owner=client(a,'owner','W46'),other=client(b,'owner','W46');
  const initial=await owner('/open',{}),foreign=await other('/open',{});
  assert.deepEqual(initial.config.options.socialAccounts,[]);
  assert.deepEqual(foreign.config.options.socialAccounts,[]);
  assert.equal(initial.config.autoHideWhenEmpty,true);
  const accounts=[{platform:'instagram',handle:'@fixture_only',label:'کانال نمونه'},
    {platform:'telegram',handle:'@fixture_group',label:'گروه نمونه'}];
  const config=settings('W46',{...initial.config,options:{...initial.config.options,socialAccounts:accounts,socialMode:'هم‌زمان',socialLayout:'عمودی',socialTransition:'لغزش',socialInterval:3}});
  await owner('/save',{revision:initial.revision,config});
  const stored=await owner();
  assert.deepEqual(stored.config.options.socialAccounts,accounts);
  assert.equal(stored.config.options.socialMode,'هم‌زمان');
  assert.deepEqual((await other()).config.options.socialAccounts,[]);
  for(const invalid of [
    [{...accounts[0],handle:'javascript:alert(1)'}],
    [{...accounts[0],label:'<svg onload="x">'}],
    [{...accounts[0],url:'example.test'}],
    [{...accounts[0],platform:'unknown'}],
    Array.from({length:7},()=>accounts[0]),
  ]){
    await owner('/save',{revision:stored.revision,config:{...config,options:{...config.options,socialAccounts:invalid}}},400);
  }
  await owner('/save',{revision:stored.revision,config:{...config,options:{...config.options,socialInterval:1}}},400);
  const url=(await owner('/link',{})).url;
  const stream=await events(url);
  assert.deepEqual((await stream('snapshot')).config.options.socialAccounts,accounts);
  assert.deepEqual((await owner()).config.options.socialAccounts,accounts);
  assert.equal(settings('W45').options.socialAccounts,undefined);
  assert.equal(registry.get('scene').id,'scene');
});

test('widgets derive guest badges from real directory and known streamer evidence live and on reconnect',async t=>{
  const {client,events}=await fixture(t);
  const host=channel('guest_fixture_host'),other=channel('guest_fixture_other');
  const {getChannel,recordKnownStreamer}=require('./channels');
  const directory=require('./streamer-directory');
  const now=Date.now(),guest=host+90000,known=guest+1;
  db.prepare('INSERT INTO directory_streamers(slug,display_name,sources,kick_url,first_seen,updated_at) VALUES(?,?,?,?,?,?)')
    .run('guest_fixture_verified','Fictional Guest','["kick"]','https://kick.com/guest_fixture_verified',now,now);
  directory.refreshGuestIndex();
  recordKnownStreamer(known,'guest_fixture_known','guest_fixture_known');
  const apis=['W09','W38'].map(kind=>client(host,'owner',kind));
  const links=[];
  for(const owner of apis){
    const base=await owner('/open',{});
    const config={...base.config,layout:{...base.config.layout,roles:true,showGuestStreamer:true,badgeMode:'both'}};
    await owner('/save',{revision:base.revision,config});
    assert.equal((await owner()).config.layout.showGuestStreamer,true);
    links.push((await owner('/link',{})).url);
  }
  const live=await Promise.all(links.map(url=>events(url)));
  for(const stream of live)await stream('snapshot');
  const send=async(uid,name,message,badges=[])=>require('./webhooks').onChat(getChannel(host),{
    message_id:'guest-test-'+message,content:message,created_at:new Date().toISOString(),sender:{user_id:uid,username:name,identity:{badges:badges.map(type=>({type}))}}
  });
  for(const [uid,name,message,badges,expected] of [
    [guest,'guest_fixture_verified','directory viewer',['moderator','subscriber'],true],
    [known,'guest_fixture_known','known viewer',[],true],
    [host,'guest_fixture_host','owner viewer',['broadcaster'],false],
    [guest+2,'guest_fixture_unknown','unknown viewer',['guest_streamer'],false],
  ]){
    await send(uid,name,message,badges);
    for(const stream of live){
      const e=(await stream('activity')).event;
      assert.equal(e.message,message);assert.equal(e.actor.badges.includes('guest_streamer'),expected,message);
      if(expected)assert.ok(!e.actor.badges.includes('broadcaster'));
      if(message==='directory viewer')assert.ok(e.actor.badges.includes('moderator')&&e.actor.badges.includes('subscriber'));
      if(message==='known viewer')assert.equal(e.operator,false);
    }
  }
  for(const link of links){
    const read=await events(link),snap=await read('snapshot');
    const rows=Object.fromEntries(snap.chatRecent.map(e=>[e.message,e]));
    for(const msg of ['directory viewer','known viewer'])assert.ok(rows[msg].actor.badges.includes('guest_streamer'));
    assert.ok(!rows['known viewer'].actor.badges.includes('broadcaster'));
    assert.equal(rows['known viewer'].operator,false);
    for(const msg of ['owner viewer','unknown viewer'])assert.ok(!rows[msg].actor.badges.includes('guest_streamer'));
  }
  const make=data=>require('./widget-events').makeEvent(host,'chat','x',{uid:guest,name:'fixture',...data});
  assert.ok(!make({badges:['guest_streamer']}).actor.badges.includes('guest_streamer'));
  assert.ok(!make({displayBadges:['bot'],guestStreamer:true}).actor.badges.includes('guest_streamer'));
  assert.ok(!make({uid:host,guestStreamer:true}).actor.badges.includes('guest_streamer'));
  const foreign=client(other,'owner','W09');await foreign('/open',{});
  const read=await events((await foreign('/link',{})).url);
  assert.deepEqual((await read('snapshot')).chatRecent,[]);
  assert.throws(()=>settings('W09',{layout:{showGuestStreamer:'true'}},true));
});