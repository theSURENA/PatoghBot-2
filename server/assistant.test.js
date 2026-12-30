const test = require('node:test');
const assert = require('node:assert/strict');
const s = require('./assistant/store');
const ctl = require('./assistant/control');
const { data, action } = require('./assistant/routes');
const insights = require('./assistant/insights');
const stream = require('./stream');
const obs = require('./flows/obs');
const { local, safeDraft } = require('./assistant/draft');
const now = Date.now();
let last = 14000;
function setup() {
  const id = ++last;
  s.run(
    'INSERT INTO channels(id,slug,username,created_at) VALUES(?,?,?,?)',
    id,
    'demo_' + id,
    'demo_' + id,
    now,
  );
  const req = { role: 'owner', channel: { id } };
  return { id, snapshot: () => data(req), act: (body) => action({ ...req, body }) };
}
test('assistant keeps private notes and opt-in programs separate across channels', async () => {
  const a = setup(),
    b = setup();
  const note = await a.act({ op: 'add', kind: 'note', title: 'private' });
  assert.equal(b.snapshot().cards.length, 0);
  await assert.rejects(b.act({ op: 'finish', id: note.id }));
  await assert.rejects(a.act({ op: 'add', kind: 'calendar', title: 'no', due: now + 60000 }));
  const post = await a.act({ op: 'add', kind: 'calendar', title: 'live', due: now + 60000, confirm: true });
  assert.equal(s.publicBoard().items.find((x) => x.id === post.id).title, 'live');
  assert.ok(!JSON.stringify(s.publicBoard()).includes('private'));
  await a.act({ op: 'finish', id: post.id });
  assert.ok(!s.publicBoard().items.some((x) => x.id === post.id));
  const mod = { role: 'moderator', channel: { id: a.id }, grants: { chat: true, donations: false } };
  await assert.rejects(action({ ...mod, body: { op: 'mode', mode: 'panic' } }));
  await action({ ...mod, body: { op: 'add', kind: 'note', title: 'team' } });
  assert.equal(a.snapshot().cards.length, 2);
});
test('settings use revision check, consent for proposals and reversible acknowledgement', async () => {
  const a = setup();
  await a.act({ op: 'prefs', prefs: { allowPromises: true, pronounce: 'نام=تلفظ' }, rev: 0 });
  assert.equal(s.speak(a.id, 'نام'), 'تلفظ');
  await assert.rejects(a.act({ op: 'prefs', prefs: {}, rev: 0 }));
  s.proposal(a.id, 55, ['قسمت', 'بعدی']);
  s.proposal(a.id, 55, ['تکرار']);
  const cards = a.snapshot().cards;
  assert.equal(cards.length, 1);
  await a.act({ op: 'approve', id: cards[0].id });
  assert.equal(a.snapshot().cards[0].kind, 'promise');
  for (const i of [1, 2, 3])
    s.run(
      'INSERT INTO chat_messages(id,channel_id,sender_id,username,content,created_at) VALUES(?,?,?,?,?,?)',
      'chat_test_' + i,
      a.id,
      i,
      'آزمایش',
      'چرا صدا قطع شده؟',
      now + i,
    );
  const rec = a.snapshot().recap;
  assert.equal(rec.questions[0].count, 3);
  assert.equal(rec.issues[0].count, 3);
  const ref = rec.questions[0].ref;
  await a.act({ op: 'mark', ref });
  assert.equal(a.snapshot().recap.questions.length, 0);
  await a.act({ op: 'mark', ref, undo: true });
  assert.equal(a.snapshot().recap.questions.length, 1);
});
test('joined reports keep both sessions intact and preserve current queue', async () => {
  const a = setup();
  s.save(a.id, { recover: true }, 0);
  stream.setState(a.id, { is_live: true, started_at: now - 600000 });
  stream.setState(a.id, { is_live: false });
  const end = insights.session(a.id).ended_at;
  stream.setState(a.id, { is_live: true, started_at: end + 3000 });
  const r = insights.session(a.id);
  assert.equal(r.from, now - 600000);
  assert.equal(r.gap, 3000);
  assert.equal(s.get('SELECT count(*) n FROM stream_sessions WHERE channel_id=?', a.id).n, 2);
  assert.equal(s.get("SELECT count(*) n FROM assistant_cards WHERE channel=? AND status='open'", a.id).n, 0);
});
test('panic persists during partial failure and restores exact mic and scene', async (t) => {
  const a = setup();
  s.save(a.id, { safe: 'safe', mic: 'mic' }, 0);
  const commands = [];
  t.mock.method(obs, 'request', async (c, v) => {
    if (v.type === 'inventory')
      return { scene: 'game', scenes: ['game', 'safe'], mixer: [{ name: 'mic', mute: false }] };
    commands.push(v);
    if (v.scene === 'safe') throw Error('offline');
  });
  await assert.rejects(ctl.mode(a.id, 'panic'));
  assert.equal(s.read(a.id).state.panic, true);
  assert.deepEqual(require('./assistant/protect').events(a.id, [{ type: 'chat_message' }]), []);
  await ctl.mode(a.id, 'restore');
  assert.equal(s.read(a.id).state.panic, false);
  assert.equal(commands.at(-2).scene, 'game');
  assert.equal(commands.at(-1).on, false);
});
test('scheduled cue runs once and vote is scoped to an approved operation', async (t) => {
  const a = setup();
  let n = 0;
  t.mock.method(obs, 'request', async () => {
    n++;
  });
  const item = await a.act({
    op: 'add',
    kind: 'cue',
    title: 'شروع',
    due: now + 5000,
    auto: true,
    action: 'scene',
    value: 'test',
  });
  ctl.tick(now + 5100);
  ctl.tick(now + 5200);
  await new Promise((r) => setImmediate(r));
  assert.equal(n, 1);
  assert.equal(s.card(a.id, item.id).status, 'done');
  const id = require('./flows/engine').save(a.id, {
    trigger: { type: 'manual' },
    name: 'demo',
    enabled: true,
    actions: [{ type: 'chat', text: 'demo' }],
  });
  await assert.rejects(
    a.act({
      op: 'vote',
      seconds: 40,
      title: 'انتخاب',
      options: [{ label: 'یک', flow: id }, { label: 'دو' }],
    }),
  );
  const v = await a.act({
    op: 'vote',
    seconds: 40,
    title: 'انتخاب',
    options: [{ label: 'یک' }, { label: 'دو' }],
  });
  ctl.tick(Date.now() + 41000);
  assert.equal(s.card(a.id, v.id).extra.winner, 'بدون برنده');
});
test('draft accepts Persian amounts and cannot author arbitrary remote calls', () => {
  const f = local(
    'با دونیت بیشتر از ۲۰۰ هزار تومان، آهنگ را متوقف کن، ۱۰ ثانیه بعد ادامه بده و تلگرام «حمایت ثبت شد»',
  );
  assert.equal(f.condition.value, 200000);
  assert.deepEqual(
    f.actions.map((a) => a.type),
    ['pause', 'delay', 'resume', 'telegram'],
  );
  assert.equal(f.enabled, false);
  assert.throws(() => safeDraft({ trigger: { type: 'manual' }, actions: [{ type: 'webhook' }] }));
});
test('guardian, privacy and clips are channel scoped', () => {
  const a = setup();
  s.save(a.id, { guard: true, mic: 'mic', privacy: true, autoFocus: true, game: 'game' }, 0);
  const m = { scene: 'game', live: true, inputs: [{ name: 'mic', silent: true }] };
  ctl.health(a.id, m, null, now);
  assert.ok(s.read(a.id).state.focus);
  const next = { ...m, scene: 'chat' };
  ctl.health(a.id, next, m, now + 60000);
  assert.ok(next.alerts.length);
  assert.equal(s.read(a.id).state.focus, null);
  assert.equal(s.clean('آزمایش ۰۱۲۳۴۵۶۷۸۹').trim(), 'آزمایش [شماره]');
});

