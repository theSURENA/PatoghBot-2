const db = require('./db');
const {httpError} = require('./errors');
const {effectivePlanId, grantPro} = require('./plans');
const directory = require('./streamer-directory');
const knownBots = require('./known-bots');
const {getSettings,isBotEnabled} = require('./channels');

db.exec(`
CREATE TABLE IF NOT EXISTS automations (
 id INTEGER PRIMARY KEY, channel_id INTEGER NOT NULL, trigger TEXT NOT NULL,
 minimum INTEGER NOT NULL, cooldown INTEGER NOT NULL, live_only INTEGER NOT NULL,
 message TEXT NOT NULL, enabled INTEGER NOT NULL, last_run INTEGER DEFAULT 0,
 outcome TEXT DEFAULT '', action TEXT NOT NULL DEFAULT 'chat'
);
CREATE INDEX IF NOT EXISTS automation_events ON automations(channel_id,trigger,enabled);
CREATE TABLE IF NOT EXISTS raid_requests (
 id INTEGER PRIMARY KEY, channel_id INTEGER NOT NULL, target TEXT NOT NULL, created_at INTEGER NOT NULL,
 state TEXT NOT NULL DEFAULT 'pending', viewers INTEGER, credit INTEGER DEFAULT 0, reviewed_at INTEGER
);
CREATE INDEX IF NOT EXISTS raid_channel ON raid_requests(channel_id,created_at);
CREATE TABLE IF NOT EXISTS raid_spending (
 id INTEGER PRIMARY KEY, channel_id INTEGER NOT NULL, days INTEGER NOT NULL, created_at INTEGER NOT NULL
);`);

const triggers = ['follow','sub','renew','gift','raid','kicks','donation','live','offline','redeem'];
const rules = channel => db.prepare('SELECT * FROM automations WHERE channel_id=? ORDER BY id DESC').all(channel);
function save(channel,body) {
  const {trigger,minimum,cooldown,live_only,enabled,id,action='chat'} = body;
  const message = String(body.message || '').trim();
  if (!['chat','text','tts','both'].includes(action) || !triggers.includes(trigger) || !message || message.length>400 ||
      !Number.isSafeInteger(minimum) || minimum<0 || !Number.isInteger(cooldown) || cooldown<10 || cooldown>86400 ||
      typeof live_only !== 'boolean' || typeof enabled !== 'boolean') throw httpError(400,'متن، شرط یا فاصلهٔ اجرا معتبر نیست.');
  const fields = [trigger,minimum,cooldown,+live_only,message,+enabled,action,channel];
  if (id) {
    if (!db.prepare('UPDATE automations SET trigger=?,minimum=?,cooldown=?,live_only=?,message=?,enabled=?,action=? WHERE channel_id=? AND id=?')
      .run(...fields,id).changes) throw httpError(404,'قانون پیدا نشد.');
  } else {
    if (rules(channel).length >= 30) throw httpError(409,'حداکثر ۳۰ قانون برای هر کانال مجاز است.');
    db.prepare('INSERT INTO automations(trigger,minimum,cooldown,live_only,message,enabled,action,channel_id) VALUES(?,?,?,?,?,?,?,?)').run(...fields);
  }
  return rules(channel);
}

async function fire(channel,trigger,data={},send = require('./bot').say) {
  if (!triggers.includes(trigger)) return;
  const rows = db.prepare('SELECT * FROM automations WHERE channel_id=? AND trigger=? AND enabled=1').all(channel,trigger);
  if (!rows.length || !isBotEnabled(getSettings(channel))) return;
  const live = !!db.prepare('SELECT is_live FROM live_state WHERE channel_id=?').get(channel)?.is_live;
  for (const row of rows) {
    const amount = Number(data.amount)||0;
    if ((row.live_only && !live) || amount<row.minimum) continue;
    const now = Date.now();
    if (!db.prepare("UPDATE automations SET last_run=?,outcome='pending' WHERE id=? AND enabled=1 AND last_run<=?")
      .run(now,row.id,now-row.cooldown*1000).changes) continue;
    const values = {user:data.username || data.donor || 'دوست پاتوق',amount:amount.toLocaleString('fa-IR')};
    const message = row.message.replace(/\{(user|amount)\}/g,(_,key)=>values[key]);
    const results = [];
    if (row.action !== 'chat') {
      try {
        const actions = require('./redeem-actions');
        const type = row.action === 'tts' ? 'tts' : 'text';
        const config = actions.validateConfig({steps:[{type,template:'{input}',duration_ms:type==='tts'?12000:6000}]});
        const run = actions.queueRun(channel,{config,ctx:{input:message,user:values.user,reward:'اتوماسیون'}});
        results.push(run?.status === 'queued' ? 'queued' : 'failed');
      } catch { results.push('failed'); }
    }
    if (row.action === 'chat' || row.action === 'both') {
      try { await send(channel,message); results.push('sent'); }
      catch { results.push('failed'); }
    }
    const outcome = results.length===1 ? results[0] : results.join('_');
    db.prepare('UPDATE automations SET outcome=? WHERE id=? AND last_run=?').run(outcome,row.id,now);
  }
}

