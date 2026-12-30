// Batch 34 — user report 2026-12-16: «تغییرات چنل پوینت اعمال نمیشه»
// (arhamepa). Live evidence: name/cost PATCHes reached Kick and audited
// success, action PUTs round-tripped — but several save paths still lost
// changes silently:
//  1. Card icon was never sent or persisted (load always 'sparkles').
//  2. Action editor saved per keystroke: races resurrected old steps and
//     one failed PUT rolled back fresh typing.
//  3. Network death mid-save (server restart) rolled back with no retry;
//     no-session saves returned silently with optimistic UI kept.
//  4. Moderator saw a fully editable form whose saves all 403'd.
//  5. Title/description were silently truncated; cost clamped to >=10.
//  6. Save failures left no server log trace.
// Fictional data only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-batch34-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const db = require('./db');
const channelPoints = require('./channel-points');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

db.prepare(`INSERT INTO channels (id, slug, username, scopes, created_at) VALUES (91001, 'demochan', 'demochan', 'channel:rewards:read channel:rewards:write', 1)`).run();
db.prepare(`INSERT INTO channels (id, slug, username, scopes, created_at) VALUES (91002, 'otherchan', 'otherchan', 'channel:rewards:read channel:rewards:write', 1)`).run();

// In-memory Kick stand-in: rewards live here, PATCH/POST/DELETE mutate.
const kickRewards = [
  { id: 'R1', title: 'Hydrate', description: 'drink', cost: 500, is_enabled: true },
  { id: 'R2', title: 'Check In', description: '', cost: 1, is_enabled: true },
];
channelPoints._setApiForTest(async (p, opts = {}) => {
  const method = opts.method || 'GET';
  if (p === '/public/v1/channels/rewards' && method === 'GET') return { data: kickRewards.map((r) => ({ ...r })) };
  if (p === '/public/v1/channels/rewards' && method === 'POST') {
    const r = { id: `R${kickRewards.length + 1}`, is_enabled: true, ...opts.body };
    kickRewards.push(r);
    return { data: { ...r } };
  }
  const m = p.match(/^\/public\/v1\/channels\/rewards\/(.+)$/);
  if (m && method === 'PATCH') {
    const r = kickRewards.find((x) => x.id === m[1]);
    if (!r) { const e = new Error('not found'); e.upstreamStatus = 404; throw e; }
    Object.assign(r, opts.body);
    return { data: { ...r } };
  }
  if (m && method === 'DELETE') {
    const i = kickRewards.findIndex((x) => x.id === m[1]);
    if (i >= 0) kickRewards.splice(i, 1);
    return {};
  }
  throw new Error(`unexpected ${method} ${p}`);
});

test('icon change persists and reads back on the reward list', async () => {
  const updated = await channelPoints.updateReward(91001, 'R1', { icon_key: 'flame' });
  assert.equal(updated.icon_key, 'flame');
  const list = await channelPoints.listRewards(91001);
  assert.equal(list.find((r) => r.id === 'R1').icon_key, 'flame');
  // Second channel does not inherit the first channel's icon.
  const other = await channelPoints.listRewards(91002);
  assert.equal(other.find((r) => r.id === 'R1').icon_key, 'sparkles');
});

test('name/cost/description edit round-trips through Kick read-back', async () => {
  const updated = await channelPoints.updateReward(91001, 'R2', { title: 'Daily', cost: 1, description: 'هر روز', icon_key: 'zap' });
  assert.equal(updated.title, 'Daily');
  assert.equal(updated.cost, 1);
  assert.equal(updated.icon_key, 'zap');
  const list = await channelPoints.listRewards(91001);
  const r2 = list.find((r) => r.id === 'R2');
  assert.equal(r2.title, 'Daily');
  assert.equal(r2.cost, 1);
  assert.equal(r2.description, 'هر روز');
  assert.equal(r2.icon_key, 'zap');
});

