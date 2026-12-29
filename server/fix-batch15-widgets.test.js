// Batch 15 part 1 — Studio widgets: CRUD scoping, token hash/rotate,
// config validation, event mapping from existing tables, snapshot state,
// test-event isolation. Fictional data only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-batch15-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const db = require('./db');
const widgets = require('./widgets');

const now = Date.now();
const A = 15001;
const B = 15002;
for (const [id, slug] of [[A, 'fictional-a'], [B, 'fictional-b']]) {
  db.prepare('INSERT INTO channels (id, slug, username, created_at, followers_count, followers_updated_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(id, slug, slug, now, 4321, now);
}

const cfg = (type = 'alerts', name = 'ویجت تست') => ({
  schemaVersion: 1,
  id: 'client-side-id-ignored',
  type,
  name,
  enabled: true,
  token: 'client-token-must-be-stripped',
  createdAt: new Date(now).toISOString(),
  updatedAt: new Date(now).toISOString(),
  scene: { width: 1920, height: 1080 },
  position: { xPercent: 50, yPercent: 78, anchor: 'bottom-center', scale: 1 },
  design: { skin: 'patogh-lime', colors: {}, typography: {}, shape: {}, animation: {}, sound: {}, customCss: '' },
  settings: {},
});

test('widgets: catalog has exactly the 29 Studio types', () => {
  assert.equal(widgets.TYPES.length, 29);
  assert.equal(new Set(widgets.TYPES).size, 29);
});

test('widgets: config validation (type, schemaVersion, size, shape)', () => {
  assert.throws(() => widgets.create(A, cfg('not-a-widget')), /نوع ویجت ناشناخته/);
  assert.throws(() => widgets.create(A, { ...cfg(), schemaVersion: 2 }), /schemaVersion/);
  assert.throws(() => widgets.create(A, { ...cfg(), name: '  ' }), /نام ویجت/);
  assert.throws(() => widgets.create(A, { ...cfg(), settings: null }), /settings/);
  const huge = cfg();
  huge.settings = { blob: 'x'.repeat(widgets.MAX_CONFIG_BYTES) };
  assert.throws(() => widgets.create(A, huge), /سقف/);
  assert.throws(() => widgets.create(A, null), /شیء JSON/);
});

test('widgets: create returns raw token once; stored hashed; list masked', () => {
  const out = widgets.create(A, cfg('alerts', 'هشدارهای من'));
  assert.match(out.token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(out.url, `/widget/alerts?token=${out.token}`);
  assert.equal(out.widget.token, out.token);
  assert.equal(out.widget.token_masked, false);
  const row = db.prepare('SELECT * FROM widget_instances WHERE id = ?').get(out.widget.id);
  assert.equal(row.token_hash, widgets.hashToken(out.token));
  assert.notEqual(row.token_hash, out.token);
  assert.equal(JSON.parse(row.config).token, '', 'client token stripped from stored config');
  const listed = widgets.list(A).find((w) => w.id === out.widget.id);
  assert.equal(listed.token_masked, true);
  assert.ok(listed.token.startsWith('•'));
  assert.ok(!listed.token.includes(out.token.slice(0, 20)));
  assert.equal(widgets.get(A, out.widget.id).token_masked, true);
});

test('widgets: channel scoping — other channel gets 404 everywhere', () => {
  const out = widgets.create(A, cfg('chat', 'چت من'));
  for (const fn of [
    () => widgets.get(B, out.widget.id),
    () => widgets.update(B, out.widget.id, { name: 'دزدی' }),
    () => widgets.remove(B, out.widget.id),
    () => widgets.duplicate(B, out.widget.id),
    () => widgets.rotate(B, out.widget.id),
    () => widgets.testEvent(B, out.widget.id),
  ]) {
    assert.throws(fn, (e) => e.httpStatus === 404);
  }
  assert.equal(widgets.list(B).length, 0);
});

test('widgets: update keeps type immutable, partial rename/toggle works', () => {
  const out = widgets.create(A, cfg('poll', 'نظرسنجی'));
  assert.throws(() => widgets.update(A, out.widget.id, cfg('chat')), /قابل تغییر نیست/);
  const renamed = widgets.update(A, out.widget.id, { name: 'نظرسنجی تازه', enabled: false });
  assert.equal(renamed.name, 'نظرسنجی تازه');
  assert.equal(renamed.enabled, false);
  const full = widgets.update(A, out.widget.id, cfg('poll', 'نظرسنجی کامل'));
  assert.equal(full.name, 'نظرسنجی کامل');
  assert.equal(full.enabled, true);
});

test('widgets: duplicate gets new id + new token; rotate kills old token', async () => {
  const out = widgets.create(A, cfg('viewer-counter', 'شمارنده'));
  const copy = widgets.duplicate(A, out.widget.id);
  assert.notEqual(copy.widget.id, out.widget.id);
  assert.notEqual(copy.token, out.token);
  assert.match(copy.widget.name, /کپی/);

  assert.ok(widgets.renderConfig(out.token, 'viewer-counter'));
  const rotated = widgets.rotate(A, out.widget.id);
  assert.notEqual(rotated.token, out.token);
  assert.equal(widgets.renderConfig(out.token, 'viewer-counter'), null, 'old token dead after rotate');
  assert.ok(widgets.renderConfig(rotated.token, 'viewer-counter'));
  assert.equal(widgets.renderConfig(rotated.token, 'chat'), null, 'token is bound to its widget type');
  assert.equal(widgets.renderConfig('x'.repeat(43), 'viewer-counter'), null);
  const events = await widgets.renderEvents(rotated.token, 'viewer-counter', '');
  assert.ok(events.events.some((e) => e.type === 'viewer_count'));
});

test('widgets: event mapping from existing tables + cursor + freshness', async () => {
  const out = widgets.create(A, cfg('alerts', 'نقشه رویداد'));
  // Old rows exist before first poll: no alert replay, cursor jumps past.
  db.prepare('INSERT INTO events (channel_id, type, username, amount, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(A, 'follow', 'old_follower', 0, now - 3600e3);
  db.prepare(`INSERT INTO donations (channel_id, external_id, donor, amount, message, created_at, time_known, source)
    VALUES (?, ?, ?, ?, ?, ?, 1, 'donofa')`).run(A, 'old-dn', 'حامی قدیمی', 50000, '', now - 3600e3);
  const first = await widgets.renderEvents(out.token, 'alerts', '');
  assert.equal(first.events.filter((e) => e.type === 'follow' || e.type === 'donation').length, 0);

  // Fresh rows after the cursor map to the Studio contract.
  db.prepare('INSERT INTO events (channel_id, type, username, amount, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(A, 'gift', 'gifter_one', 5, Date.now());
  db.prepare('INSERT INTO events (channel_id, type, username, amount, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(A, 'kicks', 'kicker_one', 250, Date.now());
  db.prepare(`INSERT INTO donations (channel_id, external_id, donor, amount, message, created_at, time_known, source)
    VALUES (?, ?, ?, ?, ?, ?, 1, 'reymit')`).run(A, 'fresh-dn', 'حامی تازه', 200000, 'دمت گرم', Date.now());
  db.prepare(`INSERT INTO channel_point_redemptions (channel_id, kick_redemption_id, reward_id, reward_title, username, input, status, redeemed_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)`).run(A, 'rd-1', 'rw1', 'هایدرات', 'redeemer_one', 'آب بخور', Date.now(), Date.now());
  db.prepare(`INSERT INTO chat_messages (id, channel_id, sender_id, username, color, badges, content, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run('msg-1', A, 15100, 'chatter_one', '#fff', '[{"type":"subscriber"}]', 'سلام [emote:37228:PogU]', Date.now());

  const second = await widgets.renderEvents(out.token, 'alerts', first.cursor);
  const byType = Object.fromEntries(second.events.map((e) => [e.type, e]));
  assert.equal(byType.gift_sub.data.count, 5);
  assert.equal(byType.gift_sub.actor.username, 'gifter_one');
  assert.equal(byType.kicks.data.count, 250);
  assert.equal(byType.donation.data.amount, 200000);
  assert.equal(byType.donation.data.source, 'reymit');
  assert.equal(byType.donation.data.currency, 'IRT');
  assert.equal(byType.redeem.data.rewardTitle, 'هایدرات');
  assert.equal(byType.chat_message.data.emotes[0].name, 'PogU');
  assert.deepEqual(byType.chat_message.actor.badges, ['subscriber']);
  assert.ok(byType.emote, 'emote event emitted beside chat_message');
  assert.equal(byType.donation.channel.slug, 'fictional-a');

  const third = await widgets.renderEvents(out.token, 'alerts', second.cursor);
  assert.equal(third.events.length, 0, 'cursor consumed everything');
});

test('widgets: snapshot state (goal, poll, song, leaderboard, pinned)', async () => {
  db.prepare(`INSERT INTO donation_settings (channel_id, goal_title, goal_target, updated_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(channel_id) DO UPDATE SET goal_title = excluded.goal_title, goal_target = excluded.goal_target`)
    .run(A, 'هدف تست', 1000000, Date.now());
  const goal = widgets.create(A, cfg('donation-goal', 'هدف'));
  const goalEvents = await widgets.renderEvents(goal.token, 'donation-goal', '');
  const goalUpdate = goalEvents.events.find((e) => e.type === 'goal_update');
  assert.ok(goalUpdate);
  assert.equal(goalUpdate.data.target, 1000000);
  assert.ok(goalUpdate.data.current >= 250000, 'current sums stored donations');

  const follower = widgets.create(A, cfg('follower-goal', 'فالوور'));
  const followerEvents = await widgets.renderEvents(follower.token, 'follower-goal', '');
  assert.equal(followerEvents.events.find((e) => e.type === 'goal_update').data.current, 4321);

  db.prepare("INSERT INTO polls (channel_id, question, options, status, created_at) VALUES (?, ?, ?, 'open', ?)")
    .run(A, 'بازی بعدی؟', JSON.stringify(['گزینه یک', 'گزینه دو']), Date.now());
  const poll = widgets.create(A, cfg('poll', 'نظرسنجی زنده'));
  const pollEvents = await widgets.renderEvents(poll.token, 'poll', '');
  const pollUpdate = pollEvents.events.find((e) => e.type === 'poll_update');
  assert.equal(pollUpdate.data.poll.question, 'بازی بعدی؟');
  assert.equal(pollUpdate.data.poll.options.length, 2);

  const song = widgets.create(A, cfg('now-playing', 'آهنگ'));
  const songEvents = await widgets.renderEvents(song.token, 'now-playing', '');
  assert.equal(songEvents.events.find((e) => e.type === 'song_update').data.empty, true);

  const board = widgets.create(A, cfg('top-donators', 'تاپ'));
  const boardEvents = await widgets.renderEvents(board.token, 'top-donators', '');
  const snap = boardEvents.events.find((e) => e.data.action === 'leaderboard_snapshot');
  assert.ok(snap.data.donators.length >= 1);
  assert.equal(snap.data.donators[0].name, 'حامی تازه');

  db.prepare(`INSERT INTO chat_messages (id, channel_id, sender_id, username, content, pinned, created_at)
    VALUES (?, ?, ?, ?, ?, 1, ?)`).run('msg-pin', A, 15101, 'pinner', 'پیام سنجاق تست', Date.now());
  const pinned = widgets.create(A, cfg('pinned-message', 'سنجاق'));
  const pinnedEvents = await widgets.renderEvents(pinned.token, 'pinned-message', '');
  assert.equal(pinnedEvents.events.find((e) => e.type === 'pinned_message').data.text, 'پیام سنجاق تست');
});

test('widgets: chat history on first poll, disabled widget stays silent', async () => {
  const chat = widgets.create(A, cfg('chat', 'چت زنده'));
  const first = await widgets.renderEvents(chat.token, 'chat', '');
  assert.ok(first.events.some((e) => e.type === 'chat_message' && e.data.text.includes('سلام')));

  widgets.update(A, chat.widget.id, { enabled: false });
  const disabled = await widgets.renderEvents(chat.token, 'chat', '');
  assert.equal(disabled.enabled, false);
  assert.equal(disabled.events.length, 0);
});

test('widgets: test event reaches only its own instance', async () => {
  const one = widgets.create(A, cfg('alerts', 'تست یک'));
  const two = widgets.create(A, cfg('alerts', 'تست دو'));
  const firstOne = await widgets.renderEvents(one.token, 'alerts', '');
  const firstTwo = await widgets.renderEvents(two.token, 'alerts', '');
  const out = widgets.testEvent(A, one.widget.id);
  assert.equal(out.event.type, 'donation');
  assert.equal(out.event.data.test, true);
  const secondOne = await widgets.renderEvents(one.token, 'alerts', firstOne.cursor);
  const secondTwo = await widgets.renderEvents(two.token, 'alerts', firstTwo.cursor);
  assert.ok(secondOne.events.some((e) => e.data.test === true));
  assert.ok(!secondTwo.events.some((e) => e.data.test === true));
});

test('widgets: routes + shell wiring (static)', () => {
  const routes = fs.readFileSync(path.join(__dirname, 'routes.js'), 'utf8');
  for (const route of ["api.get('/widgets'", "api.post('/widgets'", "api.patch('/widgets/:id'",
    "api.delete('/widgets/:id'", "api.post('/widgets/:id/duplicate'",
    "api.post('/widgets/:id/rotate-token'", "api.post('/widgets/:id/test'"]) {
    assert.ok(routes.includes(route), `missing ${route}`);
  }
  const index = fs.readFileSync(path.join(__dirname, 'index.js'), 'utf8');
  assert.ok(index.includes("app.get('/widget/:type'"), 'public renderer page');
  assert.ok(index.includes("'/api/widget-render/config'"), 'render config endpoint');
  assert.ok(index.includes("'/api/widget-render/events'"), 'render events endpoint');
  assert.ok(index.includes("'/login.html?next=%2Fwidgets'"), 'unauthenticated /widgets redirects to login');
  // Old overlay URLs untouched.
  for (const page of ['overlay.html', 'redeem-overlay.html', 'song-player.html']) {
    assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', page)), `${page} still exists`);
  }
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', 'widgets', 'index.html')), 'SPA bundle committed');
  const home = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  const dash = fs.readFileSync(path.join(__dirname, '..', 'public', 'dashboard.html'), 'utf8');
  assert.ok(home.includes('href="/widgets">ویجت‌ها</a>'), 'homepage nav');
  assert.ok(dash.includes('href="/widgets">ویجت‌ها</a>'), 'dashboard nav');
  assert.ok(!dash.includes('id="overlays"'), 'batch18: OBS alerts section removed, widgets replace it');
});

test('legacy chat cursor drains a burst across three batches without jumping over committed rows', async()=>{
  const widget=widgets.create(A,cfg('chat','burst'));
  const initial=await widgets.renderEvents(widget.token,'chat','');
  for(let n=0;n<122;n++)db.prepare('INSERT INTO chat_messages (id,channel_id,sender_id,username,content,created_at) VALUES (?,?,?,?,?,?)')
    .run('burst-'+n,A,31,'fixture','رویداد '+n,Date.now());
  const ids=[];
  let cursor=initial.cursor;
  for(let n=0;n<3;n++){
    const next=await widgets.renderEvents(widget.token,'chat',cursor);
    ids.push(...next.events.filter(e=>e.type==='chat_message').map(e=>e.data.id));
    cursor=next.cursor;
  }
  assert.equal(ids.length,122);
  assert.equal(new Set(ids).size,122);
  assert.deepEqual((await widgets.renderEvents(widget.token,'chat',cursor)).events.filter(e=>e.type==='chat_message'),[]);
});
