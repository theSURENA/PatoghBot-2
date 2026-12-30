'use strict';
const { createHash, randomBytes, randomUUID } = require('node:crypto');
const { Router } = require('express');
const db = require('./db');
const { httpError } = require('./errors');
const { rateLimit } = require('./ratelimit');
const { seal, open, sealingActive } = require('./secrets');
const { migrate } = require('./widget-migration');
const { createQueue, testEvent } = require('./widget-queue');
const { isDeepStrictEqual } = require('node:util');
const { registry, settings, resolveLayer } = require('../public/widget-engine/registry.mjs');

const feature_flags = Object.freeze({ enforcePlans: false });
const hash = (token) => createHash('sha256').update(token).digest('hex');
const studio = Router();
const source = Router();
const listeners = new Map();
// ACK records the start of playback. Keep 500ms free after a 3s test.
const displayMs = 3000;
const intervalMs = 500;
let queue;
const { accepts, alerts, familyOf, playbackRule } = require('../public/widget-engine/catalog.mjs');
const { bus, makeEvent } = require('./widget-events');
const { sampleForWidget } = require('../public/widget-samples/fixtures.mjs');
const aggregate = new Set(['W05', 'W08', 'W17', 'W21', 'W22', 'W35']);
const queued = new Set(['W01', 'W02', 'W04']);
const windows = new Map();
const lastVoices = new Map();
const feeds = new Set(['W06', 'W07', 'W23', 'W24', 'W25']);
function remember(id, event) {
  // Never retain chat, private message text or a test event in the feed.
  const { message, ...safe } = event;
  if (event.kind === 'song') safe.message = message;
  const result = db
    .prepare('INSERT OR IGNORE INTO widget_history(source,event_id,payload) VALUES(?,?,?)')
    .run(id, event.id, JSON.stringify(safe));
  if (result.changes)
    db.prepare(
      'DELETE FROM widget_history WHERE source=? AND seq NOT IN (SELECT seq FROM widget_history WHERE source=? ORDER BY seq DESC LIMIT 30)',
    ).run(id, id);
  return result.changes;
}
function historyFor(id) {
  return db
    .prepare('SELECT payload FROM widget_history WHERE source=? ORDER BY seq DESC LIMIT 30')
    .all(id)
    .map((row) => JSON.parse(row.payload));
}
function inheritedTheme(channel) {
  const profile = read(channel, 'W45');
  return profile && !profile.deleted_at ? JSON.parse(profile.config).theme : 'inherit';
}
function refreshProfile(channel) {
  const theme = inheritedTheme(channel);
  for (const row of db
    .prepare('SELECT id,config FROM widget_sources WHERE channel_id=? AND deleted_at IS NULL')
    .all(channel)) {
    if (listeners.has(row.id) && JSON.parse(row.config).theme === 'inherit')
      publish(row.id, { type: 'profile', theme });
  }
}
function liveConfig(row) {
  const config = settings(row.kind, JSON.parse(row.config));
  if (row.kind !== 'scene') return config;
  config.layers = config.layers.map((layer) => {
    const child = read(row.channel_id, layer.kind);
    if (child?.deleted_at) return { ...layer, hidden: true, config: settings(layer.kind) };
    return resolveLayer(layer,child && JSON.parse(child.config));
  });
  return config;
}
function sceneTotals(row) {
  if (row.kind !== 'scene') return {};
  return Object.fromEntries(
    db
      .prepare('SELECT id,kind FROM widget_sources WHERE channel_id=? AND deleted_at IS NULL')
      .all(row.channel_id)
      .filter(
        (r) =>
          aggregate.has(familyOf(r.kind)) &&
          JSON.parse(row.config).layers.some((l) => l.kind === r.kind && !l.hidden),
      )
      .map((r) => [r.kind, total(r.id)]),
  );
}
function refreshScene(row) {
  if (row.kind === 'scene') return;
  const scene = read(row.channel_id, 'scene');
  if (!scene || scene.deleted_at || !JSON.parse(scene.config).layers.some((l) => l.kind === row.kind)) return;
  publish(scene.id, {
    type: 'layers',
    config: liveConfig(scene),
    totals: sceneTotals(scene),
    interaction: interaction(scene),
  });
}
function interaction(row) {
  const { kind, channel_id: id } = row;
  if (kind === 'W10') {
    const source = read(id, kind);
    if (!source || source.deleted_at) return null;
    const config = settings(kind, JSON.parse(source.config));
    const { prefs, state } = require('./assistant/store').read(id);
    if (!config.enabled || config.options.pin || config.options.keyword || prefs.privacy || state.panic) return null;
    const pin = db.prepare(`SELECT content FROM chat_messages WHERE channel_id=? AND pinned=1
      AND widget_chat_public=1 AND deleted=0 AND flagged=0 ORDER BY created_at DESC LIMIT 1`).get(id);
    return pin ? { message: filtered(config, { kind: 'chat', message: pin.content }).message } : null;
  }
  if (kind === 'W06') {
    const source = read(id, kind);
    return source && !source.deleted_at
      ? require('./widget-labels').labels(id, settings(kind, JSON.parse(source.config)).options)
      : null;
  }
  if (kind === 'W19') {
    const poll = require('./raffles-polls').listPolls(id, 1)[0];
    return poll
      ? {
          question: poll.question,
          status: poll.status,
          choices: poll.options.map(({ label, votes, percent }) => ({ label, votes, percent })),
        }
      : null;
  }
  if (kind === 'W20') {
    const draw = require('./raffles-polls').listRaffles(id, 1)[0];
    return draw
      ? {
          title: draw.title,
          status: draw.status,
          count: draw.entries_count,
          winner: draw.winner_username || '',
        }
      : null;
  }
  if (kind === 'scene') {
    const states = {};
    for (const l of JSON.parse(row.config).layers)
      if (!l.hidden && ['W06', 'W10', 'W19', 'W20'].includes(l.kind))
        states[l.kind] = interaction({ kind: l.kind, channel_id: id });
    return states;
  }
  return null;
}
bus.on('interaction', (channel, type) => {
  if (!queue) return;
  for (const kind of [type === 'pinned' ? 'W10' : type === 'poll' ? 'W19' : 'W20', 'scene']) {
    const row = read(channel, kind);
    if (row && !row.deleted_at && listeners.has(row.id))
      publish(row.id, { type: 'interaction', value: interaction(row) });
  }
});
function alertCount(channel) {
  const parent = read(channel, 'W01');
  if (!parent || parent.deleted_at) return 0;
  const state = queue.status(parent.id);
  return state.pending + state.sending;
}
function badge(id) {
  const parent = db.prepare("SELECT channel_id FROM widget_sources WHERE id=? AND kind='W01'").get(id);
  if (!parent) return;
  const widget = read(parent.channel_id, 'W03');
  if (widget) publish(widget.id, { type: 'total', value: alertCount(parent.channel_id) });
}
function total(id) {
  return db.prepare('SELECT COALESCE(SUM(value),0) n FROM widget_totals WHERE source=?').get(id).n;
}
function filtered(config, event) {
  const copy = { ...event };
  for (const word of [config.options?.filter, config.rules?.[event.kind]?.wordFilter]
    .join('،')
    .split(/[,،]/)
    .map((w) => w.trim())
    .filter(Boolean))
    copy.message = copy.message.replaceAll(word, '***');
  if (config.rules?.[event.kind]?.hideMessage) copy.message = '';
  return copy;
}
// Backfill only display-oriented chat sources, never command-driven widgets
// or scenes (which can contain interactive command layers). The eligibility
// marker is set at live capture, so pre-migration, pairing, privacy-mode,
// filtered, and bot-only history is not newly exposed by a reconnect.
function recentChat(row, config) {
  if (!['W09','W38'].includes(row.kind) || !config.enabled) return null;
  const {prefs,state}=require('./assistant/store').read(row.channel_id);
  if(state.panic || prefs.privacy) return [];
  const lifetime=Math.max(0,Math.min(600,Number(config.layout?.lifetime)||0));
  const since=Date.now()-(lifetime || 600)*1000;
  const rows=db.prepare(`SELECT id,username,sender_id,content,badges,created_at FROM chat_messages
    WHERE channel_id=? AND widget_chat_public=1 AND deleted=0 AND flagged=0 AND created_at>=?
    ORDER BY created_at DESC,rowid DESC LIMIT 100`).all(row.channel_id,since);
  const topChatterId=require('./bot').topChatterOf(row.channel_id);
  const {guestFields}=require('./streamer-directory');
  const {getChannel,isKnownStreamer}=require('./channels');
  const ownerSlug=getChannel(row.channel_id)?.slug||'';
  const guests=new Map();
  return rows.map(r=>{
    let badges=[];
    try{badges=JSON.parse(r.badges||'[]').map(b=>String(typeof b==='string'?b:b?.type||''));}catch{}
    const key=r.sender_id+':'+r.username;
    if(!guests.has(key))guests.set(key,guestFields(r.username,{senderId:r.sender_id,ownerId:row.channel_id,ownerSlug,knownStreamer:isKnownStreamer(r.sender_id,r.username)}).guest_streamer);
    const guestStreamer=guests.get(key)===true;
    // Stored display badges may contain a directory-derived broadcaster. It
    // is not the broadcaster of this channel, nor a moderation entitlement.
    if(guestStreamer)badges=badges.filter(b=>b!=='broadcaster');
    return makeEvent(row.channel_id,'chat',r.id,{uid:r.sender_id,name:r.username,message:r.content,badges,guestStreamer,topChatterId},r.created_at,prefs);
  }).filter(event=>event && accepts(row.kind,config,event)).slice(0,30).map(event=>filtered(config,event));
}
function duration(kind, config, event) {
  if (!event || event.source === 'test') return displayMs;
  if (kind === 'scene')
    return Math.max(
      displayMs,
      ...config.layers
        .filter((l) => !l.hidden && accepts(l.kind, l.config, event))
        .map((l) => duration(l.kind, l.config, event)),
    );
  const rule = playbackRule(kind, config, event);
  return rule ? (rule.duration + (rule.delay || 0)) * 1000 : displayMs;
}
let installed = false;
bus.on('event', (channel, event) => {
  if (!installed) {
    if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name='widget_alert_links'").get()) return;
    installed = true;
  }
  if (!queue) queue = createQueue(db, { gap: displayMs + intervalMs });
  const chat = event.kind === 'chat';
  const reviewDonation = event.kind === 'donation' && require('./assistant/store').read(channel).prefs.review;
  const rows = db
    .prepare(
      "SELECT id,kind,config,channel_id FROM widget_sources WHERE channel_id=? AND deleted_at IS NULL AND kind!='W00' AND (?=0 OR kind IN ('W08','W09','W10','W11','W16','W19','W20','W27','W34','W38','scene'))",
    )
    .all(channel, Number(chat));
  for (const row of rows) {
    const { id, kind } = row;
    if (chat && !listeners.has(id) && !['W08', 'W11'].includes(kind)) continue;
    if(chat && event.displayOnly && !['W09','W38'].includes(kind))continue;
    const c = kind === 'scene' ? liveConfig(row) : settings(kind, JSON.parse(row.config));
    if (!accepts(kind, c, event)) continue;
    if (chat && kind === 'W08') {
      const now = Date.now();
      if ((windows.get(id) || 0) > now) continue;
      windows.set(id, now + c.options.cooldown * 1000);
    }
    // Never relay a supporter's private note to a chat source or skip review.
    const tipInChat = !chat && ['W09','W38'].includes(kind);
    if (tipInChat && reviewDonation) continue;
    let safe = filtered(c, tipInChat ? {...event,message:''} : event);
    if (reviewDonation && !queued.has(kind) && kind !== 'scene') safe = { ...safe, message: '' };
    if (kind === 'scene')
      for (const layer of c.layers)
        if (!layer.hidden && accepts(layer.kind, layer.config, event)) safe = filtered(layer.config, safe);
    if (kind === 'W04' && c.options.cooldown) {
      const key = hash(id + event.actor.displayName),
        now = Date.now();
      if (lastVoices.get(key) > now) continue;
      for (const [k, until] of lastVoices) if (until <= now) lastVoices.delete(k);
      lastVoices.set(key, now + c.options.cooldown * 1000);
    }
    if (kind === 'W06' && c.options.label !== 'رویدادهای اخیر') {
      for (const item of [row, read(channel, 'scene')])
        if (item && !item.deleted_at && listeners.has(item.id))
          publish(item.id, { type: 'interaction', value: interaction(item) });
      continue;
    }
    if (feeds.has(kind) && !remember(id, safe)) continue;
    const group = familyOf(kind);
    if (aggregate.has(group)) {
      const amount =
        group === 'W17'
          ? event.kind === 'donation'
            ? event.amount.value * c.options.extra
            : event.kind === 'follow'
              ? c.options.addFollow
              : event.kind === 'platform_currency'
                ? c.options.addCurrency
                : c.options.addSub * (event.kind === 'giftsub_bulk' ? event.count : 1)
          : ['W05', 'W22', 'W35'].includes(group)
            ? (event.amount?.value ??
              (group === 'W05' && ['platform_currency', 'points_redeem'].includes(event.kind)
                ? event.count
                : 1))
            : 1;
      const result = db
        .prepare('INSERT OR IGNORE INTO widget_totals VALUES (?,?,?)')
        .run(id, event.id, amount);
      if (result.changes) {
        const value = total(id);
        publish(id, { type: 'total', value });
        const scene = read(channel, 'scene');
        if (
          scene &&
          !scene.deleted_at &&
          JSON.parse(scene.config).layers.some((l) => l.kind === kind && !l.hidden)
        )
          publish(scene.id, { type: 'layerTotal', kind, value });
      }
    } else if (queued.has(kind) || (kind === 'scene' && Object.hasOwn(alerts, event.kind))) {
      if (c.options?.offline && liveState(channel).live === false) continue;
      if (c.options?.rateLimit) {
        const recent = (windows.get(id) || []).filter((t) => t > Date.now() - 60000);
        if (recent.length >= c.options.rateLimit) continue;
        windows.set(id, [...recent, Date.now()]);
      }
      const review = reviewDonation ||
        c.rules?.[safe.kind]?.review ||
        c.layers?.some((l) => !l.hidden && l.config.rules?.[safe.kind]?.review);
      if (!queue.enqueue(id, safe, { review }).duplicate) {
        pump(id);
        badge(id);
      }
    } else publish(id, { type: 'activity', event: safe });
  }
});

