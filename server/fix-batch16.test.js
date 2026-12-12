// Batch 16 — beta badge + donation platform UI visibility. Fictional data only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

test('beta pill next to logo on main pages', () => {
  for (const page of ['index', 'dashboard', 'cockpit', 'login', 'pricing', 'docs']) {
    const html = read(`public/${page}.html`);
    assert.ok(html.includes('class="beta-pill"'), `${page} missing beta pill`);
    assert.ok(html.includes('>BETA</span>'), `${page} missing BETA text`);
  }
  assert.ok(read('public/css/app.css').includes('.beta-pill{'));
});

test('donofa-only platform hides reymit token form (regression)', () => {
  const js = read('public/js/dashboard.js');
  assert.ok(js.includes("const showReymit = platform === 'reymit' || platform === 'both';"));
  assert.ok(js.includes("'#reymitStatusNote', '#reymitTokenForm', '#reymitHint'"));
  assert.ok(js.includes('n.hidden = !showReymit;'));
  const html = read('public/dashboard.html');
  assert.ok(html.includes('id="reymitHint"'));
  assert.ok(html.includes('/js/dashboard.js?v=24'));
});
