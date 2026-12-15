const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const files = fs.readdirSync('server').filter(name => name.endsWith('.test.js')).sort().map(name => 'server/' + name);
module.exports = files;
if (require.main === module) {
  if (!files.length) throw new Error('No server tests found');
  const result = spawnSync(process.execPath, [
    '--require', './test-support/offline.cjs', '--test', '--test-timeout=30000', ...files,
  ], { stdio: 'inherit', env: { PATH: process.env.PATH, NODE_ENV: 'test', TZ: 'UTC' } });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
