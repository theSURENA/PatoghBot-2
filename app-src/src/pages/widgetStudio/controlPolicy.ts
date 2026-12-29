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
