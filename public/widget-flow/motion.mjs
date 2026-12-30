import {flowFor} from './presets.mjs';

// Illustrated presets retain their artwork while the new line follows its motif.
const entrances={
  reply:'cherry boba twin jelly',
  comic:'crush arcade blaze voxel-block halloween',
  label:'ribbon kitsune ruby jade tactical-sand autumn-ronin',
  focus:'luna royal camp gothic-rose cult-crimson',
  rail:'orbitx moss summit tile persian-garden',
  ticket:'toranj sakura rewind steampunk',
  code:'hex synthwave-sunset vaporwave',
  clear:'frost sumi-ink iran-minimal winter-frost',
};
const byTheme=Object.fromEntries(Object.entries(entrances).flatMap(([motion,keys])=>keys.split(' ').map(k=>[k,motion])));
export function setupFlow(stage,kind,c){
  const chat=kind==='W09'||kind==='W38';
  const flow=chat?flowFor(c.theme,c.layout.chatFlow||(c.layout.model&&!c.theme.startsWith('art-')?'original':'')):'';
  stage.dataset.chatFlow=flow;
  stage.dataset.flowDirection=c.layout.direction==='ltr'?'ltr':'rtl';
  stage.dataset.flowCompact=String(c.width<Math.max(300,11*c.textSize));
  const key=c.theme.replace(/^(art-|studio-)/,'');
  stage.dataset.motion=chat&&c.layout.chatFlow!=='original' ? flow||(Object.hasOwn(byTheme,key)?byTheme[key]:'clear') : '';
  stage.style.setProperty('--beat',Math.max(145,Math.min(700,(c.layout.intensity==='cinematic'?550:385)/c.animSpeed))+'ms');
}

// Keep alternating sides stable as older messages expire. Slide only retained rows.
const side=new WeakMap();
export function beginFlow(stage,event,reduced){
  const mode=stage.dataset.motion;
  if(!mode)return;
  const list=stage.querySelector('.visual');
  if(!list?.getBoundingClientRect)return;
  const moving=event&&!reduced&&!document.hidden&&!['low','static','clean'].includes(stage.dataset.power);
  const old=new Map();
  if(moving)for(const row of list.children)old.set(row,row.getBoundingClientRect());
  return ()=>{
    const rows=[...list.children].filter(row=>!row.classList.contains('leaving'));
    let last=rows.some(row=>row.dataset.side!==undefined)?side.get(list)||0:0;
    for(const row of rows){
      if(!row.dataset.side){row.dataset.side=String(last);last=1-last}
    }
    side.set(list,last);
    if(!old.size)return;
    const scale=stage.getBoundingClientRect().width/stage.offsetWidth;
    if(!scale)return;
    const moved=[];
    for(const row of rows)row.shiftEffect?.cancel();
    for(const row of rows){
      const before=old.get(row);
      if(!before)continue;
      const after=row.getBoundingClientRect();
      const dx=(before.left-after.left)/scale,dy=(before.top-after.top)/scale;
      if(Math.abs(dx)+Math.abs(dy)>1)moved.push([row,dx,dy]);
    }
    for(const [row,x,y] of moved){
      row.shiftEffect=row.animate([{translate:x+'px '+y+'px'},{translate:'0px 0px'}],
        {duration:['strip','stack'].includes(mode)?335:195,easing:'cubic-bezier(.2,.7,.25,1)'});
    }
  };
}
