import React, { useEffect, useRef, useState } from 'react';
import { Check, X, MessageSquare, RefreshCw, Copy } from 'lucide-react';
import { requestApi } from '../api/client';
import { GlassButton, GlassCard, StatusBadge } from './ui/GlassPrimitives';
import { badgeCommand, manualBadgeKind } from '../utils/channelRewardPresets';
import type { ChannelPointReward } from '../types/patogh';
import { SurfaceState } from './ui/SurfaceState';

type PendingRequest = {id:string; reward_title?:string; reward_id?:string; username?:string; input?:string; can_manage?:boolean|null};

export function ChannelPointRequests({demo,isModerator=false,rewards=[]}: {demo:boolean;isModerator?:boolean;rewards?:ChannelPointReward[]}) {
  const [open,setOpen]=useState(false);
  const [items,setItems]=useState<PendingRequest[]>([]);
  const [notice,setNotice]=useState('');
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(false);
  const [busy,setBusy]=useState('');
  const version=useRef(0);
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true; return ()=>{mounted.current=false;version.current++;}},[]);
  const refresh=async():Promise<PendingRequest[]|null>=>{
    if(demo)return [];
    const current=++version.current;
    setLoading(true);setError('');
    const response=await requestApi<{pending?:PendingRequest[];error?:string;guidance?:string}>('/api/channel-points',{cache:'no-store'});
    if(!mounted.current||current!==version.current)return null;
    setLoading(false);
    if(!response.ok||response.data?.error||response.data?.guidance||!Array.isArray(response.data?.pending)){
      setError(response.error||response.data?.error||response.data?.guidance||'صف درخواست‌ها دریافت نشد.');
      return null;
    }
    const rows=response.data.pending;
    setItems(rows);return rows;
  };
  const badgeFor=(item:PendingRequest)=>{
    const reward=rewards.find(r=>r.id===item.reward_id);
    return manualBadgeKind(reward?.title || item.reward_title, reward?.description);
  };
  const copyCommand=async(command:string)=>{
    try { await navigator.clipboard.writeText(command);setNotice('دستور کپی شد؛ صاحب کانال باید آن را در چت Kick اجرا کند.'); }
    catch { setNotice('کپی خودکار ممکن نبود؛ دستور را از متن انتخاب و کپی کنید.'); }
  };
  const decide=async (id:string,action:'accept'|'reject')=>{
    if(demo||busy||loading)return;
    const item=items.find(r=>r.id===id);
    const badge=item&&badgeFor(item);
    if(action==='accept'&&badge){
      if(isModerator)return;
      if(!window.confirm('آیا بج '+badge+' را در Kick برای همین بیننده اعطا کرده‌اید؟ تأیید فقط درخواست را تکمیل می‌کند، نه اعطای بج.'))return;
    }
    setBusy(id);setNotice('');setError('');
    const response=await requestApi<{ok:boolean;id:string;status:string}>('/api/channel-points/redemptions/'+encodeURIComponent(id)+'/'+action,{method:'POST'});
    if(!mounted.current)return;
    if(!response.ok||!response.data?.ok||response.data.id!==id||response.data.status!==(action==='accept'?'accepted':'rejected')){
      setError(response.error||'تعیین تکلیف در Kick تأیید نشد؛ فهرست را تازه کنید.');
      setBusy('');return;
    }
    setItems(prev=>prev.filter(item=>item.id!==id));
    const read=await refresh();
    if(!mounted.current)return;
    setNotice(read&&!read.some(item=>item.id===id) ? 'تصمیم در Kick ثبت و از صف بازخوانی شد.' : 'تصمیم در Kick ثبت شد؛ وضعیت تازهٔ صف هنوز تأیید نشده است.');
    setBusy('');
  };
  return <GlassCard padding="p-3 sm:p-4" className="space-y-2.5">
    <div className="flex items-center justify-between gap-2 flex-wrap">
      <button type="button" className="flex min-w-0 items-center gap-2 font-bold text-sm text-[var(--text-primary)]" aria-expanded={open}
        onClick={()=>{setOpen(!open);if(!open)void refresh();}}><MessageSquare className="w-4 h-4 text-[var(--accent-ink)]"/> پیام‌ها و صف درخواست‌ها {open&&<StatusBadge>{items.length}</StatusBadge>}</button>
      {open&&!demo&&<GlassButton type="button" aria-label="تازه‌سازی صف درخواست‌ها" title="تازه‌سازی صف درخواست‌ها" disabled={loading||!!busy} onClick={()=>{setNotice('');void refresh();}}><RefreshCw className="w-4 h-4" aria-hidden="true"/></GlassButton>}
    </div>
    {open&&<div className="space-y-2 text-xs">
      <p className="text-[var(--text-secondary)]">قبل از نمایش یا خواندن متن بیننده، آن را بررسی کنید. اگر زمان اجرای اکشن «بعد از تأیید» است، با تأیید درخواست اجرا می‌شود.</p>
      {demo?<SurfaceState compact title="صف واقعی در حالت نمایشی متصل نیست."/>:
        error?<p role="alert" className="text-[var(--danger)]">{error}</p>:
        loading?<SurfaceState compact kind="loading" title="دریافت صف از Kick…"/>:
        !items.length?<SurfaceState compact title="درخواستی در صف انتظار نیست."/>:null}
      {notice&&<p role="status" className="text-[var(--text-secondary)]">{notice}</p>}
      <div className="max-h-72 overflow-y-auto space-y-2">
        {items.map(item=>{const badge=badgeFor(item);const command=badge&&badgeCommand(badge,item.username);return <div key={item.id} className="glass-panel p-2.5 flex flex-wrap items-start gap-2">
          <div className="flex-1 min-w-0 basis-48">
            <div className="flex items-center gap-2 flex-wrap"><strong>{item.reward_title||'پاداش'}</strong><bdi className="text-[var(--text-muted)]">{item.username||'ناشناس'}</bdi></div>
            {item.input&&<p className="mt-1 whitespace-pre-wrap break-words text-[var(--text-secondary)]" dir="auto">{item.input}</p>}
            {badge&&<div className="mt-2 space-y-1.5 rounded-lg border border-[var(--border-subtle)] p-2 text-[var(--text-secondary)]">
              <p>درخواست بج {badge} · اعطای دستی توسط صاحب کانال در Kick</p>
              {isModerator?<p>از صاحب کانال بخواهید بج را اعطا و درخواست را تکمیل کند.</p>:<>
                {command&&<div className="flex flex-wrap items-center gap-2"><code dir="ltr" className="select-all break-all">{command}</code><GlassButton type="button" aria-label="کپی دستور اعطای بج" title="کپی دستور اعطای بج" onClick={()=>void copyCommand(command)}><Copy className="w-3.5 h-3.5" aria-hidden="true"/></GlassButton></div>}
                <p>دستور را در چت Kick با حساب صاحب کانال اجرا کنید یا از بخش Roles در داشبورد Kick بج را بدهید. سپس درخواست را تأیید کنید.</p>
              </>}
            </div>}
            {item.can_manage===false&&<p className="mt-1 text-[var(--text-secondary)]">تعیین تکلیف از داشبورد Kick</p>}
          </div>
          <GlassButton type="button" disabled={!!busy||loading||item.can_manage===false||!!error||notice.includes('هنوز تأیید نشده')||(!!badge&&isModerator)} aria-label="تأیید درخواست" title="تأیید درخواست" onClick={()=>void decide(item.id,'accept')}><Check className="w-4 h-4" aria-hidden="true"/></GlassButton>
          <GlassButton type="button" disabled={!!busy||loading||item.can_manage===false||!!error||notice.includes('هنوز تأیید نشده')} aria-label="رد درخواست" title="رد درخواست" onClick={()=>void decide(item.id,'reject')}><X className="w-4 h-4 text-[var(--danger)]" aria-hidden="true"/></GlassButton>
        </div>})}
      </div>
    </div>}
  </GlassCard>;
}
