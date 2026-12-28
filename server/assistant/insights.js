const { read, get, all, run, check } = require('./store');
const { createHash } = require('node:crypto');
const day = 86400000;
function session(c) {
  const s = get('SELECT * FROM stream_sessions WHERE channel_id=? ORDER BY id DESC LIMIT 1', c);
  if (!s) return null;
  const link = get('SELECT root,gap FROM assistant_links WHERE channel=? AND session=?', c, s.id);
  const prev = get(
    'SELECT * FROM stream_sessions WHERE channel_id=? AND id<? ORDER BY id DESC LIMIT 1',
    c,
    s.id,
  );
  const gap = s.started_at - prev?.ended_at;
  return {
    ...s,
    from: link?.root || s.started_at,
    gap: link?.gap || 0,
    canJoin: !link && !!prev?.ended_at && gap >= 0 && gap <= 900000,
    previous: prev?.id,
  };
}
function join(c, sid) {
  const s = session(c);
  check(s?.canJoin && s.id === sid, 'جلسهٔ قابل اتصال پیدا نشد.');
  const prev = get(
    'SELECT started_at,ended_at,root,gap FROM stream_sessions LEFT JOIN assistant_links ON session=id WHERE id=? AND channel_id=?',
    s.previous,
    c,
  );
  run(
    'INSERT INTO assistant_links VALUES(?,?,?,?)',
    c,
    s.id,
    prev.root || prev.started_at,
    (prev.gap || 0) + s.started_at - prev.ended_at,
  );
  return session(c);
}
function report(c, from, to, viewer = 0) {
  const args = [c, from, to];
  const group = viewer ? ' AND sender_id=?' : '';
  const chats = get(
    'SELECT count(*) messages,count(distinct sender_id) people FROM chat_messages WHERE channel_id=? AND created_at BETWEEN ? AND ? AND deleted=0' +
      group,
    ...args,
    ...(viewer ? [viewer] : []),
  );
  const streams = get(
    `SELECT count(*) streams,coalesce(sum(max(0,min(coalesce(ended_at,?),?)-max(started_at,?))),0) duration,max(peak_viewers) peak FROM stream_sessions s WHERE channel_id=? AND started_at<=? AND coalesce(ended_at,?)>=? ${viewer ? ' AND EXISTS(SELECT 1 FROM session_participants p WHERE p.session_id=s.id AND kick_user_id=?)' : ''}`,
    to,
    to,
    from,
    c,
    to,
    to,
    from,
    ...(viewer ? [viewer] : []),
  );
  const wins = get(
    'SELECT count(*) n FROM raffles WHERE channel_id=? AND ended_at BETWEEN ? AND ?' +
      (viewer ? ' AND winner_id=?' : ' AND winner_id IS NOT NULL'),
    ...args,
    ...(viewer ? [viewer] : []),
  ).n;
  const clips = get(
    'SELECT count(*) n FROM clip_moments WHERE channel_id=? AND created_at BETWEEN ? AND ?',
    ...args,
  ).n;
  const follows = get(
    "SELECT count(*) n FROM events WHERE channel_id=? AND created_at BETWEEN ? AND ? AND type='follow'",
    ...args,
  ).n;
  return { ...chats, ...streams, wins, clips, follows };
}
function viewer(c, id) {
  check(Number.isSafeInteger(id) && id > 0);
  check(
    !get('SELECT 1 FROM assistant_private WHERE channel=? AND viewer=?', c, id),
    'کارت این بیننده پنهان شده است.',
  );
  const r = get(
    'SELECT username,first_seen,last_seen,watch_minutes,points,streak_days FROM users WHERE channel_id=? AND kick_user_id=?',
    c,
    id,
  );
  check(r, 'هنوز سابقه‌ای برای این بیننده ثبت نشده است.');
  return {
    ...r,
    ...report(c, 0, Date.now(), id),
    predictions: get(
      "SELECT count(*) n FROM prediction_bets b JOIN predictions p ON p.id=b.prediction_id WHERE b.channel_id=? AND b.kick_user_id=? AND b.payout>0 AND p.status='resolved'",
      c,
      id,
    ).n,
  };
}
const key = (t) => createHash('sha256').update(t).digest('hex').slice(0, 20);
function questions(rows) {
  const groups = new Map();
  for (const r of rows) {
    if (
      !/[?؟]|^(چرا|کی |چطور|چجور|کجا|چقدر|چند|ایا |آیا |میشه|mishe|chera|koja|chetor)/i.test(r.content.trim())
    )
      continue;
    const canon = r.content
      .toLowerCase()
      .replace(/ي/g, 'ی')
      .replace(/ك/g, 'ک')
      .replace(/[\s\p{P}\u200c]/gu, '');
    if (!canon) continue;
    const x = groups.get(canon) || {
      text: r.content,
      at: r.created_at,
      id: r.id,
      uid: r.sender_id,
      name: r.username,
      ids: new Set(),
    };
    x.ids.add(r.sender_id);
    groups.set(canon, x);
  }
  return [...groups]
    .map(([k, { ids, ...r }]) => ({ ...r, ref: 'q:' + key(k + ':' + r.id), count: ids.size }))
    .sort((a, b) => b.count - a.count);
}
function issues(rows) {
  const labels = [
    [
      'صدا',
      /اکو|صدا.{0,18}(نیست|قطع|کم|زیاد|خراب|نمیاد|نداری|دوتا)|میوت|mute|echo|seda.{0,14}(nist|ghat|kame|ziad)/i,
    ],
    ['تصویر یا اتصال', /لگ دار|تصویر.{0,15}(فریز|نیست|قطع)|صفحه سیاه|lag dari|freeze/i],
  ];
  return labels
    .map(([label, exp]) => ({
      label,
      count: new Set(rows.filter((r) => exp.test(r.content)).map((r) => r.sender_id)).size,
    }))
    .filter((x) => x.count >= 2);
}
function insights(c, finance = true) {
  const s = session(c),
    { state } = read(c),
    now = Date.now();
  const from = state.focus || state.back?.start || s?.from || now - 3600000;
  const to = state.focus ? now : state.back?.end || s?.ended_at || now;
  const args = [c, from, to];
  const rows = all(
    'SELECT id,sender_id,username,content,created_at FROM chat_messages WHERE channel_id=? AND created_at BETWEEN ? AND ? AND deleted=0 AND flagged=0 AND is_command=0 ORDER BY created_at DESC LIMIT 3000',
    ...args,
  );
  const bins = new Map();
  for (const r of rows) {
    const at = Math.floor((r.created_at - from) / 20000) * 20000 + from;
    const x = bins.get(at) || { at, n: 0, laugh: 0, users: new Set() };
    x.n++;
    x.users.add(r.sender_id);
    if (/😂|🤣|خ{3}|هاها|lol|lmao/i.test(r.content)) x.laugh++;
    bins.set(at, x);
  }
  const avg = rows.length / Math.max(1, (to - Math.max(from, rows.at(-1)?.created_at || from)) / 20000);
  const spikes = [...bins.values()]
    .filter((x) => x.users.size >= 3 && (x.laugh >= 3 || x.n >= Math.max(6, avg * 2)))
    .sort((a, b) => b.n - a.n)
    .slice(0, 8)
    .map((x) => ({ at: x.at, label: x.laugh >= 3 ? 'خندهٔ چت' : 'اوج گفتگو', count: x.n }));
  const marks = all(
    'SELECT created_at at,label,offset_sec offset FROM clip_moments WHERE channel_id=? AND created_at BETWEEN ? AND ? ORDER BY id DESC LIMIT 60',
    ...args,
  );
  const pending = new Map(
    all('SELECT ref,until FROM assistant_marks WHERE channel=? AND until>?', c, now).map((r) => [
      r.ref,
      r.until,
    ]),
  );
  const open = (r) => !pending.has(r.ref) || pending.get(r.ref) < now;
  const queue = questions(rows).filter(open);
  const money = finance
    ? all(
        'SELECT id,donor,amount,message,created_at at FROM donations WHERE channel_id=? AND created_at BETWEEN ? AND ? ORDER BY created_at DESC LIMIT 200',
        ...args,
      )
    : [];
  const gifts = all(
    "SELECT id,username donor,amount,type,created_at at FROM events WHERE channel_id=? AND created_at BETWEEN ? AND ? AND type IN ('gift','sub','raid','renew','kicks') ORDER BY id DESC LIMIT 100",
    ...args,
  );
  const thanks = [...money, ...gifts]
    .map((r) => ({ ...r, ref: (r.type ? 'e:' : 'd:') + r.id }))
    .filter(open)
    .sort((a, b) => b.at - a.at);
  const moments = [...marks, ...spikes]
    .sort((a, b) => b.at - a.at)
    .map((r) => ({ ...r, offset: r.offset ?? Math.max(0, Math.floor((r.at - (s?.from || from)) / 1000)) }));
  const coach = [];
  if (rows.length >= 10) {
    const firstHalf = rows.filter((x) => x.created_at < (from + to) / 2).length;
    const secondHalf = rows.length - firstHalf;
    if (Math.max(firstHalf, secondHalf) > 1.3 * Math.min(firstHalf, secondHalf) && rows.length < 3000)
      coach.push(
        'نیمهٔ ' +
          (firstHalf > secondHalf ? 'اول' : 'دوم') +
          ' این بازه پیام بیشتری داشت (' +
          firstHalf +
          ' در برابر ' +
          secondHalf +
          '). محتوای آن بخش را برای برنامهٔ بعد مرور کن.',
      );
  }
  if (queue.length) coach.push(queue.length + ' سؤال باز مانده. از پرتکرارترین سؤال شروع کن.');
  if (spikes.length)
    coach.push(
      'اوج گفت‌وگو در یک بازهٔ ۲۰ ثانیه‌ای با ' +
        spikes[0].count +
        ' پیام ثبت شد. این بخش را برای تدوین مرور کن.',
    );
  if (thanks.length) coach.push(thanks.length + ' مورد برای تشکر در صف مانده.');
  if (!coach.length) coach.push('برای پیشنهاد دقیق‌تر، چند لحظه را در پخش بعدی نشان کن.');
  return {
    session: s,
    from,
    to,
    messages: rows.length,
    capped: rows.length === 3000,
    questions: queue.slice(0, 60),
    thanks,
    issues: issues(rows),
    moments,
    coach,
    summary: s ? report(c, s.from, s.ended_at || now) : null,
  };
}
function wrapped(c, days, uid = 0) {
  check([30, 365].includes(days));
  const end = Date.now(),
    start = end - days * day;
  const stats = report(c, start, end, uid);
  if (uid) {
    const v = viewer(c, uid);
    return { days, streams: stats.streams, messages: stats.messages, wins: stats.wins, first: v.first_seen };
  }
  return { days, ...stats };
}
module.exports = { session, join, report, viewer, issues, insights, wrapped, questions };
