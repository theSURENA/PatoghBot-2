// Channel-points redeem actions (batch 11): per-reward action chain the
// streamer customizes — sound / video / image / GIF / text alert / TTS /
// chat message / webhook — played on the redeem overlay (OBS browser
// source) when a Kick redemption arrives or is approved.
//
// Config JSON shape (version 1) — this is also the widget-engine contract:
// a future widget renderer consumes exactly this shape, so keep it stable.
// {
//   version: 1,
//   trigger: 'arrival' | 'accept',   // play on arrival, or only on accept
//   gap_ms: 800,                     // pause between queued redeems
//   steps: [{
//     id, type: 'sound'|'video'|'image'|'text'|'tts'|'chat'|'webhook',
//     enabled, delay_ms, duration_ms, volume (0..1),
//     position: 'center'|'top'|'bottom'|'top-start'|'top-end'|'bottom-start'|'bottom-end',
//     size: 'sm'|'md'|'lg'|'full',
//     animation_in, animation_out: 'fade'|'slide'|'pop'|'bounce'|'none',
//     source: { kind: 'builtin'|'url'|'upload', value },  // sound/video/image
//     template,                       // text/tts/chat; {user} {reward} {input} {cost}
//                                     // donation GIF (batch 18) also: {name} {amount} {message}
//     style: { font_size, color, outline_color, outline_width, bg },
//     url,                            // webhook target (https, SSRF-guarded)
//   }]
// }
// Rendered run payload (what the overlay polls): { id, gap_ms, reward_title,
// username, steps: [same steps with template resolved to `text`] }.
const crypto = require('crypto');
const dns = require('dns');
const db = require('./db');
const { httpError } = require('./errors');
const { getSettings, isBotEnabled } = require('./channels');
const { log } = require('./log');
const { normalizeDonationAlert } = require('../public/js/donation-alert.mjs');

db.exec(`
CREATE TABLE IF NOT EXISTS channel_points_actions (
  channel_id INTEGER NOT NULL,
  reward_id TEXT NOT NULL,
  config_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (channel_id, reward_id)
);
CREATE TABLE IF NOT EXISTS redeem_action_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id INTEGER NOT NULL,
  redemption_id TEXT NOT NULL DEFAULT '',
  reward_id TEXT NOT NULL DEFAULT '',
  reward_title TEXT NOT NULL DEFAULT '',
  username TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'queued',
  payload_json TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS redeem_action_runs_channel ON redeem_action_runs(channel_id, id);
CREATE TABLE IF NOT EXISTS redeem_media (
  id TEXT PRIMARY KEY,
  channel_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  mime TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  size INTEGER NOT NULL,
  data BLOB NOT NULL,
  created_at INTEGER NOT NULL
);
`);

const TYPES = ['sound', 'video', 'image', 'text', 'tts', 'chat', 'webhook'];
const POSITIONS = ['center', 'top', 'bottom', 'top-start', 'top-end', 'bottom-start', 'bottom-end'];
const SIZES = ['sm', 'md', 'lg', 'full'];
const ANIMS = ['fade', 'slide', 'pop', 'bounce', 'none'];
const BUILTIN_SOUNDS = ['ding', 'pop', 'coin', 'fanfare', 'alert', 'chime'];
const MAX_STEPS = 12;
const MEDIA_CAPS = { image: 2 * 1024 * 1024, sound: 2 * 1024 * 1024, video: 8 * 1024 * 1024 };
const MEDIA_MIMES = {
  image: ['image/png', 'image/jpeg', 'image/gif', 'image/webp'],
  sound: ['audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/mp4', 'audio/webm', 'audio/x-m4a'],
  video: ['video/mp4', 'video/webm'],
};

