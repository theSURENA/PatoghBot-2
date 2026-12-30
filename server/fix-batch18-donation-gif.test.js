// Batch 18 part B — donation GIF rules + OBS-alerts removal + donation
// list cards + public-page fuzzy dedupe. Fictional names/ids only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-batch18-'));
process.env.DB_PATH = path.join(dir, 'test.db');
globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({}) });

const db = require('./db');
const donationGif = require('./donation-gif');
const actions = require('./redeem-actions');
const donofa = require('./donofa');
const reymit = require('./reymit');

const C = 18001;
const C2 = 18002;
const now = Date.now();
for (const [id, slug] of [[C, 'fictional-chan'], [C2, 'fictional-chan-2']]) {
  db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)')
    .run(id, slug, slug, now);
}

const textCfg = (template = '{name} {amount} تومان دونیت کرد! {message}') => ({
  version: 1, trigger: 'arrival', gap_ms: 800,
  steps: [{ type: 'text', template, duration_ms: 500 }],
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('matchRule: highest threshold wins, max inclusive, disabled ignored', () => {
  const low = donationGif.create(C, { min_amount: 0, max_amount: null, config: textCfg() });
  const mid = donationGif.create(C, { min_amount: 50000, max_amount: 99999, config: textCfg() });
  const high = donationGif.create(C, { min_amount: 100000, max_amount: null, config: textCfg() });
  donationGif.create(C, { min_amount: 200000, max_amount: null, enabled: false, config: textCfg() });
  assert.equal(donationGif.matchRule(C, 10000).id, low.id);
  assert.equal(donationGif.matchRule(C, 50000).id, mid.id);
  assert.equal(donationGif.matchRule(C, 99999).id, mid.id);
  assert.equal(donationGif.matchRule(C, 100000).id, high.id);
  assert.equal(donationGif.matchRule(C, 500000).id, high.id);
  assert.equal(donationGif.matchRule(C2, 500000), null);
  assert.equal(donationGif.matchRule(C, -5), null);
  assert.deepEqual(donationGif.list(C).map((r) => r.min_amount), [0, 50000, 100000, 200000]);
});

test('CRUD validation: bad ranges / empty steps / 404 / rule cap', () => {
  assert.throws(() => donationGif.create(C, { min_amount: -1, config: textCfg() }), /حداقل مبلغ/);
  assert.throws(() => donationGif.create(C, { min_amount: 50000, max_amount: 1000, config: textCfg() }), /حداکثر مبلغ/);
  assert.throws(() => donationGif.create(C, { min_amount: 0, config: { steps: [] } }), /حداقل یک اکشن/);
  assert.throws(() => donationGif.create(C, { min_amount: 0 }), /حداقل یک اکشن/);
  assert.throws(
    () => donationGif.create(C, { min_amount: 0, config: { steps: [{ type: 'image', source: { kind: 'url', value: 'http://x.example/a.gif' } }] } }),
    /https/,
  );
  assert.throws(() => donationGif.update(C, 999999, { enabled: false }), /پیدا نشد/);
  assert.throws(() => donationGif.remove(C, 999999), /پیدا نشد/);
  assert.throws(() => donationGif.testRun(C, 999999), /پیدا نشد/);
  // Toggle-only PATCH keeps range + config.
  const rule = donationGif.list(C)[0];
  const off = donationGif.update(C, rule.id, { enabled: false });
  assert.equal(off.enabled, false);
  assert.equal(off.min_amount, rule.min_amount);
  assert.equal(off.config.steps.length, 1);
  donationGif.update(C, rule.id, { enabled: true });
  // Cap: 30 rules max per channel.
  for (let i = 0; i < 30; i += 1) {
    donationGif.create(C2, { min_amount: i * 1000, config: textCfg() });
  }
  assert.throws(() => donationGif.create(C2, { min_amount: 0, config: textCfg() }), /حداکثر 30/);
  const one = donationGif.list(C2)[0];
  assert.deepEqual(donationGif.remove(C2, one.id), { ok: true });
  assert.equal(donationGif.list(C2).length, 29);
});

test('template vars: {name} {amount} {message} {user} render fa amount', () => {
  const out = actions.renderTemplate('{name} {amount} تومان دونیت کرد! {message} ({user})', {
    name: 'حامی ساختگی', user: 'حامی ساختگی', amount: 150000, message: 'آفرین',
  });
  assert.equal(out, 'حامی ساختگی ۱۵۰,۰۰۰ تومان دونیت کرد! آفرین (حامی ساختگی)');
  // Redeem vars still work unchanged.
  assert.equal(
    actions.renderTemplate('{user} {reward} {input} {cost}', { user: 'u', reward: 'r', input: 'i', cost: 500 }),
    'u r i 500',
  );
});

test('runForDonation: queued into redeem overlay queue + deduped by externalId', async () => {
  const said = [];
  actions._setSayForTest(async (channelId, text) => { said.push([channelId, text]); });
  const hooks = [];
  actions._setLookupForTest(async () => [{ address: '93.184.216.34' }]);
  actions._setFetchForTest(async (url, opts) => {
    hooks.push([url, JSON.parse(opts.body)]);
    return { ok: true, status: 200 };
  });
  try {
    // Fresh channel with media+sound+text+chat+webhook chain.
    const C3 = 18003;
    db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)')
      .run(C3, 'fictional-chan-3', 'fictional-chan-3', now);
    donationGif.create(C3, {
      min_amount: 10000,
      config: {
        version: 1, gap_ms: 800,
        steps: [
          { type: 'image', source: { kind: 'url', value: 'https://cdn.example.com/alert.gif' }, duration_ms: 500, position: 'top', size: 'lg', animation_in: 'bounce' },
          { type: 'sound', source: { kind: 'builtin', value: 'fanfare' }, duration_ms: 500 },
          { type: 'text', template: '{name} {amount} تومان دونیت کرد!', duration_ms: 500 },
          { type: 'chat', template: '🎉 {name} {amount} تومان دونیت کرد!', duration_ms: 500 },
          { type: 'webhook', url: 'https://hooks.example.com/donation', duration_ms: 500 },
        ],
      },
    });
    assert.equal(donationGif.runForDonation(C3, { donor: 'x', amount: 5000 }), null); // below min
    assert.equal(donationGif.runForDonation(C3, { donor: 'x', amount: 0 }), null);
    const run = donationGif.runForDonation(C3, {
      donor: 'حامی ساختگی', amount: 150000, message: 'خسته نباشی',
      source: 'donofa', externalId: 'ext-1',
    });
    assert.equal(run.status, 'queued');
    const row = db.prepare('SELECT * FROM redeem_action_runs WHERE id = ?').get(run.run_id);
    assert.equal(row.reward_title, 'گیف دونیت');
    assert.equal(row.username, 'حامی ساختگی');
    assert.equal(row.redemption_id, 'donation:ext-1');
    const payload = JSON.parse(row.payload_json);
    assert.equal(payload.amount, 150000);
    assert.equal(payload.source, 'donofa');
    assert.deepEqual(payload.steps.map((s) => s.type), ['image', 'sound', 'text']);
    assert.equal(payload.steps[2].text, 'حامی ساختگی ۱۵۰,۰۰۰ تومان دونیت کرد!');
    // Same donation again (WS + poll double-delivery) never replays.
    assert.equal(donationGif.runForDonation(C3, {
      donor: 'حامی ساختگی', amount: 150000, message: 'خسته نباشی',
      source: 'donofa', externalId: 'ext-1',
    }), null);
    assert.equal(
      db.prepare('SELECT COUNT(*) AS n FROM redeem_action_runs WHERE channel_id = ?').get(C3).n, 1,
    );
    // Chat + webhook side effects fire in chain order.
    await sleep(2600);
    assert.deepEqual(said, [[C3, '🎉 حامی ساختگی ۱۵۰,۰۰۰ تومان دونیت کرد!']]);
    assert.equal(hooks.length, 1);
    assert.equal(hooks[0][1].event, 'donation.gif');
    assert.equal(hooks[0][1].name, 'حامی ساختگی');
    assert.equal(hooks[0][1].amount, 150000);
    assert.equal(hooks[0][1].message, 'خسته نباشی');
    assert.equal(hooks[0][1].source, 'donofa');
  } finally {
    actions._setSayForTest(null);
    actions._setFetchForTest(null);
    actions._setLookupForTest(null);
  }
});

test('testRun: sample donor queued; paused bot records skipped_paused', () => {
  const rule = donationGif.list(C).find((r) => r.min_amount === 100000);
  const run = donationGif.testRun(C, rule.id);
  assert.equal(run.status, 'queued');
  const row = db.prepare('SELECT * FROM redeem_action_runs WHERE id = ?').get(run.run_id);
  assert.equal(row.username, 'حامی نمونه');
  assert.equal(JSON.parse(row.payload_json).amount, 100000);

  const { updateSettings } = require('./channels');
  updateSettings(C, { bot_enabled: false, muted: true });
  try {
    const paused = donationGif.runForDonation(C, {
      donor: 'حامی ساختگی', amount: 150000, source: 'reymit', externalId: 'reymit:42',
    });
    assert.equal(paused.status, 'skipped_paused');
  } finally {
    updateSettings(C, { bot_enabled: true, muted: false });
  }
});

test('ingest hooks: live inserted donofa + reymit donations fire the GIF rule', () => {
  const before = db.prepare('SELECT COUNT(*) AS n FROM redeem_action_runs WHERE channel_id = ?').get(C).n;
  // Backfill (not live) never fires.
  donofa.ingest(C, { id: 'dg-old', donorName: 'حامی ساختگی', amount: 150000, status: 'paid' }, false);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM redeem_action_runs WHERE channel_id = ?').get(C).n, before);
  // Live + inserted fires once; the duplicate live copy does not.
  donofa.ingest(C, { id: 'dg-live', donorName: 'حامی ساختگی', amount: 150000, message: 'زنده', status: 'paid' }, true);
  donofa.ingest(C, { id: 'dg-live', donorName: 'حامی ساختگی', amount: 150000, message: 'زنده', status: 'paid' }, true);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM redeem_action_runs WHERE channel_id = ?').get(C).n, before + 1);
  reymit.ingest(C, { id: 9001, donor_name: 'حامی ریمیت', amount: 60000, message: 'ریمیت' }, true);
  const last = db.prepare('SELECT * FROM redeem_action_runs WHERE channel_id = ? ORDER BY id DESC').get(C);
  assert.equal(last.redemption_id, 'donation:reymit:9001');
  assert.equal(JSON.parse(last.payload_json).source, 'reymit');
});

test('parsePublicPage fuzzy dedupe: empty message / missing time / 60s drift collapse', () => {
  const obj = (o) => JSON.stringify({
    donorName: 'Fictional Donor', amount: 50000, currency: 'IRT', status: 'paid', ...o,
  });
  const page = (objs) => `<script>self.__next_f.push([1,"${objs.join(' ').replace(/"/g, '\\"')}"])</script>`;
  // Same gift: one copy has message+time, other has neither.
  let parsed = donofa.parsePublicPage(page([
    obj({ id: 1, message: 'hi', createdAt: '2026-12-01T10:00:00.000Z' }),
    obj({ message: '' }),
    obj({ id: 2, message: 'hi', createdAt: '2026-12-01T10:00:30.000Z' }),
  ]));
  assert.equal(parsed.donations.length, 1);
  assert.equal(parsed.donations[0].message, 'hi');
  assert.equal(parsed.donations[0].time_known, 1);
  // Enrichment: poor copy first, rich copy second.
  parsed = donofa.parsePublicPage(page([
    obj({ message: '' }),
    obj({ id: 3, message: 'rich', createdAt: '2026-12-01T10:00:00.000Z' }),
  ]));
  assert.equal(parsed.donations.length, 1);
  assert.equal(parsed.donations[0].message, 'rich');
  assert.ok(parsed.donations[0].created_at > 0);
  // Genuine repeats survive: different message, or same message far apart.
  parsed = donofa.parsePublicPage(page([
    obj({ id: 4, message: 'one', createdAt: '2026-12-01T10:00:00.000Z' }),
    obj({ id: 5, message: 'two', createdAt: '2026-12-01T10:00:10.000Z' }),
    obj({ id: 6, message: 'one', createdAt: '2026-12-01T12:00:00.000Z' }),
  ]));
  assert.equal(parsed.donations.length, 3);
});

test('dashboard: donation GIF section in, OBS alerts out, donation cards', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'dashboard.html'), 'utf8');
  const js = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'dashboard.js'), 'utf8');
  assert.ok(html.indexOf('#donations') < html.indexOf('#donationgif'));
  assert.match(html, /<a href="#donationgif">گیف دونیت<\/a>/);
  assert.match(html, /<section class="dsec" id="donationgif" hidden>/);
  assert.ok(!html.includes('href="#overlays"'));
  assert.ok(!html.includes('id="overlays"'));
  assert.ok(!html.includes('اورلی هشدارها'));
  assert.ok(!js.includes('loadOverlay'));
  assert.ok(!js.includes('overlayCreate'));
  assert.ok(!js.includes('اورلی هشدارها'));
  assert.match(js, /function donationCard\(x\)/);
  assert.match(js, /don-card-msg/);
  assert.match(js, /\/donation-gif\/rules/);
  // Token API + redeem overlay link stay (channel-points card untouched).
  assert.match(html, /id="cpOverlayCreate"/);
  assert.match(js, /redeem-overlay\.html/);
});

