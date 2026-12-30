const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

// Owner-panel details: accurate resources, Persian grouped logs,
// TOTP setup (otpauth for the in-browser QR), mod-code verified flag.

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-admin-health-'));
process.env.DB_PATH = path.join(dir, 'test.db');
process.env.ADMIN_KEY = 'owner-key-for-health-test-1234';

const express = require('express');
const db = require('./db');
const session = require('./session');
const systemHealth = require('./system-health');
const logCategories = require('./log-categories');
const adminRoutes = require('./admin-routes');
const routes = require('./routes');
const totp = require('./totp');

const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, access_token, token_expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)')
  .run(8001, 'healthchan', 'healthchan', 'token-health', now + 3600e3, now);

// Repeated + distinct logs across categories.
const insertLog = db.prepare('INSERT INTO logs (level, source, channel_id, message, created_at) VALUES (?, ?, ?, ?, ?)');
for (let i = 0; i < 5; i++) insertLog.run('warn', 'donofa', 8001, `اتصال دونوفا قطع شد (تلاش ${i + 1})`, now - i * 1000);
insertLog.run('error', 'kick-chat', 8001, 'وب‌سوکت چت بسته شد', now);
insertLog.run('info', 'telegram', null, 'ربات تلگرام شروع شد', now);
insertLog.run('warn', 'mystery-source', null, 'چیزی ناشناخته', now);
// A backup file next to the DB so health can report it.
fs.writeFileSync(path.join(dir, 'test.db.bak'), 'backup-bytes');

const app = express();
app.use(express.json());
app.use('/api', routes.api);
app.use('/admin', adminRoutes);
const server = http.createServer(app);
let base = '';
test.before(async () => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());

async function adminGet(p) {
  const res = await fetch(`${base}/admin/api${p}`, { headers: { 'x-admin-key': process.env.ADMIN_KEY } });
  return { status: res.status, body: await res.json() };
}

test('parseMeminfo reads RAM/swap in bytes', () => {
  const mem = systemHealth.parseMeminfo('MemTotal: 2048000 kB\nMemAvailable: 1024000 kB\nSwapTotal: 512000 kB\nSwapFree: 256000 kB\n');
  assert.equal(mem.MemTotal, 2048000 * 1024);
  assert.equal(mem.SwapFree, 256000 * 1024);
});

test('cpuBusyPercent from sample delta, null without delta', () => {
  assert.equal(systemHealth.cpuBusyPercent({ idle: 50, total: 100 }, { idle: 75, total: 200 }), 75);
  assert.equal(systemHealth.cpuBusyPercent(null, { idle: 1, total: 2 }), null);
  assert.equal(systemHealth.cpuBusyPercent({ idle: 1, total: 2 }, { idle: 1, total: 2 }), null);
});

test('latestBackup finds newest backup, ignores the db itself and WAL', () => {
  const found = systemHealth.latestBackup(path.join(dir, 'test.db'));
  assert.equal(found.name, 'test.db.bak');
  assert.ok(found.size_bytes > 0 && found.modified_at > 0);
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-no-backup-'));
  assert.equal(systemHealth.latestBackup(path.join(empty, 'x.db')), null);
});

test('log categories are Persian and grouping folds repeats', () => {
  assert.equal(logCategories.categoryOf('donofa-ws'), 'donation');
  assert.equal(logCategories.categoryOf('whatever'), 'other');
  const rows = db.prepare('SELECT * FROM logs ORDER BY id DESC').all();
  const groups = logCategories.groupLogs(rows);
  const donofa = groups.find((g) => g.source === 'donofa');
  assert.equal(donofa.count, 5);
  assert.equal(donofa.category_label, 'دونیشن');
  assert.equal(donofa.level_label, 'هشدار');
  assert.ok(donofa.first_at <= donofa.last_at);
});

