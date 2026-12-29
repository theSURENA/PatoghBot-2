import {instrument} from '../widget-gaming/instruments.mjs';

const node=(tag,cls,text='')=>{
  const n=document.createElement(tag);
  n.className=cls;n.textContent=text;
  return n;
};
export function configure(stage,kind,c,design,card) {
  const tool=instrument(kind,c,design);
  stage.dataset.tool=tool;
  stage.dataset.timer=c.options?.timer||'';
  const src=c.layout.artwork;
  const own=typeof src==='string' && /^image:[a-f0-9]{32}$/.test(src);
  stage.dataset.replace=own?'custom':src==='none'?'off':'';
  const previous=card.querySelector('.own-art');
  if(!own){previous?.remove();return}
  if(previous?.dataset.src===src)return;
  previous?.remove();
  const img=node('img','own-art');
  img.alt='';img.dataset.src=src;
  img.onerror=()=>{img.remove();stage.dataset.replace=''};
  img.src='/api/redeem-media/'+src.slice(6);
  card.prepend(img);
}
export function instrumentMeter(host,mode,pct) {
  if(!mode)return false;
  const p=Math.min(100,Math.max(0,pct));
  const chart=node('div','instrument-meter');
  chart.style.setProperty('--fill',p+'%');
  chart.dataset.progress=String(p);
  if(mode==='seeds'||mode==='ridge'){
    const count=mode==='seeds'?25:40;
    for(let i=0;i<count;i++){
      const cell=node('i','piece');
      cell.style.setProperty('--portion',Math.min(100,Math.max(0,p*count-i*100))+'%');
      if(mode==='ridge')cell.style.height=(16+Math.round(68*Math.abs(Math.cos(i*.27)*Math.sin(i*.5))))+'%';
      chart.append(cell);
    }
  }
  host.append(chart);
  return true;
}
export function timeFace(extra,sub,text,tool,c,total,low) {
  const latin=text.replace(/[۰-۹]/g,n=>String(n.charCodeAt(0)-1776));
  const m=latin.match(/(\d+):(\d\d)(?::(\d\d))?$/);
  if(!tool||!m){sub.textContent=text;extra.replaceChildren();return}
  const [h,min,sec]=[+m[1],+m[2],+m[3]||0];
  const hhmm=text.slice(-m[0].length);
  const o=c.options;
  let face=extra.firstElementChild;
  if(!face){
    face=node('div','time-face');
    if(tool==='clockwork')face.append(node('i','hour-hand'),node('i','minute-hand'));
    extra.append(face);
  }
  const left=h*3600+min*60+sec;
  const pct=o.timer==='شمارش معکوس' && o.trigger!=='ساعت هدف'?left/Math.max(1,o.seconds):
    o.timer==='دوناتون'?left/Math.max(1,Math.min(o.maxSeconds,o.seconds+total)):sec/60;
  face.style.setProperty('--remaining',Math.min(100,Math.max(0,pct*100))+'%');
  sub.parentNode.style.setProperty('--left',Math.min(100,Math.max(0,pct*100))+'%');
  face.style.setProperty('--hour',((h%12)*30+min*.5)+'deg');
  face.style.setProperty('--minute',min*6+'deg');
  const label=text.slice(0,-m[0].length).replace(/\s*—\s*$/,'').trim();
  if(label)face.dataset.caption=label;
  if(tool==='marathon'&&o.timer==='دوناتون')face.dataset.caption='+'+Math.max(0,Math.min(total,o.maxSeconds-o.seconds))+'s';
  if(tool==='flipdigits'){
    if(sub.children.length!==hhmm.length)sub.replaceChildren(...Array.from(hhmm,v=>node('span',v===':'?'colon':'digit',v)));
    for(const [i,d] of Array.from(hhmm).entries()){
      const tile=sub.children[i];
      if(tile.textContent!==d){
        tile.textContent=d;
        if(!low)tile.animate([{transform:'rotateX(-68deg)'},{transform:'none'}],195);
      }
    }
  }else sub.textContent=hhmm;
}

