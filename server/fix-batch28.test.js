const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Batch 28 — suspicious section removed, widgets/songs درحال ساخت,
// Yalda pill in sidebar, admin-editable site header announcement,
// real Kick emote images.

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-batch28-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const adminStore = require('./admin-store');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

test('site announcement seeded with owner text and admin-editable', () => {
  const item = adminStore.getSiteAnnouncement();
  assert.equal(item.title, 'نسخه‌ی جدید ویجت‌های Liquid Glass فعال شد');
  assert.equal(item.message, '۲۴ ویجت جدید همراه با زنجیره‌ی اکشن چنل‌پوینت و گیف دونیت در پنل شما آماده است.');
  assert.equal(item.active, true);
  const edited = adminStore.setSiteAnnouncement({ title: 'عنوان تازه', message: 'متن تازه', audience: 'all', active: true });
  assert.equal(edited.title, 'عنوان تازه');
  assert.equal(adminStore.getSiteAnnouncement().message, 'متن تازه');
  // restore seed text for other checks
  adminStore.setSiteAnnouncement({ ...adminStore.DEFAULT_ANNOUNCEMENT, active: true });
});

test('no suspicious UI left in SPA source', () => {
  const files = [
    'app-src/src/pages/LiveCockpitPage.tsx',
    'app-src/src/context/PatoghContext.tsx',
    'app-src/src/types/patogh.ts',
    'app-src/src/utils/formatters.ts',
  ];
  for (const f of files) {
    assert.ok(!/مشکوک|suspicious/i.test(read(f)), f);
  }
});

test('songs open and widgets closed with درحال ساخت badge; yalda pill in sidebar', () => {
  const shell = read('app-src/src/components/LayoutShell.tsx');
  assert.match(shell, /id: 'widgets'.*comingSoon: true/);
  assert.doesNotMatch(shell, /id: 'songs'.*comingSoon: true/);
  assert.ok(shell.includes('درحال ساخت'));
  assert.ok(shell.includes('شب یلدای پاتوق'));
  const app = read('app-src/src/App.tsx');
  assert.match(app, /case 'widgets':\s*\n\s*return <ComingSoonSection/);
  assert.match(app, /case 'songs':\s*\n\s*return <SongsPage/);
  const yalda = read('app-src/src/components/ui/YaldaAtmosphere.tsx');
  assert.ok(!yalda.includes('شب یلدای پاتوق'), 'floating pill removed');
  const floating = read('app-src/src/components/ui/FloatingNowPlayingWidget.tsx');
  assert.ok(floating.includes('SONGS_CLOSED = true'));
});

test('kick emotes render real CDN images for any token id', () => {
  const emotes = read('app-src/src/components/chat/KickEmotes.tsx');
  assert.ok(emotes.includes('/api/emote/${id}'));
  assert.ok(emotes.includes('EmoteImage'));
  assert.ok(!emotes.includes('🟩'), 'green-box fallback removed');
});

test('monitor token retrievable + legacy heal + dock data', async () => {
  const db = require('./db');
  const monitor = require('./monitor');
  const now = Date.now();
  db.prepare("INSERT OR IGNORE INTO channels (id, slug, username, created_at) VALUES (8802,'dockchan','dockchan',?)").run(now);
  const token = monitor.ensureToken(8802);
  assert.match(token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(monitor.ensureToken(8802), token, 'stable, no rotation on read');
  assert.equal(monitor.status(8802).token, token);
  assert.equal(monitor.channelIdOfToken(token), 8802);
  const data = await monitor.data(token);
  assert.equal(data.channel.slug, 'dockchan');
  assert.ok(Array.isArray(data.chat));
  // legacy hash-only row heals by rotating once
  db.prepare('UPDATE monitor_tokens SET token_sealed = NULL WHERE channel_id = 8802').run();
  const healed = monitor.ensureToken(8802);
  assert.notEqual(healed, token);
  assert.equal(monitor.channelIdOfToken(healed), 8802);
  assert.equal(monitor.channelIdOfToken(token), null);
});
