// Rebuild into a fresh directory so verification cannot overwrite committed files.
// Keep older hashed assets available for users with an open browser tab.
// Review and prune only through npm run release:prune (full Git history).
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'patogh-release-'));
const write = process.argv.includes('--write');
const files = [];
try {
  for (const name of ['app', 'widgets']) {
    const out = path.join(tmp, name);
    execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', out], {
      cwd: path.join(root, name + '-src'), stdio: 'inherit',
    });
    for (const file of fs.readdirSync(out, { recursive: true })) {
      const source = path.join(out, file);
      if (fs.statSync(source).isFile()) files.push([source, path.join(root, 'public', name, file)]);
    }
  }
  for (const [source, target] of files) {
    if (fs.existsSync(target) && fs.readFileSync(source).equals(fs.readFileSync(target))) continue;
    if (write) {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(source, target);
    } else {
      console.error('Missing or outdated:', path.relative(root, target));
      process.exitCode = 1;
    }
  }
  if (process.exitCode) console.error('Run npm run release:build and commit both bundles.');
  else console.log('Release files checked:', files.length);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
