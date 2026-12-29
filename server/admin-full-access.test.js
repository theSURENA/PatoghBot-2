const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const http = require('http'); const os = require('os'); const path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-admin-full-'));
process.env.DB_PATH = path.join(dir, 'test.db');
process.env.ADMIN_KEY = 'test-admin-key-full-access';
const express = require('express');
const db = require('./db'); const session = require('./session');
const routes = require('./routes'); const adminRoutes = require('./admin-routes');
const A = 2001, now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, plan, access_token, refresh_token, created_at) VALUES (?,?,?,?,?,?,?)')
  .run(A, 'demo_channel', 'Demo', 'free', 'raw-secret-token-value', 'raw-refresh-value', now);
const app = express(); app.use(express.json());
app.use('/api', routes.api); app.use('/admin', adminRoutes);
app.use((err, req, res, next) => res.status(err.httpStatus || err.status || 500).json({ message: err.message }));
const server = http.createServer(app);
test.before(() => new Promise((r) => server.listen(0, '127.0.0.1', r)));
test.after(() => new Promise((r) => server.close(r)));
function call(method, p, { cookie = '', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? '' : JSON.stringify(body);
    const req = http.request({ hostname: '127.0.0.1', port: server.address().port, path: p, method,
      headers: { ...(cookie ? { Cookie: `pb_session=${encodeURIComponent(cookie)}` } : {}),
        ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}), ...headers } },
      (res) => { let raw = ''; res.on('data', (c) => { raw += c; }); res.on('end', () => {
        let json = null; try { json = JSON.parse(raw); } catch {} resolve({ status: res.statusCode, raw, json }); }); });
    req.on('error', reject); if (payload) req.write(payload); req.end();
  });
}
test('admin session reaches widget studio and full detail without secrets', async () => {
  const adminCookie = session.createSession(A, 'admin', null);
  const studio = await call('GET', '/api/widget-studio/profiles/export', { cookie: adminCookie });
  assert.notEqual(studio.status, 403, studio.raw);
  const full = await call('GET', `/admin/api/streamers/${A}/full`, { headers: { 'x-admin-key': process.env.ADMIN_KEY } });
  assert.equal(full.status, 200, full.raw);
  assert.equal(full.json.slug, 'demo_channel');
  assert.ok(full.json.sections.channels.count >= 1);
  assert.ok(!full.raw.includes('raw-secret-token-value'));
  assert.ok(!full.raw.includes('raw-refresh-value'));
  const noAuth = await call('GET', `/admin/api/streamers/${A}/full`);
  assert.equal(noAuth.status, 403);
});
