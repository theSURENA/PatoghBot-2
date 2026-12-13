// Batch 25: support chat bad_request regression + gzip/cache performance.
// Root cause: SPA widget sent {message, history}; server required {question}.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

process.env.DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'test-batch25.db');
const express = require('express');
const support = require('./support');
const { compress } = require('./compress');

async function withServer(app, fn) {
  const server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try { return await fn(base); } finally { server.close(); }
}

test('support chat accepts question (SPA payload) and message alias, no bad_request', async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/support', support.createRouter({ getKey: () => '' }));
  await withServer(app, async (base) => {
    for (const body of [{ question: 'چطور وصل شوم؟' }, { message: 'چطور وصل شوم؟' }]) {
      const res = await fetch(`${base}/api/support/chat`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      const json = await res.json();
      assert.equal(res.status, 200);
      assert.equal(json.ok, true);
      assert.ok(json.reply.length > 0);
      assert.ok(json.question_id > 0);
    }
    const empty = await fetch(`${base}/api/support/chat`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}),
    });
    assert.equal(empty.status, 400);
  });
});

test('SPA support widget sends question field', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'app-src', 'src', 'components', 'ui', 'SupportChatWidget.tsx'), 'utf8');
  assert.match(src, /question:\s*clean/);
  assert.doesNotMatch(src, /message:\s*clean/);
});

test('gzip middleware compresses text, skips events and small bodies', async () => {
  const app = express();
  app.use(compress());
  app.get('/big', (req, res) => res.type('text/css').send('a{color:red}'.repeat(500)));
  app.get('/small', (req, res) => res.json({ ok: true }));
  app.get('/api/widget-render/events', (req, res) => res.json({ events: 'x'.repeat(5000) }));
  await withServer(app, async (base) => {
    const big = await fetch(`${base}/big`, { headers: { 'Accept-Encoding': 'gzip' } });
    // fetch auto-decompresses; check header survived
    assert.equal(big.headers.get('content-encoding'), 'gzip');
    assert.match(await big.text(), /color:red/);
    const small = await fetch(`${base}/small`, { headers: { 'Accept-Encoding': 'gzip' } });
    assert.equal(small.headers.get('content-encoding'), null);
    const ev = await fetch(`${base}/api/widget-render/events`, { headers: { 'Accept-Encoding': 'gzip' } });
    assert.equal(ev.headers.get('content-encoding'), null);
    // raw size check with manual request
    const raw = await new Promise((resolve, reject) => {
      require('http').get(`${base}/big`, { headers: { 'Accept-Encoding': 'gzip' } }, (r) => {
        const chunks = [];
        r.on('data', (c) => chunks.push(c));
        r.on('end', () => resolve(Buffer.concat(chunks)));
      }).on('error', reject);
    });
    assert.ok(raw.length < 1000, `gzipped ${raw.length} bytes`);
    assert.match(zlib.gunzipSync(raw).toString(), /color:red/);
  });
});

test('hashed SPA assets get immutable cache header config', () => {
  const idx = fs.readFileSync(path.join(__dirname, 'index.js'), 'utf8');
  assert.match(idx, /app\[\\\\\/\]assets/);
  assert.match(idx, /max-age=31536000, immutable/);
});
