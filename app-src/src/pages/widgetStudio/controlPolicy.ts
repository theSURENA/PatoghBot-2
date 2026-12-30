// Field ownership across the studio's tabs, including legacy config compatibility.
export function quickOptionKeys(id:string):string[] {
  if(id.startsWith('W05')) return ['target','count','percent','remaining'];
  if(id==='W09'||id==='W38') return ['limit','prefix','hideCommands'];
  if(id==='W17a') return ['seconds','trigger','finish','clock'];
  return [];
}
export function hasTimeZone(id:string, timer:string|undefined, trigger:string|undefined, timestamps:boolean):boolean {
  return ((id==='W09'||id==='W38')&&timestamps) ||
    (id.startsWith('W17')&&(timer==='ساعت'||timer==='افطار و سحر'||trigger==='ساعت هدف'));
}
export function emptyVisible(c:{showEmptyState:boolean;autoHideWhenEmpty:boolean}):boolean {
  return c.showEmptyState&&!c.autoHideWhenEmpty;
}
export function emptyStatePatch(visible:boolean) {
  return {showEmptyState:visible,autoHideWhenEmpty:!visible};
}

// Mirrors catalog.accepts: static sources do not receive ordinary events.
export function eventControls(id:string,o:Record<string,any>|undefined) {
  const goal=id.startsWith('W05');
  const timer=id.startsWith('W17');
  const event=id==='W10' ? !!o?.keyword?.trim() && !o?.pin : goal ? o?.source!=='دستی' : timer ? o?.timer==='دوناتون' :
    ['W01','W02','W04','W06','W07','W08','W09','W11','W16','W19','W20','W21','W22',
     'W23','W24','W25','W27','W28','W32','W34','W35','W38'].includes(id);
  return {event, volume:event||goal||id==='W42'||(timer&&o?.timer==='شمارش معکوس')};
}