const token=/\[emote:(\d{1,20}):([^\[\]:\s]{1,100})\]/g;
function emote(id,name){
  const img=node('img','platform-emote');
  img.alt=name;img.src='/api/emote/'+id;
  img.onerror=()=>img.replaceWith(document.createTextNode(name));
  return img;
}
export function chatContent(el,text,fmt) {
  const parts=text.split(token);
  if(parts.length===1)return;
  el.textContent='';
  for(let i=0;i<parts.length;i+=3){
    el.append(fmt(parts[i]));
    if(parts[i+1])el.append(emote(parts[i+1],parts[i+2]));
  }
}
export function rain(host,message,c,mode,low,demo){
  const items=Array.from(message.matchAll(token),m=>[m[1],m[2]]);
  const symbols=message.match(/(?:[0-9#*]\uFE0F?\u20E3|\p{Regional_Indicator}{2}|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}\uFE0F?)*)/gu)||[];
  items.push(...symbols);
  if(!items.length && !demo)return;
  if(!items.length)items.push(...c.options.emoji.trim().split(/\s+/).filter(Boolean));
  if(!items.length)items.push('✨');
  const n=low?Math.min(5,c.options.particles):c.options.particles;
  host.classList.add('rain');
  const h=c.height,w=c.width;
  for(let i=0;i<n;i++){
    const seed=(i*37%97)/97;
    const size=Math.min(w/8,Math.max(24,c.textSize*(1.4+seed)));
    const x=(.04+.87*((i*.618+.13)%1))*w;
    const drop=node('span','meteor');
    const item=items[i%items.length];
    if(typeof c.layout.artwork==='string' && /^image:[a-f0-9]{32}$/.test(c.layout.artwork)){
      const own=node('img','platform-emote');own.src='/api/redeem-media/'+c.layout.artwork.slice(6);own.alt='';
      own.onerror=()=>own.replaceWith(Array.isArray(item)?emote(...item):document.createTextNode(item));
      drop.append(own);
    }else if(Array.isArray(item))drop.append(emote(...item));
    else drop.textContent=item;
    drop.style.fontSize=size+'px';
    host.append(drop);
    const frame=(dx,y,deg,opacity=1)=>({transform:'translate('+dx+'px,'+y+'px) rotate('+deg+'deg)',opacity});
    if(low){drop.style.transform=frame(x,h*.35+seed*h*.18,0).transform;continue}
    const spin=seed*180-90;
    const frames=mode==='confetti'?
      [frame(w*.5,h,0),frame(w*.25+x*.5,h*(.06+seed*.35),spin),frame(x,h,spin*2,0)]:
      mode==='bounce'?[frame(x,-size,0),frame(x,h-size*1.4,spin),frame(x*.92,h*.58,-spin),frame(x,h-size*1.2,spin,0)]:
      [frame(x,-size,0),frame(x+20*Math.sin(i),h*.38,spin),frame(x-12,h+size,spin*2,0)];
    drop.animate(frames,{duration:(1450+seed*730)/c.animSpeed,delay:(i%7)*55,fill:'both',easing:mode==='shower'?'ease-in':'ease-in-out'});
  }
}
export function vessel(host,o,value){
  const cup=node('div','vessel');
  const p=Math.max(0,Math.min(1,value/o.target));
  cup.style.setProperty('--level',p*100+'%');
  for(let i=0;i<Math.ceil(30*p);i++){
    const coin=node('span','coin',o.symbol);
    coin.style.setProperty('--tilt',((i*47)%64-32)+'deg');
    cup.append(coin);
  }
  host.append(cup);
}
export function feedRows(host,events,c,fmt,labels){
  for(const event of events.slice(0,c.options.limit)){
    const entry=node('div','activity-row');
    const [name,detail]=fmt(event,c);
    entry.append(node('span','activity-tag',labels[event.kind]?.[0]||''),node('bdi','activity-main',name),node('bdi','activity-detail',detail));
    host.append(entry);
  }
}

export function rotateText(el,image,tool,speed,low){
  el.getAnimations().forEach(a=>a.cancel());
  if(low)return;
  const scroll=tool==='crawl';
  if(scroll && image){
    const copy=image.cloneNode();
    copy.className='run-art';
    copy.onerror=()=>copy.remove();
    el.prepend(copy);
  }
  el.animate(scroll?[{transform:'translateX(-100%)'},{transform:'translateX(100%)'}]:
    [{opacity:0,transform:'translateY(.45em)'},{opacity:1,transform:'none'}],
    {duration:scroll?speed*1000:280,easing:scroll?'linear':'ease-out'});
}
