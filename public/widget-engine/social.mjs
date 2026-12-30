// Only manually supplied public labels and handles; never URLs, embeds, or
// remote account lookups. Generic vector-like glyphs are local decorations.
export const socialPlatforms=Object.freeze({
  instagram:['اینستاگرام','◎'],telegram:['تلگرام','➤'],youtube:['یوتیوب','▶'],
  twitch:['توییچ','◈'],platform:['کیک',''],x:['ایکس','𝕏'],discord:['دیسکورد','▣'],
  tiktok:['تیک‌تاک','♫'],website:['وب‌سایت','◉'],other:['شبکهٔ دیگر','@']
});
export const socialModes=['چرخشی','تکی','هم‌زمان'];
export const socialTransitions=['محو','لغزش','بدون حرکت'];
export const socialLayouts=['افقی','عمودی'];
export const maxSocialAccounts=6;
const controls=/[<>\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/;
export const validSocialHandle=v=>typeof v==='string'&&v.length<=64&&(!v||v==='@'||/^@?[\p{L}\p{N}_.-]+$/u.test(v));
export const validSocialLabel=v=>typeof v==='string'&&v.length<=64&&!controls.test(v)&&!v.includes('://');
export const validSocialAccounts=v=>Array.isArray(v)&&v.length<=maxSocialAccounts&&v.every(a=>
  a&&typeof a==='object'&&!Array.isArray(a)&&Object.keys(a).length===3&&['platform','handle','label'].every(k=>Object.hasOwn(a,k))&&
  Object.hasOwn(socialPlatforms,a.platform)&&validSocialHandle(a.handle)&&validSocialLabel(a.label));
const sample=[
  {platform:'instagram',handle:'@نمونه_حساب',label:'اینستاگرام نمونه'},
  {platform:'telegram',handle:'@نمونه_کانال',label:'تلگرام نمونه'},
  {platform:'youtube',handle:'@نمونه_ویدیو',label:'یوتیوب نمونه'}
];
export function socialAccounts(o,preview=false){
  const accounts=validSocialAccounts(o.socialAccounts)?o.socialAccounts.filter(a=>(a.handle.trim()&&a.handle!=='@')||a.label.trim()):[];
  return accounts.length?accounts:preview?sample:[];
}
const el=(tag,cls,text='')=>{
  const node=document.createElement(tag);node.className=cls;node.textContent=text;return node;
};
function socialRow(a,o){
  const [platform,glyph]=socialPlatforms[a.platform];
  const row=el('div','social-row');
  row.dataset.platform=a.platform;
  if(o.socialIcon){const icon=el('span','social-icon',glyph);icon.setAttribute('aria-hidden','true');
    if(a.platform==='platform'){const mark=el('img','social-brand');mark.src='/img/brand/kick-logo.svg';mark.alt='';icon.append(mark)}
    row.append(icon);}
  const stack=el('div','social-copy');
  if(o.socialPlatform){const p=el('span','social-platform',platform);stack.append(p);}
  if(a.label.trim()){
    const label=el('span','social-label',a.label.trim());label.dir='auto';stack.append(label);
  }
  if(a.handle.trim()&&a.handle!=='@'){
    const handle=el('bdi','social-handle',a.handle.trim());handle.dir='ltr';stack.append(handle);
  }
  row.append(stack);return row;
}
export function socialView(extra,o,preview,reduced,loop) {
  const accounts=socialAccounts(o,preview);
  if(!accounts.length)return false;
  const wrap=el('div','social-list');
  wrap.dataset.mode=o.socialMode;wrap.dataset.layout=o.socialLayout;
  wrap.dataset.transition=reduced?'بدون حرکت':o.socialTransition;
  wrap.dataset.count=String(accounts.length);
  extra.append(wrap);
  if(o.socialMode==='هم‌زمان'){wrap.append(...accounts.map(a=>socialRow(a,o)));return true;}
  if(o.socialMode==='تکی'||accounts.length===1){wrap.append(socialRow(accounts[0],o));return true;}
  let index=0,started=false;
  loop(()=>{
    const row=socialRow(accounts[index],o);
    if(wrap.dataset.transition!=='بدون حرکت'&&started)row.classList.add('social-motion');
    wrap.replaceChildren(row);started=true;index=(index+1)%accounts.length;
  },o.socialInterval*1000);
  return true;
}
