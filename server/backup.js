'use strict';

// Host-only backup utilities. No HTTP route can download, decrypt, write or
// restore archives. SQLite online backup folds committed WAL pages into a
// standalone snapshot while the application continues to run.
const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const crypto = require('node:crypto');
const Database = require('better-sqlite3');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');

const MAGIC = Buffer.from('PATOGHBOT-BACKUP-v1\n');
const TAG_BYTES = 16;
const IV_BYTES = 12;
const HEADER_BYTES = MAGIC.length + IV_BYTES;
const MAX_MANIFEST = 32 * 1024 * 1024;
const ARCHIVE_RE = /^patoghbot-\d{8}T\d{6}Z-[a-f0-9]{16}\.pbk$/;
const MUSIC_RE = /^local_[0-9a-f]{32}$/;
const SHA_RE = /^[a-f0-9]{64}$/;
const MAX_AGE_MS = 48 * 3600000;

function backupKey(raw = process.env.BACKUP_ENCRYPTION_KEY) {
  const s = String(raw || '').trim();
  if (/^[a-fA-F0-9]{64}$/.test(s)) return Buffer.from(s, 'hex');
  if (/^[A-Za-z0-9_-]{43}$/.test(s) || /^[A-Za-z0-9+/]{43}=$/.test(s)) {
    const key = Buffer.from(s, 'base64');
    if (key.length === 32) return key;
  }
  throw new Error('BACKUP_ENCRYPTION_KEY must be an independent 32-byte random key (hex/base64).');
}

function dataPath(dbPath) {
  if (!dbPath || dbPath === ':memory:' || String(dbPath).includes('\0')) throw new Error('A persistent DB_PATH is required.');
  return path.resolve(dbPath);
}
function backupDirectory(dbPath, dir = process.env.BACKUP_DIR) {
  return path.resolve(dir || path.join(path.dirname(dataPath(dbPath)), 'backups'));
}
function isInside(file, dir) {
  const rel = path.relative(dir, file);
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel));
}
function checkPrivatePath(dir) {
  const root = path.resolve(__dirname, '..');
  if (isInside(dir, path.join(root, 'public')) || isInside(dir, path.join(root, 'app-src')) ||
      isInside(dir, path.join(root, 'widgets-src'))) throw new Error('Backups must stay outside served or source asset directories.');
}
function privateDirectory(dir) {
  checkPrivatePath(dir);
  let existing = dir;
  while (!fs.existsSync(existing)) existing = path.dirname(existing);
  checkPrivatePath(path.resolve(fs.realpathSync(existing), path.relative(existing, dir)));
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const st = fs.lstatSync(dir);
  if (!st.isDirectory() || st.isSymbolicLink() || (st.mode & 0o077)) {
    throw new Error('Backup directory must be a real directory with mode 0700 (no group/other access).');
  }
  checkPrivatePath(fs.realpathSync(dir));
  return fs.realpathSync(dir);
}

function checkFreeSpace(directory, required) {
  const stat = fs.statfsSync(directory);
  if (!Number.isFinite(required) || required < 0 || stat.bavail * stat.bsize < required + 256 * 1024 * 1024) {
    throw new Error('Not enough space for a safe backup/rehearsal and 256 MiB reserve.');
  }
}
function checkedFile(file, { privateFile = false } = {}) {
  const st = fs.lstatSync(file);
  if (!st.isFile() || st.isSymbolicLink() || st.nlink !== 1 || (privateFile && (st.mode & 0o077))) {
    throw new Error('Expected a regular, private file.');
  }
  return st;
}
function openRead(file) {
  return fs.createReadStream(file, { flags: fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0) });
}
async function hashFile(file) {
  const hash = crypto.createHash('sha256');
  let bytes = 0;
  for await (const chunk of openRead(file)) { hash.update(chunk); bytes += chunk.length; }
  return { bytes, sha256: hash.digest('hex') };
}
function sqliteCheck(file) {
  const db = new Database(file, { readonly: true, fileMustExist: true });
  try {
    // Verify structural integrity and actual data needed to restore, without
    // loading the app, creating migrations, reading tokens, or sending events.
    const result = db.pragma('integrity_check');
    if (result.length !== 1 || result[0].integrity_check !== 'ok') throw new Error('SQLite integrity verification failed.');
    const exists = name => db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(name);
    if (!exists('channels')) throw new Error('Not a PatoghBot database.');
    const rows = exists('music_files') ? db.prepare('SELECT audio_id, bytes FROM music_files ORDER BY audio_id').all() : [];
    for (const row of rows) {
      if (!MUSIC_RE.test(row.audio_id) || !Number.isSafeInteger(row.bytes) || row.bytes < 1) throw new Error('Invalid database media manifest.');
    }
    return { media: rows, foreign_key_violations: db.prepare('SELECT count(*) AS count FROM pragma_foreign_key_check').get().count };
  } finally { db.close(); }
}