bus.on('chatRemoved',(channel,key)=>{
  bus.emit('interaction', channel, 'pinned');
  const event=makeEvent(channel,'chat',key);
  for(const kind of ['W09','W38']){
    const row=read(channel,kind);
    if(row&&!row.deleted_at&&listeners.has(row.id)) publish(row.id,{type:'chatRemove',id:event.id});
  }
});

function ready(req, res, next) {
  res.set('Cache-Control', 'no-store');
  if (!queue) {
    migrate(db);
    queue = createQueue(db, { gap: displayMs + intervalMs });
  }
  next();
}

function send(res, data) {
  if (!res.destroyed && !res.writableEnded && !res.write('data: ' + JSON.stringify(data) + '\n\n')) {
    // A stalled client reconnects to the authoritative snapshot, not a growing buffer.
    if (res.writableLength > 128 * 1024) res.destroy();
  }
}
function publish(id, data) {
  for (const res of listeners.get(id) || []) {
    send(res, data);
    if (data.type === 'revoked') res.end();
  }
  if (data.type === 'revoked') listeners.delete(id);
}
function liveState(channel) {
  const state = db.prepare('SELECT is_live,updated_at FROM live_state WHERE channel_id=?').get(channel);
  return state ? { live: !!state.is_live, at: state.updated_at } : { live: null };
}
function status(id) {
  const row = db.prepare('SELECT last_seen,channel_id,kind FROM widget_sources WHERE id=?').get(id);
  const queueId = row.kind === 'W03' ? read(row.channel_id, 'W01')?.id || id : id;
  return {
    connected: !!listeners.get(id)?.size,
    lastSeen: row.last_seen,
    queue: { ...queue.status(queueId), playing: queue.waitMs(queueId) > intervalMs },
    stream: liveState(row.channel_id),
    total: total(id),
    waiting: db
      .prepare(
        "SELECT seq,payload FROM widget_queue_events WHERE widget_id=? AND status='review' ORDER BY seq LIMIT 10",
      )
      .all(queueId)
      .map((r) => {
        const event = JSON.parse(r.payload);
        return { seq: r.seq, kind: event.kind, message: event.message || '', name: event.actor.displayName };
      }),
  };
}
function view(row) {
  return {
    id: row.id,
    kind: row.kind,
    revision: row.revision,
    config: settings(row.kind, JSON.parse(row.config)),
    deletedAt: row.deleted_at,
    updatedAt: row.updated_at,
    hasLink: !!row.token_hash,
    copyable: !!row.sealed_link && sealingActive(),
    feature_flags,
    inherited: inheritedTheme(row.channel_id),
    ...status(row.id),
  };
}

