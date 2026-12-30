import {simpleBars} from '../widget-flow/presets.mjs';
import {validGradient,gradientStops} from '../widget-engine/registry.mjs';
// SVG coordinates are fixed design units. Only bounded numeric progress enters the SVG.
const many=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const clip=p=>Math.max(0,Math.min(100,Number(p)||0));
const a='var(--accent)',b='var(--second,var(--accent))',lit='url(#fund-light)';
const path=(d,fill=lit,stroke='none',w=1)=>`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`;
const dot=(x,y,r,fill)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const line=(d,w=2,c=lit)=>path(d,'none',c===lit && /^M[0-9. ]+[hHvV][-0-9.]+$/.test(d)?a:c,w);
const at=(x,y,inside,tf='')=>`<g transform="translate(${x} ${y}) ${tf}">${inside}</g>`;
const star=path('M0 -10Q1 -1 9 0Q1 1 0 10Q-1 1 -9 0Q-1 -1 0 -10','#fff');
const defs=`<defs>
 <linearGradient id="fund-light"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>
 <linearGradient id="fund-beam"><stop stop-color="white" stop-opacity="0"/><stop offset=".62" stop-color="white" stop-opacity=".76"/><stop offset="1" stop-color="white" stop-opacity="0"/></linearGradient>
 <linearGradient id="fund-glass" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".42"/><stop offset=".52" stop-opacity="0"/><stop offset="1" stop-opacity=".24"/></linearGradient>
</defs>`;
const caps=(n,d)=>many(n,i=>at(i*480/n,0,path(d)));
const sound=(n,h,w)=>many(n,i=>{
 const y=h(i);
 return `<rect x="${i*480/n}" y="${23-y}" width="${w}" height="${y*2}" rx="${w/2}" fill="${i%5?lit:b}"/>`;
});
// Each track has a different rhythm and edge profile, with a continuous clip for fractional donations.
const tracks={
  slim:()=>'<rect y="16" width="480" height="14" rx="7" fill="'+a+'"/>',
  capsule:()=>'<rect y="4" width="480" height="38" rx="19" fill="'+a+'"/>',
  flat:()=>path('M0 4H480V42H0Z',a),
  ribbonbar:()=>'<rect y="6" width="480" height="34" rx="6" fill="'+a+'"/>'+many(25,i=>path('M'+(i*20-10)+' 6h9l-12 34h-9Z','#fff3')),
  splitbar:()=>path('M0 0H480V10H0ZM0 36H480V46H0Z',a),
  clutch:()=>path('M0 32L11 12H480L469 32Z')+many(19,i=>line('M'+(24+i*24)+' 10l-12 24',3,'var(--surface)'))+line('M18 7H152M327 38H462',2,a),
  protocol:()=>caps(12,'M0 37L15 9H37L22 37ZM14 5H32V7H14Z')+line('M0 42H480',1,b),
  beacon:()=>line('M0 23H480',4)+many(9,i=>at(12+57*i,23,dot(0,0,i%2?7:12,a)+dot(0,0,4,b)+line('M-16 -5q-5 5 0 10M16 -5q5 5 0 10',2,b))),
  ops:()=>sound(80,i=>i%10===0?18:i%5===0?14:7,3)+line('M0 23H480',2,a),
  rank:()=>many(16,i=>path('M'+(i*30)+' 41v-'+(7+i*1.95)+'l26 -3V41Z'))+line('M0 28L477 2',1,b),
  impact:()=>path('M0 28L58 17L45 8L166 17L194 3L215 16L309 12L306 5L480 22L432 26L451 37L333 31L307 42L283 31L122 38L137 32Z')+line('M17 25L459 21',2,'white'),
  duel:()=>caps(10,'M0 38L16 8H34L18 38ZM22 38L38 8H44L28 38Z'),
  pit:()=>path('M0 18H440V32H0Z')+line('M0 11H440M0 39H440',2,a)+many(16,i=>path('M'+(440+i%4*10)+' '+(3+10*Math.floor(i/4))+'h10v10h-10Z',(i+Math.floor(i/4))%2?a:b)),
  ember:()=>path('M0 39V28'+many(20,i=>'q10 -4 13 -'+(9+i*11%17)+' Q'+(i*24+16)+' 29 '+(i*24+24)+' 28')+'V39Z')+path('M0 35Q95 22 230 31T480 29V38H0Z','#fff7'),
  blizzard:()=>many(20,i=>at(i*24,0,path('M0 13H23L'+(5+i*7%16)+' '+(25+i*7%20)+'Z')+path('M0 13H23L12 6Z',b)))+line('M0 11H480',2),
  storm:()=>line('M0 24'+many(8,()=> 'h14l10 -18 6 33 11 -24 6 9h13'),4)+line('M0 24H480',1,b),
  obsidian:()=>many(15,i=>at(i*32,0,path('M0 32L13 '+(3+(i*7%13))+'L32 32L18 42Z')+path('M0 32L13 '+(3+(i*7%13))+'L18 42Z','#0005'))),
  lab:()=>many(30,i=>path('M'+(i*16)+' 40v-'+(12+17*Math.abs(Math.sin(.3*i)))+'l7 -6 6 6V40Z'))+line('M0 43H480',1,a),
  mirage:()=>path('M0 30Q48 -8 112 22T235 19T348 16T480 26V38H0Z')+path('M0 29Q54 40 122 22T250 27T358 26T480 23V39H0Z','#fff6'),
  abyss:()=>line('M0 21Q30 2 60 21T120 21T180 21T240 21T300 21T360 21T420 21T480 21',7)+line('M0 32Q30 13 60 32T120 32T180 32T240 32T300 32T360 32T420 32T480 32',3,b),
  ronin:()=>path('M0 30L21 14L152 16L111 11L457 8L480 14L459 19L472 21L360 32L394 32L32 37L69 31Z')+line('M26 40L419 30M44 9L303 6',1,a),
  shonen:()=>caps(8,'M0 37L18 8H58L40 37ZM47 37L58 19V37Z')+line('M0 5H480M0 40H480',2),
  noir:()=>many(24,i=>at(i*20,0,i%3?path('M0 9H16V36H0Z'):path('M0 10H16V20H0ZM0 24H16V36H0Z')))+line('M0 5H480M0 41H480',1,b),
  spirit:()=>path('M0 36Q214 -16 480 28Q235 9 0 36Z')+path('M0 40Q266 31 480 5Q307 44 0 40Z',b),
  rune:()=>many(12,i=>at(i*40+20,23,path('M-19 0L0 -18L19 0L0 18Z')+path('M-10 0L0 -10L10 0L0 10Z','var(--surface)')+dot(0,0,4,b))),
  guild:()=>caps(12,'M2 7H38V27L20 41L2 27ZM0 1H40V4H0Z'),
  zur:()=>caps(10,'M1 41V22Q1 12 23 3Q45 12 45 22V41H37V22Q37 17 23 11Q9 17 9 22V41Z')+line('M0 39H480',3,b),
  santur:()=>many(5,i=>line('M0 '+(11+i*6)+'h480',1.8,i%2?a:b))+many(11,i=>at(i*44,0,path('M0 39L10 5L20 39Z'))),
  lan:()=>many(20,i=>at(i*24,0,dot(12,23,i%4?7:11,lit)+dot(10,20,2,'#fff9')))+line('M0 23H480',1.5,a),
  ridge:()=>sound(60,i=>4+16*Math.abs(Math.cos(i*.48)*Math.sin(i*.22)),5),
  thread:()=>line('M0 23H480',5)+many(5,i=>dot(i*120,23,5,a)),
};
const rings={zone:360,solar:180,arcgoal:220,orbital:360,vault:295};
function dial(key){
 const sweep=rings[key],start=sweep===360?0:-sweep/2,r=43;
 const rim=many(key==='solar'?25:51,i=>{
   const angle=start+sweep*i/(key==='solar'?24:50);
   return at(60,60,line('M0 -56v'+(key==='solar'?(i%2?6:11):i%5?6:2),i%5?1:2,i%5?a:b),'rotate('+angle+')');
 });
 const arc=`<circle cx="60" cy="60" r="${r}" fill="none" transform="rotate(${start-90} 60 60)" pathLength="100" stroke-width="${key==='vault'?13:9}"`;
 const frame=key==='zone'?line('M60 2V20M2 60H20M118 60H100M60 118V100',2,a):
 key==='vault'?many(12,i=>at(60,60,line('M0 -49v12',2,'var(--surface)'),'rotate('+i*30+')')):
 key==='orbital'?'<ellipse transform="rotate(-27 60 60)" cx="60" cy="60" rx="59" ry="33" fill="none" stroke="'+b+'" opacity=".65"/>':
 key==='solar'?line('M8 61H112M30 66H90',1.5,b):line('M32 86H88',2,b);
 return {sweep,start,view:key==='solar'?'0 0 120 86':'0 0 120 120',body:rim+
  arc+' stroke="'+a+'" opacity=".23" stroke-dasharray="'+sweep/3.6+' 101"/>'+
  arc+' class="fund-arc" stroke="'+lit+'" stroke-dasharray="0 101"/>'+frame+
  '<g class="fund-hand">'+dot(0,-43,9,'#fff4')+dot(0,-43,5,b)+dot(0,-43,2.7,'white')+'</g>'};
}
function reservoir(key){
 const fruit=key==='seeds';
 const shell=fruit?'M47 22C-5 28 2 113 60 113S125 28 73 22L79 5L65 14L60 3L53 14L40 5Z':'M60 9a51 51 0 1 0 .01 0';
 const seeds=many(6,j=>many([4,5,6,6,5,4][j],i=>{
   const x=60+(i-([4,5,6,6,5,4][j]-1)/2)*13;
   return at(x,34+j*13.4,path('M0 -6Q9 -1 4 5L-2 6Q-10 0 0 -6',i%2?'#ff365a':'#fe7590')+dot(-2,-1,1.55,'#fff9'));
 }));
 const wave=path('M-120 0q15 -6 30 0t30 0t30 0t30 0t30 0t30 0t30 0t30 0V124H-120Z',lit);
 return {view:'0 0 120 120',body:`<defs><clipPath id="basin">${path(shell)}</clipPath>${fruit?'<clipPath id="seeds"><rect class="fund-level" width="120" height="120"/></clipPath>':''}</defs>`+
   path(shell,'var(--surface)',fruit?'#fd5871':a,3)+
   (fruit?'<g opacity=".18">'+seeds+'</g><g clip-path="url(#seeds)">'+seeds+'</g>':
   '<g clip-path="url(#basin)"><g class="fund-level"><g class="fund-wave">'+wave+'</g>'+many(7,i=>dot(i*12+21,10+i*13%42,1+i%3,'#fff8'))+'</g></g>')+
   line('M23 52Q25 37 39 29',3,'#fff9')};
}
function horizontal(key,marks){
 const form=tracks[key]();
 if(Object.hasOwn(simpleBars,key)){
   const r=key==='capsule'?19:key==='slim'?7:key==='ribbonbar'?6:0;
   return {view:'0 0 480 46',body:
    '<defs><clipPath id="fund-window"><rect class="fund-width" x="-4" height="46" rx="'+r+'"/></clipPath>'+
    '<clipPath id="fund-form"><rect width="480" height="46" rx="'+r+'"/></clipPath></defs>'+
    '<g opacity=".26">'+(key==='ribbonbar'?form.slice(0,form.indexOf('<path')):form)+'</g>'+
    '<g clip-path="url(#fund-form)"><g clip-path="url(#fund-window)">'+form+'</g></g><g class="fund-head"/>'};
 }
 const symbol=key==='ember'||key==='storm'||key==='impact'||key==='spirit'?star:
  key==='pit'||key==='protocol'||key==='clutch'?path('M-8 -14L5 0L-8 14L-3 0Z','#fff',a,1.8):
  dot(0,0,8,'var(--surface)')+dot(0,0,6,b)+dot(0,0,3,'#fff');
 return {view:'-12 -3 504 52',body:
  '<defs><clipPath id="fund-window"><rect class="fund-width" x="-4" y="-3" height="52"/></clipPath><clipPath id="fund-form">'+form+'</clipPath></defs>'+
  '<g opacity=".23">'+form+'</g><g clip-path="url(#fund-window)">'+form+
  '<g clip-path="url(#fund-form)"><rect width="480" height="45" fill="url(#fund-glass)"/><rect class="fund-shine" width="90" height="46" fill="url(#fund-beam)"/></g></g>'+
  marks.filter(n=>n>0&&n<100).map(n=>at(n*4.8,0,path('M-4 -1H4L0 5Z','var(--fund-mark)')+line('M0 40V46',2,'var(--fund-mark)'))).join('')+
  '<g class="fund-head"><g class="fund-spark">'+symbol+'</g></g>'};
}
export function gameMeter(host,key,pct,marks=[],gradient){
 const p=clip(pct);
 const circular=Object.hasOwn(rings,key);
 const liquid=key==='wavegoal'||key==='seeds';
 if(!liquid&&!circular&&!Object.hasOwn(tracks,key))return false;
 const chart=circular?dial(key):liquid?reservoir(key):horizontal(key,marks);
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('class','fund-track');
 svg.setAttribute('viewBox',chart.view);
 svg.setAttribute('aria-hidden','true');
 if(!circular&&!liquid)svg.setAttribute('preserveAspectRatio','none');
 svg.dataset.progress=String(p);
 svg.innerHTML=defs+chart.body.replace('class="fund-width"','class="fund-width" width="'+(p?4+p*4.8:0)+'"')
   .replace('class="fund-head"','class="fund-head" transform="translate('+p*4.8+' 23)"')
   .replace('stroke-dasharray="0 101"','stroke-dasharray="'+(p*chart.sweep/360)+' 101"')
   .replace('class="fund-hand"','class="fund-hand" transform="translate(60 60) rotate('+(chart.start+p*chart.sweep/100)+')"')
   .replace('class="fund-level"','class="fund-level" transform="translate(0 '+(115-p*1.1)+')"');
 if(gradient?.enabled&&validGradient(gradient)){
   const grad=svg.querySelector('#fund-light'), rad=gradient.angle*Math.PI/180;
   // SVG coordinates interpret the same direction as CSS: 0° up, 90° right.
   const x=Math.sin(rad)*50,y=-Math.cos(rad)*50;
   for(const [k,v] of Object.entries({x1:50-x,y1:50-y,x2:50+x,y2:50+y}))grad.setAttribute(k,v+'%');
   grad.replaceChildren(...gradientStops(gradient).map(({color,opacity},i,stops)=>{
     const stop=document.createElementNS(svg.namespaceURI,'stop');
     stop.setAttribute('offset',String(i/(stops.length-1)));stop.setAttribute('stop-color',color);stop.setAttribute('stop-opacity',String(opacity/100));return stop;
   }));
   // Solid geometric bars also use the custom gradient inside the moving
   // progress window. Keep the unfilled track and motif accents intact.
   for(const part of svg.querySelectorAll('[clip-path="url(#fund-window)"] [fill="var(--accent)"]'))
     part.setAttribute('fill',lit);
 }
 host.append(svg);
 return true;
}

