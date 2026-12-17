require('../test-support/offline.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const db = require('./db'),
  f = require('./flows/engine'),
  points = require('./points');
const { portable } = require('./flows/model');
const c = 10101,
  uid = 20202;
for (const channel of [c, c + 1])
  db.prepare(
    "INSERT INTO channels(id,slug,username,created_at) VALUES(?,'fixture_flow','fixture_flow',0)",
  ).run(channel);
const base = { name: 'آزمایش', enabled: true, trigger: { type: 'manual' }, actions: [{ type: 'add' }] };
const row = (id) => db.prepare('SELECT * FROM flow_runs WHERE id=?').get(id);
const state = (id) => JSON.parse(f.get(c, id).state);
test('target, duplicate delivery, delay, reset and user list survive database reopen', async () => {
  const id = f.save(c, { ...base, target: 2, actions: [{ type: 'delay', seconds: 10 }, ...base.actions] });
  assert.equal(row(f.send(c, id, 'a', { uid })).status, 'skipped');
  assert.equal(f.send(c, id, 'a', { uid }), undefined);
  assert.equal(state(id).count, 1);
  const run = f.send(c, id, 'b', { uid });
  assert.equal(state(id).count, 0);
  await f.tick();
  assert.equal(await f.tick(), false);
  const child = require('node:child_process').spawnSync(
    process.execPath,
    ['-e', "const f=require('./server/flows/engine');f.recover();f.tick(null,Date.now()+20000)"],
    { env: process.env },
  );
  assert.equal(child.status, 0, child.stderr.toString());
  assert.equal(row(run).status, 'done');
  assert.equal(state(id).members.length, 1);
  assert.throws(() => f.get(c + 1, id), /پیدا/);
});
test('dry run rolls back, insufficient balance aborts and returns the earlier debit', async () => {
  points.awardPoints(c, uid, 'fixture_flow', 10);
  const id = f.save(c, {
    ...base,
    actions: [{ type: 'points', delta: -8 }, { type: 'points', delta: -3 }, { type: 'add' }],
  });
  assert.match(f.preview(c, id, { uid }).at(-1).reason, /کافی/);
  assert.deepEqual(state(id), {});
  assert.equal(points.getHistory(c, uid).length, 1);
  const run = f.send(c, id, 'pay', { uid });
  await f.tick();
  assert.equal(points.getBalance(c, uid).points, 2);
  await f.tick();
  assert.equal(row(run).status, 'failed');
  assert.equal(points.getBalance(c, uid).points, 10);
  assert.equal(points.getHistory(c, uid)[0].type, 'flow_refund');
  assert.equal(state(id).members.length, 0);
});
test('global, user and window gates and switch are durable', async () => {
  for (const limit of ['minute', 'hour', 'session', 'cooldown', 'perUser']) {
    const id = f.save(c, { ...base, [limit]: 1 });
    f.send(c, id, 'a', { uid });
    assert.equal(row(f.send(c, id, 'b', { uid })).status, 'skipped');
    await f.tick();
  }
  const id = f.save(c, { ...base, actions: [{ type: 'switch', on: false }] });
  f.send(c, id, 'a');
  await f.tick();
  assert.equal(row(f.send(c, id, 'b')).status, 'skipped');
  assert.equal(portable(base).enabled, false);
  assert.ok(!JSON.stringify(portable(base)).includes(base.name));
});
const triggers = require('./flows/triggers');
test('Persian normalization, command boundaries, RE2, first chat and timer slots', async () => {
  assert.ok(triggers.match({ type: 'command', text: '!هایپ' }, { message: '!هايپ دوباره' }));
  assert.ok(!triggers.match({ type: 'command', text: '!هایپ' }, { message: '!هایپر' }));
  assert.ok(triggers.match({ type: 'regex', text: '^درود' }, { message: 'درود پاتوق' }));
  assert.throws(() => f.save(c, { ...base, trigger: { type: 'regex', text: '(' } }));
  const id = f.save(c, { ...base, trigger: { type: 'first' } });
  const hook = require('./webhooks');
  for (const message_id of ['fixture-first', 'fixture-next'])
    await hook.onChat(require('./channels').getChannel(c), {
      message_id,
      content: 'درود',
      sender: { user_id: uid, username: 'fixture_flow', identity: { badges: [] } },
    });
  assert.equal(state(id).count, undefined);
  assert.ok(triggers.dispatchChat());
  assert.ok(triggers.dispatchChat());
  assert.equal(state(id).count, 1);
  await f.tick();
  const daily = f.save(c, {
    ...base,
    trigger: { type: 'timer', interval: 60 },
    actions: [{ type: 'reset' }],
  });
  const now = Date.now() + 65000;
  triggers.timers(now);
  triggers.timers(now);
  assert.equal(state(daily).count, 1);
  await f.tick();
});
test('rotating an authenticated raid input isolates channels and ignores repeats', async () => {
  const inputs = require('./flows/inputs');
  const id = f.save(c, { ...base, trigger: { type: 'raid', minimum: 10 }, actions: [{ type: 'reset' }] });
  const token = () => 'Bearer ' + inputs.rotate(f.get(c, id));
  const old = token(),
    auth = token();
  const body = { id: 'fixture-event', viewers: 12 };
  await assert.rejects(inputs.receive(id, old, body));
  assert.ok((await inputs.receive(id, auth, body)).run);
  assert.equal((await inputs.receive(id, auth, body)).run, null);
  assert.equal(
    row((await inputs.receive(id, auth, { ...body, id: 'low', viewers: 2 })).run).status,
    'skipped',
  );
  await f.tick();
});
test('AND/OR/NOT use actual grants, log every leaf, and include midnight Tehran', () => {
  const condition = {
    op: 'and',
    items: [
      { op: 'role', role: 'moderator' },
      { op: 'grant', grant: 'edit_commands' },
      {
        op: 'or',
        items: [
          { op: 'number', field: 'amount', compare: '>=', value: 200 },
          { op: 'chance', value: 0 },
        ],
      },
      { op: 'not', items: [{ op: 'member' }] },
    ],
  };
  const id = f.save(c, { ...base, condition });
  const e = { uid, badges: ['moderator'], amount: 200 };
  assert.equal(f.preview(c, id, e).at(-1).ok, false);
  db.prepare(
    "INSERT INTO moderators(channel_id,kick_user_id,username,added_at) VALUES(?,?,'fixture_flow',0)",
  ).run(c, uid);
  const trace = f.preview(c, id, e);
  assert.equal(trace.at(-1).label, 'add');
  assert.equal(trace.filter((x) => x.ok === false).length, 2);
  assert.ok(
    require('./flows/conditions').evaluate(
      { op: 'time', from: '23:30', to: '00:30' },
      { now: Date.UTC(2026, 0, 1, 20, 30), trace: [] },
    ),
  );
  assert.throws(() => f.save(c, { ...base, condition: { op: 'not', items: [] } }));
});
const actions = require('./flows/actions');
test('dry run does not enqueue overlay, real OBS failure refunds only this chain', async () => {
  const id = f.save(c, {
    ...base,
    actions: [
      { type: 'text', text: 'درود {name}' },
      { type: 'points', delta: -3 },
      { type: 'scene', scene: 'استراحت' },
    ],
  });
  const data = { name: 'بیننده', uid };
  if (!points.getBalance(c,uid)) points.awardPoints(c,uid,'fixture_flow',10);
  const before = points.getBalance(c, uid).points;
  assert.equal(f.preview(c, id, data, actions).find((t) => t.label === 'text').note, 'درود بیننده');
  assert.equal(db.prepare('SELECT count(*) n FROM redeem_action_runs').get().n, 0);
  const run = f.send(c, id, 'obs', data);
  for (let i = 0; i < 3; i++) await f.tick(actions);
  assert.equal(row(run).status, 'failed');
  assert.match(row(run).trace, /OBS/);
  assert.equal(db.prepare('SELECT count(*) n FROM redeem_action_runs').get().n, 1);
  assert.equal(points.getBalance(c, uid).points, before);
});
test('structured webhook, random actions, portable templates and local destinations', async () => {
  const a = { type: 'webhook', url: 'https://example.invalid/fixture', body: '{"msg":"{message}"}' };
  const message = '"\n{}';
  assert.deepEqual(JSON.parse(actions.bodyFor(a, { message })), { msg: message });
  assert.throws(() => f.save(c, { ...base, actions: [{ ...a, url: 'https://localhost' }] }));
  const copy = portable({
    ...base,
    actions: [{ type: 'random', choices: [a, { type: 'chat', text: 'خصوصی' }] }],
  });
  assert.doesNotMatch(JSON.stringify(copy), /خصوصی|fixture|message/);
  const id = f.save(c, {
    ...base,
    actions: [
      { type: 'poll', text: 'ادامه؟', options: ['آری', 'خیر'] },
      { type: 'raffle', text: 'دور نخست', keyword: 'شرکت' },
    ],
  });
  const run = f.send(c, id, 'games');
  await f.tick(actions);
  await f.tick(actions);
  assert.equal(row(run).status, 'done', row(run).trace);
});
test('all Persian recipes save on a second channel and preview without effects', () => {
  const recipes = require('./flows/recipes');
  assert.equal(recipes.length, 11);
  for (const { flow } of recipes) {
    const id = f.save(c + 1, flow);
    assert.ok(f.preview(c + 1, id, { amount: 200000, viewers: 12, uid: c + 1 }, actions).length);
    assert.deepEqual(f.list(c + 1).find((i) => i.id === id).actions, flow.actions);
    assert.equal(
      f.list(c).some((i) => i.id === id),
      false,
    );
  }
});
test('owner API save, reopen, dry run, execution, history, export and second account isolation', async (t) => {
  const express = require('express');
  const api = require('./routes').api;
  const app = express().use(express.json()).use('/api', api);
  app.use((err, req, res, next) => res.status(err.httpStatus || 500).json({ message: err.message }));
  const server = app.listen(0, '127.0.0.1');
  await require('node:events').once(server, 'listening');
  t.after(() => server.close());
  const client = (channel, role = 'owner') => {
    const token = require('./session').createSession(channel, role, role === 'owner' ? null : uid);
    return async (path = '', body, method = body ? 'POST' : 'GET') => {
      const r = await fetch('http://127.0.0.1:' + server.address().port + '/api/automations/flows' + path, {
        method,
        headers: { Cookie: 'pb_session=' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      return { status: r.status, ...(await r.json()) };
    };
  };
  const request = client(c);
  const catalog = await request();
  assert.equal(new Set(catalog.recipes.map((recipe) => recipe.key)).size, 11);
  assert.equal((await request('/recipes/missing', {})).status, 400);
  const activate = (api) => api('/recipes/hype', { enabled: false, actions: [{ type: 'reset' }] });
  const first = await activate(request);
  const again = await activate(client(c));
  assert.ok(first.id);
  assert.equal(first.id, again.id);
  const installed = (await client(c)()).items.filter((flow) => flow.recipe === 'hype');
  assert.equal(installed.length, 1);
  assert.equal(installed[0].enabled, true);
  assert.equal(installed[0].actions[0].type, 'sound');
  const second = await activate(client(c + 1));
  assert.notEqual(second.id, first.id);
  assert.equal((await activate(client(c, 'moderator'))).status, 403);
  await request('/' + first.id, undefined, 'DELETE');
  const next = await activate(request);
  assert.notEqual(next.id, first.id);
  await request('/' + next.id, undefined, 'DELETE');
  const input = { ...base, actions: [{ type: 'text', text: 'آزمایش خصوصی', role: 'private' }] };
  const { id } = await request('', input);
  assert.ok(id);
  assert.deepEqual((await client(c)()).items.find((x) => x.id === id).actions, input.actions);
  const path = '/' + id;
  assert.equal((await client(c + 1)(path + '/log')).status, 404);
  assert.equal((await client(c, 'moderator')(path + '/key', {})).status, 403);
  assert.equal((await client(c + 1)('', { ...input, id })).status, 404);
  assert.equal((await request(path + '/test', { real: true })).status, 400);
  assert.equal((await request(path + '/test', {})).trace.at(-1).note, 'آزمایش خصوصی');
  assert.equal((await request(path + '/log')).items.length, 0);
  const draft = {
    ...input,
    id,
    live: true,
    trigger: { type: 'command', text: '!مکث' },
    condition: { op: 'role', role: 'moderator' },
  };
  const sample = { message: '!مکث', amount: 0, viewers: 1, live: true, role: 'moderator' };
  const simulate = async (changes, config = draft) =>
    (await request('/preview', { draft: config, sample: { ...sample, ...changes } })).trace.at(-1);
  assert.equal((await simulate({})).note, 'آزمایش خصوصی');
  const pick = {
    ...draft,
    id: undefined,
    actions: [{ type: 'add' }, { type: 'draw' }, { type: 'text', text: 'درود {name}' }],
  };
  assert.equal((await simulate({}, pick)).note, 'درود بیننده');
  assert.equal((await simulate({ role: 'viewer' })).ok, false);
  assert.equal((await simulate({ message: 'درود' })).ok, false);
  assert.equal((await simulate({ live: false })).ok, false);
  assert.equal(
    (await simulate({}, { ...draft, actions: [{ type: 'tts', minimum: 10, text: 'درود' }] })).ok,
    false,
  );
  assert.equal((await client(c + 1)('/preview', { draft, sample })).status, 404);
  assert.equal((await request(path + '/log')).items.length, 0);
  assert.equal(f.list(c).find((x) => x.id === id).count, 0);
  const real = { real: true, key: 'fixture-confirm', confirmation: 'EXECUTE' };
  assert.ok((await request(path + '/test', real)).run);
  assert.ok(!(await request(path + '/test', real)).run);
  await f.tick(actions);
  assert.equal((await request(path + '/log')).items[0].status, 'done');
  assert.doesNotMatch(JSON.stringify(await request(path + '/export')), /خصوصی|private/);
  assert.equal((await request(path, undefined, 'DELETE')).status, 200);
  assert.equal((await request(path + '/log')).status, 404);
});
test('actual provider handlers deduplicate donation rows, redemption status changes and chat messages', async () => {
  const hook = require('./webhooks'),
    channel = require('./channels').getChannel(c);
  const make = (trigger) =>
    f.save(c, { ...base, trigger, actions: [{ type: 'text', text: '{name} · {message}' }] });
  const donate = make({ type: 'donation', minimum: 100 });
  for (const provider of ['donofa', 'reymit']) {
    const payment = {
      id: 'fixture-payment',
      amount: 10000,
      name: 'بیننده',
      created_at: new Date().toISOString(),
    };
    require('./' + provider).ingest(c, payment, true);
    require('./' + provider).ingest(c, { ...payment, message: 'درود' }, true);
  }
  assert.equal(state(donate).count, 2);
  const redeem = make({ type: 'redeem', reward: 'fixture-reward' });
  for (const status of ['pending', 'accepted'])
    hook.onRewardRedemption(channel, {
      status,
      id: 'fixture-redemption',
      reward: { id: 'fixture-reward', title: 'درخواست', cost: 20 },
      redeemer: { user_id: uid, username: 'fixture_flow' },
    });
  assert.equal(state(redeem).count, 1);
  const cmd = make({ type: 'command', text: '!درود' });
  const chat = {
    message_id: 'fixture-command',
    content: '!درود',
    sender: { user_id: uid, username: 'fixture_flow', identity: { badges: [] } },
  };
  await hook.onChat(channel, chat);
  await hook.onChat(channel, chat);
  while (triggers.dispatchChat()) {}
  assert.equal(state(cmd).count, 1);
  while (await f.tick(actions)) {}
  for (const id of [cmd, redeem, donate])
    assert.equal(f.list(c).find((i) => i.id === id).last.status, 'done');
});
test('OBS round trip with a local bridge double, events and revocation', async (t) => {
  const server = require('node:http').createServer();
  const obs = require('./flows/obs');
  server.on('upgrade', obs.upgrade);
  server.listen(0, '127.0.0.1');
  const once = require('node:events').once;
  await once(server, 'listening');
  const client = new (require('ws'))('ws://127.0.0.1:' + server.address().port, {
    headers: { Authorization: 'Bearer ' + obs.rotate(c) },
  });
  t.after(() => {
    client.terminate();
    server.close();
  });
  await once(client, 'open');
  const id = f.save(c, {
    ...base,
    trigger: { type: 'scene', text: 'استراحت' },
    actions: [{ type: 'text', text: 'بازمی‌گردیم' }],
  });
  client.on('message', (data) => {
    const { id, action } = JSON.parse(data);
    client.send(JSON.stringify({ type: 'scene', id: 'fixture-change', value: action.scene }));
    client.send(JSON.stringify({ reply: id, ok: true }));
  });
  await actions.send(c, {}, { type: 'scene', scene: 'استراحت' });
  assert.equal(state(id).count, 1);
  obs.rotate(c);
  await assert.rejects(actions.send(c, {}, { type: 'record', on: true }), /OBS/);
  await f.tick(actions);
});
test('shared recipes round-trip as disabled drafts, never importing destinations or free text', () => {
  const { importDraft, validate } = require('./flows/model');
  for (const { flow } of require('./flows/recipes')) {
    const draft = importDraft({ ...portable(flow), id: 99, enabled: true });
    assert.equal(draft.enabled, false);
    assert.ok(!draft.id);
    assert.deepEqual(validate(draft).actions, flow.actions);
  }
  const draft = importDraft({
    ...portable(base),
    actions: [
      { type: 'webhook', url: 'https://example.invalid/', body: '{}' },
      { type: 'chat', text: 'خصوصی' },
    ],
  });
  assert.deepEqual(draft.actions, [{ type: 'webhook' }, { type: 'chat' }]);
  assert.throws(() => validate(draft));
});

test('distinct signed events retain actors and thresholds without exposing anonymous gifts',async()=>{
  const webhook=require('./webhooks');
  const channel=c+1;
  const broadcaster={user_id:channel};
  const sender={user_id:uid,username:'fixture_flow_actor'};
  const make=(type,minimum=0)=>f.save(channel,{...base,trigger:{type,minimum},actions:[{type:'add'}]});
  const sub=make('sub',2),gift=make('kicks',5);
  for(const key of ['fixture-sub-a','fixture-sub-b','fixture-sub-b'])
    await webhook.dispatch('channel.subscription.new',{broadcaster,subscriber:sender,duration:2},key);
  await webhook.dispatch('kicks.gifted',{broadcaster,sender,gift:{amount:1}},'fixture-small');
  await webhook.dispatch('kicks.gifted',{broadcaster,sender:{...sender,is_anonymous:true},gift:{amount:5}},'fixture-hidden');
  const runs=id=>db.prepare('SELECT status FROM flow_runs WHERE flow=? ORDER BY id').all(id).map(r=>r.status);
  assert.deepEqual(runs(sub),['queued','queued']);
  assert.deepEqual(runs(gift),['skipped','queued']);
  while (await f.tick(require('./flows/actions'))) {}
  assert.equal(JSON.parse(f.get(channel,sub).state).members[0].uid,uid);
  assert.deepEqual(JSON.parse(f.get(channel,gift).state).members,[]);
});
