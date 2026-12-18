const db = require('../db');
const engine = require('./engine');
const { portable, check, string, integer } = require('./model');
const recipes = require('./recipes');
const { Router } = require('express');
function routes(api, owner, audit) {
  const r = Router();
  api.use('/automations/flows', owner, r);
  r.use((req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
  });
  r.get('/', (req, res) => {
    try { require('../stream-tools').migrateLegacy(req.channel.id); } catch { /* legacy rules stay until next load */ }
    res.json({
      recipes,
      telegram:
        !!require('../telegram').chatOf(req.channel.id) && require('../telegram').botStatus().configured,
      donofa: !!require('../donofa').hasKey(req.channel.id),
      reymit: !!require('../reymit').hasToken(req.channel.id),
      items: engine.list(req.channel.id),
      obs: require('./obs').connected(req.channel.id),
    });
  });
  r.post('/recipes/:key', (req, res) => {
    const recipe = recipes.find((item) => item.key === req.params.key);
    check(recipe, 'قالب پیدا نشد.');
    const id = engine.createOnce(req.channel.id, 'recipe:' + recipe.key, recipe.flow);
    audit(req, 'automation', 'انتخاب قالب ' + recipe.flow.name);
    res.json({ id });
  });
  // Draft preview accepts a simulated role only. No simulated actor or
  // permissions can reach the actual test endpoint.
  r.post('/preview', (req, res) => {
    const { draft, sample = {} } = req.body || {};
    check(
      draft && sample && integer(sample.amount, 0, 1e12) && integer(sample.viewers),
      'مبلغ و تعداد بیننده باید عدد صحیح و نامنفی باشند.',
    );
    const data = {
      name: 'بیننده',
      message: string(sample.message, 500) ? sample.message : '',
      reward: string(sample.reward, 160) ? sample.reward : 'جایزه',
      amount: sample.amount,
      viewers: sample.viewers,
      first: true,
      uid: -1,
      badges: ['moderator', 'vip', 'subscriber', 'broadcaster', 'og'].includes(sample.role)
        ? [sample.role]
        : [],
    };
    if (typeof sample.live === 'boolean') data.live = sample.live;
    if (draft.trigger?.type === 'donation') {
      data.provider = draft.trigger.provider === 'all' ? 'donofa' : draft.trigger.provider || 'donofa';
      data.approximate = data.provider === 'foreign';
    }
    res.json({ trace: engine.preview(req.channel.id, draft.id, data, require('./actions'), draft) });
  });
  r.post('/import', (req, res) => res.json({ draft: require('./model').importDraft(req.body) }));
  r.post('/obs-key', (req, res) => res.json({ key: require('./obs').rotate(req.channel.id) }));
  r.post('/', (req, res) => {
    const key = req.body?.requestKey;
    const fromRecipe = req.body?.fromRecipe;
    if (fromRecipe)
      check(
        recipes.some((r) => r.key === fromRecipe),
        'قالب پیدا نشد.',
      );
    const id =
      req.body?.id == null && string(key, 80)
        ? engine.createOnce(req.channel.id, fromRecipe ? 'recipe:' + fromRecipe : 'draft:' + key, req.body)
        : engine.save(req.channel.id, req.body, req.body?.id);
    audit(req, 'automation', 'ذخیرهٔ فلو');
    res.json({ id });
  });
  r.param('id', (req, res, next, value) => {
    check(integer(+value, 1, Number.MAX_SAFE_INTEGER));
    req.flow = engine.get(req.channel.id, +value);
    next();
  });
  r.post('/:id/key', (req, res) => res.json({ key: require('./inputs').rotate(req.flow) }));
  r.get('/:id/export', (req, res) => res.json(portable(engine.spec(req.flow))));
  r.get('/:id/log', (req, res) => {
    const items = db
      .prepare('SELECT id,status,created,trace FROM flow_runs WHERE flow=? ORDER BY id DESC LIMIT 50')
      .all(req.flow.id);
    res.json({ items: items.map((x) => ({ ...x, trace: JSON.parse(x.trace) })) });
  });
  r.delete('/:id', (req, res) => {
    check(
      !db.prepare("SELECT 1 FROM flow_runs WHERE flow=? AND status IN ('queued','sending')").get(req.flow.id),
      'تا پایان اجرای جاری صبر کنید.',
    );
    db.prepare('DELETE FROM flows WHERE id=?').run(req.flow.id);
    audit(req, 'automation', 'حذف فلو');
    res.json({ ok: true });
  });
  r.post('/:id/reset', (req, res) => {
    engine.writeState(req.flow.id, {});
    res.json({ ok: true });
  });
  r.post('/:id/test', (req, res) => {
    const { channel, id } = req.flow;
    const { real, confirmation, key, amount, viewers, message } = req.body || {};
    const data = {
      name: 'بیننده',
      amount: integer(amount, 0, 1e12) ? amount : 0,
      viewers: integer(viewers) ? viewers : 1,
      message: string(message) ? message : 'درود',
      reward: 'جایزه',
    };
    if (!real) return res.json({ trace: engine.preview(channel, id, data, require('./actions')) });
    check(confirmation === 'EXECUTE' && string(key, 80), 'تست واقعی نیاز به تأیید دارد.');
    audit(req, 'automation', 'آزمایش واقعی فلو');
    res.json({ run: engine.send(channel, id, 'test:' + key, data, true) });
  });
}
module.exports = routes;