const clampInt = (v, min, max, dflt) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : dflt;
};
// Percentages in physical (left/top) canvas coordinates; positive bounded box.
function normalizeMediaLayout(layout) {
  if (!layout || typeof layout !== 'object' || !['x','y','width','height'].every(k => typeof layout[k] === 'number' && Number.isFinite(layout[k]))) return null;
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, Math.round(n * 100) / 100));
  const width = clamp(layout.width, 2, 100), height = clamp(layout.height, 2, 100);
  return { x: clamp(layout.x, 0, 100 - width), y: clamp(layout.y, 0, 100 - height), width, height, fit: layout.fit === 'cover' ? 'cover' : 'contain' };
}
const pick = (v, list, dflt) => (list.includes(v) ? v : dflt);
const hexOr = (v, dflt) => (/^#[0-9a-fA-F]{6}$/.test(String(v || '')) ? String(v) : dflt);

function httpsUrl(value, label) {
  const raw = String(value || '').trim().slice(0, 600);
  if (!raw) throw httpError(400, `${label} لازم است`);
  let u;
  try { u = new URL(raw); } catch { throw httpError(400, `${label} معتبر نیست`); }
  if (u.protocol !== 'https:') throw httpError(400, `${label} باید با https شروع شود`);
  return u.toString();
}

// SSRF guard for webhook targets: https only, no credentials, no local /
// private / reserved hostnames or IP literals; DNS answers are checked
// too before the request fires (see assertPublicHost).
function isPrivateIp(ip) {
  const s = String(ip || '').toLowerCase();
  if (s === '::1' || s.startsWith('fe80:') || s.startsWith('fc') || s.startsWith('fd')) return true;
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(s);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
    || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}
function validateWebhookUrl(value) {
  const url = httpsUrl(value, 'آدرس وب‌هوک');
  const u = new URL(url);
  const host = u.hostname.toLowerCase();
  if (u.username || u.password) throw httpError(400, 'آدرس وب‌هوک نباید نام کاربری یا رمز داشته باشد');
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')
    || host.endsWith('.lan') || host.endsWith('.home') || !host.includes('.')) {
    throw httpError(400, 'آدرس وب‌هوک باید یک دامنه‌ی عمومی باشد');
  }
  if (isPrivateIp(host) || /^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    throw httpError(400, 'آدرس وب‌هوک نمی‌تواند IP داخلی یا خصوصی باشد');
  }
  return url;
}
let lookupImpl = (host) => dns.promises.lookup(host, { all: true });
function _setLookupForTest(fn) { lookupImpl = fn || ((host) => dns.promises.lookup(host, { all: true })); }
async function assertPublicHost(url) {
  const host = new URL(url).hostname;
  const answers = await lookupImpl(host);
  for (const a of answers || []) {
    if (isPrivateIp(a.address)) throw new Error('وب‌هوک به آدرس داخلی اشاره می‌کند');
  }
}

