// Batch 17 — Studio UI return port: hero showcase, widgets harmonization,
// donation workspace layout, nav. Fictional/static assertions only.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('homepage: slogan + BETA kept, 8-slide hero showcase wired', () => {
  const html = read('public/index.html');
  assert.ok(html.includes('<span class="hero-accent">پاتوق</span> استریمر فارسی'));
  assert.ok(html.includes('beta-pill'));
  assert.equal((html.match(/class="hero-slide[ "]/g) || []).length, 8);
  assert.equal((html.match(/data-hero-slide=/g) || []).length, 8);
  for (const id of ['heroStage', 'heroDots', 'heroPrev', 'heroNext', 'heroProgressBar', 'heroSlideTitle', 'heroSlideCounter']) {
    assert.ok(html.includes(`id="${id}"`), `missing #${id}`);
  }
  assert.ok(html.includes('/css/app.css?v=28'));
  assert.ok(html.includes('/js/landing.js?v=8'));
  const js = read('public/js/landing.js');
  assert.ok(js.includes('initHeroShowcase'));
  assert.ok(js.includes('s.inert = !active'), 'inactive slides must not be focusable');
});

test('widgets nav link on all main pages', () => {
  for (const p of ['404', 'connections', 'docs', 'login', 'moderator', 'pricing', 'privacy', 'qr', 'smart', 'status', 'terms', 'watch', 'index', 'dashboard']) {
    assert.ok(read(`public/${p}.html`).includes('href="/widgets"'), `${p}.html missing widgets nav`);
  }
});

test('donation workspace: ids preserved, Reymit form hidden by default', () => {
  const html = read('public/dashboard.html');
  for (const id of ['dashGoalCard', 'donationsList', 'donPlatformSeg', 'donofaPlatformSummary',
    'reymitStatusNote', 'reymitTokenForm', 'reymitTokenIn', 'reymitSyncBtn', 'reymitDeleteBtn',
    'reymitHint', 'donGoalForm', 'goalTitleIn', 'goalTargetIn', 'thanksTextIn', 'minAlertIn']) {
    assert.ok(html.includes(`id="${id}"`), `missing #${id}`);
  }
  assert.match(html, /id="reymitTokenForm" hidden/);
  assert.match(html, /id="reymitHint" hidden/);
  assert.ok(html.includes('/js/dashboard.js?v=26'));
  assert.ok(html.includes('/js/notifications.js?v=3'));
  const js = read('public/js/dashboard.js');
  assert.ok(js.includes("$('#donofaPlatformSummary')"));
  assert.ok(js.includes("applyDonationPlatform('donofa')"));
});

test('widgets harmonization: site logo + BETA + StudioHeader, bundle present', () => {
  const logo = read('widgets-src/src/design-system/Logo.tsx');
  assert.ok(logo.includes('src="/img/logo.png"'));
  assert.ok(logo.includes('showBeta'));
  const header = read('widgets-src/src/design-system/StudioHeader.tsx');
  for (const href of ['/', '/cockpit.html', '/dashboard.html', '/connections.html', '/pricing.html', '/docs.html']) {
    assert.ok(header.includes(`href: '${href}'`), `StudioHeader missing ${href}`);
  }
  const bundleIndex = read('public/widgets/index.html');
  const assets = [...bundleIndex.matchAll(/\/widgets\/(assets\/[^"]+)/g)].map((m) => m[1]);
  assert.ok(assets.length >= 2);
  for (const a of assets) assert.ok(fs.existsSync(path.join(root, 'public/widgets', a)), `missing bundle asset ${a}`);
});

test('ported files: no firebase/studio traces, no real handles', () => {
  const files = [
    'public/index.html', 'public/dashboard.html', 'public/css/app.css',
    'public/js/landing.js', 'public/js/dashboard.js', 'public/js/notifications.js',
    'widgets-src/src/App.tsx', 'widgets-src/src/gallery/GalleryPage.tsx',
    'widgets-src/src/editor/EditorPage.tsx', 'widgets-src/src/design-system/StudioHeader.tsx',
    'widgets-src/src/design-system/Logo.tsx', 'widgets-src/src/index.css',
  ];
  for (const f of files) {
    const s = read(f);
    assert.ok(!/firebase|ai\.studio|aistudio/i.test(s), `${f} has studio/firebase trace`);
    assert.ok(!/arhamepa|thesurena|aghayekhamseh|pouyamertak|mousavi/i.test(s), `${f} has real handle`);
  }
});
