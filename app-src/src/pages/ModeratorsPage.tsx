import { ChannelPicker } from '../components/ChannelPicker';
import React, { useState } from 'react';
import { History, Plus, ShieldCheck, Trash2, UserCheck, Users } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { formatFaNumber } from '../utils/formatters';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, EmptyState, GlassButton, GlassCard, StatusBadge } from '../components/ui/GlassPrimitives';
import { SurfaceState } from '../components/ui/SurfaceState';
import { SwitchToggle } from '../components/ui/SwitchToggle';

export function ModeratorsPage() {
  const {
    session, moderators,
    auditLog,
    addModerator,
    removeModerator,
  } = usePatogh();

  const [username, setUsername] = useState('');
  const labels:Record<string,string>={commands:'دستورها و تایمرها',draws:'قرعه‌کشی، نظرسنجی و صف بیننده',chat:'چت و مدیریت پیام‌ها',stream:'عنوان و بازی',settings:'تنظیمات کانال و ربات',music:'صف و پخش آهنگ',points:'امتیاز، جوایز و اکشن‌ها',donations:'مدیریت حمایت‌ها',automation:'قوانین و اجرای دستی',obs:'مدیریت خروجی ویجت‌ها'};
  const preset=(value:boolean)=>Object.fromEntries(Object.keys(labels).map(k=>[k,value]));
  const [permissions,change]=useState<Record<string,boolean>>(()=>preset(false));
  const [editing,edit]=useState<string>();
  const [busy,wait]=useState(false);
  function reset(){setUsername('');edit(undefined);change(preset(false))}
  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    wait(true);
    const ok=await addModerator(username,permissions.commands,permissions.draws,permissions,editing);
    wait(false);
    if(ok)reset();
  };
  return (
    <div className="team-desk space-y-5">
      <p className="pb-intro">دسترسی مادریتورها به بخش‌های پنل را همین‌جا تعیین کن؛ مشاهده‌ی اتاق کنترل و گزارش‌ها برای مادریتور همیشه فعال می‌ماند.</p>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
        {/* Add Moderator + 1-click Mod Mode */}
        <div className="lg:col-span-5 space-y-5">
          <GlassCard className="space-y-4">
            <div className="pb-card-head">
              <h2>
                <Plus className="w-4 h-4" />
                {editing ? 'ویرایش دسترسی مادریتور' : 'افزودن مادریتور به پنل'}
              </h2>
              {editing && <StatusBadge tone="accent">در حال ویرایش</StatusBadge>}
            </div>
            <form onSubmit={handleAdd} className="space-y-3.5">
              <input
                type="text"
                value={username} disabled={!!editing || busy}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="نام کاربری در چت"
                dir="ltr"
                className="glass-input w-full px-3.5 py-2.5 text-sm text-left"
              />
              <fieldset className="team-permissions text-[13px]" disabled={busy}>
                <p className="pb-card-sub">دسترسی‌ها برای تغییرات این کانال هستند. مشاهدهٔ اتاق کنترل و گزارش‌ها برای مادریتور فعال می‌ماند.</p>
                <div className="pb-segmented" role="group" aria-label="پیش‌تنظیم دسترسی مادریتور">
                  <button type="button" aria-pressed={!Object.values(permissions).some(Boolean)} onClick={()=>change(preset(false))}>فقط مشاهده</button>
                  <button type="button" aria-pressed={Object.values(permissions).every(Boolean)} onClick={()=>change(preset(true))}>همهٔ مجوزهای مادریتور</button>
                </div>
                {Object.entries(labels).map(([k,label])=><div className="glass-panel flex items-center justify-between gap-3 px-3.5 py-2.5" key={k}>
                  <span className="font-semibold text-[var(--text-primary)]">{label}</span>
                  <SwitchToggle checked={permissions[k]} onChange={()=>change({...permissions,[k]:!permissions[k]})} label={label}/>
                </div>)}
                {permissions.automation && <p className="pb-card-sub">قوانین به مجوز چت و اجرای زنجیره‌های دستی به همهٔ مجوزها نیاز دارد. طراحی زنجیره فقط برای صاحب کانال است.</p>}
                <AmberButton type="submit" aria-busy={busy} disabled={busy} className="w-full">{editing?'ذخیره دسترسی':'ثبت مادریتور'}</AmberButton>
                {editing && <GlassButton type="button" onClick={reset} className="w-full">لغو ویرایش</GlassButton>}
              </fieldset>
            </form>
          </GlassCard>

          <GlassCard className="space-y-3">
            <div className="pb-card-head">
              <h3>
                <UserCheck className="w-4 h-4" />
                ورود سریع با نقش مادریتور
              </h3>
            </div>
            <p className="pb-card-sub">
              کانال‌هایی که شما در آن‌ها دسترسی مادریتور دارید با یک کلیک قابل مدیریت هستند.
            </p>
            <ChannelPicker />
          </GlassCard>
        </div>

        {/* Permissions Matrix */}
        <GlassCard className="lg:col-span-7 space-y-4">
          <div className="pb-card-head">
            <h2>
              <ShieldCheck className="w-4 h-4" />
              مدیران کانال
            </h2>
            <StatusBadge tone="accent">{formatFaNumber(moderators.length)} مادریتور</StatusBadge>
          </div>

          {moderators.length === 0 ? (
            <EmptyState
              icon={Users}
              title="مادریتوری در پنل ثبت نشده است"
              description="برای دادن دسترسی مدیریت دستورها و قرعه‌کشی به مدیران چت، نام کاربری آن‌ها را اضافه کنید."
            />
          ) : (
            <div className="space-y-2.5">
              {moderators.map((m) => (
                <div
                  key={m.id}
                  className="glass-panel p-3.5 flex flex-wrap items-center justify-between gap-3 text-[13px]"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-[var(--text-primary)]"><Bdi>{m.username}</Bdi></span>
                      <GlassButton type="button" className="min-h-[30px] px-3 text-xs" onClick={() => {setUsername(m.username);edit(m.id);change(m.permissions || {...preset(true),commands:m.canEditCommands,draws:m.canManageRaffle});window.scrollTo({top:0})}}>ویرایش</GlassButton>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {Object.keys(labels).filter(k=>m.permissions?.[k]).map(k=><StatusBadge key={k} tone="accent">{labels[k]}</StatusBadge>)}
                      {m.permissions && !Object.values(m.permissions).some(Boolean) && <StatusBadge>فقط مشاهده</StatusBadge>}
                      <StatusBadge>تاریخ: {m.addedAt}</StatusBadge>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {if(confirm('دسترسی '+m.username+' به این کانال قطع شود؟'))void removeModerator(m.id)}}
                    className="pb-icon-btn"
                    data-tone="danger"
                    title="حذف دسترسی"
                    aria-label="حذف دسترسی"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      </div>

      {/* Audit Log */}
      <GlassCard className="space-y-4">
        <div className="pb-card-head">
          <h2>
            <History className="w-4 h-4" />
            گزارش فعالیت‌ها (Audit Log)
          </h2>
          <span className="pb-card-sub">آخرین {formatFaNumber(Math.min(8, auditLog.length))} فعالیت</span>
        </div>
        {auditLog.length === 0 ? (
          <SurfaceState compact title="هنوز فعالیتی ثبت نشده است" />
        ) : (
        <div className="space-y-2">
          {auditLog.slice(0, 8).map((log) => (
            <div
              key={log.id}
              className="glass-panel px-3.5 py-2.5 flex items-center justify-between gap-3 text-[13px]"
            >
              <div className="min-w-0">
                <Bdi className="font-bold text-[var(--accent-ink)] ml-1.5">{log.actor}</Bdi>
                <span className="text-[var(--text-primary)]">{log.action}</span>
              </div>
              <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                {log.timestamp}
              </span>
            </div>
          ))}
        </div>
        )}
      </GlassCard>
    </div>
  );
}