test('donation alert snapshot reuses W01 safely, preserves typography and owns media',()=>{
  const {normalizeDonationAlert,donationAlertConfig}=require('../public/js/donation-alert.mjs');
  const snapshot={version:1,config:{theme:'art-game-ember',font:'Vazirmatn',width:720,height:280,customJs:'alert(1)',customCss:'body{}',sourceToken:'secret',rules:{donation:{line1:'{name}',line2:'{amount} · {message}',nameSize:56,messageSize:30,line1Color:'#FFEEDD',line2Color:'#FFFFFF',sound:'خاموش',media:'image:'+'a'.repeat(32)},chat:{}}}};
  const clean=normalizeDonationAlert(snapshot);
  assert.equal(clean.config.theme,'art-game-ember');
  assert.equal(clean.config.rules.donation.nameSize,56);
  assert.equal(clean.config.customJs,undefined);
  assert.equal(clean.config.sourceToken,undefined);
  assert.deepEqual(Object.keys(clean.config.rules),['donation']);
  const cfg=donationAlertConfig(clean,7000);
  assert.equal(cfg.rules.donation.duration,7);
  assert.equal(cfg.rules.donation.hideMessage,true);
  assert.equal(cfg.customCss,'');
  const id=18050;
  db.prepare('INSERT INTO channels(id,slug,username,created_at) VALUES(?,?,?,?)').run(id,'fictional-50','fictional-50',now);
  const step={type:'text',template:'{name} {amount}',style:{alert:snapshot,font:'Dastkhat',weight:700,line_height:1.6,align:'start',transparent:true}};
  assert.throws(()=>donationGif.create(id,{min_amount:100,config:{steps:[step]}}),/فایل آلرت/);
  const media=actions.saveMedia(id,{kind:'image',mime:'image/gif',name:'sample.gif',data_base64:'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'});
  snapshot.config.rules.donation.media='image:'+media.id;
  const item=donationGif.create(id,{min_amount:100,config:{steps:[step]}});
  const persisted=donationGif.get(id,item.id).config.steps[0].style;
  assert.equal(persisted.alert.config.rules.donation.media,'image:'+media.id);
  assert.equal(persisted.font,'Dastkhat');
  assert.equal(persisted.weight,700);
  assert.equal(persisted.line_height,1.6);
  assert.equal(persisted.transparent,true);
  const run=donationGif.runForDonation(id,{donor:'حامی نمونه',amount:250000,message:'آزمون',externalId:'local-only',source:'donofa'});
  const payload=JSON.parse(db.prepare('SELECT payload_json FROM redeem_action_runs WHERE id=?').get(run.run_id).payload_json);
  assert.equal(payload.steps.length,1);
  assert.equal(payload.steps[0].style.alert.config.theme,'art-game-ember');
  assert.equal(payload.amount,250000);
  assert.equal(donationGif.runForDonation(id,{donor:'حامی نمونه',amount:250000,externalId:'local-only'}),null);
});