// One cursor per source. Back-to-back totals start where the last frame stopped.
const cursors=new WeakMap();
const units={'حمایت':'تومان','فالو':'فالو','ساب':'ساب','امتیاز':'امتیاز','ارز پلتفرم':'KICKs'};
export function goalLabel(o,amount,target,pct,num,ownPercent){
  const unit=units[o.source]||'';
  const base=num(amount)+' از '+num(target)+(unit?' '+unit:'');
  const percent=o.percent&&!ownPercent?' · '+num(pct)+'٪':'';
  const rest=pct>=100?' · تکمیل شد':o.remaining?' · '+num(target-amount)+' مانده':'';
  if(rest&&Object.hasOwn(tracks,ownPercent)&&!Object.hasOwn(simpleBars,ownPercent))return base+'\n'+rest.slice(3);
  return base+percent+rest;
}

export function clearGoal(host){
  const job=cursors.get(host);
  if(job?.frame)cancelAnimationFrame(job.frame);
  cursors.delete(host);
}
export function moveGoal(stage,host,bar,key,config,goal,marks,reduced,format,replay){
  const {amount,target,pct}=goal;
  const opts=config.options;
  const signature=[config.theme,key,opts.source,opts.baseline,opts.resetAt,target].join('/');
  let last=cursors.get(host);
  clearGoal(host);
  if(last?.signature!==signature)last=null;
  const end=clip(amount*100/target);
  const from=replay?0:last?.value??0;
  const rising=last && !replay && amount>last.amount;
  const milestone=rising&&[...marks,100].some(n=>last.pct<n&&pct>=n);
  const now=performance.now();
  const delta=rising?(amount-last.amount)/target:0;
  const recent=rising && last.riseAt!==undefined && now-last.riseAt<650;
  const state={signature,value:from,amount,pct,riseAt:rising?now:last?.riseAt};
  cursors.set(host,state);
  const ring=Object.hasOwn(rings,key);
  const tank=key==='seeds'||key==='wavegoal';
  const custom=ring||tank||Object.hasOwn(tracks,key);
  const art=bar.classList?.contains?.('goal-art')||bar.classList?.has?.('goal-art');
  const plot=ring?'dial':tank?'tank':custom?'rail':art?'art':'base';
  stage.dataset.plot=plot;
  const simple=Object.hasOwn(simpleBars,key);
  stage.dataset.simple=simple?key:'';
  stage.dataset.fund=key||config.theme;
  stage.dataset.narrow=config.width<405?'true':'false';
  stage.style.setProperty('--fund-mark',opts.markColor||'var(--accent)');
  stage.style.setProperty('--fund-time',(4.2/config.animSpeed)+'s');
  if(custom && opts.percent)host.dataset.percent=format(pct)+'٪';
  else delete host.dataset.percent;
  const quiet=reduced||config.layout.intensity==='static'||document.hidden;
  const low=config.layout.intensity==='low';
  // A small tip settles quickly. Coalesce bursts, reserving the longest beat for a milestone.
  const beat=recent?300:milestone?850:rising?340+Math.min(390,delta*1700):760;
  const ms=Math.min(1050,(low?180:beat)/config.animSpeed);
  const part=cls=>bar.querySelector?.('.fund-'+cls);
  const width=part('width'),head=part('head'),arc=part('arc'),hand=part('hand'),level=part('level');
  const sweep=rings[key];
  const draw=p=>{
    state.value=p;
    if(width){
      width.setAttribute('width',p>0?4+p*4.8:0);
      head.setAttribute('transform','translate('+p*4.8+' 23)');
      head.setAttribute('opacity',p>0?1:0);
    }else if(arc){
      arc.setAttribute('stroke-dasharray',(p*sweep/360)+' 101');
      hand.setAttribute('transform','translate(60 60) rotate('+((sweep===360?0:-sweep/2)+p*sweep/100)+')');
    }else if(level){
      level.setAttribute('transform','translate(0 '+(key==='seeds'?109-p*.83:115-p*1.1)+')');
    }else if(plot==='base')bar.style.setProperty('--pct',p+'%');
  };
  if(quiet||typeof requestAnimationFrame!=='function'){draw(end);return}
  if(!simple&&rising&&!low && !recent && stage.dataset.power!=='clean'){
    const glow=milestone?'1.54':String(1.12+Math.min(.26,delta*1.35));
    bar.animate([{filter:'brightness(1)'},{filter:'brightness('+glow+')'},{filter:'brightness(1)'}],
      {duration:ms,easing:'ease-out'});
  }
  if (!simple && rising && !low && stage.dataset.power!=='clean' && (milestone||!recent)){
    const cursor=head||hand||level;
    if(cursor){
      const effect=document.createElementNS('http://www.w3.org/2000/svg','circle');
      effect.setAttribute('cx',level?60:0);
      effect.setAttribute('cy',hand?-43:level?Math.max(14,110-end):0);
      effect.setAttribute('r',milestone?15:10);
      effect.setAttribute('fill','none');
      effect.setAttribute('stroke',milestone?b:a);
      effect.setAttribute('stroke-width',1.8);
      effect.style.transformBox='fill-box';
      effect.style.transformOrigin='center';
      if(level)bar.append(effect);
      else cursor.append(effect);
      const pulse=effect.animate([{transform:'scale(.25)',opacity:0},{opacity:1,offset:.24},
        {transform:'scale(1.4)',opacity:0}],{delay:ms*.52,duration:ms*.8,fill:'both',easing:'ease-out'});
      pulse.onfinish=pulse.oncancel=()=>effect.remove();
    }
  }
  if(plot==='art'){
    if(from!==end && !low){
      const shape=stage.dataset.design;
      // Grow the individual ornaments; keep the text and the silhouette at rest.
      const pieces=bar.querySelectorAll(':scope > g');
      if(['cherry','luna','crush','frost','orchard','girih'].includes(shape)){
        const start=Math.floor(Math.min(from,end)*pieces.length/100);
        const limit=Math.ceil(Math.max(from,end)*pieces.length/100);
        for(let i=start;i<limit;i++){
          const piece=pieces[i];
          piece.style.transformBox='fill-box';piece.style.transformOrigin='center bottom';
          piece.animate([{opacity:.15,scale:'.7'},{scale:'1.06',offset:.72},{scale:'1'}],
            {duration:ms*.48,delay:(i-start)*ms*.5/Math.max(1,limit-start),fill:'backwards'});
        }
      }else if(shape==='railway'){
        bar.lastElementChild.animate([{translate:((from-end)*1.51)+'px 0'},{translate:'0px 0'}],{duration:ms,easing:'ease-out'});
      }else if(shape==='elixir'){
        bar.querySelector('[clip-path] g')?.animate([{translate:'0 '+((end-from)*.74)+'px'},{translate:'0 0'}],{duration:ms,easing:'ease-out'});
      }else if(shape==='constellation'){
        bar.querySelector('path[pathLength]')?.animate([{strokeDasharray:from+' 101'},{strokeDasharray:end+' 101'}],{duration:ms});
      }
    }
    draw(end);return;
  }
  if(from===end){draw(end);return}
  const began=performance.now();
  function frame(now){
    const t=Math.max(0,Math.min(1,(now-began)/ms));
    if(!bar.isConnected||document.hidden||t>=1){draw(end);state.frame=0;return}
    const eased=key==='storm'||key==='lan'?Math.round(20*t)/20:
      ring?(1-Math.cos(t*Math.PI))/2:tank?t*t*(3-2*t):1-(1-t)**3;
    draw(from+(end-from)*eased);
    state.frame=requestAnimationFrame(frame);
  }
  draw(from);
  state.frame=requestAnimationFrame(frame);
}