function normalizeStep(raw, index) {
  const s = raw && typeof raw === 'object' ? raw : {};
  // Tolerate the SPA editor shape {kind, content, delaySec, durationSec,
  // position:'top-center', animation} alongside the canonical contract —
  // sending editor steps raw used to 400 every action-chain save.
  if (!s.type && s.kind) {
    s.type = s.kind === 'audio' ? 'sound' : s.kind;
    if (s.delay_ms === undefined && s.delaySec !== undefined) s.delay_ms = Number(s.delaySec) * 1000;
    if (s.duration_ms === undefined && s.durationSec !== undefined) s.duration_ms = Number(s.durationSec) * 1000;
    const pos = { 'top-right': 'top-end', 'top-center': 'top', 'top-left': 'top-start', 'bottom-right': 'bottom-end', 'bottom-center': 'bottom', 'bottom-left': 'bottom-start' };
    if (pos[s.position]) s.position = pos[s.position];
    if (!s.animation_in && s.animation) s.animation_in = s.animation === 'glass-bloom' ? 'pop' : s.animation;
    if (['text', 'tts', 'chat'].includes(s.type) && !s.template) s.template = s.content || s.title || '';
    if (s.type === 'webhook' && !s.url) s.url = s.content || '';
    if (['sound', 'video', 'image'].includes(s.type) && !s.source) {
      const v = String(s.content || '').trim();
      s.source = /^https:\/\//.test(v) ? { kind: 'url', value: v }
        : { kind: 'builtin', value: BUILTIN_SOUNDS.includes(v) ? v : 'ding' };
    }
  }
  const type = pick(s.type, TYPES, null);
  if (!type) throw httpError(400, `نوع اکشن شماره ${index + 1} معتبر نیست`);
  const alert = type==='text' ? normalizeDonationAlert(s.style?.alert) : null;
  const step = {
    id: String(s.id || `step-${index + 1}`).slice(0, 40),
    type,
    ...(s.title ? { title: String(s.title).slice(0, 120) } : {}),
    enabled: s.enabled !== false,
    delay_ms: clampInt(s.delay_ms, 0, 30000, 0),
    duration_ms: clampInt(s.duration_ms, 500, 60000, type === 'sound' ? 3000 : 6000),
    volume: Math.min(1, Math.max(0, Number.isFinite(Number(s.volume)) ? Number(s.volume) : 0.9)),
    position: pick(s.position, POSITIONS, 'center'),
    size: pick(s.size, SIZES, 'md'),
    animation_in: pick(s.animation_in, ANIMS, 'pop'),
    animation_out: pick(s.animation_out, ANIMS, 'fade'),
    source: null,
    template: '',
    style: {
      font_size: clampInt(s.style?.font_size, 14, 120, 40),
      color: hexOr(s.style?.color, '#FFFFFF'),
      outline_color: hexOr(s.style?.outline_color, '#0B0D10'),
      outline_width: clampInt(s.style?.outline_width, 0, 12, 3),
      bg: hexOr(s.style?.bg, '#0B0D10'),
      ...(s.style?.font ? {font:pick(s.style.font,['Vazirmatn','Dastkhat','Anton','Tahoma'],'Vazirmatn')} : {}),
      ...(s.style?.weight!=null ? {weight:pick(Number(s.style.weight),[400,700,900],900)} : {}),
      ...(s.style?.line_height!=null ? {line_height:clampInt(Number(s.style.line_height)*10,10,25,15)/10} : {}),
      ...(s.style?.align ? {align:pick(s.style.align,['start','center','end'],'center')} : {}),
      ...(s.style?.transparent===true ? {transparent:true} : {}),
      ...(alert ? {alert} : {}),
    },
    url: '',
  };
  if (['sound','video'].includes(type) && ['auto','manual'].includes(s.duration_mode)) step.duration_mode = s.duration_mode;
  if (['video','image'].includes(type)) {
    const layout = normalizeMediaLayout(s.media_layout);
    if (layout) step.media_layout = layout;
  }
  if (['sound', 'video', 'image'].includes(type)) {
    const kind = pick(s.source?.kind, ['builtin', 'url', 'upload'], type === 'sound' ? 'builtin' : 'url');
    let value = String(s.source?.value || '').trim().slice(0, 600);
    if (kind === 'builtin') {
      if (type !== 'sound') throw httpError(400, 'صدای داخلی فقط برای اکشن صدا است');
      if (!BUILTIN_SOUNDS.includes(value)) throw httpError(400, 'صدای داخلی انتخاب‌شده وجود ندارد');
    } else if (kind === 'url') {
      value = httpsUrl(value, type === 'sound' ? 'لینک صدا' : type === 'video' ? 'لینک ویدئو' : 'لینک عکس');
    } else if (!/^[a-f0-9]{32}$/.test(value)) {
      throw httpError(400, 'فایل آپلودشده معتبر نیست؛ دوباره آپلود کنید');
    }
    step.source = { kind, value };
  }
  if (['text', 'tts', 'chat'].includes(type)) {
    step.template = String(s.template || '').trim().slice(0, 300);
    if (!step.template) throw httpError(400, `متن اکشن شماره ${index + 1} لازم است`);
  }
  if (type === 'webhook') step.url = validateWebhookUrl(s.url);
  return step;
}

function validateConfig(body) {
  const b = body && typeof body === 'object' ? body : {};
  const stepsRaw = Array.isArray(b.steps) ? b.steps : [];
  if (stepsRaw.length > MAX_STEPS) throw httpError(400, `حداکثر ${MAX_STEPS} اکشن برای هر جایزه می‌شود گذاشت`);
  return {
    version: 1,
    trigger: pick(b.trigger, ['arrival', 'accept'], 'arrival'),
    gap_ms: clampInt(b.gap_ms, 0, 10000, 800),
    steps: stepsRaw.map(normalizeStep),
  };
}

