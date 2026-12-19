// Regression: on one channel some rewards edited and others returned a
// misleading scope error. Kick reports can_manage=false for some rewards
// even with full rewards scopes; wording must not claim who created them.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-reward-ownership-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const db = require('./db');
const channelPoints = require('./channel-points');

const C = 9301;
db.prepare('INSERT INTO channels (id, slug, username, scopes, created_at) VALUES (?, ?, ?, ?, ?)')
  .run(C, 'fictional-rewards', 'fictional-rewards',
    'user:read channel:read channel:rewards:read channel:rewards:write', Date.now());

function fakeKick() {
  const rewards = new Map([
    ['PATOGH1', { id: 'PATOGH1', title: 'ساخته پاتوق', description: '', cost: 100, is_enabled: true }],
    ['DASH1', { id: 'DASH1', title: 'ساخته داشبورد', description: 'توضیح قدیمی', cost: 200, is_enabled: true,
      is_paused: true, background_color: '#123abc', is_user_input_required: true,
      should_redemptions_skip_request_queue: true }],
  ]);
  const calls = [];
  const api = async (pathName, opts = {}) => {
    const method = opts.method || 'GET';
    calls.push({ pathName, method });
    if (pathName === '/public/v1/channels/rewards' && method === 'GET') {
      // Kick's reward list does not reliably carry can_manage.
      return { data: [...rewards.values()] };
    }
    const m = /^\/public\/v1\/channels\/rewards\/([^/]+)$/.exec(pathName);
    if (m && method === 'PATCH') {
      if (m[1] === 'DASH1') {
        const e = new Error('forbidden');
        e.upstreamStatus = 403;
        throw e;
      }
      Object.assign(rewards.get(m[1]), opts.body);
      return { data: rewards.get(m[1]) };
    }
    if (pathName === '/public/v1/channels/rewards' && method === 'POST') {
      const reward = { id: 'CLONE1', is_paused: false, ...opts.body };
      rewards.set(reward.id, reward);
      return { data: reward };
    }
    if (pathName.endsWith('/redemptions') && method === 'GET') return { data: [] };
    throw new Error(`unexpected fake Kick call ${method} ${pathName}`);
  };
  return { api, calls, rewards };
}

test('403 جایزه بیرونی خطای مالکیت است، نه اسکوپ؛ و وضعیتش یاد گرفته می‌شود', async () => {
  const fake = fakeKick();
  channelPoints._setApiForTest(fake.api);

  const edited = await channelPoints.updateReward(C, 'PATOGH1', { cost: 150 });
  assert.equal(edited.cost, 150);
  assert.equal(edited.can_manage, true);

  await assert.rejects(
    channelPoints.updateReward(C, 'DASH1', { cost: 250, icon_key: 'flame' }),
    (err) => {
      assert.equal(err.code, 'reward_not_owned');
      assert.match(err.message, /Kick اجازه‌ی ویرایش/);
      assert.doesNotMatch(err.message, /ساخته‌ی پاتوق نیست/);
      assert.match(err.message, /ورود دوباره/);
      assert.doesNotMatch(err.message, /Developer Portal/);
      return true;
    },
  );
  // The Patogh-local icon still saved even though Kick fields refused.
  assert.equal(channelPoints.iconsOf(C).DASH1, 'flame');

  const overview = await channelPoints.overview(C);
  assert.equal(overview.scope_ok, true);
  assert.equal(overview.rewards.find((r) => r.id === 'PATOGH1').can_manage, true);
  assert.equal(overview.rewards.find((r) => r.id === 'DASH1').can_manage, false);

  const patchCalls = fake.calls.filter((c) => c.method === 'PATCH').length;
  await assert.rejects(
    channelPoints.updateReward(C, 'DASH1', { enabled: false }),
    (err) => err.code === 'reward_not_owned',
  );
  assert.equal(fake.calls.filter((c) => c.method === 'PATCH').length, patchCalls,
    'known external reward must not be retried against Kick');
});

test('بدون اسکوپ نوشتن، همان 403 همچنان خطای اسکوپ است', () => {
  db.prepare('UPDATE channels SET scopes = ? WHERE id = ?')
    .run('user:read channel:read channel:rewards:read', C);
  const upstream = new Error('forbidden');
  upstream.upstreamStatus = 403;
  const mapped = channelPoints.mapKickError(upstream, 'ویرایش جایزه', { channelId: C, rewardId: 'DASH1' });
  assert.equal(mapped.code, 'scope_missing');
  assert.match(mapped.message, /channel:rewards:write/);
});