test('toggle round-trips', async () => {
  await channelPoints.updateReward(91001, 'R1', { enabled: false });
  let list = await channelPoints.listRewards(91001);
  assert.equal(list.find((r) => r.id === 'R1').enabled, false);
  await channelPoints.updateReward(91001, 'R1', { enabled: true });
  list = await channelPoints.listRewards(91001);
  assert.equal(list.find((r) => r.id === 'R1').enabled, true);
});

test('create with icon, then delete cleans local icon row', async () => {
  const created = await channelPoints.createReward(91001, { title: 'New One', cost: 10, description: '', icon_key: 'mic' });
  assert.equal(created.icon_key, 'mic');
  const list = await channelPoints.listRewards(91001);
  assert.equal(list.find((r) => r.id === created.id).icon_key, 'mic');
  await channelPoints.deleteReward(91001, created.id);
  assert.equal(channelPoints.iconsOf(91001)[created.id], undefined);
  const after = await channelPoints.listRewards(91001);
  assert.equal(after.some((r) => r.id === created.id), false);
});

test('overlong title/description are honest errors, not silent truncation', async () => {
  await assert.rejects(
    () => channelPoints.updateReward(91001, 'R1', { title: 'x'.repeat(51) }),
    /۵۰ حرف/,
  );
  await assert.rejects(
    () => channelPoints.updateReward(91001, 'R1', { description: 'x'.repeat(201) }),
    /۲۰۰ حرف/,
  );
  await assert.rejects(
    () => channelPoints.updateReward(91001, 'R1', { icon_key: 'nope' }),
    /آیکون/,
  );
});

test('SPA: icon sent+loaded, saves retry, steps debounced, no silent no-session', () => {
  const ctx = read('app-src/src/context/PatoghContext.tsx');
  assert.match(ctx, /icon_key: reward\.iconKey/);
  assert.match(ctx, /icon_key: patch\.iconKey/);
  assert.match(ctx, /r\.icon_key/);
  assert.match(ctx, /retry: true/);
  assert.match(ctx, /stepsSaveRef/);
  assert.match(ctx, /نشست فعال نیست/);
  assert.doesNotMatch(ctx, /if \(!hasActiveSession\) return;/);
});

test('SPA page: moderator form disabled, cost floor 1, length caps', () => {
  const page = read('app-src/src/pages/ChannelPointsPage.tsx');
  assert.match(page, /isModerator/);
  assert.match(page, /Math\.max\(1, editCost\)/);
  assert.match(page, /maxLength=\{50\}/);
  assert.match(page, /maxLength=\{200\}/);
});

test('server logs channel-point save failures', () => {
  const routes = read('server/routes.js');
  assert.match(routes, /log\('error', 'channel-points'/);
});

test('unverified writes cannot report success or remove a previous action', async () => {
  const actions = require('./redeem-actions');
  const id = 'offline-reward';
  const steps = [{type:'text',template:'آزمایش'}];
  actions.setAction(91001,id,{steps,trigger:'accept',gap_ms:95});
  actions.setAction(91001,id,{steps});
  channelPoints._setApiForTest(async (_, opts) => opts.method ? {} : {data:[{id,title:'قدیمی'}]});
  await assert.rejects(channelPoints.updateReward(91001,id,{title:'جدید'}),/تأیید/);
  // Upstream PATCH may return success while the subsequent GET disagrees.
  await assert.rejects(channelPoints.updateReward(91001,id,{background_color:'#112233'}),/تأیید/);
  await assert.rejects(channelPoints.deleteReward(91001,id),/تأیید/);
  const saved=actions.getAction(91001,id);
  assert.equal(saved.trigger,'accept');
  assert.equal(saved.gap_ms,95);
  assert.equal(saved.steps[0].template,'آزمایش');
  channelPoints._setApiForTest(async () => ({}));
  await assert.rejects(channelPoints.deleteReward(91001,id),/ناقص/);
});