test('GET /admin/api/health returns resources, version, backup, services', async () => {
  const { status, body } = await adminGet('/health');
  assert.equal(status, 200);
  const r = body.resources;
  assert.ok(r.ram.total_bytes > 0);
  assert.ok(r.ram.used_percent >= 0 && r.ram.used_percent <= 100);
  assert.ok('swap' in r); // object on Linux, null where unreportable
  assert.ok(r.cpu.cores >= 1 && Array.isArray(r.cpu.loadavg));
  assert.ok(r.disk.total_bytes > 0 && r.disk.free_bytes >= 0);
  assert.ok(r.host.uptime_sec > 0 && r.process.uptime_sec >= 0);
  assert.ok(r.version.node.startsWith('v'));
  assert.equal(r.backup.name, 'test.db.bak');
  assert.ok(body.database.size_bytes > 0);
  assert.equal(fs.statSync(process.env.DB_PATH).mode & 0o777, 0o600);
  const keys = body.services.map((s) => s.key);
  for (const k of ['database', 'kick_chat', 'telegram', 'donofa', 'directory', 'support', 'backup']) {
    assert.ok(keys.includes(k), `service ${k}`);
  }
  const backupSvc = body.services.find((s) => s.key === 'backup');
  assert.equal(r.backup.verified, false);
  assert.equal(r.backup.state, 'legacy_unverified');
  assert.equal(backupSvc.ok, false);
  assert.equal(backupSvc.last_success_at, null);
  for (const svc of body.services) assert.ok(svc.label && typeof svc.ok === 'boolean');
});

test('GET /admin/api/logs groups, labels in Persian, filters by category', async () => {
  const { status, body } = await adminGet('/logs?limit=20');
  assert.equal(status, 200);
  assert.equal(body.grouped, true);
  const donofa = body.items.find((i) => i.source === 'donofa');
  assert.equal(donofa.count, 5);
  assert.equal(donofa.category_label, 'دونیشن');
  assert.ok(body.summary_24h.donation.total >= 5);
  assert.ok(body.categories.some((c) => c.key === 'chat' && c.label === 'چت و مادریشن'));

  const filtered = await adminGet('/logs?category=donation');
  assert.ok(filtered.body.items.length >= 1);
  assert.ok(filtered.body.items.every((i) => i.category === 'donation'));

  const other = await adminGet('/logs?category=other');
  assert.ok(other.body.items.every((i) => i.category === 'other'));
  assert.ok(other.body.items.some((i) => i.source === 'mystery-source'));

  const ungrouped = await adminGet('/logs?group=0&limit=20');
  assert.equal(ungrouped.body.items.filter((i) => i.source === 'donofa').length, 5);
});

