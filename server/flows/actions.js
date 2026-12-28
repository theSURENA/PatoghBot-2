const db = require('../db');
const { check, string, integer } = require('./model');
const { httpError } = require('../errors');
const overlay = require('../redeem-actions');
const { getSettings, isFeatureEnabled } = require('../channels');
const { randomBytes } = require('node:crypto');
const controls = ['scene', 'source', 'filter', 'volume', 'mute', 'record', 'hotkey', 'saveReplay', 'obsText'];
const external = (a) =>
  [...controls, 'tts', 'chat', 'telegram', 'title', 'game', 'queue', 'webhook'].includes(a.type);
const handles = (a) =>
  ['sound', 'image', 'gif', 'text', 'raffle', 'poll', 'flow', 'skip', 'pause','resume'].includes(a.type);
db.exec(`CREATE TABLE IF NOT EXISTS flow_audio(id TEXT PRIMARY KEY,channel INT,created INT,data BLOB);
CREATE INDEX IF NOT EXISTS flow_audio_age ON flow_audio(created);`);
function validate(a) {
  check(handles(a) || external(a), 'عملیات شناخته نشد.');
  const t = a.type;
  if (['chat', 'telegram', 'text', 'tts', 'title', 'queue', 'obsText', 'raffle', 'poll', 'game'].includes(t))
    check(string(a.text, 1000), 'متن مرحله را وارد کنید.');
  if (['scene', 'source'].includes(t)) check(string(a.scene, 120), 'نام صحنه لازم است.');
  if (['source', 'filter', 'volume', 'mute', 'obsText'].includes(t))
    check(string(a.source, 120), 'نام منبع لازم است.');
  if (['source', 'filter', 'mute', 'record', 'flow'].includes(t)) check(typeof a.on === 'boolean');
  if (t === 'flow') check(integer(a.id, 1));
  if (t === 'game') check(integer(a.id, 1, 1e9));
  if (t === 'hotkey') check(string(a.name,200));
  if (t === 'volume') check(integer(a.volume, 0, 100));
  if (t === 'filter') check(string(a.filter, 120));
  if (t === 'tts') check(integer(a.minimum ?? 0, 0, 1e12));
  if (t === 'poll')
    check(
      Array.isArray(a.options) &&
        a.options.length >= 2 &&
        a.options.length <= 6 &&
        a.options.every((x) => string(x, 80)),
      'دو تا شش گزینه لازم است.',
    );
  if (t === 'raffle') check(string(a.keyword, 30));
  if (['sound', 'image', 'gif'].includes(t)) media(a);
  if (t === 'webhook') {
    check(string(a.url, 600) && string(a.body, 4000));
    overlay.validateWebhookUrl(a.url);
    try {
      check(JSON.parse(a.body)?.constructor === Object);
    } catch {
      check(false, 'بدنه باید یک شیء JSON باشد.');
    }
  }
}
function media(a) {
  const builtin = a.type === 'sound' && overlay.BUILTIN_SOUNDS.includes(a.url);
  if (!builtin) check(string(a.url, 600) && a.url.startsWith('https://'), 'نشانی امن رسانه لازم است.');
  return overlay.validateConfig({
    steps: [
      {
        type: a.type === 'gif' ? 'image' : a.type,
        source: { kind: builtin ? 'builtin' : 'url', value: a.url },
      },
    ],
  });
}
function render(text, e) {
  return String(text || '').replace(/\{(name|amount|message|count|viewers|reward)\}/g, (_, k) => {
    const v = e[k] ?? '';
    return (
      (k === 'amount' && e.approximate ? 'حدود ' : '') +
      (typeof v === 'number' ? v.toLocaleString('fa-IR') : v)
    );
  });
}
function choose(a) {
  if (a.type === 'random') return choose(a.choices[Math.floor(Math.random() * a.choices.length)]);
  if (a.type !== 'chat') return a;
  const texts = a.text
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);
  return { ...a, text: texts[Math.floor(Math.random() * texts.length)] };
}
function describe(a, e) {
  if (a.type === 'tts') checkSpeech(render(a.text, e), e, a);
  return render(a.text, e) || a.scene || a.source || a.delta || a.seconds || a.type;
}
function queue(c, config, text) {
  const result = overlay.queueRun(c, { config, ctx: { input: text || '', reward: 'اتوماسیون' } });
  check(result?.status === 'queued', 'صف پخش در دسترس نیست.');
  return 'در صف اورلی · پخش تأیید نشده';
}
function allowed(c, feature) {
  check(isFeatureEnabled(getSettings(c), feature), 'این بخش برای کانال فعال نیست.');
}
function local(row, p, a) {
  const c = row.channel,
    text = render(a.text, p.e);
  switch (a.type) {
    case 'sound':
    case 'gif':
    case 'image':
      return queue(c, media(a));
    case 'text':
      return queue(c, overlay.validateConfig({ steps: [{ type: 'text', template: '{input}' }] }), text);
    case 'flow':
      check(
        a.id !== row.id &&
          db.prepare('UPDATE flows SET enabled=? WHERE id=? AND channel=?').run(+a.on, a.id, c).changes,
        'فلوی مقصد پیدا نشد.',
      );
      break;
    case 'raffle':
    case 'poll': {
      allowed(c, 'raffles_polls');
      const game = require('../raffles-polls');
      if (a.type === 'raffle') {
        check(!game.activeRaffle(c), 'قرعه‌کشی دیگری باز است.');
        game.createRaffle(c, { title: text, keyword: a.keyword });
      } else {
        check(!game.activePoll(c), 'نظرسنجی دیگری باز است.');
        game.createPoll(c, { question: text, options: a.options });
      }
      break;
    }
    case 'resume':
    case 'skip':
    case 'pause': {
      allowed(c, 'song_queue');
      const songs = require('../songs');
      check(songs.view(c).current, 'آهنگی در حال پخش نیست.');
      check(songs.control(c, a.type).ok);
      require('../realtime').publish(c, 'songs', songs.view(c));
      break;
    }
  }
}
function synthesize(text) {
  return new Promise((resolve, reject) => {
    const proc = require('node:child_process').execFile(
      'espeak-ng',
      ['-v', 'fa', '-s', '145', '--stdout', '--stdin'],
      { encoding: 'buffer', timeout: 6000, maxBuffer: 3000000 },
      (err, audio) => {
        if (err || audio.length < 100 || audio.toString('ascii', 0, 4) !== 'RIFF')
          return reject(httpError(409, 'ساخت صدای فارسی ممکن نشد. نصب صدای فارسی را بررسی کنید.'));
        audio.writeUInt32LE(audio.length - 8, 4);
        audio.writeUInt32LE(audio.length - 44, 40);
        resolve(audio);
      },
    );
    proc.stdin.on('error', () => {});
    proc.stdin.end(text.replace(/[\[\]<>]/g, ' ').slice(0, 200));
  });
}
function checkSpeech(text, e, a) {
  check(text.trim() && (e.amount || 0) >= (a.minimum || 0), 'حداقل مبلغ یا متن گفتار تأمین نشد.');
}
async function speech(c, text, e, a) {
  checkSpeech(text, e, a);
  const free = () =>
    check(
      !db.prepare('SELECT 1 FROM flow_audio WHERE channel=? AND created>?').get(c, Date.now() - 15000),
      'فاصلهٔ گفتار فارسی حداقل ۱۵ ثانیه است.',
    );
  free();
  const data = await synthesize(require('../assistant/store').speak(c,text));
  return db.transaction(() => {
    free();
    const id = randomBytes(16).toString('hex');
    db.prepare('INSERT INTO flow_audio VALUES(?,?,?,?)').run(id, c, Date.now(), data);
    const config = overlay.validateConfig({
      steps: [
        {
          type: 'sound',
          source: { kind: 'upload', value: id },
          duration_ms: Math.ceil(data.length / 44.1) + 200,
        },
      ],
    });
    return queue(c, config);
  })();
}
// Interpolate values after parsing JSON, never in raw JSON or a destination.
function bodyFor(a, e) {
  return JSON.stringify(JSON.parse(a.body, (_, v) => (typeof v === 'string' ? render(v, e) : v)));
}
function webhook(a, e, key) {
  const url = overlay.validateWebhookUrl(a.url);
  const ip = require('ipaddr.js');
  return new Promise((resolve, reject) => {
    const req = require('node:https').request(
      url,
      {
        method: 'POST',
        agent: false,
        family: 4,
        signal: AbortSignal.timeout(6000),
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
        lookup: (host, opts, cb) =>
          require('node:dns').lookup(host, { family: 4 }, (err, address) => {
            if (err || ip.parse(address).range() !== 'unicast' || address.startsWith('168.63.129.'))
              return cb(Error('Unavailable host'));
            cb(null, address, 4);
          }),
      },
      (res) => {
        res.destroy();
        if (res.statusCode >= 200 && res.statusCode < 300) resolve();
        else reject(httpError(409, 'وب‌هوک پاسخ موفق نداد.'));
      },
    );
    req.on('error', () => reject(httpError(409, 'ارتباط با وب‌هوک برقرار نشد.')));
    req.end(bodyFor(a, e));
  });
}
async function send(c, e, a, key) {
  const text = render(a.text, e);
  if (controls.includes(a.type)) return require('./obs').request(c, { ...a, text });
  switch (a.type) {
    case 'tts':
      return speech(c, text, e, a);
    case 'chat':
      await require('../bot').say(c, text);
      break;
    case 'telegram':
      await require('../telegram').sendFlow(c, text);
      break;
    case 'title':
      await require('../stream').setTitle(c, text);
      break;
    case 'game':
      await require('../stream').setCategory(c, a.id, text);
      break;
    case 'queue': {
      allowed(c, 'song_queue');
      const songs = require('../songs');
      const result = await songs.requestSong(c, text, e.name || 'پاتوق', { source: 'chat' });
      check(result.ok, result.message || 'درخواست آهنگ پذیرفته نشد.');
      require('../realtime').publish(c, 'songs', songs.view(c));
      break;
    }
    case 'webhook':
      await webhook(a, e, key);
      break;
    default:
      check(false);
  }
}
module.exports = { send, external, handles, local, validate, render, choose, describe, bodyFor, synthesize };
