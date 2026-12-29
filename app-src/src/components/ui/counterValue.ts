// Exponential ease-out matching the original counter; exact end result.
export function counterValueAt(from:number,to:number,elapsed:number) {
  if(elapsed<=0)return from;
  if(elapsed>=650)return to;
  return Math.round(from+(to-from)*(1-2**(-10*elapsed/650)));
}
