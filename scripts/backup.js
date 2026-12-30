#!/usr/bin/env node
'use strict';

// Deliberately host-only. Secrets come from protected environment variables,
// never command arguments, browser requests, logs, or a source-controlled file.
const path = require('node:path');
const fs = require('node:fs');
const { backupKey, backupDirectory, createBackup, rehearse, retentionPlan } = require('../server/backup');

async function main() {
  const [command, ...args] = process.argv.slice(2);
  const dbPath = process.env.DB_PATH;
  if (!dbPath || !path.isAbsolute(dbPath)) throw new Error('Set DB_PATH to the absolute persistent database path.');
  const dir = backupDirectory(dbPath);
  const key = backupKey();
  let result;
  if (command === 'create' && !args.length) {
    result = await createBackup({ dbPath, dir, key });
  } else if ((command === 'rehearse' && args.length === 1) || (command === 'extract' && args.length === 2)) {
    // A filename, not a caller-controlled arbitrary read path; the operator
    // can put an authorized offsite archive in the protected backup directory.
    if (!/^patoghbot-\d{8}T\d{6}Z-[a-f0-9]{16}\.pbk$/.test(args[0])) throw new Error('Invalid backup archive filename.');
    const output = command === 'extract' ? path.resolve(args[1]) : null;
    if (output) {
      // Recovery extraction must never write into the live data tree or backup
      // directory. Actual restore is an offline, separately approved operation.
      const resolvedOutput = path.join(fs.realpathSync(path.dirname(output)), path.basename(output));
      const relative = path.relative(fs.realpathSync(path.dirname(path.resolve(dbPath))), resolvedOutput);
      const under = relative === '' || (relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative));
      const backupRelative = path.relative(fs.realpathSync(dir), resolvedOutput);
      const underBackup = backupRelative === '' || (backupRelative !== '..' && !backupRelative.startsWith('..' + path.sep) && !path.isAbsolute(backupRelative));
      if (under || underBackup) throw new Error('Recovery must use a new directory outside live data and backups.');
    }
    result = await rehearse({ archive: path.join(dir, args[0]), key, output });
  } else if (command === 'retention-plan' && args.length === 0) {
    result = retentionPlan({ dir, key, keep: Number(process.env.BACKUP_RETAIN_COUNT || 7), days: Number(process.env.BACKUP_RETAIN_DAYS || 30) });
  } else {
    throw new Error('Usage: node scripts/backup.js create | rehearse ARCHIVE.pbk | extract ARCHIVE.pbk NEW_DIRECTORY | retention-plan');
  }
  console.log(JSON.stringify({ ok: true, ...result }));
}

main().catch(error => {
  // Errors should not leak a customer path, SQLite data, or encryption key.
  console.error('Backup operation failed:', error.code ? String(error.code) : String(error.message).replace(/\r?\n/g, ' ').slice(0, 180));
  process.exitCode = 1;
});
