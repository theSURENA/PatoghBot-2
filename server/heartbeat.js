const db = require('./db');
const kick = require('./kick');
const modVerify = require('./mod-verify');
const { log } = require('./log');

// Every two minutes: make sure each connected channel still has its event subscriptions,
// verify PATOGHbot moderator status, and drop processed webhook ids older than a day.
const EVERY_MS = 120e3;
const DAY = 86400e3;
const state = new Map();

async function checkChannel(id) {
  try {
    const added = await kick.ensureSubscriptions(id);
    if (added) log('warn', 'heartbeat', `${added} اشتراک رویداد دوباره ثبت شد`, id);
    await modVerify.verifyModerator(id).catch((e) => log('warn', 'heartbeat', `بررسی مادریتور: ${e.message}`, id));
    state.set(id, { status: added ? 'repaired' : 'ok', checkedAt: Date.now() });
  } catch (e) {
    state.set(id, { status: 'error', checkedAt: Date.now(), error: String(e.message || '').slice(0, 200) });
    log('error', 'heartbeat', e.message, id);
  }
}

function tick() {
  const rows = db.prepare('SELECT id FROM channels WHERE access_token IS NOT NULL').all();
  for (const { id } of rows) checkChannel(id);
  db.prepare('DELETE FROM processed_webhooks WHERE created_at < ?').run(Date.now() - DAY);
}

function start() {
  tick();
  setInterval(tick, EVERY_MS).unref();
}

function statusOf(id) {
  return state.get(id) || { status: 'unknown', checkedAt: null };
}

module.exports = { start, statusOf };