test('TOTP setup returns otpauth for browser QR; enable + login gate work', async () => {
  const headers = { 'x-admin-key': process.env.ADMIN_KEY, 'content-type': 'application/json' };
  const setupRes = await fetch(`${base}/admin/api/totp/setup`, { method: 'POST', headers, body: '{}' });
  const setup = await setupRes.json();
  assert.equal(setupRes.status, 200);
  assert.match(setup.otpauth, /^otpauth:\/\/totp\//);
  assert.ok(setup.otpauth.includes(`secret=${setup.secret}`));
  // The vendored browser QR library must encode this exact otpauth.
  const vm = require('vm');
  const ctx = { console, TextEncoder };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public/js/vendor/qrcode.min.js'), 'utf8'), ctx);
  const svg = await ctx.QRCode.toString(setup.otpauth, { type: 'svg', margin: 1 });
  assert.ok(svg.includes('<svg'));

  const enableRes = await fetch(`${base}/admin/api/totp/enable`, {
    method: 'POST', headers, body: JSON.stringify({ totp_code: totp.code(setup.secret) }),
  });
  const enabled = await enableRes.json();
  assert.equal(enableRes.status, 200);
  assert.equal(enabled.recovery_codes.length, 8);

  assert.equal((await adminGet('/totp/status')).status,403);

  // Login without the second factor is refused with totp_required…
  const noCode = await fetch(`${base}/admin/api/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ admin_key: process.env.ADMIN_KEY }),
  });
  assert.equal(noCode.status, 401);
  assert.equal((await noCode.json()).error, 'totp_required');
  // …and succeeds with a fresh code. Capture the exact code so a wall-clock
  // step boundary cannot turn a replay test into a different valid code.
  const enrolledAt=Date.now();
  const enrollmentCode=totp.code(setup.secret,enrolledAt);
  const withCode = await fetch(`${base}/admin/api/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ admin_key: process.env.ADMIN_KEY, totp_code: enrollmentCode, remember_device:true }),
  });
  assert.equal(withCode.status, 200);
  const signed=(await withCode.json()).token;
  const cookie=withCode.headers.get('set-cookie').split(';')[0];
  assert.match(withCode.headers.get('set-cookie'),/HttpOnly/);
  assert.match(withCode.headers.get('set-cookie'),/Secure/);
  const status=await fetch(`${base}/admin/api/totp/status`,{headers:{authorization:`Bearer ${signed}`}});
  const state=await status.json();
  assert.equal(state.enabled,true);assert.equal(state.trusted_devices,1);
  const again=await fetch(`${base}/admin/api/login`,{method:'POST',headers:{'content-type':'application/json',cookie},body:JSON.stringify({admin_key:process.env.ADMIN_KEY})});
  assert.equal(again.status,200);
  const otherToken=(await again.json()).token;
  const replay=await fetch(`${base}/admin/api/login`,{method:'POST',headers:{'content-type':'application/json',cookie},body:JSON.stringify({totp_code:enrollmentCode})});
  assert.equal(replay.status,401);
  // A valid adjacent rolling code may authenticate only the trusted browser.
  const fresh=totp.code(setup.secret,enrolledAt+30000);
  const noDevice=await fetch(`${base}/admin/api/login`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({totp_code:fresh})});
  assert.equal(noDevice.status,403);
  const codeOnly=await fetch(`${base}/admin/api/login`,{method:'POST',headers:{'content-type':'application/json',cookie},body:JSON.stringify({totp_code:fresh})});
  assert.equal(codeOnly.status,200);
  const token=(await codeOnly.json()).token;
  const auth={authorization:`Bearer ${token}`,'content-type':'application/json'};
  const logout=await fetch(`${base}/admin/api/logout`,{method:'POST',headers:auth,body:'{}'});
  assert.equal(logout.status,200);
  assert.equal((await fetch(`${base}/admin/api/overview`,{headers:auth})).status,403);
  const raw=await fetch(`${base}/admin/api/overview`,{headers});
  assert.equal(raw.status,403);
  // Operational read-only connector remains usable.
  assert.equal((await adminGet('/logs')).status,200);
  const viewAs=session.createSession(8001,'admin');
  const ownerCookie=session.createSession(8001,'owner');
  assert.ok(db.prepare('SELECT 1 FROM sessions WHERE token=?').get(viewAs));
  const forget=await fetch(`${base}/admin/api/totp/forget-devices`,{method:'POST',headers:{authorization:`Bearer ${signed}`,'content-type':'application/json'},body:'{}'});
  assert.equal(forget.status,200);
  assert.equal(db.prepare('SELECT 1 FROM sessions WHERE token=?').get(viewAs),undefined);
  assert.ok(db.prepare('SELECT 1 FROM sessions WHERE token=?').get(ownerCookie));
  assert.equal((await fetch(`${base}/admin/api/overview`,{headers:{authorization:`Bearer ${otherToken}`}})).status,403);
  assert.equal((await fetch(`${base}/admin/api/login`,{method:'POST',headers:{'content-type':'application/json',cookie},body:JSON.stringify({admin_key:process.env.ADMIN_KEY})})).status,401);
});

test('GET /api/mod-code reports verified flag for the polling UI', async () => {
  const cookie = session.createSession(8001, 'owner');
  const res = await fetch(`${base}/api/mod-code`, { headers: { cookie: `pb_session=${cookie}` } });
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.verified, false);
  assert.ok('bot_mod_status' in body && 'ttl_ms' in body);
});
