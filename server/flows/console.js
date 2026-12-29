const obs=require('./obs');
const widgets=require('../widgets');
const config=require('../config');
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
    case 'transition': case 'hotkey': case 'profile': case 'collection': name('name'); break;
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
    if(req.role!=='owner'&&req.role!=='admin') return res.status(403).json({message:'فقط صاحب کانال'});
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
  api.get('/obs/screenshot',wrap(async(req,res)=>{
    const result=await obs.request(req.channel.id,{type:'screenshot'});
    if(!result?.image)throw httpError(409,'تصویر صحنه در دسترس نیست.');
    res.json(result);
  }));
  // Add a Patogh widget to OBS as a Browser Source. The raw widget token
  // is minted here (rotate) and travels only server -> OBS bridge; it is
  // never returned to the dashboard browser.
  api.post('/obs/widget',wrap(async(req,res)=>{
    check(string(req.body?.scene,200),'صحنهٔ مقصد لازم است.');
    check(integer(req.body?.width??1920,320,3840),'عرض نامعتبر است.');
    check(integer(req.body?.height??1080,180,2160),'ارتفاع نامعتبر است.');
    const scene=req.body.scene.trim(),width=req.body?.width??1920,height=req.body?.height??1080;
    const out=widgets.rotate(req.channel.id,String(req.body?.widgetId||''));
    const origin=config.publicUrl||`${req.protocol}://${req.get('host')}`;
    await obs.request(req.channel.id,{type:'addWidget',scene,name:out.widget.name,
      url:origin+out.url,width,height});
    res.json({ok:true});
  }));
}
module.exports={routes,control};
