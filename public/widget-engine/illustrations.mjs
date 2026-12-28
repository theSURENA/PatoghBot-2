// Fixed paths and bounded numbers only. User text is always assigned via textContent.
const range=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const clamp=x=>Math.min(1,Math.max(0,Number(x)||0));
const a='var(--accent)', b='var(--second)';
const group=(x,y,body,attrs='')=>`<g transform="translate(${x} ${y})" ${attrs}>${body}</g>`;
const dot=(x,y,r,c)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const path=(d,c,stroke='none',w=1)=>`<path d="${d}" fill="${c}" stroke="${stroke}" stroke-width="${w}"/>`;
const sparkle=path('M0 -9 Q1 -1 7 0 Q1 1 0 9 Q-1 1 -7 0 Q-1 -1 0 -9',a);
const sky=range(22,i=>dot(i*67%219,5+i*i*3%52,i%3===0?1:.55,'#ffffff8a'));
const ground=path('M1 74Q50 63 103 72T219 70V78H1Z',a);
// A partially filled final step retains fractional progress.
function milestones(p,count,shape) {
  const pitch=220/count;
  return range(count,i=>{
    const level=clamp(p*count-i);
    const mask='<clipPath id="step'+i+'"><rect x="-16" y="'+(16-32*level)+'" width="32" height="32"/></clipPath>';
    return group(pitch*(count-i-.5),18,mask+'<g opacity=".18">'+shape+'</g>'+
      '<g clip-path="url(#step'+i+')">'+shape+'</g>');
  });
}
const paw=path('M-9 7Q0 -9 9 7Q12 15 3 12Q0 11 -3 12Q-12 15 -9 7',a)+
  [[-11,-2],[-4,-9],[4,-9],[11,-2]].map(([x,y])=>dot(x,y,3.3,a)).join('');
const crystal=path('M0 -15L11 0L0 15L-11 0Z',b)+path('M0 -15L0 15L-11 0Z',a)+path('M0 -15L11 0H0Z','#ffffffaa');
const heart=path('M0 13C-26 -5 -8 -18 0 -8C8 -18 26 -5 0 13','#FF459F',a,1.3)+path('M-9 -5L-6 -9L-4 -5L-6 -2Z','#fff');
const scenes={
  cherry:p=>milestones(p,7,paw),
  luna:p=>path('M8 18H212','none',a,1)+milestones(p,8,crystal),
  crush:p=>milestones(p,6,heart),
  frost:p=>range(12,i=>group(198-17.5*i,5,path('M0 26L8 0H22L14 26Z',i<3?b:a),
    'opacity="'+(.17+.83*clamp(12*p-i))+'"')),

  orchard:p=>sky+dot(181,19,14,b)+path('M0 66Q32 37 84 54T220 38V75H0','#59ac9644')+ground+
    range(5,i=>{
      const level=clamp(5*p-i),h=[40,58,66,50,37][i];
      const leaves=path('M0 0Q-26 -5 -12 -36L0 -58L13 -35Q24 -7 0 0',a)+
        path('M0 0V-58L13 -35Q24 -7 0 0','#125f5566')+path('M0 6V-38M0 -23l-9 -9M0 -15l10 -11','none','#17403d',2)+
        (level>=1?dot(6,-32,3,b)+dot(-8,-18,3,b)+dot(8,-11,2,b):'');
      return group(23+i*43,69,`<g transform="scale(${.55+.45*level} ${(h/65)*(.34+.66*level)})">${leaves}</g>`,`opacity="${.22+.78*level}"`);
    })+range(14,i=>dot(7+i*15,71+i%4,1.6,i%2?b:'#fff')),
  constellation:p=>{
    const nodes=[[9,56],[39,24],[81,37],[112,10],[131,46],[175,65],[211,17]];
    const d='M'+nodes.map(v=>v.join(' ')).join('L');
    return sky+path(d,'none','#ffffff57',1.5)+
      `<path d="${d}" pathLength="100" stroke="${a}" stroke-width="2.4" stroke-dasharray="${100*p} 101" fill="none"/>`+
      nodes.map(([x,y],i)=>group(x,y,dot(0,0,9,'#fffaad28')+sparkle,`opacity="${i/6<=p&&p>0?1:.3}"`)).join('');
  },
  railway:p=>sky+dot(188,18,14,b)+path('M0 57L38 23L61 43L97 12L138 52L183 32L220 56V66H0','#6c889666')+
    range(22,i=>path(`M${i*10} 67v9`,'none',a,4))+path('M0 68H220','none',b,3)+
    group(4+151*p,27,path('M0 31V4H23V15H43V5H51V15Q63 15 63 30V32H0',a)+
      path('M-3 5H26V0H-3ZM5 9H17V20H5ZM41 3H54V7H41ZM55 31L65 38H51Z',b)+
      range(3,i=>dot(9+i*20,33,7,'#17192B')+dot(9+i*20,33,4,b))+dot(47,-4,4,'#fffb')+dot(35,-12,6,'#fff6')),
  girih:p=>range(10,i=>group(26+42*(i%5),20+40*Math.floor(i/5),
    path('M0 -19L6 -13H13V-6L19 0L13 6V13H6L0 19L-6 13H-13V6L-19 0L-13 -6V-13H-6Z',i%2?a:b)+
    path('M0 -13L4 -4L13 0L4 4L0 13L-4 4L-13 0L-4 -4Z','#104559')+dot(0,0,3,i%2?b:a),
    `opacity="${.15+.85*clamp(10*p-i)}"`)),
  elixir:p=>group(69,0,`<defs><clipPath id="bottle"><path d="M25 11V23C-4 44 6 76 41 76C76 76 86 44 57 23V11Z"/></clipPath></defs>
    <g clip-path="url(#bottle)">${path('M0 0H82V80H0Z','#fff2')}${group(0,81-74*p,
    path('M0 0Q19 -7 41 0T82 0V80H0Z',b)+path('M0 6Q19 13 41 6T82 6V80H0Z',a)+
    dot(21,17,3,'#fff8')+dot(54,24,5,'#fff6')+dot(28,38,2,'white'))}</g>`+
    path('M25 11V23C-4 44 6 76 41 76C76 76 86 44 57 23V11ZM21 6H61V11H21Z','none','#fff9',2)+
    path('M29 30Q17 41 20 53','none','#fffc',4)+group(76,29,sparkle)+group(4,17,sparkle)),
};
export function goalArt(host,key,pct){
  const scene=scenes[key];
  if(typeof scene!=='function'||!Object.hasOwn(scenes,key))return;
  const svg=document.createElementNS(document.querySelector('svg').namespaceURI,'svg');
  svg.setAttribute('viewBox',key==='elixir'?'65 0 90 80':
    ['cherry','luna','crush','frost'].includes(key)?'0 0 220 36':'0 0 220 80');
  svg.setAttribute('aria-hidden','true');
  svg.classList.add('goal-art');
  svg.innerHTML=scene(clamp(pct/100));
  host.append(svg);
  return svg;
}

export function flipTime(host,text,reduced){
  const old=host.textContent;
  if(old===text)return;
  host.replaceChildren(...Array.from(text,(ch,i)=>{
    const part=document.createElement('span');
    part.textContent=ch;
    if(/[0-9۰-۹٠-٩]/.test(ch)){
      part.className='flap';
      if(!reduced && old[i]!==ch)part.classList.add('turn');
    }
    return part;
  }));
}