async function copyMedia(sourceRoot, stage, rows) {
  if (!rows.length) return [];
  const root = path.join(sourceRoot, 'music');
  if (!fs.lstatSync(root).isDirectory() || fs.realpathSync(root) !== root) throw new Error('Music directory is missing or redirected.');
  const destRoot = path.join(stage, 'music');
  fs.mkdirSync(destRoot, { mode: 0o700 });
  const copies = [];
  for (const row of rows) {
    const relative = 'music/' + row.audio_id;
    const source = path.join(root, row.audio_id);
    const file = path.join(destRoot, row.audio_id);
    const st = checkedFile(source);
    if (st.size !== row.bytes) throw new Error('Referenced music file is missing or differs from its database size.');
    // Media IDs refer to immutable uploaded files. Concurrent removal or
    // corruption fails this backup; no manifest is published with missing media.
    await pipeline(openRead(source), fs.createWriteStream(file, { mode: 0o600, flags: 'wx' }));
    const hashed = await hashFile(file);
    if (hashed.bytes !== row.bytes) throw new Error('Referenced music file changed during backup.');
    copies.push({ path: relative, ...hashed });
  }
  return copies;
}

function manifestBytes(manifest) {
  const json = Buffer.from(JSON.stringify(manifest));
  if (json.length > MAX_MANIFEST) throw new Error('Backup manifest exceeds the safe limit.');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(json.length);
  return [length, json];
}
async function encrypt(stage, manifest, archive, key) {
  const iv = crypto.randomBytes(IV_BYTES);
  const header = Buffer.concat([MAGIC, iv]);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv, { authTagLength: TAG_BYTES });
  cipher.setAAD(header);
  async function* contents() {
    yield* manifestBytes(manifest);
    for (const item of manifest.files) yield* openRead(path.join(stage, item.path));
  }
  await fsp.writeFile(archive, header, { flag: 'wx', mode: 0o600 });
  await pipeline(Readable.from(contents()), cipher, fs.createWriteStream(archive, { flags: 'a' }));
  await fsp.appendFile(archive, cipher.getAuthTag());
  const fd = await fsp.open(archive, 'r');
  try { await fd.sync(); } finally { await fd.close(); }
}

async function readExactly(file, position, length) {
  const buffer = Buffer.alloc(length);
  let done = 0;
  while (done < length) {
    const { bytesRead } = await file.read(buffer, done, length - done, position + done);
    if (!bytesRead) throw new Error('Truncated backup archive.');
    done += bytesRead;
  }
  return buffer;
}

async function decrypt(archive, output, key) {
  const st = checkedFile(archive, { privateFile: true });
  if (st.size < HEADER_BYTES + TAG_BYTES + 4) throw new Error('Truncated backup archive.');
  const fd = await fsp.open(archive, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    const actual = await fd.stat();
    if (actual.ino !== st.ino || actual.dev !== st.dev || actual.size !== st.size) throw new Error('Backup file changed.');
    const header = await readExactly(fd, 0, HEADER_BYTES);
    if (!header.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('Unsupported backup version.');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, header.subarray(MAGIC.length), { authTagLength: TAG_BYTES });
    decipher.setAAD(header);
    decipher.setAuthTag(await readExactly(fd, st.size - TAG_BYTES, TAG_BYTES));
    // Plaintext is only written to a private, temporary file. No filenames
    // inside it are parsed or extracted until GCM authentication succeeds.
    await pipeline(fd.createReadStream({ autoClose: false, start: HEADER_BYTES, end: st.size - TAG_BYTES - 1 }),
      decipher, fs.createWriteStream(output, { mode: 0o600, flags: 'wx' }));
  } finally { await fd.close(); }
}

