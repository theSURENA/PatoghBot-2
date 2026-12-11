// OBS surfaces UI (item 5): static assertions on the files this batch owns.
// Monitor dock chat must match the cockpit .cmsg look; the public alerts
// overlay must use the site tokens while keeping a transparent page
// background for OBS. No server boot.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const read = (rel) => fs.readFileSync(path.join(__dirname, '..', ...rel), 'utf8');
const appCss = read(['public', 'css', 'app.css']);
const overlayCss = read(['public', 'css', 'overlay.css']);
const overlayHtml = read(['public', 'overlay.html']);
const overlayJs = read(['public', 'js', 'overlay.js']);
const monitorHtml = read(['public', 'monitor.html']);
const monitorJs = read(['public', 'js', 'monitor.js']);

// Monitor dock chat matches the cockpit .cmsg styling.
test('monitor chat: cockpit .cmsg rows — dividers, #ECF1ED text, 1.85 line-height', () => {
  assert.match(monitorJs, /<li class="cmsg/, 'monitor.js must render .cmsg rows (fresh rows add a .fresh class)');
  assert.match(monitorJs, /class="who" data-color="' \+ esc\(m\.color/, 'name keeps its per-user color');
  assert.match(monitorJs, /el\.style\.color = el\.getAttribute\('data-color'\)/, 'color is applied via CSSOM — CSP drops inline style="" attributes');
  assert.match(monitorJs, /class="text"/, 'message text uses the .cmsg .text span');
  // .cmsg itself (shared cockpit rule) carries the divider + text color/line-height.
  assert.match(appCss, /\.cmsg\{[^}]*border-bottom:1px solid rgba\(236,248,240,\.055\)/);
  assert.match(appCss, /\.cmsg \.text\{[^}]*color:#ECF1ED[^}]*line-height:1\.85/);
});

test('monitor chat: dock-sized text — dynamic clamp sizes, chat surface', () => {
  assert.match(appCss, /\.monitor-chat \.cmsg \.who\{font-size:clamp\(13px,1\.8vh,15px\)/);
  assert.match(appCss, /\.monitor-chat \.cmsg \.text\{font-size:clamp\(14px,2vh,16px\);line-height:1\.85\}/);
  assert.match(appCss, /\.monitor-chat\{[^}]*padding:10px 12px[^}]*border:1px solid rgba\(255,255,255,\.45\)[^}]*border-radius:var\(--r-md\)[^}]*background:linear-gradient\(155deg,rgba\(255,255,255,\.065\) 0%,rgba\(255,255,255,\.018\) 100%\),var\(--glass-bg\)/);
});

test('monitor header: channel/title/donation use site tokens, not bare defaults', () => {
  assert.match(appCss, /\.monitor-body #monTitle\{[^}]*color:var\(--text\);font-size:var\(--fs-4\)/);
  assert.match(appCss, /\.monitor-body #monDonation\{[^}]*color:var\(--text\);font-size:var\(--fs-3\)/);
  assert.match(appCss, /\.monitor-body #monChannel\{font-size:var\(--fs-4\)\}/);
});

// Overlay alerts use the site lime + font; the page stays transparent for OBS.
test('overlay: lime #B5F23D heading, Vazirmatn font, transparent page background', () => {
  assert.match(overlayCss, /\.overlay-alert strong \{ color: #B5F23D;/);
  assert.doesNotMatch(overlayCss, /#53FC18/, 'old neon green must be gone');
  assert.match(overlayCss, /font-family: Vazirmatn, "Geeza Pro", "SF Arabic", Tahoma, system-ui, sans-serif;/);
  assert.match(overlayCss, /html, body \{[^}]*background: transparent !important;/);
  assert.doesNotMatch(overlayCss, /background:\s*(var\(--bg\)|#[0-9a-fA-F]{3,6})/, 'no solid page background on the overlay');
  assert.match(overlayCss, /\.overlay-alert \{[^}]*border-radius: 16px; background: rgba\(12,14,12,\.88\)/);
});

// Behavior unchanged: poll intervals, 8s dismiss, max 4 alerts, token gating.
test('overlay + monitor behavior unchanged: polls, dismiss, cap, token gate', () => {
  assert.match(overlayJs, /setInterval\(poll, 4000\)/);
  assert.match(overlayJs, /while \(root\.childElementCount > 4\) root\.firstElementChild\.remove\(\)/);
  assert.match(overlayJs, /\}, 8000\)/);
  assert.match(monitorJs, /setInterval\(tick, 5000\)/);
  assert.match(monitorJs, /\/\^\[A-Za-z0-9_-\]\{43\}\$\//, 'monitor token stays a 43-char base64url check');
  assert.match(monitorJs, /if \(!\/\^\[A-Za-z0-9_-\]\{43\}\$\/\.test\(token\)\) return;/);
});

// Asset version bumps for every changed asset.
test('asset versions bumped: overlay ?v=5, monitor app.css ?v=12, monitor.js ?v=4', () => {
  assert.match(overlayHtml, /\/css\/app\.css\?v=5/);
  assert.match(overlayHtml, /\/css\/overlay\.css\?v=5/);
  assert.match(overlayHtml, /\/js\/overlay\.js\?v=5/);
  assert.match(monitorHtml, /\/css\/app\.css\?v=12/);
  assert.match(monitorHtml, /\/js\/monitor\.js\?v=4/);
  assert.doesNotMatch(overlayHtml, /app\.css\?v=4|overlay\.css\?v=4|overlay\.js\?v=4/);
  assert.doesNotMatch(monitorHtml, /app\.css\?v=11|monitor\.js\?v=3/);
});

// Privacy: no real personal data in any sample/demo text in the owned files.
test('privacy: no real handles or names in the OBS-owned files', () => {
  for (const [name, src] of [['app.css', appCss], ['overlay.css', overlayCss], ['overlay.html', overlayHtml], ['overlay.js', overlayJs], ['monitor.html', monitorHtml], ['monitor.js', monitorJs]]) {
    assert.doesNotMatch(src, /mousavi__meysam|arhamepa|khamseh/i, `${name} must not contain a real handle or name`);
  }
});
