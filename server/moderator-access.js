const db=require('./db');
const {httpError}=require('./errors');
const keys=['commands','draws','chat','stream','settings','music','points','donations','automation','obs'];
const sections={
  assistant:'chat',commands:'commands',timers:'commands',automations:'automation',
  raffles:'draws',polls:'draws',engagement:'draws',
  chat:'chat',moderation:'chat',stream:'stream',categories:'stream',
  songs:'music',points:'points',rewards:'points','channel-points':'points',
  donations:'donations',donofa:'donations',reymit:'donations','donation-gif':'donations',
  connection:'settings',setup:'settings',bot:'settings',settings:'settings','quick-settings':'settings',obs:'obs',overlay:'obs',widgets:'obs','widget-studio':'obs',
};
function grants(row){
  const result=Object.fromEntries(keys.map(k=>[k,true]));
  if(row.permissions){
    try{
      const values=JSON.parse(row.permissions);
      for(const k of keys)result[k]=values?.[k]===true;
    }catch{for(const k of keys)result[k]=false;}
  }else result.automation=!!row.edit_commands;
  result.commands=!!row.edit_commands;
  result.draws=!!row.manage_raffle;
  return result;
}
function read(channel,user){
  const row=db.prepare('SELECT edit_commands,manage_raffle,permissions FROM moderators WHERE channel_id=? AND kick_user_id=?').get(channel,user);
  return row?grants(row):null;
}
function validate(values){
  if(!values || Object.keys(values).length!==keys.length || keys.some(k=>typeof values[k]!=='boolean'))
    throw httpError(400,'فهرست مجوزها ناقص یا نامعتبر است.');
}
function save(channel,user,values){
  validate(values);
  const change=db.prepare('UPDATE moderators SET edit_commands=?,manage_raffle=?,permissions=? WHERE channel_id=? AND kick_user_id=?')
    .run(+values.commands,+values.draws,JSON.stringify(values),channel,user);
  if(!change.changes)throw httpError(404,'مادریتور این کانال پیدا نشد.');
  return read(channel,user);
}
function guard(req,res,next){
  if(req.role!=='moderator' || req.path==='/logout')return next();
  const access=read(req.channel.id,req.moderatorId);
  const reject=()=>res.status(403).json({message:'صاحب کانال این دسترسی را نداده است.'});
  if(!access)return reject();
  req.grants=access;
  if(['GET','HEAD'].includes(req.method))return next();
  // This only changes the authenticated moderator's own notice receipt.
  if(req.method==='POST' && /^\/dashboard-announcements\/(?:claim|\d+\/(?:seen|dismiss))$/.test(req.path))return next();
  const path=req.path.toLowerCase();
  const group=path.split('/')[1];
  const key=sections[group];
  if(!key && !['tickets','view-as','plan','monitor','moderators','moderator','telegram'].includes(group))return reject();
  if(key && !access[key])return reject();
  if(group==='setup' && !access.donations && (req.body?.action==='sync_donofa' || req.body?.settings?.donationThanksTemplate!==undefined || req.body?.settings?.donationThanksEnabled!==undefined))return reject();
  if(group==='settings'){
    const b=req.body||{};
    if((b.prefix!==undefined||b.features)&&!access.commands)return reject();
    if((b.banned_words||b.moderation_filters||b.streamer_usernames)&&!access.chat)return reject();
    if(b.features && !keys.every(k=>access[k]))return reject();
  }
  if(group==='quick-settings' && req.body?.donationThanksEnabled!==undefined && !access.donations)return reject();
  if(group==='automations' && (!access.chat || (path.startsWith('/automations/buttons') && !keys.every(k=>access[k]))))return reject();
  return next();
}
module.exports={guard,read,grants,validate,save};
