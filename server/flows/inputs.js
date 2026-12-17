const { randomBytes } = require('node:crypto');
const db = require('../db');
const engine = require('./engine');
const { check, integer, string } = require('./model');
const { httpError } = require('../errors');

function rotate(row) {
  check(['webhook', 'raid', 'donation'].includes(row.kind));
  const key = randomBytes(32).toString('base64url');
  db.prepare('UPDATE flows SET key_hash=? WHERE id=?').run(engine.hash(key), row.id);
  return key;
}
async function receive(id, auth, body) {
  const row = db
    .prepare(
      "SELECT * FROM flows WHERE id=? AND enabled=1 AND key_hash=? AND kind IN ('webhook','raid','donation')",
    )
    .get(id, engine.hash(/^Bearer [\w-]{43}$/.test(auth) ? auth.slice(7) : ''));
  if (!row) throw httpError(401, 'کلید یا فلو معتبر نیست.');
  check(string(body?.id, 120), 'شناسهٔ یکتای رویداد لازم است.');
  const data = {
    name: string(body.name, 60) ? body.name : 'بیننده',
    message: string(body.message) ? body.message : '',
    viewers: integer(body.viewers) ? body.viewers : 0,
  };
  if (row.kind === 'raid') check(data.viewers > 0, 'تعداد بیننده لازم است.');
  if (row.kind === 'donation') {
    check(['foreign', 'all'].includes(engine.spec(row).trigger.provider || 'all'));
    check(['usd', 'eur', 'usdt'].includes(body.currency) && Number.isFinite(body.amount) && body.amount > 0);
    const rate = (await require('../rates').fetchRateItems())?.items?.[body.currency]?.toman;
    if (!rate) throw httpError(409, 'نرخ تبدیل در دسترس نیست.');
    data.amount = Math.round(body.amount * rate);
    check(integer(data.amount, 1, 1e12));
    data.approximate = true;
    data.provider = 'foreign';
  } else if (integer(body.amount, 0, 1e12)) data.amount = body.amount;
  const fresh = engine.get(row.channel, row.id);
  check(row.key_hash === fresh.key_hash && row.updated === fresh.updated);
  return { run: engine.send(row.channel, row.id, 'hook:' + body.id, data) || null };
}
function buttons(channel) {
  return db
    .prepare("SELECT id,spec FROM flows WHERE channel=? AND enabled=1 AND kind='manual'")
    .all(channel)
    .map((r) => ({ id: r.id, name: JSON.parse(r.spec).name }));
}
function press(channel, body) {
  check(integer(body?.id, 1) && string(body.key, 80));
  const row = engine.get(channel, body.id);
  check(row.kind === 'manual');
  const run = engine.send(channel, row.id, 'manual:' + body.key);
  return {
    run: run || null,
    status: run ? db.prepare('SELECT status FROM flow_runs WHERE id=?').get(run).status : 'duplicate',
  };
}
function mount(app, limit) {
  app.post('/webhooks/flows/:id', limit, async (req, res, next) => {
    try {
      res.json(await receive(req.params.id, req.get('authorization'), req.body));
    } catch (e) {
      next(e);
    }
  });
  app.post('/api/monitor/flows', limit, (req, res) => {
    const c = require('../monitor').channelIdOfToken(req.body?.token);
    if (!c) throw httpError(401, 'دسترسی معتبر نیست.');
    res.json(req.body.id ? press(c, req.body) : { items: buttons(c) });
  });
}
function manual(api) {
  api.get('/automations/buttons', (req, res) => res.json({ items: buttons(req.channel.id) }));
  api.post('/automations/buttons', (req, res) => {
    if (req.role === 'moderator') {
      const grants = db
        .prepare('SELECT edit_commands,manage_raffle FROM moderators WHERE channel_id=? AND kick_user_id=?')
        .get(req.channel.id, req.moderatorId);
      if (!grants?.edit_commands || !grants.manage_raffle) throw httpError(403, 'اجازهٔ اجرای دستی ندارید.');
    }
    res.json(press(req.channel.id, req.body));
  });
}
module.exports = { mount, rotate, manual, receive, press };
