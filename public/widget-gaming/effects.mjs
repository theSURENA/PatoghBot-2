import {emblem} from '../widget-gaming/graphics.mjs';

export function userRole(v) {
  const b=Array.isArray(v.actor?.badges)?v.actor.badges:[];
  if(v.kind==='donation' && v.amount)return 'حامی';
  if(b.includes('broadcaster'))return 'استریمر';
  if(v.operator || b.includes('moderator'))return 'مدیر';
  if(b.includes('guest_streamer'))return 'استریمر مهمان';
  if(b.includes('vip'))return 'VIP';
  if(b.includes('subscriber'))return 'ساب';
  return '';
}
// Text labels and generic symbols, separate from the source's theme.
const chatBadgeDefs={
  donor:['حامی','♡'],broadcaster:['استریمر','◆'],moderator:['مدیر','⬟'],vip:['VIP','◇'],
  subscriber:['ساب','★'],founder:['بنیان‌گذار','✦'],og:['OG','◈'],verified:['تأییدشده','✓'],
  staff:['تیم پلتفرم','▣'],sub_gifter:['هدیه‌دهنده','🎁'],level:['لول','↑'],bot:['ربات','◉'],top_chatter:['تاپ چتر','♛'],guest_streamer:['استریمر مهمان','◎']
};
export function chatBadges(v,l) {
  const actual=Array.isArray(v.actor?.badges)?v.actor.badges:[];
  const ordered=['broadcaster','moderator','vip','subscriber','founder','og','verified','staff','sub_gifter','level','bot'];
  const role=v.kind==='donation'&&v.amount?'donor':v.operator&&!actual.includes('broadcaster')?'moderator':null;
  const items=l.roles?[...new Set([role,...ordered.filter(k=>actual.includes(k))].filter(Boolean))].slice(0,4):[];
  if((l.showGuestStreamer??l.roles)&&actual.includes('guest_streamer')&&!actual.includes('bot'))items.unshift('guest_streamer');
  if(l.showTopChatter&&actual.includes('top_chatter'))items.push('top_chatter');
  return items.map(key=>({key,label:chatBadgeDefs[key][0],icon:chatBadgeDefs[key][1]}));
}
export function suppress(v,l) {
  const badges=v.actor?.badges;
  return (l.hideSystem && (v.kind==='system'||badges?.includes('system'))) ||
    (l.hideBot && (badges?.includes('bot')||String(v.actor?.displayName).toLowerCase()==='patoghbot'));
}

export function setup(stage,c,design) {
  const l=c.layout;
  stage.dataset.game=design?.gaming ? design.key : '';
  stage.dataset.power=['clean','cinematic','low','static'].includes(l.intensity)?l.intensity:'standard';
  stage.dataset.plain=l.noBubble?'true':'false';
  const set=(k,v)=>stage.style.setProperty('--'+k,v);
  for(const name of ['nameColor','badgeColor']){
    const valid=/^#[a-f0-9]{6}$/i.test(l[name]);
    set(name,valid?l[name]:'');
    if(valid)stage.dataset[name]='true';
    else delete stage.dataset[name];
  }
  set('chat-gap',Number.isFinite(l.chatGap)?Math.min(32,Math.max(0,l.chatGap))+'px':'');
  set('chat-ms',Math.min(320,Math.max(150,240/c.animSpeed))+'ms');
  set('alert-ms',Math.min(600,Math.max(250,420/c.animSpeed))+'ms');
  set('role-size',l.highlightRole?'.15em':'0px');
}

export function insignia(stage,mark,e,rule,c) {
  const key=stage.dataset.game;
  stage.dataset.alert=e.kind;
  const amount=e.amount?.convertedIrt??(e.amount?.currency==='IRR'?e.amount.value/10:e.amount?.value);
  const tier=Math.max(1,Number(c.layout.bigTip)||500)*1000;
  stage.dataset.burst=String(e.kind==='raid'?3:e.kind==='donation'&&amount>=tier?2:1);
  if(!rule?.media){
    const symbol=emblem(key);
    mark.replaceChildren(symbol);
    for(let i=1;i<Number(stage.dataset.burst);i++){
      const echo=emblem(key);
      echo.classList.add('echo');
      mark.append(echo);
    }
  }
}

export function leave(line,stage,reduced,c) {
  if(!stage.dataset.game || reduced || c.animOut==='none'|| !line.isConnected || document.hidden)return;
  // A bounded ghost layer keeps departing messages out of flow during bursts.
  const list=line.parentNode;
  if(list.querySelectorAll('.leaving').length>=2)return;
  const top=line.offsetTop, left=line.offsetLeft, width=line.offsetWidth;
  line.classList.add('leaving');
  Object.assign(line.style,{position:'absolute',top:top+'px',left:left+'px',width:width+'px',margin:'0'});
  const effect=line.animate([{opacity:1},{opacity:0,transform:'translateX(var(--out,8px))'}],
    {duration:Math.min(250,Math.max(150,185/c.animSpeed)),easing:'ease-in',fill:'forwards'});
  effect.onfinish=effect.oncancel=()=>line.remove();
  return true;
}
