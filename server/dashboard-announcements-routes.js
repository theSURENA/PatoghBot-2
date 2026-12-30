const announcements = require('./dashboard-announcements');
const adminStore = require('./admin-store');
const { httpError } = require('./errors');
const { rateLimit } = require('./ratelimit');
function idOf(raw) {
  const id = Number(raw);
  if (!Number.isSafeInteger(id) || id<=0) throw httpError(400,'شناسه اعلان معتبر نیست.');
  return id;
}
function admin(router) {
  // Mounted after requireAdmin; no credential or audience can be supplied by a dashboard user.
  router.get('/api/dashboard-announcements', (_req,res)=>res.json({items:announcements.list()}));
  router.post('/api/dashboard-announcements', rateLimit({windowMs:60e3,max:15}), (req,res)=>{
    const result = announcements.publish(req.body,req.adminActor);
    if(result.created) adminStore.recordAudit(req.adminActor,'dashboard_announcement_publish',String(result.item.id),result.item.audience,req.ip || '');
    res.status(result.created?201:200).json({ok:true,item:result.item});
  });
  router.post('/api/dashboard-announcements/:id/withdraw', (req,res)=>{
    if(req.body?.confirm !== true) throw httpError(400,'تأیید توقف اعلان الزامی است.');
    const item=announcements.withdraw(idOf(req.params.id));
    adminStore.recordAudit(req.adminActor,'dashboard_announcement_withdraw',String(item.id),'توقف اعلان داشبورد',req.ip || '');
    res.json({ok:true,item});
  });
}
function dashboard(router) {
  // Mounted after requireChannel, session.sameSite and moderator guard.
  router.post('/dashboard-announcements/claim', rateLimit({windowMs:60e3,max:12,key:req=>String(announcements.recipient(req)?.id || req.ip)}), (req,res)=>{
    res.json({ok:true,item:announcements.claim(announcements.recipient(req),req.body?.token)});
  });
  for (const action of ['seen','dismiss']) router.post('/dashboard-announcements/:id/'+action,(req,res)=>{
    res.json(announcements.receipt(announcements.recipient(req),idOf(req.params.id),req.body?.token,action==='dismiss'));
  });
}
module.exports={admin,dashboard};
