const { read, patch, check, all, get, add, change, card, run, canShare, clean } = require('./store');
const { session, join, issues } = require('./insights');
const obs = require('../flows/obs');
const busy = new Set();
function telegram(c, t) {
  return require('../telegram')
    .sendFlow(c, t)
    .catch(() => patch(c, { deliveryError: Date.now() }));
}
function focus(c, on) {
  const { state } = read(c);
  if (on && !state.focus) patch(c, { focus: Date.now(), back: null });
  if (!on && state.focus) patch(c, { focus: null, back: { start: state.focus, end: Date.now() } });
}
function music(c, action) {
  const songs = require('../songs');
  check(songs.control(c, action).ok, 'کنترل آهنگ انجام نشد.');
  require('../realtime').publish(c, 'songs', songs.view(c));
}
async function mode(c, type) {
  check(!busy.has(c), 'فرمان قبلی در حال اجراست.');
  busy.add(c);
  try {
    const { prefs: p, state: s } = read(c);
    if (type === 'restore' && !s.mode && s.panic) {
      patch(c, { panic: false });
      return;
    }
    if (type === 'panic') {
      if (s.panic) return;
      patch(c, { panic: true });
      if (p.telegram) telegram(c, 'حالت نجات پخش فعال شد. وضعیت OBS را بررسی کن.');
      if (p.notice)
        require('../bot')
          .say(c, p.notice)
          .catch(() => patch(c, { deliveryError: Date.now() }));
    }
    if (type !== 'restore' && type !== 'panic') check(!s.panic, 'حالت نجات فعال است.');
    if (type !== 'restore') check(!s.mode || type === 'panic', 'ابتدا به حالت قبلی برگردید.');
    const scene = type === 'panic' ? p.safe : p[type];
    if (type === 'panic' && !scene && !p.mic && p.pauseMusic && !s.mode) {
      const song = require('../songs').view(c);
      if (song.current && !song.paused) {
        patch(c, { mode: { type, song: song.current.id } });
        music(c, 'pause');
      }
    }
    if (type === 'restore' && s.mode && !s.mode.scene && !s.mode.source) {
      if (s.mode.song && require('../songs').view(c).current?.id === s.mode.song) music(c, 'resume');
      patch(c, { mode: null, panic: false });
      return;
    }
    if (type !== 'restore' && !scene && !(type === 'panic' && p.mic)) {
      check(type === 'panic', 'در تنظیمات نام صحنه را ثبت کنید.');
      return;
    }
    if (type === 'restore') check(s.mode, 'چیزی برای بازگرداندن نیست.');
    const inv = await obs.request(c, { type: 'inventory' });
    check(Array.isArray(inv?.scenes), 'رابط مرورگر OBS را متصل کنید.');
    let saved = s.mode;
    if (type === 'restore') {
      if (saved.scene) await obs.request(c, { type: 'scene', scene: saved.scene });
      if (saved.source) await obs.request(c, { type: 'mute', source: saved.source, on: saved.muted });
      if (saved.song && require('../songs').view(c).current?.id === saved.song) music(c, 'resume');
      patch(c, { mode: null, panic: false });
      return;
    }
    const source = p.mic && ['panic', 'brb'].includes(type) ? p.mic : '';
    const mic = [...(inv.items || []), ...(inv.mixer || [])].find((r) => r.name === source);
    const song = p.pauseMusic ? require('../songs').view(c) : null;
    const next = { ...saved, type, at: Date.now(), scene: saved?.scene || inv.scene };
    if (source && typeof mic?.mute === 'boolean' && !next.source)
      Object.assign(next, { source, muted: mic.mute });
    if (song?.current && !song.paused) next.song = song.current.id;
    patch(c, { mode: next });
    const errors = [];
    if (next.song) music(c, 'pause');
    if (source) {
      if (typeof mic?.mute !== 'boolean') errors.push('میکروفون پیدا نشد');
      else
        await obs
          .request(c, { type: 'mute', source, on: true })
          .catch(() => errors.push('قطع میکروفون تأیید نشد'));
    }
    if (scene)
      await obs.request(c, { type: 'scene', scene }).catch(() => errors.push('تغییر صحنه تأیید نشد'));

    check(!errors.length, errors.join('، '));
  } finally {
    busy.delete(c);
  }
}
function health(c, m, last, now = Date.now()) {
  const { prefs: p } = read(c);
  if (p.autoFocus && p.game && m.scene && last?.scene !== m.scene) {
    if (m.scene === p.game) focus(c, true);
    else if (last?.scene === p.game) focus(c, false);
  }
  const mic = m.inputs?.find((i) => i.name === p.mic);
  const quiet = mic && (mic.muted || mic.silent || mic.zero);
  const quietAt = quiet && m.live ? last?.quietAt || now : 0;
  const brbAt = m.scene && m.scene === p.brb && m.live ? last?.brbAt || now : 0;
  Object.assign(m, { quietAt, brbAt });
  if (!p.guard) return;
  const alerts = [];
  if (m.warning) alerts.push(m.warning);
  if (quietAt && now - quietAt > 45000 && !brbAt && !read(c).state.panic)
    alerts.push(mic.muted ? 'میکروفون بسته مانده' : 'سیگنال میکروفون را بررسی کن');
  if (brbAt && now - brbAt > 600000) alerts.push('بیش از ده دقیقه در استراحت هستی');
  if (m.disk != null && m.disk < 1024) alerts.push('کمتر از یک گیگابایت فضای ضبط باقی مانده');
  const st = require('../stream').snapshot(c);
  if (m.live && m.duration > 60000 && !st.is_live)
    alerts.push('OBS در حال پخش است ولی کانال آنلاین دیده نمی‌شود');
  m.alerts = alerts;
}
function status(c) {
  const o = obs.status(c),
    p = read(c).prefs;
  const st = require('../stream').snapshot(c);
  const settings = require('../channels').getSettings(c);
  const ch = get('SELECT chatroom_id FROM channels WHERE id=?', c);
  const chat = require('../kick-chat').isSubscribed(c, ch?.chatroom_id);
  const hb = require('../heartbeat').statusOf(c).status;
  const alerts = [...(o.metrics?.alerts || [])];
  if (p.guard && st.is_live) {
    if (!chat && hb === 'error') alerts.push('دریافت چت و رویدادها را بررسی کن');
    if (!o.metrics) alerts.push('دادهٔ سلامت OBS دریافت نشده');
    for (const x of issues(
      all(
        'SELECT sender_id,content FROM chat_messages WHERE channel_id=? AND created_at>? AND flagged=0 AND deleted=0 ORDER BY created_at DESC LIMIT 200',
        c,
        Date.now() - 90000,
      ),
    ))
      alerts.push('چند گزارش دربارهٔ ' + x.label);
  }
  const mic = o.metrics?.inputs?.find((i) => i.name === p.mic);
  return {
    alerts,
    delay: require('../flows/health').delay(c),
    checks: {
      'اتصال OBS': o.connected,
      'دادهٔ سلامت': !!o.metrics,
      'میکروفون انتخابی': mic ? !mic.muted && !mic.zero && !mic.silent : null,
      'مدیر بودن ربات': settings.bot_mod_status === 'verified',
      'دریافت چت': chat ? true : hb === 'error' ? false : null,
      'اتصال تلگرام': !!require('../telegram').chatOf(c),
      'اتصال حمایت': !!(require('../donofa').hasKey(c) || require('../reymit').hasToken(c)),
    },
    live: st.is_live,
    scene: o.metrics?.scene,
  };
}
async function execute(c, r) {
  const e = r.extra;
  if (e.action === 'scene') await obs.request(c, { type: 'scene', scene: e.value });
  else if (e.action === 'title') await require('../stream').setTitle(c, e.value);
  else if (e.action === 'queue') require('../engagement').setQueueOpen(c, true, r.title);
  else if (e.action === 'flow') {
    const current = get(
      "SELECT updated FROM flows WHERE channel=? AND id=? AND kind='manual' AND enabled=1",
      c,
      e.flow,
    );
    check(current?.updated === e.version, 'فلوی برنامه تغییر کرده است. دوباره زمان‌بندی کن.');
    const result = require('../flows/inputs').press(c, { id: e.flow, key: 'show-' + r.id });
    check(result.run, 'اتوماسیون اجرا نشد.');
  } else if (e.action === 'raffle') {
    const a = require('../raffles-polls');
    check(!a.activeRaffle(c), 'قرعه‌کشی دیگری باز است.');
    a.createRaffle(c, { title: r.title, keyword: e.value || 'شرکت' });
  }
}
async function cue(c, id) {
  const r = card(c, id);
  check(['cue', 'profile'].includes(r.kind) && ['open', 'failed'].includes(r.status));
  check(!read(c).state.panic, 'حالت نجات فعال است.');
  change(c, id, 'running');
  try {
    if (r.kind === 'profile') {
      if (r.extra.scene) await obs.request(c, { type: 'scene', scene: r.extra.scene });
      if (r.extra.gameId) await require('../stream').setCategory(c, r.extra.gameId, r.extra.category);
      if (r.extra.streamTitle) await require('../stream').setTitle(c, r.extra.streamTitle);
    } else await execute(c, r);
    change(c, id, r.kind === 'profile' ? 'open' : 'done', { ...r.extra, ran: Date.now() });
  } catch (e) {
    change(c, id, 'failed');
    throw e;
  }
}
function endVote(c, id, stop = false) {
  const r = card(c, id);
  check(r.kind === 'vote' && r.status === 'open');
  const poll = require('../raffles-polls').closePoll(c, r.extra.poll);
  const sorted = poll.options.slice().sort((a, b) => b.votes - a.votes);
  const winner = !stop && sorted[0].votes > sorted[1].votes ? sorted[0] : null;
  change(c, id, 'done', {
    ...r.extra,
    winner: winner?.label || (stop ? 'متوقف شد' : 'بدون برنده'),
    votes: poll.total_votes,
  });
  if (!poll.already_closed && winner && r.extra.flows?.[winner.index - 1] && !read(c).state.panic) {
    const f = r.extra.flows[winner.index - 1];
    const current = get(
      "SELECT spec FROM flows WHERE channel=? AND id=? AND enabled=1 AND kind='manual'",
      c,
      f.id,
    );
    if (current?.spec === f.spec) require('../flows/inputs').press(c, { id: f.id, key: 'vote-' + id });
  }
}
function tick(now = Date.now()) {
  const due = all(
    "SELECT * FROM assistant_cards WHERE status='open' AND due>0 AND due<=? AND kind IN ('vote','cue','report','calendar','collab','promise','sponsor') ORDER BY due LIMIT 100",
    now,
  );
  for (const row of due) {
    const c = row.channel,
      r = card(c, row.id),
      p = read(c).prefs;
    try {
      if (r.kind === 'vote') {
        endVote(c, r.id, now - r.due > 60000);
        continue;
      }
      if (r.kind === 'report') {
        change(c, r.id, 'done');
        if (
          !require('../stream').snapshot(c).is_live &&
          require('../channels').getSettings(c).telegram_preferences?.notifyStreamOffline !== false
        )
          require('../telegram')
            .sendNightReport(c)
            .catch(() => patch(c, { deliveryError: now }));
        continue;
      }
      if (r.kind === 'cue' && r.extra.auto && now - r.due < 60000 && !read(c).state.panic) {
        cue(c, r.id).catch(() => {});
        continue;
      }
      run(
        'UPDATE assistant_cards SET due=NULL,extra=? WHERE id=?',
        JSON.stringify({ ...r.extra, at: r.due }),
        r.id,
      );
      if (['calendar', 'collab'].includes(r.kind)) {
        if (canShare(c)) for (const x of all('SELECT channel FROM assistant_reminders WHERE card=?', r.id))
          telegram(x.channel, 'زمان پخش رسید · ' + clean(r.title));
        change(c, r.id, 'done', { ...r.extra, at: r.due });
      } else if (p.telegram) telegram(c, 'یادآوری پاتوق · ' + r.title);
    } catch {
      change(c, r.id, 'failed');
    }
  }
}
function checkLive() {
  for (const { channel: c } of all(
    "SELECT channel FROM assistant_state WHERE json_extract(prefs,'$.guard')=1 OR json_extract(prefs,'$.autoClip')=1",
  )) {
    const { prefs: p, state: s } = read(c);
    const now = Date.now(),
      alerts = status(c).alerts;
    if (p.guard && p.telegram && alerts.length && now - (s.warnAt || 0) > 300000) {
      patch(c, { warnAt: now });
      telegram(c, alerts.join('\n'));
    }
    if (!p.autoClip || !require('../stream').snapshot(c).is_live || now - (s.clipAt || 0) < 90000) continue;
    const x = get(
      'SELECT count(*) n,count(distinct sender_id) users FROM chat_messages WHERE channel_id=? AND deleted=0 AND flagged=0 AND created_at>?',
      c,
      now - 20000,
    );
    const baseline =
      get(
        'SELECT count(*) n FROM chat_messages WHERE channel_id=? AND created_at BETWEEN ? AND ?',
        c,
        now - 140000,
        now - 20000,
      ).n / 6;
    if (x.users >= 4 && x.n >= Math.max(10, baseline * 2)) {
      patch(c, { clipAt: now });
      replay(c, 'اوج گفت‌وگو').catch(() => patch(c, { clipFailed: now }));
    }
  }
}
async function replay(c, label) {
  check(!read(c).state.panic, 'حالت نجات فعال است.');
  const start = require('../stream').snapshot(c).started_at,
    now = Date.now();
  run(
    'INSERT INTO clip_moments(channel_id,label,offset_sec,created_at) VALUES(?,?,?,?)',
    c,
    label,
    start ? Math.max(0, Math.floor((now - start) / 1000)) : null,
    now,
  );
  await obs.request(c, { type: 'saveReplay' });
}
function boundary(c, live) {
  const previous = read(c);
  if (live && (previous.state.focus || previous.state.back)) patch(c, { focus: null, back: null });
  if (!previous.prefs.recover) return false;
  if (!live) {
    patch(c, { back: null, focus: null });
    add(c, 'report', 'گزارش پایان پخش', Date.now() + 300000);
    return true;
  }
  const pending = run(
    "UPDATE assistant_cards SET status='cancelled' WHERE channel=? AND kind='report' AND status='open'",
    c,
  );
  const s = session(c);
  if (
    pending.changes &&
    s?.canJoin &&
    s.started_at - get('SELECT ended_at FROM stream_sessions WHERE id=?', s.previous).ended_at <= 300000
  ) {
    join(c, s.id);
    return true;
  }
  return false;
}
function start() {
  setInterval(() => run('DELETE FROM assistant_marks WHERE until<?', Date.now()), 3600000).unref();
  run("UPDATE assistant_cards SET status='failed' WHERE status='running'");
  setInterval(() => {
    try {
      tick();
    } catch {
      console.warn('assistant schedule unavailable');
    }
  }, 4000).unref();
  setInterval(() => {
    try {
      checkLive();
    } catch {
      console.warn('assistant monitor unavailable');
    }
  }, 15000).unref();
}
module.exports = { mode, focus, health, status, cue, endVote, tick, replay, boundary, start };
