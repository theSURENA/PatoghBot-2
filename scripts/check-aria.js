// Checks the features.json "soon" rule statically: every [data-feature] id used in the
// pages must exist in features.json, and every page must load common.js (which runs
// guardSoon on DOMContentLoaded and greys out "soon" features). Run: npm run check:aria
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const pub = path.join(root, 'public');

const features = JSON.parse(fs.readFileSync(path.join(pub, 'features.json'), 'utf8')).features;
const known = new Set(features.map((f) => f.id));
const failures = [];

// OBS browser-source pages render overlays only; guardSoon/common.js do not apply.
const OVERLAY_PAGES = new Set(['assistant-sponsor.html', 'overlay.html', 'redeem-overlay.html', 'song-player.html']);
// Batch 15: public/widgets/index.html is the React SPA shell (gallery /
// editor behind session auth, OBS renderer at /widget/<type>). It is not
// a features.json page and must not load common.js/guardSoon; it lives in
// a subdirectory, so the top-level scan below never sees it. Assert it
// exists so the exemption cannot silently cover a missing bundle.
if (!fs.existsSync(path.join(pub, 'widgets', 'index.html'))) {
  failures.push('widgets/index.html: built widget SPA bundle is missing (run npm run build in widgets-src)');
}
for (const file of fs.readdirSync(pub).filter((f) => f.endsWith('.html') && !OVERLAY_PAGES.has(f))) {
  const html = fs.readFileSync(path.join(pub, file), 'utf8');
  if (!html.includes('/js/common.js')) failures.push(`${file}: common.js is not loaded, so guardSoon never runs`);
  for (const [, id] of html.matchAll(/data-feature="([^"]+)"/g)) {
    if (!known.has(id)) failures.push(`${file}: data-feature="${id}" is not in features.json`);
  }
}

if (failures.length) {
  console.error(`aria check failed (${failures.length}):\n- ${failures.join('\n- ')}`);
  process.exit(1);
}
console.log(`aria check ok: ${known.size} features, all [data-feature] ids known, guardSoon loaded on every page`);