const faAmount = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return '';
  return Math.round(n).toLocaleString('en-US').replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]);
};

function renderTemplate(template, ctx = {}) {
  return String(template || '')
    .replaceAll('{user}', String(ctx.user || ctx.name || 'ناشناس'))
    .replaceAll('{name}', String(ctx.name || ctx.user || 'ناشناس'))
    .replaceAll('{reward}', String(ctx.reward || 'جایزه'))
    .replaceAll('{input}', String(ctx.input || ''))
    .replaceAll('{message}', String(ctx.message ?? ctx.input ?? ''))
    .replaceAll('{amount}', ctx.amount != null ? faAmount(ctx.amount) : (ctx.cost != null ? faAmount(ctx.cost) : ''))
    .replaceAll('{cost}', ctx.cost != null ? String(ctx.cost) : '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 500);
}

// Legacy sound mapping (batch 8) migrates into chain step 1: a known
// built-in key becomes a builtin sound step; a free-text key is kept as a
// builtin-named step only when it matches, otherwise a text-less sound
// step is impossible, so it becomes a text alert naming the sound — no,
// honesty: unknown keys were never playable, so they migrate to a sound
// step with the closest builtin and the original key preserved in `legacy`.
function migrateLegacySound(soundKey) {
  if (!soundKey) return null;
  const key = String(soundKey).trim();
  const builtin = BUILTIN_SOUNDS.includes(key) ? key : 'ding';
  return {
    version: 1, trigger: 'arrival', gap_ms: 800,
    steps: [normalizeStep({
      id: 'legacy-sound', type: 'sound', source: { kind: 'builtin', value: builtin },
    }, 0)],
    migrated_from_sound: key,
  };
}

function getAction(channelId, rewardId) {
  const rid = String(rewardId || '').trim().slice(0, 80);
  const row = db.prepare('SELECT config_json FROM channel_points_actions WHERE channel_id = ? AND reward_id = ?')
    .get(channelId, rid);
  if (row) {
    try { return validateConfig(JSON.parse(row.config_json)); } catch { return null; }
  }
  const legacy = db.prepare('SELECT sound_key FROM channel_points_sounds WHERE channel_id = ? AND reward_id = ?')
    .get(channelId, rid);
  return legacy ? migrateLegacySound(legacy.sound_key) : null;
}

function actionsOf(channelId) {
  const out = {};
  for (const row of db.prepare('SELECT reward_id, config_json FROM channel_points_actions WHERE channel_id = ?').all(channelId)) {
    try { out[row.reward_id] = validateConfig(JSON.parse(row.config_json)); } catch { /* skip corrupt */ }
  }
  for (const row of db.prepare('SELECT reward_id, sound_key FROM channel_points_sounds WHERE channel_id = ?').all(channelId)) {
    if (!out[row.reward_id]) out[row.reward_id] = migrateLegacySound(row.sound_key);
  }
  return out;
}

function setAction(channelId, rewardId, body) {
  const rid = String(rewardId || '').trim().slice(0, 80);
  if (!rid) throw httpError(400, 'شناسه‌ی جایزه لازم است');
  if (!Array.isArray(body?.steps)) throw httpError(400, 'فهرست اکشن‌ها لازم است');
  const old = getAction(channelId, rid);
  const config = validateConfig({ trigger: old?.trigger, gap_ms: old?.gap_ms, ...body });
  assertOwnedMedia(channelId, config);
  if (!config.steps.length) {
    db.prepare('DELETE FROM channel_points_actions WHERE channel_id = ? AND reward_id = ?').run(channelId, rid);
    db.prepare('DELETE FROM channel_points_sounds WHERE channel_id = ? AND reward_id = ?').run(channelId, rid);
    return { ...config, cleared: true };
  }
  db.prepare(`INSERT INTO channel_points_actions (channel_id, reward_id, config_json, updated_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(channel_id, reward_id) DO UPDATE SET config_json = excluded.config_json, updated_at = excluded.updated_at`)
    .run(channelId, rid, JSON.stringify(config), Date.now());
  // The chain supersedes the legacy mapping; keep sounds table in sync
  // only as a mirror of a lone builtin sound step (older UI reads it).
  const lone = config.steps.length === 1 && config.steps[0].type === 'sound'
    && config.steps[0].source?.kind === 'builtin' ? config.steps[0].source.value : null;
  if (lone) {
    db.prepare(`INSERT INTO channel_points_sounds (channel_id, reward_id, sound_key, updated_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(channel_id, reward_id) DO UPDATE SET sound_key = excluded.sound_key, updated_at = excluded.updated_at`)
      .run(channelId, rid, lone, Date.now());
  } else {
    db.prepare('DELETE FROM channel_points_sounds WHERE channel_id = ? AND reward_id = ?').run(channelId, rid);
  }
  return config;
}

function deleteAction(channelId, rewardId) {
  db.prepare('DELETE FROM channel_points_actions WHERE channel_id = ? AND reward_id = ?')
    .run(channelId, String(rewardId || '').slice(0, 80));
}

// ---------- media uploads (base64 JSON; caps enforced server-side) ----------
function saveMedia(channelId, body) {
  const kind = pick(body?.kind, ['image', 'sound', 'video'], null);
  if (!kind) throw httpError(400, 'نوع فایل معتبر نیست');
  const mime = String(body?.mime || '').toLowerCase().trim();
  if (!MEDIA_MIMES[kind].includes(mime)) {
    throw httpError(400, kind === 'image' ? 'فقط عکس PNG/JPG/GIF/WebP قبول می‌شود'
      : kind === 'sound' ? 'فقط صدای MP3/OGG/WAV/M4A/WebM قبول می‌شود' : 'فقط ویدئوی MP4/WebM قبول می‌شود');
  }
  const b64 = String(body?.data_base64 || '');
  if (!b64) throw httpError(400, 'فایلی فرستاده نشده است');
  const data = Buffer.from(b64, 'base64');
  if (!data.length) throw httpError(400, 'فایل خالی است');
  if (data.length > MEDIA_CAPS[kind]) {
    throw httpError(400, `حجم فایل زیاد است؛ حداکثر ${Math.round(MEDIA_CAPS[kind] / 1024 / 1024)} مگابایت`);
  }
  const count = db.prepare('SELECT COUNT(*) AS n FROM redeem_media WHERE channel_id = ?').get(channelId).n;
  if (count >= 60) throw httpError(400, 'سقف فایل‌های آپلودی پر شده است (۶۰ فایل)');
  const id = crypto.randomBytes(16).toString('hex');
  db.prepare('INSERT INTO redeem_media (id, channel_id, kind, mime, name, size, data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id, channelId, kind, mime, String(body?.name || '').slice(0, 120), data.length, data, Date.now());
  return { id, kind, mime, name: String(body?.name || '').slice(0, 120), size: data.length, url: `/api/redeem-media/${id}` };
}
function listMedia(channelId) {
  return db.prepare('SELECT id, kind, mime, name, size, created_at FROM redeem_media WHERE channel_id = ? ORDER BY created_at DESC, id').all(channelId);
}
function assertOwnedMedia(channelId, config) {
  for (const step of config.steps || []) {
    const donationRule = step.style?.alert?.config?.rules?.donation;
    if (donationRule) {
      const media = donationRule.media?.split(':');
      const assets = [...(media?.length===2 ? [[media[0],media[1]]] : []), ...(donationRule.audio ? [['sound',donationRule.audio]] : [])];
      for(const [kind,id] of assets) {
        const row=db.prepare('SELECT kind FROM redeem_media WHERE channel_id = ? AND id = ?').get(channelId,id);
        if(!row || row.kind!==kind) throw httpError(400,'فایل آلرت با این کانال سازگار نیست؛ دوباره انتخاب کنید.');
      }
    }
    if (step.source?.kind !== 'upload') continue;
    const row = db.prepare('SELECT kind FROM redeem_media WHERE channel_id = ? AND id = ?').get(channelId, step.source.value);
    if (!row || row.kind !== step.type) throw httpError(400, 'فایل با این اکشن یا کانال سازگار نیست؛ دوباره انتخاب کنید.');
  }
}
function mediaById(id) {
  if (!/^[a-f0-9]{32}$/.test(String(id || ''))) return null;
  return db.prepare('SELECT mime, data FROM redeem_media WHERE id = ?').get(id) || null;
}

// ---------- running a chain ----------
let fetchImpl = (...args) => fetch(...args);
function _setFetchForTest(fn) { fetchImpl = fn || ((...args) => fetch(...args)); }
let sayImpl = null;
function _setSayForTest(fn) { sayImpl = fn; }

async function fireWebhook(step, ctx) {
  await assertPublicHost(step.url);
  const res = await fetchImpl(step.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'PatoghBot-Redeem/1.0' },
    body: JSON.stringify({
      event: ctx.event || 'channel_points.redeem', user: ctx.user, reward: ctx.reward,
      reward_id: ctx.reward_id, input: ctx.input, cost: ctx.cost, at: Date.now(),
      // Donation GIF (batch 18) context; undefined fields drop out of JSON.
      name: ctx.name, amount: ctx.amount, message: ctx.message, source: ctx.source,
    }),
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`وب‌هوک پاسخ ${res.status} داد`);
}

// Queue ordering: runs are rows; the overlay plays them in id order with
// gap_ms between redeems, so simultaneous redeems never overlap. Server
// side-effects (chat/webhook) run in chain order after their delay.
function scheduleSideEffects(channelId, steps, ctx, runId) {
  let at = 0;
  for (const step of steps) {
    at += step.delay_ms;
    if (!['chat', 'webhook'].includes(step.type)) { at += step.duration_ms + (step.type !== 'sound' && step.animation_out !== 'none' ? 320 : 0); continue; }
    const wait = at;
    setTimeout(() => {
      (async () => {
        if (step.type === 'chat') {
          const say = sayImpl || require('./bot').say;
          await say(channelId, step.text, { as: 'bot' });
        } else {
          await fireWebhook(step, ctx);
        }
      })().catch((e) => log('warn', 'redeem-action', `run ${runId} ${step.type}: ${e.message}`, channelId));
    }, wait).unref?.();
    at += 300;
  }
}

// Shared queueing (batch 18): channel-points redeems AND donation GIF
// rules land in the same redeem_action_runs queue, so the one redeem
// overlay plays both in order and they never overlap. Dedupe by
// redemption_id when given; a paused bot records skipped_paused and
// fires no side effects. Returns run summary or null when deduped /
// no enabled steps.
function queueRun(channelId, { config, ctx, redemptionId = '', rewardId = '', rewardTitle, username } = {}) {
  if (!config || !config.steps?.some((s) => s.enabled)) return null;
  const rid = String(redemptionId || '');
  if (rid) {
    const done = db.prepare(
      "SELECT id FROM redeem_action_runs WHERE channel_id = ? AND redemption_id = ? AND status IN ('queued','skipped_paused')",
    ).get(channelId, rid);
    if (done) return null;
  }
  const title = rewardTitle || ctx.reward || 'جایزه';
  const user = username || ctx.user || 'ناشناس';
  const {prefs,state}=require('./assistant/store').read(channelId);
  const paused = state.panic || !isBotEnabled(getSettings(channelId)) || (prefs.review && ctx.event==='donation.gif');
  const steps = config.steps.filter((s) => s.enabled).map((s) => ({
    ...s,
    text: ['text', 'tts', 'chat'].includes(s.type) ? renderTemplate(s.template, ctx) : '',
    media_url: s.source?.kind === 'upload' ? `/api/redeem-media/${s.source.value}` : null,
  }));
  const payload = {
    version: 1, gap_ms: config.gap_ms, reward_id: rewardId,
    reward_title: title, username: user, input: ctx.input || '', cost: ctx.cost ?? null,
    donor: ctx.name || null, amount: ctx.amount ?? null,
    message: ctx.message ?? null, source: ctx.source || null,
    steps: steps.filter((s) => !['chat', 'webhook'].includes(s.type)),
  };
  const info = db.prepare(`INSERT INTO redeem_action_runs
      (channel_id, redemption_id, reward_id, reward_title, username, status, payload_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(channelId, rid, rewardId, title, user,
      paused ? 'skipped_paused' : 'queued', JSON.stringify(payload), Date.now());
  const runId = Number(info.lastInsertRowid);
  if (!paused) scheduleSideEffects(channelId, steps, ctx, runId);
  return { run_id: runId, status: paused ? 'skipped_paused' : 'queued', steps: steps.length };
}

// redemption: { id, reward_id, reward_title, username, input, status, cost }
// event: 'arrival' | 'accept'. Returns run summary or null when no chain /
// trigger mismatch / already ran.
function runForRedemption(channelId, redemption, event = 'arrival') {
  const rewardId = String(redemption?.reward_id || '');
  if (!rewardId) return null;
  const config = getAction(channelId, rewardId);
  if (!config || !config.steps.some((s) => s.enabled)) return null;
  if (config.trigger === 'accept' && event !== 'accept') return null;
  const ctx = {
    user: redemption.username || 'ناشناس',
    reward: redemption.reward_title || 'جایزه',
    reward_id: rewardId,
    input: redemption.input || '',
    cost: redemption.cost ?? null,
  };
  return queueRun(channelId, {
    config, ctx, redemptionId: String(redemption.id || ''),
    rewardId, rewardTitle: ctx.reward, username: ctx.user,
  });
}

function testRun(channelId, rewardId, rewardTitle) {
  const config = getAction(channelId, rewardId);
  if (!config || !config.steps.length) throw httpError(400, 'اول اکشن‌ها را ذخیره کنید، بعد تست بفرستید');
  return runForRedemption(channelId, {
    id: `test-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
    reward_id: rewardId, reward_title: rewardTitle || 'جایزه‌ی آزمایشی',
    username: 'بیننده‌ی نمونه', input: 'متن نمونه‌ی بیننده', status: 'accepted', cost: null,
  }, 'accept');
}

