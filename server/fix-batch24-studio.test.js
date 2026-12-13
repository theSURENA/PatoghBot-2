// Batch 24: Studio round-2 port — SPA shell routes keep existing OBS /
// mini-app URLs, raffle overlay endpoint is token-gated, donations carry
// stream start for «دونیت‌های این استریم», directory exclusion intact.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

test('SPA shell serves existing mini-app/monitor URLs + wheel overlay', () => {
  const idx = read('server/index.js');
  for (const p of ['/cockpit-tg.html', '/monitor.html', '/raffle-overlay', '/miniapp']) {
    assert.ok(idx.includes(`'${p}'`), `missing SPA route ${p}`);
  }
  // Unknown browser paths get the new SPA 404 (status stays 404).
  assert.match(idx, /res\.status\(404\)\.sendFile\(SPA_SHELL\)/);
});

test('raffle overlay data requires the overlay token', () => {
  const idx = read('server/index.js');
  assert.match(idx, /\/api\/overlay\/raffle/);
  assert.match(idx, /overlay\.channelIdOfToken/);
});

test('donations API returns stream start; mapper flags current stream', () => {
  assert.match(read('server/routes.js'), /stream: \{ is_live:/);
  const real = read('app-src/src/api/real.ts');
  assert.match(real, /isCurrentStream: !!\(streamStartedAt/);
  assert.match(real, /createdAtMs: ms/);
});

test('admin client uses real /admin/api with login, no invented paths', () => {
  const admin = read('app-src/src/api/admin.ts');
  assert.match(admin, /\/admin\/api\/login/);
  assert.match(admin, /\/admin\/api\/overview/);
  assert.doesNotMatch(admin, /\/api\/admin\//);
  const mini = read('app-src/src/api/miniapp.ts');
  assert.match(mini, /\/api\/tg\/cockpit/);
  assert.doesNotMatch(mini, /\/api\/miniapp\//);
});

test('monitor URL keeps existing /monitor.html?token= format', () => {
  const fmt = read('app-src/src/utils/formatters.ts');
  assert.match(fmt, /\/monitor\.html\?/);
  assert.doesNotMatch(fmt, /dock_token/);
});

test('directory exclusion from batch 23 still in place', () => {
  assert.match(read('server/streamer-directory.js'), /isExcluded/);
});
