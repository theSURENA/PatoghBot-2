// UI consistency checks for the support-chat widget (item 1).
// Static assertions on public/js/support-chat.js: site tokens, no emoji FAB,
// dvh sizing, JS-driven typing dots, focus ring + ESC, disabled send state.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const widgetPath = path.join(__dirname, '..', 'public', 'js', 'support-chat.js');
const src = fs.readFileSync(widgetPath, 'utf8');

const htmlPages = ['index.html', 'dashboard.html', 'cockpit.html'].map(
  (f) => fs.readFileSync(path.join(__dirname, '..', 'public', f), 'utf8')
);

test('widget uses the site tokens', () => {
  for (const token of ['var(--g)', 'var(--bg)', 'var(--glass-elevated)', 'var(--glass-border)', 'var(--text)', 'var(--muted)', 'var(--shadow-float)', 'var(--shadow-green)']) {
    assert.ok(src.includes(token), 'missing site token ' + token);
  }
});

test('FAB has an inline SVG chat icon, no emoji', () => {
  assert.ok(!src.includes('💬'), 'FAB must not use the 💬 emoji');
  assert.ok(src.includes("createElementNS('http://www.w3.org/2000/svg', 'svg')"), 'missing inline SVG icon');
  assert.ok(src.includes('پشتیبانی'), 'FAB label text must stay');
});

test('panel sizing uses dvh, never vh', () => {
  assert.ok(src.includes('100dvh'), 'panel max-height must use 100dvh');
  assert.ok(!src.includes('100vh'), 'panel must not use 100vh');
  assert.ok(src.includes("width: 'min(360px, calc(100vw - 32px))'"), 'panel width must fit a 390px viewport');
});

test('typography and radius match the site tokens (--fs-3/--fs-4/--r-lg)', () => {
  assert.ok(src.includes("borderRadius: 'var(--r-lg)'"), 'panel radius must be --r-lg');
  assert.ok(src.includes("borderRadius: '14px'"), 'bubbles radius must be 14px');
  assert.ok(src.includes("fontSize: 'var(--fs-4)'"), 'header title must be --fs-4');
  assert.ok(src.includes("fontSize: 'var(--fs-3)'"), 'body/bubbles must be --fs-3');
  assert.ok(src.includes("lineHeight: '1.7'"), 'bubble line-height must be 1.7');
});

test('typing indicator is JS-driven animated dots, not static text', () => {
  assert.ok(!src.includes("bubble('در حال نوشتن…'"), 'static typing text must be gone');
  assert.ok(src.includes('typingBubble'), 'missing typingBubble');
  assert.ok(src.includes('setInterval'), 'dots must animate via setInterval');
  assert.ok(src.includes('removeTyping'), 'typing timer must be cleared on remove');
});

test('focus ring, ESC close, disabled send state', () => {
  assert.ok(src.includes("outline = '2px solid ' + ACCENT"), 'missing visible focus outline');
  assert.ok(src.includes("outlineOffset = '2px'"), 'missing focus outline offset');
  assert.ok(src.includes("ev.key === 'Escape'"), 'ESC must close the panel');
  assert.ok(src.includes("opacity = b ? '0.55' : ''"), 'disabled send must look disabled');
  assert.ok(src.includes("cursor = b ? 'not-allowed' : ''"), 'disabled send must use not-allowed cursor');
});

test('close button has a 32px hit area', () => {
  assert.ok(src.includes("width: '32px'"), 'close button width must be 32px');
  assert.ok(src.includes("height: '32px'"), 'close button height must be 32px');
});

test('long words/URLs wrap inside bubbles', () => {
  assert.ok(src.includes("wordBreak: 'break-word'"), 'bubbles must break long words');
});

test('pages load the bumped widget version', () => {
  for (const html of htmlPages) {
    assert.ok(html.includes('/js/support-chat.js?v=3'), 'page must reference support-chat.js?v=3');
    assert.ok(!html.includes('/js/support-chat.js?v=2'), 'stale ?v=2 reference remains');
  }
});