// Dedupe: legacy simple rules and flows were two automation systems for the
// same events. Migrate each legacy rule into an equivalent flow exactly once
// (createOnce origin), then remove the legacy row so it cannot fire twice.
const TRIGGER_FA = {follow:'فالو',sub:'ساب',renew:'تمدید ساب',gift:'ساب هدیه',raid:'رید',kicks:'کیکس',donation:'دونیت',live:'شروع پخش',offline:'پایان پخش',redeem:'ریدیم'};
function migrateLegacy(channel) {
  const rows = rules(channel);
  if (!rows.length) return 0;
  const engine = require('./flows/engine');
  let migrated = 0;
  for (const row of rows) {
    const text = String(row.message).replace(/\{user\}/g, '{name}').slice(0, 400);
    const actions = [];
    if (row.action === 'chat' || row.action === 'both') actions.push({type:'chat', text});
    if (row.action === 'text' || row.action === 'both') actions.push({type:'text', text});
    if (row.action === 'tts') actions.push({type:'tts', minimum:0, text});
    engine.createOnce(channel, 'legacy:' + row.id, {
      name: ('قانون قبلی · ' + (TRIGGER_FA[row.trigger] || row.trigger)).slice(0, 80),
      enabled: !!row.enabled,
      trigger: {type: row.trigger, minimum: row.minimum || 0},
      actions,
      cooldown: Math.min(86400, Math.max(0, row.cooldown || 0)),
      live: !!row.live_only,
    });
    db.prepare('DELETE FROM automations WHERE channel_id=? AND id=?').run(channel, row.id);
    migrated += 1;
  }
  return migrated;
}