test('رابط جایزه بیرونی را قفل و راه ساخت نسخه پاتوقی را نشان می‌دهد', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'app-src/src/pages/ChannelPointsPage.tsx'), 'utf8');
  assert.match(page, /قفل‌شده از طرف Kick/);
  assert.doesNotMatch(page, /ساخته‌ی پاتوق نیست/);
  assert.match(page, /ساخت نسخه‌ی پاتوقی/);
  assert.match(page, /canManage === false/);
  const context = fs.readFileSync(path.join(__dirname, '..', 'app-src/src/context/PatoghContext.tsx'), 'utf8');
  assert.match(context, /reward_not_owned/);
});


test('مهاجرت جایزه قفل‌شده از طرف Kick: نسخه پاتوقی با همه تنظیمات و بدون تکرار', async () => {
  db.prepare('UPDATE channels SET scopes = ? WHERE id = ?')
    .run('user:read channel:read channel:rewards:read channel:rewards:write', C);
  const fake = fakeKick();
  channelPoints._setApiForTest(fake.api);
  channelPoints.setManageability(C, 'DASH1', false, 'test');
  channelPoints.setIcon(C, 'DASH1', 'mic');
  const redeemActions = require('./redeem-actions');
  redeemActions.setAction(C, 'DASH1', { steps: [{ type: 'text', template: 'سلام {user}' }] });
  channelPoints.setSound(C, 'DASH1', 'ding');

  const migrated = await channelPoints.migrateReward(C, 'DASH1');
  assert.equal(migrated.already_migrated, false);
  assert.equal(migrated.reward.id, 'CLONE1');
  assert.equal(migrated.reward.can_manage, true);
  assert.equal(migrated.reward.title, 'ساخته داشبورد');
  assert.equal(migrated.reward.description, 'توضیح قدیمی');
  assert.equal(migrated.reward.cost, 200);
  assert.equal(migrated.reward.background_color, '#123abc');
  assert.equal(migrated.reward.is_user_input_required, true);
  assert.equal(migrated.reward.should_redemptions_skip_request_queue, true);
  assert.equal(migrated.reward.is_paused, true);
  assert.equal(channelPoints.iconsOf(C).CLONE1, 'mic');
  assert.equal(channelPoints.soundsOf(C).CLONE1, 'ding');
  assert.equal(redeemActions.getAction(C, 'CLONE1').steps[0].template, 'سلام {user}');

  const posts = fake.calls.filter((c) => c.method === 'POST').length;
  const again = await channelPoints.migrateReward(C, 'DASH1');
  assert.equal(again.already_migrated, true);
  assert.equal(again.reward.id, 'CLONE1');
  assert.equal(fake.calls.filter((c) => c.method === 'POST').length, posts);

  const overview = await channelPoints.overview(C);
  assert.equal(overview.rewards.find((r) => r.id === 'DASH1').migrated_to_id, 'CLONE1');
  assert.equal(overview.rewards.find((r) => r.id === 'CLONE1').can_manage, true);
});

test('can_manage از درخواست‌های تعیین‌تکلیف‌شده هم یاد گرفته می‌شود تا جایزه از اول قفل دیده شود', async () => {
  channelPoints._setApiForTest(async (pathName, opts = {}) => {
    if (pathName === '/public/v1/channels/rewards') {
      return { data: [{ id: 'LOCKED1', title: 'قفل‌شده', description: '', cost: 300, is_enabled: true }] };
    }
    if (pathName.endsWith('/redemptions')) {
      if (opts.query?.status === 'accepted') {
        return { data: [{ reward: { id: 'LOCKED1', title: 'قفل‌شده', can_manage: false },
          redemptions: [{ id: 'red-locked-1', status: 'accepted', redeemer: { user_id: 42 } }] }] };
      }
      return { data: [] };
    }
    throw new Error(`unexpected fake Kick call ${pathName}`);
  });
  const overview = await channelPoints.overview(C);
  assert.equal(overview.rewards.find((r) => r.id === 'LOCKED1').can_manage, false);
});