test('rule engine: exact, maximum, any, legacy ties, priority, provider, message, fallback and durable edits', () => {
  const ch=18997;
  db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)').run(ch,'rule-fixture','rule-fixture',Date.now());
  const create=(min,max,criteria,title,steps)=>donationGif.create(ch,{min_amount:min,max_amount:max,criteria,title,config:steps||textCfg()});
  const old=create(100000,null,undefined,'old');
  const same=create(100000,150000,undefined,'old narrow');
  assert.equal(donationGif.matchRule(ch,100000).id,old.id); // OLD backend tie was oldest, not smallest max.
  const criteria=(mode,patch={})=>({mode,priority:0,provider:'any',messageMode:'any',messageText:'',...patch});
  const exact=create(100000,100000,criteria('exact',{priority:10}),'exact');
  const max=create(0,50000,criteria('maximum',{priority:3}),'max');
  const fallback=create(0,null,criteria('fallback',{priority:1000}),'default');
  const any=create(0,null,criteria('any',{provider:'foreign',priority:2}),'foreign');
  const keyword=create(50000,120000,criteria('between',{priority:20,provider:'reymit',messageMode:'contains',messageText:'كيک'}),'keyword');
  assert.equal(donationGif.get(ch,exact.id).criteria.mode,'exact');
  assert.equal(donationGif.matchRule(ch,100000).id,exact.id);
  assert.equal(donationGif.matchRule(ch,100001).id,old.id);
  assert.equal(donationGif.matchRule(ch,50000).id,max.id);
  assert.equal(donationGif.matchRule(ch,50001).id,fallback.id);
  assert.equal(donationGif.matchRule(ch,{amount:75000,source:'foreign'}).id,any.id);
  assert.equal(donationGif.matchRule(ch,{amount:100000,source:'reymit',message:'سلام کیک!'}).id,keyword.id);
  assert.equal(donationGif.matchRule(ch,{amount:100000,source:'donofa',message:'کیک'}).id,exact.id);
  assert.equal(donationGif.matchRule(ch,{amount:100000,source:'reymit',message:''}).id,exact.id);
  for(const amount of [0,-1,1.3,NaN,Infinity,'100000',1e12+1])assert.equal(donationGif.runForDonation(ch,{amount}),null);
  assert.throws(()=>create(0,null,criteria('fallback'),'duplicate'),/پیش‌فرض/);
  assert.throws(()=>create(100001,100000,criteria('exact'),'bad'),/حداکثر/);
  assert.throws(()=>create(1.5,null,criteria('minimum'),'bad'),/مبلغ/);
  assert.throws(()=>create(100000,100000,criteria('exact',{messageMode:'contains',messageText:' '}),'bad'),/شرط/);
  const updated=donationGif.update(ch,keyword.id,{steps:textCfg().steps,title:'changed'});
  assert.equal(updated.criteria.messageText,'كيک');
  assert.equal(updated.title,'changed');
  assert.equal(donationGif.matchRule(ch,{amount:100000,source:'reymit',message:'کیک'}).id,keyword.id);
  donationGif.update(ch,exact.id,{enabled:false});
  assert.equal(donationGif.matchRule(ch,100000).id,old.id);
  // A test never sends chat / webhooks, and uses the amount supplied.
  assert.throws(()=>donationGif.testRun(ch,old.id,{amount:75000,source:'foreign',verify_match:true,message:'نمونه'}),/منطبق/);
  const sample=donationGif.testRun(ch,old.id,{amount:123456,source:'donofa',verify_match:true,message:'نمونه'});
  const payload=JSON.parse(db.prepare('SELECT payload_json FROM redeem_action_runs WHERE id=?').get(sample.run_id).payload_json);
  assert.equal(payload.amount,123456);
  assert.equal(payload.message,'نمونه');
});
