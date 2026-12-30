// Snap physical origin, not saved geometry.
export function outputFit(b,v,d=1){
  d=Math.max(.25,+d||1);
  const snap=(p,n,w)=>Math.max(0,Math.min(Math.floor((Math.max(0,w-n)+1e-8)*d),Math.round(p*d)))/d;
  return {left:snap(b.x,b.width,v.width),top:snap(b.y,b.height,v.height),transform:Math.abs(b.zoom-1)<1e-9?'none':'scale('+b.zoom+')'};
}