function checkManifest(value) {
  if (!value || value.version !== 1 || !Number.isSafeInteger(value.created_at) || value.created_at < 1 ||
      !Array.isArray(value.files) || !value.files.length || value.files[0].path !== 'database.sqlite') {
    throw new Error('Invalid backup manifest.');
  }
  const names = new Set();
  let bytes = 0;
  for (const entry of value.files) {
    if (!entry || typeof entry.path !== 'string' || !(entry.path === 'database.sqlite' || /^music\/local_[a-f0-9]{32}$/.test(entry.path)) ||
        names.has(entry.path) || !Number.isSafeInteger(entry.bytes) || entry.bytes < 1 || !SHA_RE.test(entry.sha256)) {
      throw new Error('Invalid or duplicate archive entry.');
    }
    names.add(entry.path);
    bytes += entry.bytes;
    if (!Number.isSafeInteger(bytes)) throw new Error('Invalid archive size.');
  }
  return bytes;
}
async function unpack(payload, output) {
  const fd = await fsp.open(payload, 'r');
  let manifest;
  let position;
  try {
    const length = (await readExactly(fd, 0, 4)).readUInt32BE(0);
    if (!length || length > MAX_MANIFEST) throw new Error('Invalid manifest size.');
    manifest = JSON.parse((await readExactly(fd, 4, length)).toString('utf8'));
    position = 4 + length;
    if ((await fd.stat()).size !== position + checkManifest(manifest)) throw new Error('Archive size mismatch.');
    for (const item of manifest.files) {
      const file = path.join(output, item.path);
      if (item.path.startsWith('music/')) fs.mkdirSync(path.dirname(file), { mode: 0o700, recursive: true });
      await pipeline(fd.createReadStream({ autoClose: false, start: position, end: position + item.bytes - 1 }),
        fs.createWriteStream(file, { flags: 'wx', mode: 0o600 }));
      position += item.bytes;
      const actual = await hashFile(file);
      if (actual.sha256 !== item.sha256 || actual.bytes !== item.bytes) throw new Error('Archive entry integrity verification failed.');
    }
  } finally { await fd.close(); }
  const check = sqliteCheck(path.join(output, 'database.sqlite'));
  const media = new Map(manifest.files.slice(1).map(entry => [entry.path.slice(6), entry.bytes]));
  if (check.media.length !== media.size || check.media.some(row => media.get(row.audio_id) !== row.bytes)) {
    throw new Error('Database and uploaded media manifest disagree.');
  }
  return {
    created_at: manifest.created_at,
    files: manifest.files.length,
    media_files: check.media.length,
    foreign_key_violations: check.foreign_key_violations,
  };
}

function receiptSignature(data, key) {
  return crypto.createHmac('sha256', key).update('patogh-backup-receipt-v1\n').update(JSON.stringify(data)).digest('hex');
}
function syncDirectory(dir) {
  // fsync the directory entry as well as the data. Directory fsync is
  // supported by the production Linux filesystem.
  const fd = fs.openSync(dir, 'r');
  try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}
async function writeReceipt(archive, key, result, expectedDigest) {
  const st = checkedFile(archive, { privateFile: true });
  const digest = await hashFile(archive);
  const restat = checkedFile(archive, { privateFile: true });
  if (digest.sha256 !== expectedDigest || st.size !== digest.bytes || restat.size !== st.size || restat.mtimeMs !== st.mtimeMs || restat.ctimeMs !== st.ctimeMs || restat.ino !== st.ino) {
    throw new Error('Backup file changed during verification.');
  }
  const data = {
    version: 1,
    file: path.basename(archive),
    size_bytes: st.size,
    modified_at: Math.round(st.mtimeMs),
    ctime_ms: st.ctimeMs,
    inode: String(st.ino),
    device: String(st.dev),
    sha256: digest.sha256,
    verified_at: Date.now(),
    ...result,
  };
  const target = archive + '.verified.json';
  const temp = target + '.' + crypto.randomBytes(8).toString('hex') + '.tmp';
  try {
    await fsp.writeFile(temp, JSON.stringify({ data, signature: receiptSignature(data, key) }) + '\n', { mode: 0o600, flag: 'wx' });
    const file = await fsp.open(temp, 'r');
    try { await file.sync(); } finally { await file.close(); }
    await fsp.rename(temp, target);
    syncDirectory(path.dirname(archive));
  } finally { await fsp.rm(temp, { force: true }); }
  return data;
}

