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

for (const file of fs.readdirSync(pub).filter((f) => f.endsWith('.html'))) {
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
