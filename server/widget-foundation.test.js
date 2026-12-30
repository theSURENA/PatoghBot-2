const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { gzipSync } = require('node:zlib');
const Database = require('better-sqlite3');
const { migrate, rollback } = require('./widget-migration');
const { theme } = require('../public/widget-engine/registry.mjs');

test('migration backs up WAL state, is idempotent and rolls back without touching the old source', (t) => {
  const dir = fs.mkdtempSync(path.join(process.cwd(), '.migration-test-'));
  const db = new Database(path.join(dir, 'legacy.db'));
  t.after(() => {
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  db.pragma('journal_mode = WAL');
  db.exec(
    "CREATE TABLE channels(id INTEGER PRIMARY KEY); INSERT INTO channels VALUES(1); CREATE TABLE widget_instances(name TEXT); INSERT INTO widget_instances VALUES('پیام')",
  );
  const before = migrate(db);
  assert.equal(fs.statSync(before).mode & 0o777, 0o600);
  assert.equal(migrate(db), undefined);
  db.prepare(
    "INSERT INTO widget_sources(id,channel_id,kind,revision,config,updated_at) VALUES(?,1,'W00',1,'{}',0)",
  ).run('sample');
  const after = rollback(db);
  assert.equal(fs.statSync(after).mode & 0o777, 0o600);
  const old = new Database(before, { readonly: true });
  const archived = new Database(after, { readonly: true });
  try {
    for (const conn of [old, archived, db])
      assert.equal(conn.prepare('SELECT name FROM widget_instances').get().name, 'پیام');
    assert.equal(archived.prepare('SELECT kind FROM widget_sources').get().kind, 'W00');
    for (const conn of [old, db])
      assert.equal(
        conn.prepare("SELECT count(*) n FROM sqlite_master WHERE name='widget_sources'").get().n,
        0,
      );
  } finally {
    old.close();
    archived.close();
  }
});

test('source transfer budget, local assets, permitted copy and contrast in both modes', (t) => {
  const root = path.resolve(__dirname, '../public/widget-engine');
  let bytes = 0,
    scripts = 0;
  for (const file of fs.readdirSync(root)) {
    const raw = fs.readFileSync(path.join(root, file));
    const size = raw.length < 1024 ? raw.length : gzipSync(raw).length;
    if (/\.m?js$/.test(file)) scripts += size;
    bytes += size;
    // Allow only the exact local, official brand file path; still reject marketing copy and remote links.
    assert.doesNotMatch(raw.toString().replaceAll('/img/brand/kick-logo.svg',''), /https?:\/\/|بدون VPN|تحریم‌شکن|فیلترشکن|\bkick\b/i);
  }
  const font = fs.statSync(path.join(root, '../fonts/Dastkhat-widget.woff2')).size;
  assert.ok(font < 120000);
  bytes += font;
  t.diagnostic('Source bytes including default font: ' + bytes + ', scripts: ' + scripts);
  // Full-canvas placement, locale alignment, liquid material and social account
  // rendering add genuine source behavior. Keep the total initial budget unchanged.
  assert.ok(bytes < 300000 && scripts < 66000);
  function luminance(hex) {
    return hex
      .slice(1)
      .match(/../g)
      .reduce((sum, s, i) => {
        const a = parseInt(s, 16) / 255;
        return sum + [0.2126, 0.7152, 0.0722][i] * (a <= 0.04045 ? a / 12.92 : ((a + 0.055) / 1.055) ** 2.4);
      }, 0);
  }
  for (const colors of [theme.light, theme.dark]) {
    for (const ink of [colors.text, colors.muted]) {
      const a = luminance(ink),
        b = luminance(colors.surface);
      assert.ok((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5);
    }
  }
});
