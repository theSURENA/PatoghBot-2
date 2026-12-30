const db = require('./db');
const { logField } = require('./diagnostics');

// Logs live in their own table (served by /admin/logs), and also go to the console.
const insert = db.prepare('INSERT INTO logs (level, source, channel_id, message, created_at) VALUES (?, ?, ?, ?, ?)');

function log(level, source, message, channelId = null) {
  const now = Date.now();
  level = logField(level, 16);
  source = logField(source, 100);
  const text = logField(message, 2000);
  insert.run(level, source, channelId, text, now);
  const line = `${new Date(now).toISOString()} ${level.toUpperCase()} [${source}] ${text}`;
  if (level === 'error') console.error(line);
  else console.log(line);
}

function pruneLogs() {
  db.prepare('DELETE FROM logs WHERE created_at < ?').run(Date.now() - 14 * 86400e3);
}

module.exports = { log, pruneLogs };
