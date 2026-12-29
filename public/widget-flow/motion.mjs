import {flowFor} from './presets.mjs';

export function setupFlow(stage,kind,c){
  const chat=kind==='W09'||kind==='W38';
  const flow=chat?flowFor(c.theme,c.layout.chatFlow||(c.layout.model&&!c.theme.startsWith('art-')?'original':'')):'';
  stage.dataset.chatFlow=flow;
  stage.dataset.motion=chat?(c.layout.chatFlow==='original'?'':flow||(['reply','label','comic','rail','ticket','focus'][Array.from(c.theme).reduce((a,ch)=>a+ch.charCodeAt(0),0)%6])):'';
  stage.style.setProperty('--beat',Math.max(145,Math.min(700,385/c.animSpeed))+'ms');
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
    let last=side.get(list)||0;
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
        {duration:mode==='strip'?335:195,easing:'cubic-bezier(.2,.7,.25,1)'});
    }
  };
}
