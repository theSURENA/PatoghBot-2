import type { ActionStep, RedeemMediaLayout } from '../../types/patogh';

export function boundMediaLayout(rect: RedeemMediaLayout): RedeemMediaLayout {
  const clamp = (n:number, lo:number, hi:number) => Math.min(hi, Math.max(lo, Math.round((Number.isFinite(n)?n:lo)*100)/100));
  const width=clamp(rect.width,2,100),height=clamp(rect.height,2,100);
  return {width,height,x:clamp(rect.x,0,100-width),y:clamp(rect.y,0,100-height),fit:rect.fit==='cover'?'cover':'contain'};
}

export function defaultMediaLayout(step:ActionStep):RedeemMediaLayout {
  const width=({sm:34,md:52,lg:74,full:92})[step.size??'md'];
  const height=width;
  const x=step.position.endsWith('left')?4:step.position.endsWith('right')?96-width:(100-width)/2;
  const y=step.position.startsWith('top')?4:step.position.startsWith('bottom')?96-height:(100-height)/2;
  return boundMediaLayout({x,y,width,height,fit:'contain'});
}

// Keep the server's existing time limit and minimum in the suggestion.
export function suggestedDuration(seconds:number):number|null {
  if (!Number.isFinite(seconds)||seconds<=0) return null;
  return Math.min(60,Math.max(.5,Math.ceil(seconds*1000)/1000));
}
export const BUILTIN_DURATIONS:Record<string,number>={ding:.37,pop:.21,coin:.42,fanfare:.95,alert:.70,chime:.75};