async function rehearse({ archive, key = backupKey(), output = null, record = true }) {
  const file = path.resolve(archive);
  privateDirectory(path.dirname(file));
  const archiveStat = checkedFile(file, { privateFile: true });
  checkFreeSpace(path.dirname(file), 2 * archiveStat.size);
  const work = await fsp.mkdtemp(path.join(path.dirname(file), '.pb-rehearsal-'));
  try {
    const payload = path.join(work, 'payload');
    const restored = path.join(work, 'restored');
    await fsp.mkdir(restored, { mode: 0o700 });
    // The digest is computed before and after decryption/extraction to ensure
    // that the signed receipt describes the exact verified ciphertext.
    const before = await hashFile(file);
    await decrypt(file, payload, key);
    const result = await unpack(payload, restored);
    const after = await hashFile(file);
    if (before.sha256 !== after.sha256 || before.bytes !== after.bytes) throw new Error('Backup changed during rehearsal.');
    if (result.foreign_key_violations) throw new Error('Backup contains foreign-key violations; investigate before restoring.');
    if (output) {
      const dest = path.resolve(output);
      checkPrivatePath(dest);
      if (fs.existsSync(dest)) throw new Error('Recovery destination must not exist.');
      // mkdir exclusively reserves the destination; copying only verified,
      // whitelisted files means the live database is never replaced.
      const parent = fs.realpathSync(path.dirname(dest));
      checkPrivatePath(parent);
      checkFreeSpace(parent, archiveStat.size);
      await fsp.mkdir(dest, { mode: 0o700 });
      try {
        await fsp.copyFile(path.join(restored, 'database.sqlite'), path.join(dest, 'database.sqlite'), fs.constants.COPYFILE_EXCL);
        await fsp.chmod(path.join(dest, 'database.sqlite'), 0o600);
        if (result.media_files) {
          const music = path.join(dest, 'music');
          await fsp.mkdir(music, { mode: 0o700 });
          for (const name of await fsp.readdir(path.join(restored, 'music'))) {
            await fsp.copyFile(path.join(restored, 'music', name), path.join(music, name), fs.constants.COPYFILE_EXCL);
            await fsp.chmod(path.join(music, name), 0o600);
          }
        }
      } catch (e) {
        await fsp.rm(dest, { recursive: true, force: true });
        throw e;
      }
    }
    if (record) return await writeReceipt(file, key, result, after.sha256);
    return { ...result, sha256: after.sha256 };
  } finally {
    await fsp.rm(work, { recursive: true, force: true });
  }
}

