'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const Database = require('better-sqlite3');
const backup = require('./backup');
const health = require('./system-health');

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-backup-fixture-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const dbPath = path.join(dir, 'test.sqlite');
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('wal_autocheckpoint = 0');
  db.exec('CREATE TABLE channels (id INTEGER PRIMARY KEY, token TEXT); CREATE TABLE music_files (audio_id TEXT PRIMARY KEY, bytes INTEGER NOT NULL)');
  db.prepare('INSERT INTO channels VALUES (?, ?)').run(1, 'fixture-only-sensitive-value');
  const key = crypto.randomBytes(32);
  const mediaId = 'local_' + 'a'.repeat(32);
  const media = Buffer.alloc(64); // inert test bytes, never external music
  fs.mkdirSync(path.join(dir, 'music'), { mode: 0o700 });
  fs.writeFileSync(path.join(dir, 'music', mediaId), media, { mode: 0o600 });
  db.prepare('INSERT INTO music_files VALUES (?, ?)').run(mediaId, media.length);
  t.after(() => db.close());
  return { dir, dbPath, db, key, media, mediaId, backupDir: path.join(dir, 'backups') };
}

test('online encrypted backup folds committed WAL, authenticates data and rehearses into an isolated directory', async t => {
  const f = fixture(t);
  assert.ok(fs.statSync(f.dbPath + '-wal').size > 0);
  const result = await backup.createBackup({ dbPath: f.dbPath, key: f.key, dir: f.backupDir });
  assert.equal(result.media_files, 1);
  assert.equal(result.foreign_key_violations, 0);
  assert.equal(fs.statSync(f.backupDir).mode & 0o777, 0o700);
  assert.equal(fs.statSync(result.archive).mode & 0o777, 0o600);
  assert.equal(fs.statSync(result.archive + '.verified.json').mode & 0o777, 0o600);
  assert.ok(!fs.readFileSync(result.archive).includes('fixture-only-sensitive-value'));
  assert.equal(fs.readdirSync(f.backupDir).length, 2);

  // Modify the live DB afterwards; restore rehearsal must use snapshot data
  // and leave live records untouched.
  f.db.prepare('UPDATE channels SET token=? WHERE id=1').run('fixture-live-after-backup');
  const extracted = path.join(f.dir, 'isolated-restoration');
  const restoreStart = process.hrtime.bigint();
  const verify = await backup.rehearse({ archive: result.archive, key: f.key, output: extracted });
  assert.equal(verify.files, 2);
  const restoredDb = new Database(path.join(extracted, 'database.sqlite'), { readonly: true });
  try { assert.equal(restoredDb.prepare('SELECT token FROM channels WHERE id=1').get().token, 'fixture-only-sensitive-value'); }
  finally { restoredDb.close(); }
  assert.deepEqual(fs.readFileSync(path.join(extracted, 'music', f.mediaId)), f.media);
  const restoreMs = Number(process.hrtime.bigint() - restoreStart) / 1e6;
  t.diagnostic('synthetic_restore_and_readback_ms=' + restoreMs.toFixed(2));
  assert.equal(f.db.prepare('SELECT token FROM channels WHERE id=1').get().token, 'fixture-live-after-backup');
  await assert.rejects(backup.rehearse({ archive: result.archive, key: f.key, output: extracted }), /must not exist/);
  assert.equal(backup.managedBackups(f.backupDir, f.key)[0].state, 'verified');
  assert.equal(backup.managedBackups(f.backupDir, null)[0].state, 'unverified');
});

test('wrong key and tampering fail closed; no plaintext extracted or verified receipt updated', async t => {
  const f = fixture(t);
  const result = await backup.createBackup({ dbPath: f.dbPath, key: f.key, dir: f.backupDir });
  const oldReceipt = fs.readFileSync(result.archive + '.verified.json');
  const out = path.join(f.dir, 'recovery');
  await assert.rejects(backup.rehearse({ archive: result.archive, key: crypto.randomBytes(32), output: out }));
  assert.ok(!fs.existsSync(out));
  const fd = fs.openSync(result.archive, 'r+');
  const b = Buffer.alloc(1);
  fs.readSync(fd, b, 0, 1, 90);
  b[0] ^= 1;
  fs.writeSync(fd, b, 0, 1, 90);
  fs.closeSync(fd);
  fs.utimesSync(result.archive, new Date(Date.now() + 5000), new Date(Date.now() + 5000));
  await assert.rejects(backup.rehearse({ archive: result.archive, key: f.key, output: out }));
  assert.ok(!fs.existsSync(out));
  assert.deepEqual(fs.readFileSync(result.archive + '.verified.json'), oldReceipt);
  assert.equal(backup.managedBackups(f.backupDir, f.key)[0].state, 'unverified');
  assert.equal(fs.readdirSync(f.backupDir).length, 2);
});

test('missing or redirected music fails backup without replacing earlier files', async t => {
  const f = fixture(t);
  const first = await backup.createBackup({ dbPath: f.dbPath, key: f.key, dir: f.backupDir });
  const audio = path.join(f.dir, 'music', f.mediaId);
  fs.unlinkSync(audio);
  await assert.rejects(backup.createBackup({ dbPath: f.dbPath, key: f.key, dir: f.backupDir }));
  assert.deepEqual(fs.readdirSync(f.backupDir).sort(), [path.basename(first.archive), path.basename(first.archive) + '.verified.json'].sort());
  fs.symlinkSync(f.dbPath, audio);
  await assert.rejects(backup.createBackup({ dbPath: f.dbPath, key: f.key, dir: f.backupDir }), /regular/);
  assert.ok(fs.existsSync(first.archive));
});

