const crypto = require('node:crypto');
const db = require('./db');
const { httpError } = require('./errors');
const { log } = require('./log');
const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const currencies = ['USD','EUR','GBP','CAD','AED','TRY','USDT','BTC','ETH','IRR'];
// Provider payloads (Donofa/Reymit) may spell a currency as a symbol or
// word. currencyOf returns null for Toman/no currency, the ISO code for a
// known foreign currency, and undefined for an unknown foreign currency —
// unknown money must be dropped, never summed as Toman.
const aliases = { USD:'USD', DOLLAR:'USD', '$':'USD', 'دلار':'USD', EUR:'EUR', EURO:'EUR', '€':'EUR', 'یورو':'EUR',
  GBP:'GBP', '£':'GBP', CAD:'CAD', AED:'AED', TRY:'TRY', USDT:'USDT', BTC:'BTC', ETH:'ETH', IRR:'IRR', 'ریال':'IRR' };
function currencyOf(raw) {
  const c = String(raw ?? '').trim().toUpperCase();
  if (!c || c === 'IRT' || c === 'TOMAN' || c === 'تومان') return null;
  return aliases[c] || aliases[String(raw).trim()] || undefined;
}
// Decimal original amount as a clean string ('1.10' stays '1.10'), or null.
// Persian/Arabic digits and thousand separators are accepted.
function originalAmount(raw) {
  let s;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw <= 0) return null;
    s = Number.isInteger(raw) && raw < 1e15 ? String(raw)
      : raw.toFixed(8).replace(/\.?0+$/, '');
  } else if (typeof raw === 'string') {
    s = raw.replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
      .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
      .replace(/[,٬\s_]/g, '').replace(/تومان|ریال|IRT|IRR/gi, '');
  } else return null;
  return /^\d{1,12}(?:\.\d{1,8})?$/.test(s) && Number(s) > 0 ? s : null;
}
const has = id => !!db.prepare("SELECT 1 FROM donations WHERE channel_id=? AND source='foreign' LIMIT 1").get(id);
function rotate(id) {
  const key = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT OR REPLACE INTO foreign_keys(channel_id,hash) VALUES (?,?)').run(id,digest(key));
  return key;
}
function authorize(header) {
  const hash = /^Bearer [a-f0-9]{64}$/.test(header) ? digest(header.slice(7)) : '';
  const channel = db.prepare('SELECT channel_id FROM foreign_keys WHERE hash=?').get(hash);
  if (!channel) throw httpError(401,'کلید دریافت معتبر نیست.');
  return channel.channel_id;
}
async function quote(currency, original) {
  if (!currencies.includes(currency) || !/^\d{1,12}(?:\.\d{1,8})?$/.test(original) || !(Number(original)>0))
    throw httpError(400,'ارز یا مبلغ نامعتبر است.');
  if (currency === 'IRR') { // Rial is exactly a tenth of a Toman; no feed needed.
    const amount = Math.round(Number(original) / 10);
    if (!Number.isSafeInteger(amount) || amount < 1) throw httpError(400,'معادل خارج از محدوده است.');
    return { amount, rate_toman: 0.1, rate_at: Date.now(), rate_source: 'IRR/10' };
  }
  const feed = await require('./rates').fetchRateItems();
  const item = feed?.items[currency.toLowerCase()];
  const rate = item?.toman;
  const at = item?.updated ?? feed?.at;
  if (!Number.isFinite(rate) || rate<=0 || item.stale || !Number.isFinite(at) ||
      Date.now()-at > 30*60000 || at>Date.now()+60000)
    throw httpError(409,'نرخ تازه در دسترس نیست. حمایت ثبت نشد.');
  // Multiply decimal units as integers and round to the nearest toman only once.
  const [whole, fraction=''] = String(original).split('.');
  const units = BigInt(whole + fraction.padEnd(8,'0'));
  const amount = Number((units*BigInt(Math.round(rate*1e6))+50000000000000n)/100000000000000n);
  if (!Number.isSafeInteger(amount) || amount<1 || amount>1e12) throw httpError(400,'معادل خارج از محدوده است.');
  return {amount, rate_toman:rate, rate_at:at, rate_source:feed.source};
}
async function record(channel,body,auth) {
  const {id,currency,amount,donor='ناشناس',message=''} = body || {};
  if (typeof id!=='string'||!id.trim()||id.length>150||typeof donor!=='string'||donor.length>60||
      typeof message!=='string'||message.length>300||!['number','string'].includes(typeof amount))
    throw httpError(400,'شناسهٔ یکتا، نام و مبلغ را بررسی کنید.');
  const externalId = 'fx:'+digest(id.trim());
  const lookup = () => db.prepare('SELECT * FROM donations WHERE channel_id=? AND external_id=?').get(channel,externalId);
  const original = String(amount);
  const name = donor.trim() || 'ناشناس';
  function receipt(row) {
    if (row.source!=='foreign'||row.currency!==currency||Number(row.original_amount)!==Number(original)||row.donor!==name||row.message!==message)
      throw httpError(409,'شناسه قبلاً با اطلاعات دیگری ثبت شده است.');
    return {id:row.id,amount:row.amount,original_amount:row.original_amount,currency,rate_source:row.rate_source,rate_toman:row.rate_toman,rate_at:row.rate_at};
  }
  const existing = lookup();
  if(existing) return receipt(existing);
  const q = await quote(currency,original);
  if(auth && authorize(auth)!==channel) throw httpError(401,'کلید تغییر کرد.');
  const at = Date.now();
  const result = db.prepare(`INSERT INTO donations(channel_id,external_id,donor,amount,message,created_at,time_known,source,original_amount,currency,rate_toman,rate_at,rate_source)
    VALUES(?,?,?,?,?,?,1,'foreign',?,?,?,?,?) ON CONFLICT(channel_id,external_id) DO NOTHING`)
    .run(channel,externalId,name,q.amount,message,at,original,currency,q.rate_toman,q.rate_at,q.rate_source);
  const read = receipt(lookup());
  if(result.changes) {
    const event = {...read,donor:name,message,source:'foreign',created_at:at,at,time_known:1};
    const realtime = require('./realtime');
    realtime.publish(channel,'donation',event);
    realtime.publish(channel,'counters',{});
    const onError = err => log('warn','foreign',err.message,channel);
    let chatQueued = 0;
    for(const run of [
      () => { chatQueued = require('./flows/triggers')
        .emit(channel,'donation',read.id,{provider:'foreign',name,message,amount:q.amount,approximate:true})?.chatQueued || 0; },
      // Same single-reply rule as Donofa/Reymit: settings thanks only
      // when no automation flow already replies in chat.
      () => require('./donation-thanks').maybeThank(channel,
        { donor:name, amount:q.amount, chatQueued, approximate:true, source:'foreign' }),
      () => require('./donation-gif').runForDonation(channel,{...event,externalId}),
      () => require('./telegram').notifyChannel(channel,event)
    ]) { try { Promise.resolve(run()).catch(onError); } catch(e) { onError(e); } }
  }
  return read;
}
module.exports={has,rotate,authorize,quote,record,currencies,currencyOf,originalAmount};
