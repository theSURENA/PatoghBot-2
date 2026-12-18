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
  assert.equal(migrate(db), undefined);
  db.prepare(
    "INSERT INTO widget_sources(id,channel_id,kind,revision,config,updated_at) VALUES(?,1,'W00',1,'{}',0)",
  ).run('sample');
  const after = rollback(db);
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
    assert.doesNotMatch(raw.toString(), /https?:\/\/|بدون VPN|تحریم‌شکن|فیلترشکن|\bkick\b/i);
  }
  const font = fs.statSync(path.join(root, '../fonts/Dastkhat-widget.woff2')).size;
  assert.ok(font < 120000);
  bytes += font;
  t.diagnostic('Source bytes including default font: ' + bytes + ', scripts: ' + scripts);
  assert.ok(bytes < 300000 && scripts < 60000);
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

test('v1 upgrade preserves originals, handles nested settings and leaves later theme and timer keys stable', () => {
  const { settings, registry } = require('../public/widget-engine/registry.mjs');
  const { families } = require('../public/widget-engine/themes.mjs');
  assert.equal(families.find((f) => f.slug === 'T9').name, 'فوتبال');
  assert.equal(families.find((f) => f.slug === 'T16').name, 'آسمان شب');
  assert.equal(settings('W17f').options.timer, 'تمرکز و استراحت');
  assert.equal(settings('W17g').height, 500);
  assert(registry.get('W17e').legacy);
  const db = new Database(':memory:');
  try {
    db.exec('CREATE TABLE channels(id INTEGER PRIMARY KEY); INSERT INTO channels VALUES(1)');
    migrate(db);
    db.exec('DROP TABLE widget_config_v1; UPDATE widget_schema SET schema_version=1');
    const original = settings('scene');
    for (const [kind, fields] of [
      ['W37', { season: 'رمضان', lastDay: '1402/01/01' }],
      ['W11', { screen: 'وقت افطار' }],
      ['W17e', { timer: 'افطار و سحر', city: 'تهران', both: true, method: 'دستی' }],
    ]) {
      const config = settings(kind);
      Object.assign(config.options, fields);
      original.layers.push({
        name: kind,
        kind,
        config,
        x: 0,
        y: 0,
        w: 320,
        h: 200,
        locked: false,
        hidden: false,
        group: 0,
      });
    }
    const add = db.prepare(
      'INSERT INTO widget_sources(id,kind,channel_id,revision,config,updated_at) VALUES(?,?,1,7,?,0)',
    );
    add.run('scene', 'scene', JSON.stringify(original));
    add.run('profile', 'W45', JSON.stringify({ theme: 'T8' }));
    add.run('other', 'W00', JSON.stringify({ theme: 'T9' }));
    migrate(db);
    migrate(db);
    const read = (id) => db.prepare('SELECT revision,config FROM widget_sources WHERE id=?').get(id);
    assert.equal(read('other').revision, 7);
    assert.equal(read('profile').revision, 8);
    assert.equal(JSON.parse(read('profile').config).theme, 'T16');
    const scene = settings('scene', JSON.parse(read('scene').config), true);
    assert.equal(scene.layers[0].config.options.season, 'ساده');
    assert.equal(scene.layers[0].config.options.lastDay, '');
    assert.equal(scene.layers[1].config.options.screen, 'وقفهٔ کوتاه');
    assert.equal(scene.layers[2].config.options.timer, 'شمارش معکوس');
    assert.equal(
      db.prepare('SELECT config FROM widget_config_v1 WHERE source_id=?').get('scene').config,
      JSON.stringify(original),
    );
  } finally {
    db.close();
  }
});