test('health treats legacy candidate as unverified; signed valid receipt reports freshness only (no offsite assertion)', async t => {
  const f = fixture(t);
  fs.writeFileSync(f.dbPath + '.bak', 'not verified');
  assert.equal(health.latestBackup(f.dbPath).state, 'legacy_unverified');
  const previous = process.env.BACKUP_ENCRYPTION_KEY;
  const previousDir = process.env.BACKUP_DIR;
  process.env.BACKUP_ENCRYPTION_KEY = f.key.toString('hex');
  process.env.BACKUP_DIR = f.backupDir;
  t.after(() => {
    if (previous === undefined) delete process.env.BACKUP_ENCRYPTION_KEY; else process.env.BACKUP_ENCRYPTION_KEY = previous;
    if (previousDir === undefined) delete process.env.BACKUP_DIR; else process.env.BACKUP_DIR = previousDir;
  });
  const old = await backup.createBackup({ dbPath: f.dbPath, key: f.key, dir: f.backupDir, now: Date.now() - 3 * 86400000 });
  assert.equal(health.latestBackup(f.dbPath).state, 'stale');
  const current = await backup.createBackup({ dbPath: f.dbPath, key: f.key, dir: f.backupDir });
  const found = health.latestBackup(f.dbPath);
  assert.equal(found.state, 'verified');
  assert.equal(found.local_only, true);
  assert.equal(found.name, path.basename(current.archive));
  assert.equal(found.media_files, 1);
  // Editing a sidecar cannot promote an unverified backup.
  const sidecar = current.archive + '.verified.json';
  const receipt = JSON.parse(fs.readFileSync(sidecar));
  receipt.data.verified_at += 1;
  fs.writeFileSync(sidecar, JSON.stringify(receipt));
  assert.equal(health.latestBackup(f.dbPath).state, 'unverified');
  assert.ok(fs.existsSync(old.archive));
});

test('retention is dry-run, preserves newest seven verified and every unknown archive', async t => {
  const f = fixture(t);
  const n = Date.now();
  for (let i = 0; i < 9; i++) {
    await backup.createBackup({ dbPath: f.dbPath, key: f.key, dir: f.backupDir, now: n - (35 + i) * 86400000 });
  }
  fs.writeFileSync(path.join(f.backupDir, 'legacy.bak'), 'unknown', { mode: 0o600 });
  const before = fs.readdirSync(f.backupDir).sort();
  const plan = backup.retentionPlan({ dir: f.backupDir, key: f.key });
  assert.equal(plan.dry_run, true);
  assert.equal(plan.protected.length, 7);
  assert.equal(plan.eligible.length, 2);
  assert.deepEqual(fs.readdirSync(f.backupDir).sort(), before);
  assert.throws(() => backup.retentionPlan({ dir: f.backupDir, key: f.key, keep: 1 }), /at least 7/);
});

test('backup fails without valid independent key or private backup directory', async t => {
  const f = fixture(t);
  assert.throws(() => backup.backupKey('short'), /independent/);
  const insecure = path.join(f.dir, 'open');
  fs.mkdirSync(insecure, { mode: 0o755 });
  await assert.rejects(backup.createBackup({ dbPath: f.dbPath, key: f.key, dir: insecure }), /mode 0700/);
  const invalid = path.join(f.dir, 'absent.db');
  await assert.rejects(backup.createBackup({ dbPath: invalid, key: f.key, dir: f.backupDir }));
  assert.equal(fs.existsSync(invalid), false);
});


test('host CLI creates and rehearses a fixture only; extraction refuses live data tree and missing key', async t => {
  const f = fixture(t);
  const env = { ...process.env, DB_PATH: f.dbPath, BACKUP_DIR: f.backupDir, BACKUP_ENCRYPTION_KEY: f.key.toString('hex') };
  function run(...args) {
    return spawnSync(process.execPath, [path.join(__dirname, '..', 'scripts', 'backup.js'), ...args], {
      env, encoding: 'utf8', timeout: 20000,
    });
  }
  const create = run('create');
  assert.equal(create.status, 0, create.stderr);
  const name = path.basename(JSON.parse(create.stdout).archive);
  assert.equal(run('rehearse', name).status, 0);
  assert.equal(run('extract', name, path.join(f.dir, 'unsafe-live-dest')).status, 1);
  assert.equal(fs.existsSync(path.join(f.dir, 'unsafe-live-dest')), false);
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-recovery-cli-'));
  t.after(() => fs.rmSync(outside, { recursive: true, force: true }));
  fs.symlinkSync(f.dir, path.join(outside, 'redirect'));
  assert.equal(run('extract', name, path.join(outside, 'redirect', 'unsafe-live-dest')).status, 1);
  const good = run('extract', name, path.join(outside, 'recovered'));
  assert.equal(good.status, 0, good.stderr);
  assert.ok(fs.existsSync(path.join(outside, 'recovered', 'database.sqlite')));
  assert.equal(JSON.parse(run('retention-plan').stdout).dry_run, true);
  delete env.BACKUP_ENCRYPTION_KEY;
  assert.equal(run('create').status, 1);
});