test('calendar visibility rechecks removed public eligibility and denies new reminders for hidden programs',async()=>{
  const a=setup(), b=setup();
  const post=await a.act({op:'add',kind:'calendar',title:'unpublished-after-change',due:Date.now()+900000,confirm:true});
  s.save(a.id,{availability:'همکاری'},0);
  assert.ok(s.publicBoard().items.some(row=>row.id===post.id));
  const directory=require('./streamer-directory');
  const saved=directory.isExcluded;
  const ownSlug='demo_'+a.id;
  directory.isExcluded=(slug)=>slug===ownSlug||saved(slug);
  try {
    assert.ok(!s.publicBoard().items.some(row=>row.id===post.id));
    assert.ok(!s.publicBoard().profiles.some(row=>row.slug===ownSlug));
    await assert.rejects(b.act({op:'remind',id:post.id,on:true}),/تقویم عمومی/);
    await b.act({op:'remind',id:post.id,on:false});
    assert.equal(s.card(a.id,post.id).status,'open','hide does not delete or mutate the stored record');
  } finally {directory.isExcluded=saved;}
});

test('calendar event kinds and consented searchable metadata survive save; unrecognised types fail',async()=>{
  const a=setup();
  const due=Date.now()+900000;
  const card=await a.act({op:'add',kind:'calendar',title:'مسابقهٔ آزمایشی',eventType:'competition',game:'بازی آزمایشی',language:'فارسی',style:'رقابتی',due,confirm:true});
  const row=s.publicBoard().items.find(x=>x.id===card.id);
  assert.equal(row.eventType,'competition');
  assert.deepEqual([row.game,row.language,row.style],['بازی آزمایشی','فارسی','رقابتی']);
  assert.ok(!('extra' in row));
  await assert.rejects(a.act({op:'add',kind:'calendar',title:'نوع نامعتبر',eventType:'unknown',due,confirm:true}));
  const legacy=s.add(a.id,'calendar','رویداد سابق',due);
  assert.equal(s.publicBoard().items.find(x=>x.id===legacy).eventType,'stream');
});