const read = (channel, kind) =>
  db.prepare('SELECT * FROM widget_sources WHERE channel_id=? AND kind=?').get(channel, kind);
studio.use((req, res, next) => {
  if (req.role !== 'owner' && req.role !== 'admin') throw httpError(403, 'این بخش فقط برای صاحب کانال است.');
  if (req.method !== 'GET' && (!req.is('application/json') || req.get('X-Patogh-Widget') !== '1'))
    throw httpError(400, 'درخواست معتبر نیست.');
  next();
});
// Profile copies include only validated configuration. Tokens, media handles,
// audience data, private snippets and service state never leave their account.
function portable(kind, config) {
  const clean = settings(kind, config, true);
  clean.customJs = '';
  clean.customCss = '';
  delete clean.layout.artwork;
  for (const rule of [...Object.values(clean.rules || {}), ...(clean.options?.variants || [])]) {
    rule.media = '';
    rule.audio = '';
  }
  for (const layer of clean.layers || []) layer.config = portable(layer.kind, layer.config);
  return clean;
}
studio.get('/profiles/export', ready, (req, res) => {
  const rows = db
    .prepare('SELECT kind,config FROM widget_sources WHERE channel_id=? AND deleted_at IS NULL ORDER BY kind')
    .all(req.channel.id);
  const widgets = rows
    .filter((r) => registry.has(r.kind))
    .map((r) => ({ kind: r.kind, config: portable(r.kind, settings(r.kind, JSON.parse(r.config))) }));
  res.json({ version: 1, widgets });
});
studio.post('/profiles/import', ready, (req, res) => {
  const { widgets, version } = req.body || {};
  if (version !== 1 || !Array.isArray(widgets) || widgets.length > registry.size || !widgets.length)
    throw httpError(400, 'پروندهٔ پروفایل معتبر نیست.');
  const added = [],
    kept = [];
  let rows;
  try {
    rows = widgets.map(({ kind, config }) => ({ kind, config: portable(kind, config) }));
    if (new Set(rows.map((w) => w.kind)).size !== rows.length) throw Error();
  } catch {
    throw httpError(400, 'پروفایل با تنظیمات پشتیبانی‌شده هم‌خوان نیست.');
  }
  const insert = db.prepare(
    'INSERT INTO widget_sources(id,channel_id,kind,config,revision,updated_at) VALUES(?,?,?,?,1,?)',
  );
  db.transaction(() => {
    for (const { kind, config } of rows) {
      // Never replace a live, deleted or unpublished source on a profile transfer.
      if (read(req.channel.id, kind)) {
        kept.push(kind);
        continue;
      }
      insert.run(randomUUID(), req.channel.id, kind, JSON.stringify(config), Date.now());
      added.push(kind);
    }
  }).immediate();
  if (added.includes('W45')) refreshProfile(req.channel.id);
  res.json({ added, kept });
});
// Listing saved editor configurations is distinct from connection health.
// Opening an editor initializes a source, but must not be reported as saved.
studio.get('/library', ready, (req, res) => {
  const rows = db.prepare(
    'SELECT id,kind,config,revision,updated_at,deleted_at,token_hash FROM widget_sources WHERE channel_id=? ORDER BY updated_at DESC',
  ).all(req.channel.id);
  res.json({items: rows.filter(row => registry.has(row.kind)).map(row => {
    const config = settings(row.kind, JSON.parse(row.config));
    return {
      id: row.id, kind: row.kind, theme: config.theme, revision: row.revision, updatedAt: row.updated_at,
      deletedAt: row.deleted_at, enabled: config.enabled, linked: !!row.token_hash,
      saved: row.revision > 1 || !isDeepStrictEqual(config, settings(row.kind)) || !!row.token_hash,
    };
  })});
});
studio.get('/diagnostics/health', ready, (req, res) => {
  const rows = db
    .prepare(
      `SELECT id,kind,last_seen,token_hash,
       (SELECT MAX(finished_at) FROM widget_queue_events
        WHERE widget_id=widget_sources.id AND status='played') AS last_played_at
       FROM widget_sources WHERE channel_id=? AND deleted_at IS NULL`,
    )
    .all(req.channel.id);
  res.json({
    items: rows.map((row) => ({
      kind: row.kind,
      connected: !!listeners.get(row.id)?.size,
      linked: !!row.token_hash,
      lastSeen: row.last_seen,
      lastPlayedAt: row.last_played_at,
      queue: queue.status(row.id),
    })),
  });
});
studio.use(
  '/:kind',
  (req, res, next) => {
    const { kind } = req.params;
    if (!registry.has(kind)) throw httpError(404, 'ویجت پیدا نشد.');
    next();
  },
  ready,
  (req, res, next) => {
    const { kind } = req.params;
    const channel = req.channel.id;
    if (req.method === 'POST' && req.path === '/open') {
      db.prepare(
        `INSERT INTO widget_sources(id,channel_id,kind,revision,config,updated_at)
      VALUES (?,?,?,1,?,?) ON CONFLICT(channel_id,kind) DO NOTHING`,
      ).run(randomUUID(), channel, kind, JSON.stringify(settings(kind)), Date.now());
    }
    const row = read(channel, kind);
    if (!row) throw httpError(404, 'ویجت پیدا نشد.');
    if (row.deleted_at && !['/', '/open', '/restore'].includes(req.path))
      throw httpError(410, 'ویجت حذف شده است.');
    req.widget = row;
    next();
  },
);
studio.post('/:kind/open', (req, res) => res.json(view(req.widget)));
studio.get('/:kind', (req, res) => res.json(view(req.widget)));
studio.get('/:kind/status', (req, res) =>
  res.json({ ...status(req.widget.id), revision: req.widget.revision }),
);
studio.get('/:kind/history', (req, res) => {
  const versions = db
    .prepare('SELECT * FROM widget_versions WHERE source_id=? ORDER BY revision DESC LIMIT 20')
    .all(req.widget.id);
  res.json({
    versions: versions.map((v) => ({
      revision: v.revision,
      at: v.at,
      config: settings(req.widget.kind, JSON.parse(v.config)),
    })),
  });
});

