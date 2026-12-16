// Mini App UI (item 3) + fullscreen (item 4): static assertions on the three
// files this batch owns. No server boot — these checks guard the wiring that
// can only be live-verified inside real Telegram (user, via the bot menu).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'cockpit-tg.html'), 'utf8');
const js = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'cockpit-tg.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'css', 'app.css'), 'utf8');

test('miniapp viewport: viewport-fit=cover, no maximum-scale / user-scalable=no', () => {
  assert.match(html, /width=device-width,initial-scale=1,viewport-fit=cover/);
  assert.doesNotMatch(html, /maximum-scale|user-scalable=no/);
});

test('miniapp html: no inline <style> (CSP — all CSS lives in app.css)', () => {
  assert.doesNotMatch(html, /<style[\s>]/i);
});

test('miniapp gate: hint tells the user to open it from the bot menu button', () => {
  assert.match(html, /tg-gate-hint/);
  assert.match(html, /از دکمه‌ی اتاق کنترل در ربات تلگرام باز کنید/);
});

test('miniapp fullscreen: expand() early + re-expand + requestFullscreen', () => {
  // Early call at script evaluation (before DOMContentLoaded boot).
  const early = js.indexOf('expandTelegram();');
  const boot = js.indexOf('function boot()');
  assert.ok(early > -1 && early < boot, 'expandTelegram() must run at top level, before boot()');
  // ready() before the first expand() (documented order).
  assert.ok(js.indexOf('tg.ready?.()') < js.indexOf('tg.expand?.()'), 'tg.ready() must precede tg.expand()');
  assert.match(js, /tg\.requestFullscreen\?\.\(\)/);
  assert.match(js, /tg\.onEvent\?\.\('viewportChanged'/);
  assert.match(js, /if \(!tg\.isExpanded\) expandTelegram\(\)/);
  // Re-expand after the cockpit data loads.
  const loadOk = js.indexOf('connectWs();');
  assert.ok(js.indexOf('expandTelegram();', loadOk) > -1, 'expandTelegram() must run again after loadCockpit() succeeds');
});

test('miniapp fullscreen: stable-viewport CSS var drives layout heights', () => {
  assert.match(js, /tg\.viewportStableHeight/);
  assert.match(js, /--tg-vh/);
  assert.match(css, /\.tg-app\{[^}]*min-height:calc\(var\(--tg-vh, 100dvh\)\)/);
  assert.match(css, /\.tg-chat-list\{[^}]*max-height:calc\(var\(--tg-vh, 100dvh\) - 285px\)/);
});

test('miniapp fullscreen: no unguarded Telegram access in a plain browser', () => {
  // Every tg.* call in the new code is behind `if (!tg) return` / `?.`.
  assert.match(js, /function expandTelegram\(\) \{\n    if \(!tg\) return;/);
  assert.match(js, /function syncTelegramViewport\(\)/);
});

test('miniapp readability: 17px chat text, 15px bold names, 17px card titles', () => {
  assert.match(css, /body\.page-tg \.cmsg \.text\{font-size:var\(--fs-5\);line-height:1\.85\}/);
  assert.match(css, /body\.page-tg \.cmsg \.who\{font-size:15px;font-weight:900\}/);
  assert.match(css, /\.tg-card h2\{margin:0;font-size:17px;font-weight:900/);
  assert.match(css, /\.tg-stat b\{font-size:22px/);
});

test('miniapp touch targets: composer 16px/48px, filters 44px, quick 48px, category 56px', () => {
  assert.match(css, /\.tg-composer-row input\{[^}]*font-size:16px/);
  assert.match(css, /\.tg-send-btn\{[^}]*min-height:48px/);
  assert.match(css, /\.tg-filter-btn\{[^}]*min-height:44px/);
  assert.match(css, /\.tg-quick-grid \.tg-btn-ghost\{min-height:48px\}/);
  assert.match(css, /\.tg-cat-btn\{[^}]*min-height:56px/);
});

test('miniapp gate: 64px lock icon, 20px title, 15px description', () => {
  assert.match(css, /\.tg-gate-ico\{[^}]*width:64px;height:64px/);
  assert.match(css, /\.tg-gate-card h1\{margin:0;font-size:20px/);
  assert.match(css, /\.tg-gate-card p\{margin:0;color:var\(--tg-muted\);font-size:15px/);
});

test('miniapp empty chat: clear text with a hint to send from the composer', () => {
  assert.match(js, /پیامی نیست — از پایین پیام بفرستید/);
});

test('miniapp chat renders bare emote names from the loaded emote list (same as cockpit)', () => {
  // renderRichText must pass the name map — calling emoteSegments with
  // text only renders [emote:...] tokens and leaves bare names literal.
  assert.match(js, /window\.PB\.emoteSegments\(content, emoteNameMap\(\)\)/);
  assert.match(js, /function emoteNameMap\(\)/);
  assert.match(js, /window\.PB\.buildEmoteNameMap/);
  // The map is rebuilt whenever loadEmotes() replaces the list object.
  assert.match(js, /emoteNameMapCache\.list !== emotes/);
});
