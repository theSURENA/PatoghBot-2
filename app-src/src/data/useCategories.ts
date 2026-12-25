import {useEffect, useState} from 'react';
import {searchGameCategories, type GameCategoryItem} from './gameCategories';
import {requestApi} from '../api/client';

export type CategoryOption = GameCategoryItem & {remoteId?:number; thumb?:string};
type Remote = {id:number; name:string; thumbnail?:string; viewers?:number};
const aliases: Record<string,string> = {
  'جی تی ای':'Grand Theft Auto','جی تی ای وی':'Grand Theft Auto V','فری فایر':'Free Fire',
  'کالاف':'Call of Duty','کالاف دیوتی':'Call of Duty','کالاف موبایل':'Call of Duty: Mobile',
  'پابجی موبایل':'PUBG Mobile','دیسپچ':'Dispatch','ولورانت':'Valorant','وارزون':'Warzone',
  'فیفا':'EA Sports FC','اف سی':'EA Sports FC','فورتنایت':'Fortnite','ماینکرفت':'Minecraft',
  'ددلاک':'Deadlock','مارول رایولز':'Marvel Rivals','سایبرپانک':'Cyberpunk','هیدیز':'Hades',
  'جی تی ای آنلاین':'Grand Theft Auto Online','کلش آف کلنز':'Clash of Clans','بازی':'Games',
  'بتلفیلد':'Battlefield','ای فوتبال':'eFootball','آرک ریدرز':'ARC Raiders','آمانگ آس':'Among Us',
  'رزیدنت اویل':'Resident Evil','وارکرفت':'Warcraft','ورلد آف وارکرفت':'World of Warcraft',
  'فورزا':'Forza','فورزا هورایزن':'Forza Horizon','گاد آف وار':'God of War','دوم':'Doom',
};
export function categoryQueries(input: string) {
  const q = input.trim().replace(/[۰-۹]/g, n=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(n))).replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[\s‌]+/g,' ');
  const key = q.replace(/\s*\d+$/,'').trim();
  const alias = aliases[key];
  const names = searchGameCategories(q).map(x => x.name);
  const first = alias ? alias + q.slice(key.length) : q;
  return [...new Set([first,...names])].filter(name=>name.length>=3).slice(0,4);
}

export function useCategories(input:string, open:boolean, demo:boolean, token='') {
  const [items,setItems] = useState<CategoryOption[]>([]);
  const [hint,setHint] = useState('');
  useEffect(() => {
    if (!open) return;
    if (demo) {setItems(searchGameCategories(input)); return;}
    let stale = false;
    const queries = input.trim() ? categoryQueries(input) : [];
    setItems([]);
    setHint(queries.length ? 'در حال جست‌وجو…' : 'نام یا بخشی از نام بازی را بنویسید.');
    if (!queries.length) return;
    const base = token ? '/api/monitor/categories?token='+encodeURIComponent(token)+'&q=' : '/api/categories/search?q=';
    const timer = setTimeout(async () => {
      const replies = await Promise.all(queries.map(q=>requestApi<{items:Remote[]}>(base+encodeURIComponent(q))));
      if (stale) return;
      const results = new Map<number,CategoryOption>();
      for (const reply of replies) for (const c of reply.data?.items || []) {
        const local = searchGameCategories(c.name).find(l=>l.name.toLowerCase()===c.name.toLowerCase());
        results.set(c.id,{id:String(c.id),remoteId:Number(c.id),name:c.name,faName:local?.faName || c.name,
          aliases:[],tag:c.viewers==null?'دستهٔ پخش':c.viewers.toLocaleString('fa-IR')+' بیننده',
          gradient:'from-[#2A5C42] to-[#B45309]',glyph:c.name.slice(0,3),thumb:c.thumbnail});
      }
      setItems([...results.values()]);
      setHint(replies.some(r=>!r.ok) ? 'دریافت فهرست بازی‌ها کامل نشد.' : 'نتیجه‌ای پیدا نشد. نام انگلیسی را هم امتحان کنید.');
    },300);
    return () => {stale=true; clearTimeout(timer);};
  },[input,open,demo,token]);
  return {items,hint};
}