function checkRevision(req) {
  if (req.body.revision !== req.widget.revision)
    throw httpError(409, 'نسخهٔ دیگری ذخیره شده است. تغییرات را بررسی کنید.');
}
studio.post('/:kind/save', (req, res) => {
  checkRevision(req);
  const row = req.widget;
  let config;
  try {
    const incoming=req.body.config??null;
    // Older open dashboard tabs omit the additive canvas setting. Preserve
    // the current saved placement unless the client explicitly edits it.
    const desired=incoming && typeof incoming==='object' && !Array.isArray(incoming) &&
      !Object.hasOwn(incoming,'canvasPlacement')
      ? {...incoming,canvasPlacement:settings(row.kind,JSON.parse(row.config)).canvasPlacement}
      : incoming;
    config = settings(row.kind, desired, true);
  } catch {
    throw httpError(400, 'مقدار تنظیمات معتبر نیست. متن و اندازه‌ها را بررسی کنید.');
  }
  const checkMedia = (cfg) => {
    const artwork = cfg.layout?.artwork;
    if (artwork && artwork!=='none' && !db
        .prepare("SELECT 1 FROM redeem_media WHERE id=? AND channel_id=? AND kind='image'")
        .get(artwork.slice(6),req.channel.id))
      throw httpError(400, 'تصویر به این حساب تعلق ندارد. آن را دوباره انتخاب کنید.');
    for (const rule of [...Object.values(cfg.rules || {}), ...(cfg.options?.variants || [])]) {
      const [kind, id] = rule.media.split(':');
      for (const [media, type] of [
        [id, kind],
        [rule.audio, 'sound'],
      ]) {
        if (
          media &&
          !db
            .prepare('SELECT 1 FROM redeem_media WHERE id=? AND channel_id=? AND kind=?')
            .get(media, req.channel.id, type)
        )
          throw httpError(400, 'فایل به این حساب تعلق ندارد. آن را دوباره انتخاب کنید.');
      }
    }
  };
  checkMedia(config);
  for (const layer of config.layers || []) checkMedia(layer.config);
  const previous = JSON.parse(row.config);
  const patch = Object.fromEntries(Object.entries(config).filter(([k, v]) => !isDeepStrictEqual(previous[k], v)));
  db.transaction(() => {
    // A draft can outlive incoming events from the old source. New clients
    // supply the baseline they saw; reject a stale switch instead of mixing
    // incompatible units or modifying a config behind the readback check.
    if (row.kind.startsWith('W05') && previous.options?.source!==config.options.source &&
        config.options.source!=='دستی' && Object.hasOwn(req.body,'goalExpectedTotal')) {
      if (!Number.isSafeInteger(req.body.goalExpectedTotal) || req.body.goalExpectedTotal!==config.options.baseline ||
          req.body.goalExpectedTotal!==total(row.id))
        throw httpError(409,'در زمان ویرایش مقدار منبع قبلی تغییر کرده است. در زبانهٔ داده، شروع دوبارهٔ هدف را انتخاب و مجدداً ذخیره کنید.');
    }
    if (row.kind === 'scene') {
      const create = db.prepare(
        'INSERT INTO widget_sources(id,channel_id,kind,config,revision,updated_at) VALUES(?,?,?,?,1,?) ON CONFLICT(channel_id,kind) DO NOTHING',
      );
      for (const layer of config.layers)
        create.run(randomUUID(), row.channel_id, layer.kind, JSON.stringify(layer.config), Date.now());
    }
    db.prepare('INSERT INTO widget_versions VALUES (?,?,?,?)').run(
      row.id,
      row.revision,
      row.config,
      row.updated_at,
    );
    db.prepare(
      'DELETE FROM widget_versions WHERE source_id=? AND revision NOT IN (SELECT revision FROM widget_versions WHERE source_id=? ORDER BY revision DESC LIMIT 20)',
    ).run(row.id, row.id);
    const result = db
      .prepare(
        'UPDATE widget_sources SET config=?,revision=revision+1,updated_at=? WHERE id=? AND revision=?',
      )
      .run(JSON.stringify(config), Date.now(), row.id, row.revision);
    if (!result.changes) throw httpError(409, 'نسخه تغییر کرده است.');
  }).immediate();
  const revision = row.revision + 1;
  if (
    row.kind === 'W31' &&
    (!config.enabled ||
      ['guestLink', 'guestTokenTTL', 'guestCanClear'].some(
        (k) => config.options[k] !== previous.options?.[k],
      ))
  )
    revokeInk(row.channel_id);
  if (row.kind === 'W45') refreshProfile(row.channel_id);
  if (row.kind === 'scene') {
    const scene = read(row.channel_id, row.kind);
    publish(row.id, {
      type: 'snapshot',
      kind: 'scene',
      revision,
      config: liveConfig(scene),
      totals: sceneTotals(scene),
      interaction: interaction(scene),
    });
  } else {
    publish(row.id, { type: 'patch', revision, patch });
    if (row.kind === 'W06' || row.kind === 'W10') publish(row.id, { type: 'interaction', value: interaction(row) });
    refreshScene(row);
  }
  if (row.kind !== 'W45' && previous.theme !== config.theme && config.theme === 'inherit')
    publish(row.id, { type: 'profile', theme: inheritedTheme(row.channel_id) });
  if (config.enabled && !previous.enabled) pump(row.id);
  res.json({ revision });
});

