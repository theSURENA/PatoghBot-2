import { ChannelPicker } from '../components/ChannelPicker';
import React, { useState } from 'react';
import { History, Plus, ShieldCheck, Trash2, UserCheck, Users } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { formatFaNumber } from '../utils/formatters';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, EmptyState, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';
import { SwitchToggle } from '../components/ui/SwitchToggle';

export function ModeratorsPage() {
  const {
    session, moderators,
    auditLog,
    addModerator,
    removeModerator,
  } = usePatogh();

  const [username, setUsername] = useState('');
  const labels:Record<string,string>={commands:'دستورها و تایمرها',draws:'قرعه‌کشی، نظرسنجی و صف بیننده',chat:'چت و مدیریت پیام‌ها',stream:'عنوان و بازی',settings:'تنظیمات کانال و ربات',music:'صف و پخش آهنگ',points:'امتیاز، جوایز و اکشن‌ها',donations:'مدیریت حمایت‌ها',automation:'قوانین و اجرای دستی',obs:'مدیریت خروجی و کنترل OBS'};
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
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Add Moderator + 1-click Mod Mode */}
        <div className="lg:col-span-5 space-y-5">
          <GlassCard className="space-y-4">
            <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
              <Plus className="w-4 h-4 text-[var(--accent-ink)]" />
              افزودن مادریتور به پنل
            </div>
            <form onSubmit={handleAdd} className="space-y-3.5">
              <input
                type="text"
                value={username} disabled={!!editing || busy}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="نام کاربری در چت"
                dir="ltr"
                className="glass-input w-full rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-left"
              />
              <fieldset disabled={busy} className="space-y-3 text-xs">
                <p>دسترسی‌ها برای تغییرات این کانال هستند. مشاهدهٔ اتاق کنترل و گزارش‌ها برای مادریتور فعال می‌ماند.</p>
                <div className="flex gap-2">
                  <GlassButton type="button" onClick={()=>change(preset(false))}>فقط مشاهده</GlassButton>
                  <GlassButton type="button" onClick={()=>change(preset(true))}>همهٔ مجوزهای مادریتور</GlassButton>
                </div>
                {Object.entries(labels).map(([k,label])=><div className="flex items-center justify-between" key={k}>
                  <span>{label}</span>
                  <SwitchToggle checked={permissions[k]} onChange={()=>change({...permissions,[k]:!permissions[k]})} label={label}/>
                </div>)}
                {permissions.automation && <p>قوانین به مجوز چت و اجرای زنجیره‌های دستی به همهٔ مجوزها نیاز دارد. طراحی زنجیره فقط برای صاحب کانال است.</p>}
                <AmberButton type="submit" className="w-full text-xs">{editing?'ذخیره دسترسی':'ثبت مادریتور'}</AmberButton>
                {editing && <GlassButton type="button" onClick={reset}>لغو ویرایش</GlassButton>}
              </fieldset>
            </form>
          </GlassCard>

          <GlassCard className="space-y-3">
            <div className="text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-[var(--accent-ink)]" />
              ورود سریع با نقش مادریتور
            </div>
            <p className="text-xs text-[var(--text-secondary)] leading-6">
              کانال‌هایی که شما در آن‌ها دسترسی مادریتور دارید با یک کلیک قابل مدیریت هستند.
            </p>
            <ChannelPicker />
          </GlassCard>
        </div>

        {/* Permissions Matrix */}
        <GlassCard className="lg:col-span-7 space-y-3">
          <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[var(--accent-ink)]" />
            ماتریس دسترسی مدیران چت ({formatFaNumber(moderators.length)})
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
                  className="glass-panel rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="font-bold text-sm text-[var(--text-primary)]">
                      <Bdi>{m.username}</Bdi> <button type="button" className="text-[var(--accent-ink)]" onClick={() => {setUsername(m.username);edit(m.id);change(m.permissions || {...preset(true),commands:m.canEditCommands,draws:m.canManageRaffle});window.scrollTo({top:0})}}>ویرایش</button>
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[10px]">
                      {Object.keys(labels).filter(k=>m.permissions?.[k]).map(k=><span key={k} className="px-2 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)]">{labels[k]}</span>)}
                      {m.permissions && !Object.values(m.permissions).some(Boolean) && <span>فقط مشاهده</span>}
                      <span className="px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                        تاریخ: {m.addedAt}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void removeModerator(m.id)}
                    className="p-2 rounded-xl hover:bg-[var(--danger-soft)] text-[var(--text-muted)] hover:text-[var(--danger)]"
                    title="حذف دسترسی"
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
      <GlassCard className="space-y-3">
        <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
          <History className="w-4 h-4 text-[var(--accent-ink)]" />
          گزارش فعالیت‌ها (Audit Log)
        </div>
        <div className="space-y-2">
          {auditLog.slice(0, 8).map((log) => (
            <div
              key={log.id}
              className="glass-panel rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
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
      </GlassCard>
    </div>
  );
}
