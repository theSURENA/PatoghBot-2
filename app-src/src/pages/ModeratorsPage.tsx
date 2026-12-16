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
    switchToModeratedChannel,
  } = usePatogh();

  const [username, setUsername] = useState('');
  const [canCommands, setCanCommands] = useState(true);
  const [canRaffle, setCanRaffle] = useState(true);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!await addModerator(username, canCommands, canRaffle)) return;
    setUsername('');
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
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="نام کاربری در چت"
                dir="ltr"
                className="glass-input w-full rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-left"
              />
              {session.isDemo ? <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span>اجازه‌ی ویرایش دستورها و تایمرها</span>
                  <SwitchToggle
                    checked={canCommands}
                    onChange={() => setCanCommands((v) => !v)}
                    label="ویرایش دستورها"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span>اجازه‌ی مدیریت قرعه‌کشی و نظرسنجی</span>
                  <SwitchToggle
                    checked={canRaffle}
                    onChange={() => setCanRaffle((v) => !v)}
                    label="مدیریت قرعه‌کشی"
                  />
                </div>
              </div> : <p className="text-xs">مدیر به همهٔ ابزارهای عملیاتی ربات و مینی‌اپ دسترسی خواهد داشت.</p>}
              <AmberButton type="submit" className="w-full text-xs">
                ثبت مادریتور
              </AmberButton>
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
            <GlassButton
              onClick={() => switchToModeratedChannel('pardis_play')}
              className="w-full text-xs"
            >
              ورود به اتاق کنترل کانال <Bdi>pardis_play</Bdi>
            </GlassButton>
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
                      <Bdi>{m.username}</Bdi>
                    </div>
                    <div className="flex flex-wrap gap-1.5 text-[10px]">
                      <span
                        className={`px-2 py-0.5 rounded-full ${
                          m.canEditCommands
                            ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                            : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                        }`}
                      >
                        دستورها: {m.canEditCommands ? 'مجاز' : 'محدود'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full ${
                          m.canManageRaffle
                            ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                            : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                        }`}
                      >
                        قرعه‌کشی: {m.canManageRaffle ? 'مجاز' : 'محدود'}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                        تاریخ: {m.addedAt}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void removeModerator(m.id)}
                    className="p-2 rounded-xl hover:bg-rose-500/15 text-[var(--text-muted)] hover:text-rose-400"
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
