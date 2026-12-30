const db = require('../db');
const {
  get,
  all,
  run,
  check,
  str,
  read,
  patch,
  save,
  card,
  change,
  add,
  decode,
  publicBoard,
  canShare,
  clean,
} = require('./store');
const { insights, wrapped, viewer, join } = require('./insights');
const control = require('./control');
const polls = require('../raffles-polls');
const { httpError } = require('../errors');
const { rateLimit } = require('../ratelimit');
const limit = rateLimit({ windowMs: 60000, max: 12, key: (req) => req.channel.id });
const owner = (req) => req.role === 'owner' || req.role === 'admin';
const alerts = (c) => {
  const { state: s } = read(c);
  const rows = all(
    "SELECT title FROM assistant_cards WHERE channel=? AND status='open' AND (kind='note' OR (kind IN ('cue','promise','sponsor') AND json_extract(extra,'$.at') IS NOT NULL)) ORDER BY id DESC LIMIT 3",
    c,
  );
  return [
    ...(s.panic ? ['حالت نجات فعال است'] : []),
    ...control.status(c).alerts,
    ...rows.map((x) => x.title),
  ];
};
function data(req) {
  const c = req.channel.id,
    o = owner(req),
    fin = o || req.grants?.donations;
  const { prefs, state, rev } = read(c);
  const cards = all(
    "SELECT * FROM assistant_cards WHERE channel=? AND kind NOT IN ('template','report') AND status IN ('open','running','failed','active') ORDER BY due IS NULL,due,id DESC LIMIT 600",
    c,
  )
    .map(decode)
    .filter((r) => o || ['promise', 'proposal', 'note'].includes(r.kind));
  for (const r of cards)
    if (r.kind === 'vote') {
      delete r.extra.flows;
      r.poll = polls.activePoll(c);
    }
  const history = o
    ? all(
        "SELECT * FROM assistant_cards WHERE channel=? AND status='done' AND kind IN ('sponsor','cue','vote','promise','note','raid') ORDER BY id DESC LIMIT 60",
        c,
      ).map(decode)
    : [];
  for (const r of history) if (r.kind === 'vote') delete r.extra.flows;
  const manual = o
    ? all(
        "SELECT id,json_extract(spec,'$.name') name FROM flows WHERE channel=? AND kind='manual' AND enabled=1",
        c,
      )
    : [];
  return {
    owner: o,
    rev,
    prefs: o ? prefs : {},
    state: o ? state : { focus: state.focus, back: state.back, panic: state.panic },
    cards,
    history,
    manual,
    health: control.status(c),
    recap: insights(c, fin),
    board: o ? publicBoard() : null,
    reminders: all('SELECT card FROM assistant_reminders WHERE channel=?', c).map((r) => r.card),
  };
}
function create(c, b) {
  const { kind: k } = b;
  check(['note', 'promise', 'calendar', 'collab', 'cue', 'profile', 'sponsor', 'raid'].includes(k));
  const due = b.due || null;
  if (due)
    check(
      Number.isSafeInteger(due) && due > Date.now() - 60000 && due < Date.now() + 366 * 86400000,
      'زمان برنامه باید در یک سال آینده باشد.',
    );
  const e = {};
  if (['calendar', 'collab'].includes(k)) {
    check(due && b.confirm === true && canShare(c), 'انتشار عمومی را تأیید کن.');
    e.eventType = k === 'collab' ? 'collaboration' : (b.eventType || 'stream');
    check(['stream','competition','shared','special','collaboration'].includes(e.eventType), 'نوع رویداد معتبر نیست.');
    e.game = clean(str(b.game || '', 70));
    e.language = clean(str(b.language || '', 30));
    e.style = clean(str(b.style || '', 60));
  }
  if (k === 'cue') {
    check(['reminder', 'scene', 'queue', 'title', 'flow', 'raffle'].includes(b.action));
    e.action = b.action;
    e.auto = b.auto === true;
    check(!e.auto || due, 'زمان اجرا مشخص نشده است.');
    e.value = str(b.value || '', 140, ['scene', 'title'].includes(b.action));
    if (b.action === 'flow') {
      const flow = get(
        "SELECT updated FROM flows WHERE channel=? AND id=? AND enabled=1 AND kind='manual'",
        c,
        b.flow,
      );
      check(flow);
      e.flow = b.flow;
      e.version = flow.updated;
    }
  }
  if (k === 'profile') {
    e.scene = str(b.scene || '', 160);
    e.streamTitle = str(b.streamTitle || '', 140);
    if (b.gameId) {
      check(Number.isSafeInteger(b.gameId) && b.gameId > 0);
      e.gameId = b.gameId;
      e.category = str(b.category, 90, true);
    }
    check(e.scene || e.streamTitle || e.gameId, 'حداقل یک تنظیم برای بازی وارد کن.');
  }
  if (k === 'sponsor') {
    e.link = str(b.link || '', 400);
    e.logo = str(b.logo || '', 400);
    for (const url of [e.link, e.logo])
      if (url) check(/^https:\/\/[^\s]+$/.test(url), 'فقط پیوند امن مجاز است.');
  }
  if (k === 'raid') {
    const id = add(c, k, b.title);
    return change(c, id, 'done');
  }
  return card(c, add(c, k, b.title, due, e));
}
function vote(c, b) {
  check(
    !get("SELECT id FROM assistant_cards WHERE channel=? AND kind='vote' AND status='open'", c) &&
      !polls.activePoll(c),
    'ابتدا نظرسنجی باز را ببندید.',
  );
  check(
    require('../channels').isFeatureEnabled(require('../channels').getSettings(c), 'raffles_polls'),
    'نظرسنجی غیرفعال است.',
  );
  check(Number.isInteger(b.seconds) && b.seconds >= 20 && b.seconds <= 900);
  check(Array.isArray(b.options) && b.options.length >= 2 && b.options.length <= 6);
  const labels = b.options.map((x) => str(x.label, 70, true));
  check(new Set(labels.map((x) => x.toLowerCase())).size === labels.length, 'گزینه‌ها باید متفاوت باشند.');
  const flows = b.options.map((x) => {
    if (!x.flow) return null;
    const f = get(
      "SELECT id,spec FROM flows WHERE channel=? AND id=? AND enabled=1 AND kind='manual'",
      c,
      x.flow,
    );
    check(
      f &&
        JSON.parse(f.spec).actions.every((a) =>
          ['scene', 'filter', 'text', 'sound', 'gif', 'image', 'saveReplay'].includes(a.type),
        ),
      'فقط فلوهای دستی صحنه، فیلتر، افکت یا کلیپ مجازند.',
    );
    return f;
  });
  const title = str(b.title, 140, true);
  const id = add(c, 'vote', title, Date.now() + 1000 * b.seconds);
  const poll = polls.createPoll(c, { question: title, options: labels });
  change(c, id, 'open', { poll: poll.id, flows });
  return { id };
}
function allowed(req) {
  if (!owner(req) && !(req.role === 'moderator' && req.grants?.chat))
    throw httpError(403, 'دسترسی دستیار برای این نقش فعال نیست.');
}
function only(req) {
  if (!owner(req)) throw httpError(403, 'این عملیات مخصوص صاحب کانال است.');
}
async function action(req) {
  allowed(req);
  const c = req.channel.id,
    b = req.body || {},
    op = b.op,
    id = b.id,
    now = Date.now();
  if (op === 'add' && b.kind === 'note') return create(c, { kind: 'note', title: b.title });
  if (op === 'mark') {
    const ref = str(b.ref, 60, true);
    check(/^(?:q:[a-f0-9]{20}|[ed]:\d+)$/.test(ref));
    if (ref.startsWith('d:') && !owner(req) && !req.grants.donations) only(req);
    if (b.undo) run('DELETE FROM assistant_marks WHERE channel=? AND ref=?', c, ref);
    else
      run(
        'INSERT OR REPLACE INTO assistant_marks VALUES(?,?,?)',
        c,
        ref,
        b.later ? now + 300000 : now + 365 * 86400000,
      );
    return { ref };
  }
  if (op === 'approve') {
    const r = card(c, id);
    check(r.kind === 'proposal' && r.status === 'open');
    run("UPDATE assistant_cards SET kind='promise' WHERE channel=? AND id=?", c, id);
    return card(c, id);
  }
  if (op === 'finish' || op === 'reopen') {
    const r = card(c, id);
    if (!['note', 'promise', 'proposal'].includes(r.kind)) only(req);
    check(['open', 'failed', 'done'].includes(r.status) && !['vote', 'report'].includes(r.kind));
    if (op === 'reopen') check(r.status === 'done' && ['note', 'promise'].includes(r.kind));
    return change(c, id, op === 'reopen' ? 'open' : 'done');
  }
  only(req);
  switch (op) {
    case 'prefs':
      return save(c, b.prefs, b.rev);
    case 'focus':
      control.focus(c, b.on === true);
      break;
    case 'clear':
      patch(c, { focus: null, back: null });
      break;
    case 'join':
      return join(c, id);
    case 'mode':
      check(['panic', 'guest', 'brb', 'restore'].includes(b.mode));
      await control.mode(c, b.mode);
      break;
    case 'replay':
      await control.replay(c, 'انتخاب استریمر');
      break;
    case 'add':
      return create(c, b);
    case 'move':
      check(Number.isInteger(b.minutes) && Math.abs(b.minutes) <= 360);
      run(
        "UPDATE assistant_cards SET due=due+? WHERE channel=? AND status='open' AND kind='cue' AND due IS NOT NULL",
        b.minutes * 60000,
        c,
      );
      break;
    case 'run':
      await control.cue(c, id);
      break;
    case 'vote':
      return vote(c, b);
    case 'stop':
      control.endVote(c, id, true);
      break;
    case 'sponsor': {
      const r = card(c, id);
      check(r.kind === 'sponsor' && ['open', 'active'].includes(r.status));
      if (r.status === 'open') {
        check(
          !get("SELECT 1 FROM assistant_cards WHERE channel=? AND kind='sponsor' AND status='active'", c),
          'ابتدا نمایش قبلی را ببند.',
        );
        return change(c, id, 'active', { ...r.extra, start: now });
      }
      const stats = require('./insights').report(c, r.extra.start, now);
      return change(c, id, 'done', { ...r.extra, end: now, stats });
    }
    case 'remind': {
      const event = get(
        "SELECT channel FROM assistant_cards WHERE id=? AND kind IN ('calendar','collab') AND status='open' AND due>?",
        id, now,
      );
      // A remembered or guessed ID must not revive a now-private event.
      // Its existing reminder can always be removed by the subscribing channel.
      if (b.on) check(event && canShare(event.channel), 'این برنامه در تقویم عمومی در دسترس نیست.');
      if (b.on) check(require('../telegram').chatOf(c), 'ابتدا تلگرام را به این کانال وصل کن.');
      if (b.on) run('INSERT OR IGNORE INTO assistant_reminders VALUES(?,?)', c, id);
      else run('DELETE FROM assistant_reminders WHERE channel=? AND card=?', c, id);
      break;
    }
    case 'forget':
      check(Number.isSafeInteger(id));
      run('INSERT OR IGNORE INTO assistant_private VALUES(?,?)', c, id);
      break;
    case 'show': {
      check(!read(c).state.panic, 'حالت نجات فعال است.');
      check(b.kind === 'question' || b.kind === 'donation');
      const r =
        b.kind === 'question'
          ? get(
              'SELECT content text FROM chat_messages WHERE channel_id=? AND id=? AND deleted=0 AND flagged=0',
              c,
              id,
            )
          : get(
              "SELECT donor||' · '||amount||' تومان · '||coalesce(message,'') text FROM donations WHERE channel_id=? AND id=?",
              c,
              id,
            );
      check(r, 'مورد موجود نیست.');
      const a = require('../redeem-actions');
      const x = a.queueRun(c, {
        ctx: { input: clean(r.text).slice(0, 220), reward: 'پاتوق' },
        config: a.validateConfig({ steps: [{ type: 'text', template: '{input}' }] }),
      });
      check(x?.status === 'queued', 'پخش اعلان در دسترس نیست.');
      return { queued: true };
    }
    case 'manual': {
      check(!read(c).state.panic, 'حالت نجات فعال است.');
      const x = require('../flows/inputs').press(c, { id, key: str(b.key, 80, true) });
      check(x.run && x.status === 'queued', 'فلو وارد صف اجرا نشد.');
      return x;
    }
    default:
      check(false);
  }
}
function routes(api, wrap, audit) {
  require('./story').routes(api, wrap);
  api.use('/assistant', (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    allowed(req);
    if (req.method === 'POST' && !req.is('application/json')) return res.sendStatus(415);
    next();
  });
  api.get('/assistant/sponsor', (req, res) => {
    only(req);
    const c = req.channel.id,
      x = get(
        "SELECT title,extra FROM assistant_cards WHERE channel=? AND kind='sponsor' AND status='active'",
        c,
      );
    if (!x || read(c).state.panic) return res.json({});
    const { logo, link, start } = JSON.parse(x.extra);
    res.json({ title: x.title, logo, link, start });
  });
  api.post('/assistant/import', limit, (req, res) => {
    only(req);
    const c = req.channel.id,
      items = req.body.items;
    check(Array.isArray(items) && items.length > 0 && items.length <= 75);
    const existing = all('SELECT name,aliases FROM commands WHERE channel_id=?', c);
    check(
      existing.length + items.length <= require('../plans').planOfChannel(req.channel).commands,
      'تعداد دستورها بیشتر از ظرفیت کانال است.',
    );
    const used = new Set(
      existing.flatMap((x) => [x.name, ...JSON.parse(x.aliases || '[]')]).map((x) => x.toLowerCase()),
    );
    const ids = db.transaction(() =>
      items.map((x) => {
        const name = str(x?.name, 30, true).toLowerCase(),
          response = str(x?.response, 400, true);
        check(
          /^[\p{L}\p{N}_]+$/u.test(name) && !used.has(name) && name !== 'سکه',
          'نام نامعتبر یا تکراری است · ' + name,
        );
        used.add(name);
        return Number(
          run(
            'INSERT INTO commands(channel_id,name,response,enabled,created_at) VALUES(?,?,?,0,?)',
            c,
            name,
            response,
            Date.now(),
          ).lastInsertRowid,
        );
      }),
    )();
    audit(req, 'assistant', 'انتقال دستورهای خاموش');
    res.json({ ids });
  });
  api.get('/assistant/import', (req, res) => {
    only(req);
    const ids = str(req.query.batch, 1200, true).split(',').map(Number);
    check(ids.length <= 75 && ids.every(Number.isSafeInteger));
    res.json({
      items: ids
        .map((id) =>
          get('SELECT name,response,enabled FROM commands WHERE channel_id=? AND id=?', req.channel.id, id),
        )
        .filter(Boolean),
    });
  });
  api.get('/assistant/templates', (req, res) => {
    only(req);
    const items = all(
      "SELECT id,channel,extra FROM assistant_cards WHERE kind='template' AND status='open' ORDER BY id DESC LIMIT 100",
    ).map((r) => ({ id: r.id, mine: r.channel === req.channel.id, draft: JSON.parse(r.extra) }));
    res.json({ items });
  });
  api.post('/assistant/templates', limit, (req, res) => {
    only(req);
    const c = req.channel.id,
      id = req.body.id;
    if (req.body.remove) {
      check(card(c, id).kind === 'template');
      change(c, id, 'done');
      return res.json({ ok: true });
    }
    const flow = require('../flows/engine'),
      safe = require('../flows/model').portable(flow.spec(flow.get(c, id)));
    const created = add(c, 'template', 'قالب', null, safe);
    res.json({ ok: true, id: created });
  });
  api.get('/assistant', (req, res) => res.json(data(req)));
  api.get('/assistant/short', (req, res) =>
    res.json({
      alerts: alerts(req.channel.id),
      focus: !!read(req.channel.id).state.focus,
      panic: !!read(req.channel.id).state.panic,
    }),
  );
  api.get('/assistant/viewer/:id', (req, res) => {
    only(req);
    res.json(viewer(req.channel.id, +req.params.id));
  });
  api.get('/assistant/wrapped', (req, res) => {
    only(req);
    res.json(wrapped(req.channel.id, Number(req.query.days), Number(req.query.uid) || 0));
  });
  api.post(
    '/assistant/draft',
    limit,
    wrap(async (req, res) => {
      only(req);
      res.json(await require('./draft').draft(req.body.text, req.body.ai === true));
    }),
  );
  api.post(
    '/assistant',
    wrap(async (req, res) => {
      const result = await action(req);
      audit(req, 'assistant', 'دستیار پخش · ' + req.body.op);
      res.json({ ok: true, result });
    }),
  );
}
module.exports = { routes, data, action, alerts, vote };
