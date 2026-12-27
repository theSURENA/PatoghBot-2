const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const read = (p) => fs.readFileSync(p, 'utf8');

test('preview: no dashboard section is closed behind a demo placeholder', () => {
  for (const p of ['app-src/src/pages/SongsPage.tsx','app-src/src/pages/StreamTools.tsx','app-src/src/pages/automations/index.tsx']) {
    assert.doesNotMatch(read(p), /if\s*\(session\.isDemo\)\s*return\s*</, p);
  }
  assert.match(read('app-src/src/pages/automations/catalog.ts'), /demoMode/);
  assert.match(read('app-src/src/pages/SongsPage.tsx'), /آهنگ نمایشی پاتوق/);
  assert.match(read('app-src/src/pages/StreamTools.tsx'), /demo_streamer_1/);
});

test('preview: sidebar has every section, none coming-soon, mini app opens', () => {
  const shell = read('app-src/src/components/LayoutShell.tsx');
  for (const id of ['cockpit','dashboard','commands','automations','raids','timers','points','channel-points','gif-donations','raffle','songs','donations','widgets','dock','connections','reports','telegram','settings','billing','support'])
    assert.match(shell, new RegExp(`id: '${id}'`), id);
  assert.doesNotMatch(shell, /id: 'moderators'/);
  assert.match(read('app-src/src/pages/SettingsPage.tsx'), /<ModeratorsPage/);
  assert.doesNotMatch(shell, /comingSoon: true/);
  assert.match(shell, /رید و استریمرها/);
  assert.match(read('app-src/src/App.tsx'), /!session\.isDemo && \(!miniSession\.channel/);
});
