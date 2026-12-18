'use strict';
const { chmodSync } = require('node:fs');
const { randomUUID } = require('node:crypto');
const { upgradeSources } = require('./widget-upgrade');
const { installQueue } = require('./widget-queue');

// Never change widget_instances or its credentials. A rollback normally
// just redeploys the previous code, which doesn't know these tables exist.
function backup(db, direction) {
  if (db.memory) return;
  const path = db.name + '.widgets-v1-' + direction + '-' + randomUUID() + '.db';
  // A consistent snapshot including pages in the WAL. Fail closed on disk errors.
  db.prepare('VACUUM INTO ?').run(path);
  chmodSync(path, 0o600);
  return path;
}

function installStats(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS widget_totals (
    source TEXT NOT NULL REFERENCES widget_sources(id) ON DELETE CASCADE,
    delivery TEXT NOT NULL, value REAL NOT NULL,
    PRIMARY KEY(source,delivery)
  ) WITHOUT ROWID;
  CREATE TABLE IF NOT EXISTS widget_history (
   seq INTEGER PRIMARY KEY, source TEXT NOT NULL REFERENCES widget_sources(id) ON DELETE CASCADE,
   event_id TEXT NOT NULL, payload TEXT NOT NULL, UNIQUE(source,event_id)
  );
  CREATE INDEX IF NOT EXISTS widget_recent ON widget_history(source,seq);
  CREATE TABLE IF NOT EXISTS widget_alert_links (
   source TEXT NOT NULL REFERENCES widget_sources(id) ON DELETE CASCADE, kind TEXT NOT NULL,
   token_hash TEXT UNIQUE NOT NULL, sealed_link TEXT, PRIMARY KEY(source,kind)
  );`);
}
function migrate(db) {
  if (db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='widget_schema'").get()) {
    const version = db.prepare('SELECT schema_version FROM widget_schema').get()?.schema_version;
    if (version === 2) return;
    if (version !== 1) throw Error('نسخهٔ پایگاه دادهٔ ویجت‌ها پشتیبانی نمی‌شود.');
    const snapshot = backup(db, 'upgrade');
    db.transaction(() => {
      installStats(db);
      upgradeSources(db);
    }).immediate();
    return snapshot;
  }
  const snapshot = backup(db, 'before');
  db.transaction(() => {
    db.exec(`
      CREATE TABLE widget_schema (schema_version INTEGER PRIMARY KEY);
      INSERT INTO widget_schema VALUES (1);
      CREATE TABLE widget_sources (
        id TEXT PRIMARY KEY, channel_id INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
        kind TEXT NOT NULL, revision INTEGER NOT NULL, config TEXT NOT NULL, updated_at INTEGER NOT NULL,
        token_hash TEXT UNIQUE, sealed_link TEXT, deleted_at INTEGER, last_seen INTEGER,
        UNIQUE(channel_id,kind)
      );
      CREATE TABLE widget_versions (
        source_id TEXT NOT NULL REFERENCES widget_sources(id) ON DELETE CASCADE,
        revision INTEGER NOT NULL, config TEXT NOT NULL, at INTEGER NOT NULL,
        PRIMARY KEY(source_id,revision)
      );`);
    installQueue(db);
    installStats(db);
    upgradeSources(db);
  }).immediate();
  return snapshot;
}

// Offline maintenance only. Preserve the latest data in a second snapshot.
function rollback(db) {
  if (db.prepare('SELECT schema_version FROM widget_schema').get().schema_version !== 2)
    throw Error('نسخهٔ نادرست برای بازگشت.');
  const snapshot = backup(db, 'rollback');
  db.transaction(() =>
    db.exec(`
    DROP TABLE widget_queue_events;
    DROP TABLE widget_queue_state;
    DROP TABLE widget_versions;
    DROP TABLE IF EXISTS widget_history;
    DROP TABLE IF EXISTS widget_alert_links;
    DROP TABLE IF EXISTS widget_totals;
    DROP TABLE widget_config_v1;
    DROP TABLE widget_sources;
    DROP TABLE widget_schema;
  `),
  ).immediate();
  return snapshot;
}

module.exports = { migrate, rollback };
