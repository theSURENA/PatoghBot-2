const net=require('node:net');
// External URLs must use the operator's explicit origin when configured.
// Forwarded headers are only considered through Express's trusted-proxy policy.
function configuredOrigin(value=process.env.PUBLIC_URL){
  try{
    const u=new URL(String(value||'').trim().replace(/^['"]|['"]$/g,''));
    if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.search||u.hash||
      !['','/'].includes(u.pathname)||/(^|\.)(freemilk\.app|l\.meta\.ai|ai\.studio)$/i.test(u.hostname))return '';
    return u.origin;
  }catch{return '';}
}
function requestOrigin(req,publicUrl=process.env.PUBLIC_URL){
  const configured=configuredOrigin(publicUrl);
  if(configured)return configured;
  const trust=req.app?.get?.('trust proxy fn');
  const trusted=typeof trust==='function'&&trust(req.socket?.remoteAddress,0);
  const raw=String((trusted&&req.get('x-forwarded-host'))||req.get('host')||'').split(',')[0].trim();
  if(!raw||/[\s\\/@?#%]/.test(raw)||raw.length>255)return '';
  const protocol=req.protocol==='https'||req.secure?'https':'http';
  try{
    const candidate=new URL(protocol+'://'+raw);
    if(candidate.username||candidate.password||candidate.pathname!=='/'||candidate.search||candidate.hash)return '';
    return candidate.origin;
  }catch{return '';}
}
// Loopback reverse proxies (typical local Nginx) work by default. For a
// proxy on another interface the operator must set exact IP/CIDR values.
function proxyTrust(value=process.env.TRUST_PROXY){
  const user=String(value||'').trim();
  if(!user)return 'loopback';
  if(user==='false')return false;
  const list=user.split(',').map(x=>x.trim()).filter(Boolean);
  // Never trust every caller or arbitrary hop-count supplied by a typo.
  if(!list.length||list.some(x=>{
    if(x==='loopback')return false;
    const [address,bits,...rest]=x.split('/');
    const family=net.isIP(address);
    return !family||rest.length>0||(bits!==undefined&&(!/^\d+$/.test(bits)||Number(bits)<1||Number(bits)>(family===4?32:128)));
  }))return 'loopback';
  return list;
}
module.exports={configuredOrigin,requestOrigin,proxyTrust};
