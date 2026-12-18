const obs=require('./obs');
const health=require('./health');
const db=require('../db');
const {check,string,integer}=require('./model');
const {httpError}=require('../errors');
// Never forward arbitrary OBS requests from a remote browser. Configuration,
// credentials, file paths, vendor API and raw responses stay on the OBS host.
function control(a) {
  const name=k=>check(string(a[k],200),'نام معتبر لازم است.');
  const toggle=()=>check(typeof a.on==='boolean');
  check(a && typeof a==='object');
  switch(a.type) {
    case 'scene': case 'preview': name('scene'); break;
    case 'transition': case 'hotkey': name('name'); break;
    case 'filter': name('source');name('filter');toggle();break;
    case 'media': name('source');check(['PLAY','PAUSE','STOP','RESTART','NEXT','PREVIOUS'].includes(a.mode));break;
    case 'item':case 'lock': name('scene');check(integer(a.item,0,2147483647));toggle();break;
    case 'duration': check(integer(a.ms,50,20000));break;
    case 'volume': name('source');check(integer(a.volume,0,100));break;
    case 'mute': name('source');toggle();break;
    case 'record':case 'pauseRecord':case 'stream':case 'studio':case 'camera':case 'replay': toggle();break;
    case 'cut': case 'saveReplay': case 'split': break;
    default: throw httpError(400,'فرمان OBS پشتیبانی نمی‌شود.');
  }
  return a;
}
function routes(api,wrap) {
  api.use('/obs',(req,res,next)=>{
    res.set('Cache-Control','no-store');
    if(req.method==='POST' && !req.is('application/json'))return res.sendStatus(415);
    if(req.role!=='owner') return res.status(403).json({message:'فقط صاحب کانال'});
    next();
  });
  api.post('/obs/link',(req,res)=>res.json({key:obs.rotate(req.channel.id,true)}));
  api.post('/obs/verify',(req,res)=>{
    if(!obs.verify(req.channel.id,req.body?.key))return res.status(403).json({message:'لینک عوض شده یا متعلق به این حساب نیست.'});
    res.json({ok:true});
  });
  api.get('/obs/status',(req,res)=>{
    const c=req.channel.id;
    const st=db.prepare('SELECT is_live,viewers,started_at,title,updated_at FROM live_state WHERE channel_id=?').get(c);
    res.json({...obs.status(c),chatMs:health.delay(c),platform:st?.updated_at ? st : null});
  });
  api.get('/obs/inventory',wrap(async(req,res)=>{
    const result=await obs.request(req.channel.id,{type:'inventory'});
    if(!Array.isArray(result?.scenes))throw httpError(409,'رابط مرورگر OBS را متصل کنید.');
    res.json(result);
  }));
  api.post('/obs/control',wrap(async(req,res)=>{
    await obs.request(req.channel.id,control(req.body));
    res.json({ok:true});
  }));
}
module.exports={routes,control};
