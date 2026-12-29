const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-tour-support-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const db = require('./db');
const support = require('./support');
const directory = require('./streamer-directory');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('پشتیبانی انسانی: درخواست صریح تیکت واقعی می‌سازد', () => {
  assert.equal(support.wantsHuman('می‌خوام با پشتیبانی انسانی حرف بزنم'), true);
  assert.equal(support.wantsHuman('چطور دونوفا وصل کنم؟'), false);
  const id = support.escalateToHuman({ channelId: 42, askerName: 'tester', question: 'مشکل اتصال', transcript: 'کاربر: سلام' });
  assert.ok(id > 0);
  const row = db.prepare('SELECT * FROM support_questions WHERE id = ?').get(id);
  assert.equal(row.source, 'account-ticket');
  assert.equal(row.status, 'open');
  assert.match(row.question, /مشکل اتصال/);
  const guest = support.escalateToHuman({ question: 'سؤال بازدیدکننده' });
  assert.equal(db.prepare('SELECT source FROM support_questions WHERE id = ?').get(guest).source, 'human-escalation');
});

test('بررسی تأیید استریمرها: ناسازگاری تیک طلایی را پیدا می‌کند', () => {
  const now = Date.now();
  db.prepare("INSERT INTO directory_streamers (slug, display_name, sources, kick_url, manual_badge, first_seen, updated_at) VALUES ('okchan','OK','test','https://kick.com/okchan',1,?,?)").run(now, now);
  db.prepare("INSERT INTO directory_streamers (slug, display_name, sources, kick_url, manual_badge, first_seen, updated_at) VALUES ('badchan','Bad','test',NULL,1,?,?)").run(now, now);
  const check = directory.approvalsCheck();
  assert.equal(check.ok, false);
  assert.equal(check.verified >= 1, true);
  assert.equal(check.manual_badges, 1); // only verified rows count
  assert.ok(check.issues.some((i) => i.slug === 'badchan'));
  db.prepare("DELETE FROM directory_streamers WHERE slug IN ('okchan','badchan')").run();
  assert.equal(directory.approvalsCheck().ok, true);
});

test('تور اولین ورود و راهنمای هر بخش در UI هست', () => {
  const tour = read('app-src/src/components/OnboardingTour.tsx');
  for (const page of ['cockpit', 'commands', 'raids', 'songs', 'moderators', 'connections', 'support', 'widgets', 'donations'])
    assert.ok(tour.includes(`${page}:`), `راهنمای ${page}`);
  assert.match(tour, /patogh:tour:v1:/);
  assert.match(read('app-src/src/components/LayoutShell.tsx'), /SectionHelpButton/);
  assert.match(read('app-src/src/components/LayoutShell.tsx'), /خروج از حالت مادریتور/);
});

test('مینی‌پلیر، اضافه‌کنندهٔ آهنگ و حذف بج فالوور', () => {
  assert.match(read('app-src/src/App.tsx'), /DashboardFrame/);
  assert.match(read('app-src/src/components/DashboardFrame.tsx'), /<SongPlayer><MiniPlayer/);
  assert.match(read('app-src/src/components/MiniPlayer.tsx'), /اضافه‌شده توسط/);
  assert.match(read('app-src/src/pages/SongsPage.tsx'), /normalizeBoard/);
  assert.doesNotMatch(read('app-src/src/components/chat/Badges.tsx'), /follower:/);
  assert.doesNotMatch(read('app-src/src/api/real.ts'), /'follower'/);
});

test('رید: اسکرول، دسته‌بندی، بیننده و به‌روزرسانی', () => {
  const raids = read('app-src/src/pages/StreamTools.tsx');
  assert.match(raids, /overflow-y-auto/);
  assert.match(raids, /همهٔ دسته‌ها/);
  assert.match(raids, /بینندهٔ زنده/);
  assert.match(raids, /به‌روزرسانی فهرست زنده/);
});

test('فوتر کپی‌رایت تیم پاتوق‌بات و نبود ارجاع میزبانی قدیمی در UI', () => {
  for (const f of ['app-src/src/components/LayoutShell.tsx', 'app-src/src/pages/LandingPage.tsx', 'app-src/src/components/ui/PublicChrome.tsx'])
    assert.match(read(f), /تیم پاتوق‌بات \(PatoghBot Team\)/, f);
  const ui = ['app-src/src/pages/AdminPanelPage.tsx', 'app-src/src/pages/DockBuilder.tsx', 'app-src/src/pages/WidgetsPage.tsx', 'app-src/src/data/demoData.ts']
    .map(read).join('\n');
  assert.doesNotMatch(ui, /fly\.dev|vercel\.app/i);
});
