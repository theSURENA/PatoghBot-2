// Loaded only by the test runner, before any application modules.
// Every worker gets a disposable database and explicit test fixtures only.
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'patogh-offline-'));
process.env.DB_PATH = path.join(work, 'test.db');
process.env.DOTENV_CONFIG_PATH = path.join(work, '.env');
process.on('exit', () => fs.rmSync(work, { recursive: true, force: true }));

const local = new Set(['localhost', '127.0.0.1', '::1']);
const originalFetch = global.fetch;
global.fetch = async (input, init) => {
  const url = new URL(input?.url || input);
  if (!local.has(url.hostname.replace(/^\[|\]$/g, ''))) throw new Error('External request requires a test fixture');
  return originalFetch(input, { ...init, redirect: init?.redirect === 'manual' ? 'manual' : 'error' });
};
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const params = Array.isArray(args[0]) ? args[0] : args;
  const opts = params[0];
  const host = typeof opts === 'object' ? opts.host || opts.hostname :
    typeof params[1] === 'string' ? params[1] : undefined;
  if (host && !local.has(host)) throw new Error('External socket requires a test fixture');
  return connect.apply(this, args);
};
