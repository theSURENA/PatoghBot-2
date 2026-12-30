const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-login-onboarding-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const db = require('./db');
const tour = require('./onboarding-tour');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('تور اولین ورود: ادعای سروری فقط یک بار برنده می‌شود و ماندگار است', () => {
  const now = Date.now();
  db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)')
    .run(9101, 'tourchan', 'tourchan', now);
  assert.equal(tour.tourSeenAt(9101), 0);
  const first = tour.claimTour(9101, now + 1000);
  assert.deepEqual(first, { seen: true, claimed: true, seen_at: now + 1000 });
  // دستگاه/ورود بعدی: دیگر تور نشان داده نمی‌شود.
  const second = tour.claimTour(9101, now + 2000);
  assert.deepEqual(second, { seen: true, claimed: false, seen_at: now + 1000 });
  assert.equal(tour.tourSeenAt(9101), now + 1000);
  // کانال دیگر مستقل است.
  db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)')
    .run(9102, 'tourchan2', 'tourchan2', now);
  assert.equal(tour.claimTour(9102, now + 3000).claimed, true);
});

test('ورود: دکمهٔ Kick با لوگوی SVG، بدون توضیح استریمر/مادریتور', () => {
  const login = read('app-src/src/pages/LoginPage.tsx');
  assert.match(login, /ادامه با حساب کانال/);
  assert.match(login, /href=\{KICK_OAUTH_START_URL\}/);
  assert.doesNotMatch(login, /(?:ورود با حساب|اتصال حساب) Kick/);
  assert.match(login, /<KickLogo \/>/);
  const official = read('public/img/brand/kick-logo.svg');
  const component = read('app-src/src/components/ui/KickLogo.tsx');
  const network = read('app-src/src/components/NetworkIcon.tsx');
  assert.match(official, /viewBox="0 0 72 24"/);
  assert.equal((official.match(/<path fill="#53FC18"/g) || []).length, 4);
  assert.equal(require('node:crypto').createHash('sha256').update(official).digest('hex'), '7c4081d39dfac777f80e7a10baf8f2d36a5eb99cd2f101576010abd5d6bf89f4');
  assert.match(component, /src="\/img\/brand\/kick-logo.svg" width=\{48\} height=\{16\}/);
  assert.match(network, /<KickLogo \/>/);
  assert.doesNotMatch(login, /استریمرها در چت کانال/);
  assert.doesNotMatch(login, /مادریتورها کانال را/);
  assert.doesNotMatch(login, /ورود با حساب استریم/);
});

test('QR دسکتاپ: کد خودکار می‌چرخد و خطای موقت کد معتبر را نمی‌کشد', () => {
  const qrLogin = read('app-src/src/components/QrLogin.tsx');
  assert.match(qrLogin, /function rotate\(\)/);
  assert.match(qrLogin, /status === 'expired'/);
  assert.match(qrLogin, /Transient failure: keep polling/);
  assert.match(qrLogin, /Max-Age=600/);
  assert.match(qrLogin, /ورود با حساب کانال و بررسی دسترسی‌ها/);
  assert.match(qrLogin, /href=\{KICK_OAUTH_START_URL\}/);
});

test('تأیید /mod PATOGHbot در اولین ورود: مستقیم، بدون پیام آزمایشی چت', () => {
  const gate = read('app-src/src/components/SetupGate.tsx');
  assert.match(gate, /بررسی دسترسی ربات/);
  assert.match(gate, /verifyBotModOnboarding\(mode\)/);
  assert.doesNotMatch(gate, /chat\/test/);
  assert.match(gate, /onClick=\{\(\)\s*=>\s*check\('test'\)/);
});

test('در UI هیچ «کیک» فارسیِ مستقلی نمانده (تفکیک دست نخورده)', () => {
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  const files = walk(path.join(__dirname, '..', 'app-src', 'src'))
    .filter((f) => /\.(ts|tsx)$/.test(f));
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    assert.doesNotMatch(src, /(?<![\u0627-\u06CC])کیکس?(?![\u0627-\u06CC])/, f);
  }
  assert.match(read('app-src/src/components/RedeemSource.tsx'), /تفکیک/);
});

test('تور کلاینت: ادعای سروری + پرچم محلی، فقط برای خود استریمر', () => {
  const client = read('app-src/src/components/OnboardingTour.tsx');
  assert.match(client, /channelPost\('\/onboarding-tour\/seen'\)/);
  assert.match(client, /patogh:tour:v1:/);
  assert.match(client, /session\.role === 'streamer'/);
  const routes = read('server/routes.js');
  assert.match(routes, /api\.post\('\/onboarding-tour\/seen'/);
  assert.match(routes, /req\.role !== 'owner'/);
});