for (const action of ['delete', 'restore']) {
  studio.post('/:kind/' + action, (req, res) => {
    checkRevision(req);
    const row = req.widget;
    if ((action === 'restore') !== !!row.deleted_at) throw httpError(409, 'وضعیت ویجت تغییر کرده است.');
    db.prepare('UPDATE widget_sources SET deleted_at=?,revision=revision+1,updated_at=? WHERE id=?').run(
      action === 'delete' ? Date.now() : null,
      Date.now(),
      row.id,
    );
    if (row.kind === 'W31') revokeInk(row.channel_id);
    if (action === 'delete') publish(row.id, { type: 'revoked' });
    refreshScene(row);
    if (row.kind === 'W45') refreshProfile(row.channel_id);
    res.json(view(read(req.channel.id, row.kind)));
  });
}

studio.post('/W01/filtered-link', (req, res) => {
  const { event, confirmed } = req.body;
  if (!Object.hasOwn(alerts, event)) throw httpError(400, 'رویداد معتبر نیست.');
  const id = req.widget.id;
  const prev = db.prepare('SELECT * FROM widget_alert_links WHERE source=? AND kind=?').get(id, event);
  if (prev && confirmed !== true) {
    if (!sealingActive() || !prev.sealed_link) throw httpError(409, 'برای کپی دوباره لینک را بچرخانید.');
    return res.json({ url: '/widget-engine/#' + open(prev.sealed_link) });
  }
  const token = randomBytes(32).toString('base64url');
  db.prepare(
    'INSERT INTO widget_alert_links VALUES (?,?,?,?) ON CONFLICT(source,kind) DO UPDATE SET token_hash=excluded.token_hash,sealed_link=excluded.sealed_link',
  ).run(id, event, hash(token), sealingActive() ? seal(token) : null);
  for (const client of listeners.get(id) || [])
    if (client.filterKind === event) {
      send(client, { type: 'revoked' });
      client.end();
    }
  res.json({ url: '/widget-engine/#' + token });
});
function issue(row) {
  const token = randomBytes(32).toString('base64url');
  db.prepare('UPDATE widget_sources SET token_hash=?,sealed_link=?,last_seen=NULL WHERE id=?').run(
    hash(token),
    sealingActive() ? seal(token) : null,
    row.id,
  );
  for (const client of listeners.get(row.id) || [])
    if (!client.filterKind) {
      send(client, { type: 'revoked' });
      client.end();
    }
  return token;
}
// The fragment stays off the HTTP request line. Never store a plaintext copy,
// even on an installation without a configured sealing key.
studio.post('/:kind/link', (req, res) => {
  const row = req.widget;
  if (row.token_hash && (!row.sealed_link || !sealingActive()))
    throw httpError(409, 'کپی دوباره در دسترس نیست. برای دریافت لینک تازه، لینک را بچرخانید.');
  res.json({ url: '/widget-engine/#' + (row.token_hash ? open(row.sealed_link) : issue(row)) });
});
studio.post('/:kind/rotate', (req, res) => {
  if (req.body.confirmed !== true) throw httpError(400, 'تغییر لینک نیاز به تأیید دارد.');
  res.json({ url: '/widget-engine/#' + issue(req.widget) });
});