async function createBackup({ dbPath, dir = backupDirectory(dbPath), key = backupKey(), now = Date.now() }) {
  const source = dataPath(dbPath);
  checkedFile(source);
  const directory = privateDirectory(dir);
  const work = await fsp.mkdtemp(path.join(directory, '.pb-create-'));
  const stage = path.join(work, 'snapshot');
  const tempArchive = path.join(work, 'backup.pbk');
  const name = 'patoghbot-' + new Date(now).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z') + '-' + crypto.randomBytes(8).toString('hex') + '.pbk';
  const archive = path.join(directory, name);
  let published = false;
  try {
    await fsp.mkdir(stage, { mode: 0o700 });
    const snapshot = path.join(stage, 'database.sqlite');
    const db = new Database(source, { readonly: true, fileMustExist: true });
    try {
      let wal = 0;
      try { wal = checkedFile(source + '-wal').size; } catch { /* absent */ }
      const hasMedia = db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='music_files'").get();
      const bytes = hasMedia ? Number(db.prepare('SELECT COALESCE(SUM(bytes),0) AS n FROM music_files').get().n) : 0;
      checkFreeSpace(directory, 4 * (checkedFile(source).size + wal + bytes));
      await db.backup(snapshot);
    } finally { db.close(); }
    await fsp.chmod(snapshot, 0o600);
    const check = sqliteCheck(snapshot);
    const manifest = {
      version: 1,
      created_at: now,
      files: [
        { path: 'database.sqlite', ...await hashFile(snapshot) },
        ...await copyMedia(fs.realpathSync(path.dirname(source)), stage, check.media),
      ],
    };
    await encrypt(stage, manifest, tempArchive, key);
    // Publish only after an actual decrypt/SQLite/media verification. Existing
    // files cannot be overwritten (hard-link publication is atomic).
    const verification = await rehearse({ archive: tempArchive, key, record: false });
    await fsp.link(tempArchive, archive);
    published = true;
    await fsp.unlink(tempArchive);
    syncDirectory(directory);
    const result = await writeReceipt(archive, key, {
      created_at: now, files: manifest.files.length, media_files: check.media.length, foreign_key_violations: check.foreign_key_violations,
    }, verification.sha256);
    return { archive, ...result };
  } catch (e) {
    // Never remove an existing backup. If publication already happened, retain
    // the encrypted archive even when writing its verification receipt failed.
    if (published) throw new Error('Encrypted archive retained, but verification receipt could not be published. Rehearse it manually.');
    throw e;
  } finally { await fsp.rm(work, { recursive: true, force: true }); }
}

function readReceipt(archive, key) {
  try {
    const st = checkedFile(archive, { privateFile: true });
    const receipt = archive + '.verified.json';
    const receiptStat = checkedFile(receipt, { privateFile: true });
    if (receiptStat.size > 4096) return null;
    const { data, signature } = JSON.parse(fs.readFileSync(receipt, 'utf8'));
    if (!data || typeof signature !== 'string' || !SHA_RE.test(signature) ||
        !crypto.timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(receiptSignature(data, key), 'hex')) ||
        data.version !== 1 || data.file !== path.basename(archive) || data.size_bytes !== st.size ||
        data.modified_at !== Math.round(st.mtimeMs) || data.ctime_ms !== st.ctimeMs || data.inode !== String(st.ino) || data.device !== String(st.dev) || !SHA_RE.test(data.sha256) || !Number.isSafeInteger(data.verified_at) ||
        !Number.isSafeInteger(data.created_at) || data.created_at > data.verified_at || data.verified_at > Date.now() + 60000 ||
        data.foreign_key_violations !== 0) return null;
    return data;
  } catch { return null; }
}

function managedBackups(dir, key) {
  let names = [];
  try { names = fs.readdirSync(dir); } catch { return []; }
  return names.filter(name => ARCHIVE_RE.test(name)).flatMap(name => {
    const file = path.join(dir, name);
    try {
      const st = checkedFile(file, { privateFile: true });
      const receipt = key ? readReceipt(file, key) : null;
      return [{ name, size_bytes: st.size, modified_at: Math.round(st.mtimeMs), managed: true, verified: !!receipt,
        verified_at: receipt?.verified_at || null, created_at: receipt?.created_at || null, media_files: receipt?.media_files ?? null,
        local_only: true, state: receipt ? (Date.now() - receipt.created_at > MAX_AGE_MS ? 'stale' : 'verified') : 'unverified' }];
    } catch { return []; }
  }).sort((a, b) => b.modified_at - a.modified_at);
}

function retentionPlan({ dir, key = backupKey(), keep = 7, days = 30, now = Date.now() }) {
  if (!Number.isSafeInteger(keep) || keep < 7 || !Number.isSafeInteger(days) || days < 7) throw new Error('Retention must keep at least 7 verified archives and 7 days.');
  const verified = managedBackups(dir, key).filter(x => x.verified).sort((a, b) => b.created_at - a.created_at);
  return {
    dry_run: true,
    protected: verified.slice(0, keep).map(x => x.name),
    eligible: verified.slice(keep).filter(x => now - x.created_at > days * 86400000).map(x => x.name),
    // Unknown, unverified and legacy backups are never eligible.
    note: 'No files deleted. Confirm an independent offsite copy before applying a retention policy outside the app.',
  };
}

module.exports = { backupKey, backupDirectory, createBackup, rehearse, managedBackups, retentionPlan, MAX_AGE_MS };
