// Batch 31 — user report 2026-12-15: «تغییرات تو چنل پوینتها اعمال نمیشه»
// + site freezes. Root causes pinned here:
//  1. SPA editor steps {kind, content, delaySec} were PUT raw to a server
//     expecting {type, template, delay_ms} -> every action save 400'd.
//  2. Toggle was local-only; create kept the temp id; success toasts fired
//     before the server answered; server error messages were discarded.
//  3. No error boundary; WS frames fired unthrottled full refreshes.
// Fictional data only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-batch31-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const redeemActions = require('./redeem-actions');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('server accepts SPA editor step shape and normalizes it', () => {
  const cfg = redeemActions.validateConfig({
    steps: [
      { id: 'st-1', kind: 'text', title: 'نمایش', content: '{user} گرفت!', delaySec: 1, durationSec: 4, position: 'top-center', animation: 'glass-bloom' },
      { id: 'st-2', kind: 'audio', title: 'صدا', content: 'coin', delaySec: 0, durationSec: 3, position: 'center', animation: 'pop' },
      { id: 'st-3', kind: 'image', title: 'عکس', content: 'https://example.com/a.png', delaySec: 2, durationSec: 5, position: 'bottom-left', animation: 'fade' },
    ],
  });
  assert.equal(cfg.steps[0].type, 'text');
  assert.equal(cfg.steps[0].template, '{user} گرفت!');
  assert.equal(cfg.steps[0].delay_ms, 1000);
  assert.equal(cfg.steps[0].position, 'top');
  assert.equal(cfg.steps[0].animation_in, 'pop');
  assert.equal(cfg.steps[1].type, 'sound');
  assert.deepEqual(cfg.steps[1].source, { kind: 'builtin', value: 'coin' });
  assert.equal(cfg.steps[2].position, 'bottom-start');
  assert.deepEqual(cfg.steps[2].source, { kind: 'url', value: 'https://example.com/a.png' });
});

test('canonical server step shape still validates unchanged', () => {
  const cfg = redeemActions.validateConfig({
    steps: [{ id: 's1', type: 'text', template: 'سلام {user}', delay_ms: 200, duration_ms: 5000, position: 'center', animation_in: 'pop' }],
  });
  assert.equal(cfg.steps[0].template, 'سلام {user}');
  assert.equal(cfg.steps[0].delay_ms, 200);
});

test('SPA maps steps both ways and loads saved actions on bootstrap', () => {
  const ctx = read('app-src/src/context/PatoghContext.tsx');
  assert.match(ctx, /spaStepsToServer/);
  assert.match(ctx, /serverStepsToSpa\(cpRes\.data\?\.actions/);
  assert.doesNotMatch(ctx, /description: r\.description \|\| '', steps: \[\]/);
});

test('toggle hits the API, create adopts real id, failures revert', () => {
  const ctx = read('app-src/src/context/PatoghContext.tsx');
  const toggle = ctx.slice(ctx.indexOf('const toggleChannelReward'), ctx.indexOf('const updateChannelRewardSteps'));
  assert.match(toggle, /patoghApi\.updateChannelReward\(id, \{ enabled: nextEnabled \}\)/);
  assert.match(ctx, /Adopt Kick's real id/);
  assert.match(ctx, /onFail/);
});

test('client surfaces server error message instead of bare HTTP code', () => {
  const client = read('app-src/src/api/client.ts');
  assert.match(client, /body\?\.message/);
});

test('error boundary wraps the app; refresh is throttled and single-flight', () => {
  assert.match(read('app-src/src/main.tsx'), /ErrorBoundary/);
  assert.match(read('app-src/src/components/ErrorBoundary.tsx'), /getDerivedStateFromError/);
  const ctx = read('app-src/src/context/PatoghContext.tsx');
  assert.match(ctx, /refreshInFlight/);
  assert.match(ctx, /Date\.now\(\) - lastRefreshAt < 2000/);
});

test('channel-points form does not reset mid-typing; Kick-made rewards labeled', () => {
  const page = read('app-src/src/pages/ChannelPointsPage.tsx');
  // The editor resets on selection/open, never on polling object identity.
  assert.match(page, /\[selectedIdRef,\s*editing\]/);
  assert.doesNotMatch(page,/\[selectedReward(?:,|\])/);
  assert.match(page, /canManage === false/);
  assert.match(page, /زمان انتظار ندارد/);
});

test('media layout is optional, bounded and preserved in stored action config',()=>{
  const base={type:'video',source:{kind:'upload',value:'a'.repeat(32)},duration_ms:7234,duration_mode:'auto'};
  const config=redeemActions.validateConfig({steps:[{...base,media_layout:{x:95,y:-5,width:44,height:50,fit:'cover'}},base,{type:'image',source:{kind:'url',value:'https://example.com/a.png'},media_layout:{x:0,y:0,width:'bad',height:50}}]});
  assert.equal(config.steps[0].duration_ms,7234);
  assert.equal(config.steps[0].duration_mode,'auto');
  assert.deepEqual(config.steps[0].media_layout,{x:56,y:0,width:44,height:50,fit:'cover'});
  assert.equal(config.steps[1].media_layout,undefined);
  assert.equal(config.steps[2].media_layout,undefined);
  assert.equal(redeemActions.validateConfig({steps:[{...base,duration_ms:100000}]}).steps[0].duration_ms,60000);
});