function recentRuns(channelId, limit = 20) {
  return db.prepare('SELECT id, redemption_id, reward_id, reward_title, username, status, created_at FROM redeem_action_runs WHERE channel_id = ? ORDER BY id DESC LIMIT ?')
    .all(channelId, limit);
}

// Overlay poll slice: fresh queued runs after cursor (old backfill never pops).
function runsAfter(channelId, cursor, freshSince) {
  const {state}=require('./assistant/store').read(channelId);
  const max = db.prepare('SELECT COALESCE(MAX(id), 0) AS id FROM redeem_action_runs WHERE channel_id = ?').get(channelId).id;
  if (state.panic || cursor === null) return { runs: [], cursor: max };
  const rows = db.prepare(`SELECT id, payload_json, created_at FROM redeem_action_runs
    WHERE channel_id = ? AND id > ? AND status = 'queued' ORDER BY id LIMIT 20`).all(channelId, cursor);
  const runs = rows.filter((r) => r.created_at >= freshSince).map((r) => {
    let payload = {};
    try { payload = JSON.parse(r.payload_json); } catch { /* empty */ }
    return { run_id: r.id, ...payload };
  });
  return { runs, cursor: rows.at(-1)?.id ?? cursor };
}

module.exports = {
  TYPES, POSITIONS, SIZES, ANIMS, BUILTIN_SOUNDS, MAX_STEPS, MEDIA_CAPS,
  validateConfig, validateWebhookUrl, isPrivateIp, renderTemplate,
  migrateLegacySound, getAction, actionsOf, setAction, deleteAction,
  saveMedia, listMedia, assertOwnedMedia, mediaById, runForRedemption, testRun, recentRuns, runsAfter,
  queueRun, scheduleSideEffects,
  _setFetchForTest, _setLookupForTest, _setSayForTest,
};
