const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Legacy simple automation rules migrate into flows exactly once; recipes
// are all valid flows.

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-automation-dedupe-'));
process.env.DB_PATH = path.join(dir, 'test.db');

const db = require('./db');
const streamTools = require('./stream-tools');
const engine = require('./flows/engine');
const recipes = require('./flows/recipes');
const { validate } = require('./flows/model');

const now = Date.now();
db.prepare('INSERT INTO channels (id, slug, username, created_at) VALUES (?, ?, ?, ?)')
  .run(7301, 'autochan', 'autochan', now);

test('قانون قدیمی یک بار به فلو مهاجرت می‌کند و دوباره ساخته نمی‌شود', () => {
  db.prepare(`INSERT INTO automations (channel_id, trigger, minimum, cooldown, live_only, message, enabled, action)
    VALUES (7301, 'donation', 100000, 60, 1, 'ممنون {user} بابت {amount}', 1, 'both')`).run();
  db.prepare(`INSERT INTO automations (channel_id, trigger, minimum, cooldown, live_only, message, enabled, action)
    VALUES (7301, 'follow', 0, 30, 0, 'درود {user}', 0, 'chat')`).run();

  assert.equal(streamTools.migrateLegacy(7301), 2);
  assert.equal(streamTools.rules(7301).length, 0);
  assert.equal(streamTools.migrateLegacy(7301), 0, 'مهاجرت دوم چیزی نمی‌سازد');

  const flows = engine.list(7301);
  assert.equal(flows.length, 2);
  const donation = flows.find((f) => f.trigger.type === 'donation');
  assert.equal(donation.trigger.minimum, 100000);
  assert.equal(donation.cooldown, 60);
  assert.equal(donation.live, true);
  assert.deepEqual(donation.actions.map((a) => a.type), ['chat', 'text']);
  assert.match(donation.actions[0].text, /\{name\}/);
  const follow = flows.find((f) => f.trigger.type === 'follow');
  assert.equal(follow.enabled, false);
});

test('همهٔ قالب‌های آماده فلو معتبرند و کلید تکراری ندارند', () => {
  const keys = new Set();
  for (const recipe of recipes) {
    validate(recipe.flow);
    assert.ok(!keys.has(recipe.key), recipe.key);
    keys.add(recipe.key);
  }
  assert.ok(recipes.length >= 16);
});