function pump(id, only) {
  const clients = listeners.get(id);
  if (!clients?.size) return;
  const row = db.prepare('SELECT config,channel_id FROM widget_sources WHERE id=? AND deleted_at IS NULL').get(id);
  if (!row || !JSON.parse(row.config).enabled || require('./assistant/store').read(row.channel_id).state.panic) return;
  const filters = [...clients].map((r) => r.filterKind);
  const item = queue.next(id, filters.every(Boolean) ? filters : null);
  if (!item) return;
  for (const res of only ? [only] : clients) {
    if (res.delivery === item.seq || (res.filterKind && res.filterKind !== item.event.kind)) continue;
    res.delivery = item.seq;
    send(res, { type: 'event', ...item, muted: queue.status(id).muted });
  }
}
studio.post(
  '/:kind/test',
  rateLimit({ windowMs: 60000, max: 60, key: (req) => req.channel.id }),
  (req, res) => {
    if (typeof req.body.id !== 'string' || !/^[a-f0-9-]{36}$/i.test(req.body.id))
      throw httpError(400, 'شناسهٔ تست معتبر نیست.');
    if (!JSON.parse(req.widget.config).enabled) throw httpError(409, 'ابتدا ویجت را فعال کنید.');
    const { id } = req.widget;
    // This route is an explicit user-confirmed delivery test only. Passive
    // gallery/editor previews never call it. Keep the caller's id for dedup.
    const sample = req.widget.kind === 'W00' ? testEvent(req.body.id) : {
      ...sampleForWidget(req.widget.kind, Object.hasOwn(alerts, req.body.event) ? req.body.event : 'follow',
        0, Date.now(), JSON.parse(req.widget.config).options),
      id: req.body.id,
    };
    const item = queue.enqueue(id, sample);
    pump(id);
    res.json({ ...item, ...status(id) });
  },
);
studio.post('/:kind/review', (req, res) => {
  const parent = req.widget.kind === 'W03' ? read(req.channel.id, 'W01') : req.widget;
  if (
    !parent ||
    parent.deleted_at ||
    typeof req.body.approve !== 'boolean' ||
    !Number.isSafeInteger(req.body.seq)
  )
    throw httpError(400, 'درخواست بررسی معتبر نیست.');
  const item = db
    .prepare("SELECT event_id FROM widget_queue_events WHERE widget_id=? AND seq=? AND status='review'")
    .get(parent.id, req.body.seq);
  if (!item) throw httpError(409, 'این رویداد دیگر منتظر نیست.');
  const query = req.body.approve
    ? "UPDATE widget_queue_events SET status='pending'"
    : "UPDATE widget_queue_events SET status='rejected',payload=NULL";
  for (const source of db
    .prepare(
      "SELECT id FROM widget_sources WHERE channel_id=? AND kind IN ('scene','W01') AND deleted_at IS NULL",
    )
    .all(req.channel.id)) {
    const res = db
      .prepare(query + " WHERE widget_id=? AND event_id=? AND status='review'")
      .run(source.id, item.event_id);
    if (res.changes) pump(source.id);
  }
  res.json(status(req.widget.id));
});
studio.post('/:kind/control', (req, res) => {
  const { action, confirmed } = req.body;
  const parent = req.widget.kind === 'W03' ? read(req.channel.id, 'W01') : req.widget;
  if (!parent || parent.deleted_at) throw httpError(404, 'ابتدا آلرت یکپارچه را اضافه کنید.');
  const { id } = parent;
  // Once the renderer has acknowledged, the active item is no longer pending.
  // Skipping it must not also throw away the next event.
  const playing = queue.waitMs(id) > intervalMs;
  if (!(action === 'skip' && playing)) {
    if (
      !['pause', 'resume', 'mute', 'unmute', 'skip', 'replay', 'clear'].includes(action) ||
      !queue.control(id, action, { confirmed })
    )
      throw httpError(400, 'اجرای این فرمان ممکن نیست.');
  }
  if (playing && ['skip', 'clear'].includes(action)) {
    db.prepare('UPDATE widget_queue_state SET last_ack_at=? WHERE widget_id=?').run(
      Date.now() - displayMs,
      id,
    );
    setTimeout(() => pump(id), intervalMs + 1).unref();
  }
  if (['mute', 'unmute'].includes(action)) publish(id, { type: 'mute', muted: action === 'mute' });
  if (['skip', 'clear'].includes(action)) publish(id, { type: 'skip' });
  pump(id);
  badge(id);
  res.json(status(req.widget.id));
});

