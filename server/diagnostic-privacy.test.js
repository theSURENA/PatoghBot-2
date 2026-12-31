'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = name => fs.readFileSync(require.resolve('./' + name), 'utf8');
const entry = source('index');

function fixture() {
  const rows = [];
  const lines = [];
  const capture = (...args) => lines.push(args);
  const db = { prepare: () => ({ run: (...args) => rows.push(args) }) };
  function load(name) {
    const context = {
      module: { exports: {} },
      console: { error: capture, log: capture },
      require(id) {
        if (id === './db') return db;
        if (id === './diagnostics') return load('diagnostics');
        throw new Error('unexpected dependency');
      },
    };
    vm.runInNewContext(source(name), context);
    return context.module.exports;
  }
  return { rows, lines, load };
}

test('log fields remain single-line in both destinations', () => {
  const { load, rows, lines } = fixture();
  load('log').log('info', 'worker\none', 'الف\r\nب\u2028پ\u001b');
  assert.equal(rows[0][1], 'worker one');
  assert.equal(rows[0][3], 'الف  ب پ ');
  assert.equal(lines.length, 1);
  assert.equal(/[\r\n\u2028\u001b]/.test(lines[0][0]), false);
});

test('credential fields are discarded before persistence and console output', () => {
  const { load, rows, lines } = fixture();
  const { log } = load('log');
  for (const msg of ['Authorization: fixture', 'https://example.invalid/?q=fixture',
    '{"refresh_token":"fixture"}', 'Cookie: fixture', 'apiKey=fixture', 'Bearer fixture']) {
    log('error', 'worker', msg);
    assert.equal(rows.at(-1)[3], '[redacted]');
    assert.equal(lines.at(-1)[0].includes('fixture'), false);
  }
});

test('ordinary Persian diagnostics retain metadata, length cap and channel separation', () => {
  const { load, rows, lines } = fixture();
  const { log } = load('log');
  log('info', 'worker', 'پردازش تمام شد', 101);
  log('warn', 'queue', 'آ'.repeat(2100), 202);
  assert.equal(rows[0][2], 101);
  assert.equal(rows[1][2], 202);
  assert.equal(rows[0][3], 'پردازش تمام شد');
  assert.equal(rows[1][3].length, 2000);
  assert.equal(lines[0][0].endsWith('INFO [worker] پردازش تمام شد'), true);
});

test('startup and runtime diagnostics emit only fixed event names', () => {
  assert.equal(entry.includes('startupError = diagnostics.startupFailure();'), true);
  assert.equal(entry.includes('diagnostics.registerFailureLogs(process);'), true);
  const { load, lines } = fixture();
  const diagnostics = load('diagnostics');
  const handlers = new Map();
  diagnostics.registerFailureLogs({ on: (name, fn) => handlers.set(name, fn) });
  const reason = new Error('fixture');
  handlers.get('uncaughtException')(reason);
  handlers.get('unhandledRejection')(reason);
  assert.equal(diagnostics.startupFailure(reason), 'startup_failed');
  assert.equal(JSON.stringify(lines), '[["uncaughtException"],["unhandledRejection"],["startup failed"]]');
});

test('sensitive response defaults precede routes and still allow explicit media caching', () => {
  const mount = entry.indexOf("app.use(['/api', '/auth', '/qr', '/admin'], require('./private-response'))");
  assert.equal(mount >= 0 && mount < entry.indexOf('app.get('), true);
  const privacy = fixture().load('private-response');
  const headers = new Map();
  const res = { setHeader: (k, v) => headers.set(k, v) };
  let calls = 0;
  privacy({}, res, () => { calls++; });
  assert.equal(calls, 1);
  assert.equal(headers.get('Cache-Control'), 'private, no-store');
  assert.equal(headers.get('Referrer-Policy'), 'no-referrer');
  res.setHeader('Cache-Control', 'public, max-age=60');
  assert.equal(headers.get('Cache-Control'), 'public, max-age=60');
});

test('baseline CSP excludes plugin objects and retains existing media and frame sources', () => {
  const csp = entry.split('\n').find(line => line.includes("res.setHeader('Content-Security-Policy'"));
  assert.equal(csp.includes("object-src 'none'"), true);
  assert.equal(csp.includes("base-uri 'none'"), true);
  assert.equal(csp.includes('${mediaSrc}${chatFrame}'), true);
});