function destinations(channel) {
  const rows = db.prepare(`SELECT d.slug,d.last_category AS category,d.last_viewers AS viewers,d.last_thumbnail AS thumbnail,d.last_title AS title,d.avatar_url AS avatar,
    c.plan,c.plan_expires_at FROM directory_streamers d LEFT JOIN channels c ON lower(c.slug)=d.slug
    WHERE d.is_live=1 AND d.live_checked_at>? AND d.kick_url IS NOT NULL
    AND d.slug<>lower(?) ORDER BY d.last_viewers DESC`).all(Date.now()-90000,channel.slug);
  return rows.filter(d=>/^[a-z0-9_-]+$/i.test(d.slug) && !directory.isExcluded(d.slug) && !knownBots.isKnownBotUsername(d.slug))
    .map(d=>({slug:d.slug,category:d.category,viewers:d.viewers,title:d.title,thumbnail:d.thumbnail,avatar:d.avatar,pro:effectivePlanId(d)==='pro'}))
    .sort((a,b)=>Number(b.pro)-Number(a.pro));
}
function balance(id) {
  return db.prepare(`SELECT COALESCE((SELECT sum(credit) FROM raid_requests WHERE channel_id=?),0)
    -COALESCE((SELECT sum(days) FROM raid_spending WHERE channel_id=?),0) AS days`).get(id,id).days;
}
function requestRaid(channel,target) {
  if (!destinations(channel).some(d=>d.slug===target)) throw httpError(409,'مقصد دیگر در فهرست زنده نیست.');
  if (!db.prepare('SELECT is_live FROM live_state WHERE channel_id=?').get(channel.id)?.is_live)
    throw httpError(409,'در زمان پخش زنده درخواست ثبت کنید.');
  if (db.prepare('SELECT 1 FROM raid_requests WHERE channel_id=? AND created_at>?').get(channel.id,Date.now()-60000))
    throw httpError(409,'یک دقیقه تا ثبت درخواست بعدی صبر کنید.');
  db.prepare('INSERT INTO raid_requests(channel_id,target,created_at) VALUES(?,?,?)').run(channel.id,target,Date.now());
}
const review = db.transaction((id,viewers,days)=>{
  if (!Number.isSafeInteger(viewers) || viewers<0 || !Number.isInteger(days) || days<0 || days>30 ||
    (viewers>5 ? days===0 : days!==0)) throw httpError(400,'برای رید بالای پنج نفر ۱ تا ۳۰ روز و برای سایر موارد صفر وارد کنید.');
  const row = db.prepare("SELECT r.*,c.slug FROM raid_requests r JOIN channels c ON c.id=r.channel_id WHERE r.id=? AND r.state='pending'").get(id);
  if (!row) throw httpError(409,'درخواست قبلاً بررسی شده یا وجود ندارد.');
  db.prepare('UPDATE raid_requests SET state=?,viewers=?,credit=?,reviewed_at=? WHERE id=?')
    .run(viewers ? 'verified':'rejected',viewers,days,Date.now(),id);
  // A delayed manual confirmation is history, never replay it as a live alert.
  if (viewers) {
    const target = db.prepare('SELECT id FROM channels WHERE lower(slug)=?').get(row.target);
    if (target) db.prepare("INSERT INTO events(channel_id,type,username,amount,created_at) VALUES(?,'raid',?,?,?)")
      .run(target.id,row.slug,viewers,row.created_at);
  }
});
const spend = db.transaction(channel=>{
  const days = balance(channel.id);
  if (days<=0 || days>3650) throw httpError(409,'اعتبار قابل استفاده نیست.');
  if (channel.plan==='pro' && !channel.plan_expires_at) throw httpError(409,'پلن فعلی دائمی است.');
  grantPro(channel.id,days);
  db.prepare('INSERT INTO raid_spending(channel_id,days,created_at) VALUES(?,?,?)').run(channel.id,days,Date.now());
});

function routes(api,owner,audit) {
  api.get('/automations',(req,res)=>res.json({items:[],migrated:migrateLegacy(req.channel.id)}));
  api.post('/automations',(req,res)=>{
    const items = save(req.channel.id,req.body || {});
    audit(req,'automation','ذخیره قانون خودکار');
    res.json({items});
  });
  api.delete('/automations/:id',(req,res)=>{
    if (!db.prepare('DELETE FROM automations WHERE channel_id=? AND id=?').run(req.channel.id,req.params.id).changes)
      throw httpError(404,'قانون پیدا نشد.');
    res.json({items:rules(req.channel.id)});
  });
  api.get('/raids',owner,async(req,res,next)=>{
    try {
      // One refresh across all open tabs. Do not block the wallet during a provider outage.
      let timeout;
      try {
        await Promise.race([directory.syncKick({forRaid:true}),new Promise(resolve=>{ timeout=setTimeout(resolve,4500); })]);
      } finally {clearTimeout(timeout)}
      const state=directory.syncState('kick');
      const stale=!!state.last_error || !state.last_success_at || Date.now()-state.last_success_at>90000;
      res.set('Cache-Control','private, no-store');
      res.json({items:destinations(req.channel),checked_at:state.last_success_at,stale,days:balance(req.channel.id),
    history:db.prepare('SELECT target,state,viewers,credit,created_at FROM raid_requests WHERE channel_id=? ORDER BY id DESC LIMIT 25').all(req.channel.id)});
    } catch(error){next(error)}
  });
  api.post('/raids',owner,(req,res)=>{requestRaid(req.channel,req.body?.target);res.json({ok:true})});
  api.post('/raids/spend',owner,(req,res)=>{spend(req.channel);res.json({ok:true})});
}
module.exports={routes,save,rules,fire,review,spend,balance,requestRaid,destinations,migrateLegacy};