const revokeInk = require('./widget-ink').installInk({ studio, source, publish, read, ready });
source.use(
  rateLimit({ windowMs: 60000, max: 300 }),
  (req, res, next) => {
    const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.get('authorization') || '')?.[1];
    if (!token) return res.sendStatus(401);
    req.widgetHash = hash(token);
    next();
  },
  ready,
  (req, res, next) => {
    req.widget = db
      .prepare('SELECT * FROM widget_sources WHERE token_hash=? AND deleted_at IS NULL')
      .get(req.widgetHash);
    if (!req.widget) {
      const link = db
        .prepare('SELECT source,kind FROM widget_alert_links WHERE token_hash=?')
        .get(req.widgetHash);
      if (link) {
        req.widget = db
          .prepare("SELECT * FROM widget_sources WHERE id=? AND deleted_at IS NULL AND kind='W01'")
          .get(link.source);
        req.filterKind = link.kind;
      }
    }
    if (!req.widget) return res.status(401).json({ message: 'لینک این ویجت باطل شده است.' });
    next();
  },
);
source.get('/events', (req, res) => {
  const row = req.widget;
  const { id } = row;
  const clients = listeners.get(id) || new Set();
  if (clients.size >= 20) return res.sendStatus(429);
  res.filterKind = req.filterKind;
  clients.add(res);
  listeners.set(id, clients);
  res.set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-store, no-transform',
    'X-Accel-Buffering': 'no',
  });
  const seen = db.prepare('UPDATE widget_sources SET last_seen=? WHERE id=?');
  seen.run(Date.now(), id);
  const currentConfig=liveConfig(row);
  const recentMessages=recentChat(row,currentConfig);
  send(res, {
    type: 'snapshot',
    kind: row.kind,
    revision: row.revision,
    config: currentConfig,
    ...(recentMessages !== null ? { chatRecent: recentMessages } : {}),
    inherited: inheritedTheme(row.channel_id),
    recent:
      feeds.has(row.kind) &&
      !(row.kind === 'W06' && settings('W06', JSON.parse(row.config)).options.label !== 'رویدادهای اخیر')
        ? historyFor(id)
        : [],
    totals: sceneTotals(row),
    interaction: interaction(row),
    stream: liveState(row.channel_id),
    total: row.kind === 'W03' ? alertCount(row.channel_id) : total(row.id),
  });
  pump(id, res);
  function reportPeriod() {
    if (!['scene', 'W06'].includes(row.kind)) return;
    const target = read(row.channel_id, 'W06');
    if (!target || target.deleted_at) return;
    const o = JSON.parse(target.config).options;
    if (o.label && o.label !== 'رویدادهای اخیر')
      return require('./widget-labels').boundary(row.channel_id, o.period);
  }
  let period = reportPeriod();
  const heartbeat = setInterval(() => {
    try {
      const latest = read(row.channel_id, row.kind);
      const activeHash = req.filterKind
        ? db
            .prepare('SELECT token_hash FROM widget_alert_links WHERE source=? AND kind=?')
            .get(id, req.filterKind)?.token_hash
        : latest?.token_hash;
      if (!latest || activeHash !== req.widgetHash || latest.deleted_at) {
        send(res, { type: 'revoked' });
        return res.end();
      }
      const current = reportPeriod();
      if (current !== period) {
        period = current;
        send(res, { type: 'interaction', value: interaction(latest) });
      }
      seen.run(Date.now(), id);
      send(res, { type: 'heartbeat', revision: latest.revision, stream: liveState(row.channel_id) });
      pump(id, res);
    } catch {
      res.end();
    }
  }, 15000);
  res.on('close', () => {
    clearInterval(heartbeat);
    clients.delete(res);
    if (!clients.size && listeners.get(id) === clients) listeners.delete(id);
  });
});
source.post('/ack', (req, res) => {
  const { id } = req.widget;
  const playing = db
    .prepare("SELECT payload FROM widget_queue_events WHERE widget_id=? AND status='sending'")
    .get(id);
  if (req.filterKind && playing && JSON.parse(playing.payload).kind !== req.filterKind)
    return res.sendStatus(403);
  const spacing =
    intervalMs + duration(req.widget.kind, liveConfig(req.widget), playing && JSON.parse(playing.payload));
  if (queue.ack(id, req.body?.seq, spacing)) setTimeout(() => pump(id), queue.waitMs(id) + 1).unref();
  badge(id);
  res.sendStatus(204);
});
module.exports = { studio, source };
