const TZ='Asia/Tehran';
const dayMs=86400000;
const persian=new Intl.DateTimeFormat('en-US-u-ca-persian',{year:'numeric',month:'numeric',day:'numeric',timeZone:TZ});
const gregorian=new Intl.DateTimeFormat('en-US-u-ca-gregory',{year:'numeric',month:'numeric',day:'numeric',timeZone:TZ});
const monthFormat=new Intl.DateTimeFormat('fa-IR-u-ca-persian',{year:'numeric',month:'long',timeZone:TZ});
function parts(format:Intl.DateTimeFormat, ms:number){
  const p=Object.fromEntries(format.formatToParts(ms).map(x=>[x.type,x.value]));
  return {year:Number(p.year),month:Number(p.month),day:Number(p.day)};
}
export function persianDayKey(ms:number){
  const p=parts(persian,ms);
  return [p.year,p.month,p.day].join('-');
}
export function tehranNoon(ms:number){
  const {year,month,day}=parts(gregorian,ms);
  return Date.UTC(year,month-1,day,12);
}
export function monthStart(ms:number){
  const noon=tehranNoon(ms);
  return noon-(parts(persian,noon).day-1)*dayMs;
}
export function shiftMonth(ms:number, direction:-1|1) {
  const first=monthStart(ms);
  if(direction===-1)return monthStart(first-dayMs);
  // No Persian calendar month exceeds 31 days. Move to first day
  // of the next calendar month and preserve Tehran day boundaries.
  return monthStart(first+31*dayMs);
}
export function monthModel(ms:number) {
  const start=monthStart(ms);
  const {year,month}=parts(persian,start);
  const days:Array<{ms:number,key:string,day:number}>=[];
  for(let i=0;i<31;i++){
    const at=start+i*dayMs;
    const p=parts(persian,at);
    if(p.year!==year||p.month!==month)break;
    days.push({ms:at,key:persianDayKey(at),day:p.day});
  }
  const offset=(new Date(start).getUTCDay()+1)%7; // شنبه first
  return {label:monthFormat.format(start),days,offset,start};
}
