import React, { useState } from 'react';
import {
  Activity,
  Bug,
  Crown,
  Eye,
  Globe,
  Megaphone,
  MessageSquareWarning,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { formatFaNumber } from '../utils/formatters';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';
import { SwitchToggle } from '../components/ui/SwitchToggle';

export function AdminPanelPage() {
  const {
    adminStreamers,
    toggleStreamerProPlan,
    impersonateStreamer,
    adminBroadcast,
    publishAdminBroadcast,
    tickets,
    bugReports,
    markBugReviewed,
    directoryStreamers,
    adminBotAccountConnected,
    setAdminBotAccountConnected,
    serviceStatus,
  } = usePatogh();

  const [bcTitle, setBcTitle] = useState(adminBroadcast.title);
  const [bcMsg, setBcMsg] = useState(adminBroadcast.message);
  const [bcAud, setBcAud] = useState<'all' | 'pro' | 'free'>('all');

  const proCount = adminStreamers.filter((s) => s.plan === 'pro').length;
  const openTickets = tickets.filter((t) => t.status === 'open').length;
  const newBugs = bugReports.filter((b) => b.status === 'new').length;

  return (
    <div className="space-y-6">
      {/* Dense Admin KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <GlassCard className="space-y-1">
          <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
            <span>استریمرهای ثبت‌شده</span>
            <Users className="w-4 h-4 text-[var(--accent-ink)]" />
          </div>
          <div className="text-2xl font-black tabular-nums">
            {formatFaNumber(adminStreamers.length)}
          </div>
        </GlassCard>

        <GlassCard className="space-y-1">
          <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
            <span>کانال‌های Pro</span>
            <Crown className="w-4 h-4 text-[var(--accent-ink)]" />
          </div>
          <div className="text-2xl font-black text-[var(--accent-ink)] tabular-nums">
            {formatFaNumber(proCount)}
          </div>
        </GlassCard>

        <GlassCard className="space-y-1">
          <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
            <span>تیکت‌های باز</span>
            <MessageSquareWarning className="w-4 h-4 text-[var(--accent-ink)]" />
          </div>
          <div className="text-2xl font-black tabular-nums">{formatFaNumber(openTickets)}</div>
        </GlassCard>

        <GlassCard className="space-y-1">
          <div className="text-xs text-[var(--text-muted)] flex items-center justify-between">
            <span>گزارش باگ جدید (!باگ)</span>
            <Bug className="w-4 h-4 text-rose-400" />
          </div>
          <div className="text-2xl font-black text-rose-400 tabular-nums">
            {formatFaNumber(newBugs)}
          </div>
        </GlassCard>
      </div>

      {/* Streamers Management + Impersonate + Pro Toggle */}
      <GlassCard className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[var(--accent-ink)]" />
            مدیریت استریمرها و ورود ادمین به داشبورد کانال
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-[var(--text-muted)] border-b border-[var(--border-subtle)] text-right">
                <th className="py-2.5 px-2">کانال</th>
                <th className="py-2.5 px-2">وضعیت ربات</th>
                <th className="py-2.5 px-2">آخرین فعالیت</th>
                <th className="py-2.5 px-2">اشتراک Pro</th>
                <th className="py-2.5 px-2">مشاهده داشبورد</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {adminStreamers.map((st) => (
                <tr key={st.id} className="hover:bg-[var(--bg-elevated)]">
                  <td className="py-2.5 px-2 font-bold">
                    <div>{st.displayName}</div>
                    <Bdi className="text-[11px] text-[var(--text-muted)]">{st.channel}</Bdi>
                  </td>
                  <td className="py-2.5 px-2">
                    <span
                      className={
                        st.botConnected && st.isMod ? 'text-emerald-400' : 'text-[#F5B544]'
                      }
                    >
                      {st.botConnected && st.isMod ? 'متصل و ماد' : 'نیاز به بررسی'}
                    </span>
                  </td>
                  <td className="py-2.5 px-2 text-[var(--text-secondary)]">{st.lastActive}</td>
                  <td className="py-2.5 px-2">
                    <GlassButton
                      onClick={() => toggleStreamerProPlan(st.id)}
                      className="min-h-[30px] px-3 py-1 text-[11px]"
                    >
                      {st.plan === 'pro' ? 'لغو Pro' : 'اعطای Pro'}
                    </GlassButton>
                  </td>
                  <td className="py-2.5 px-2">
                    <AmberButton
                      onClick={() => impersonateStreamer(st.channel)}
                      className="min-h-[30px] px-3 py-1 text-[11px]"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      ورود به داشبورد
                    </AmberButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </GlassCard>

      {/* Global Broadcast Composer + Bot Account Status (Admin-Only) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <GlassCard className="lg:col-span-7 space-y-3.5">
          <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-[var(--accent-ink)]" />
            انتشار اعلان سراسری بالای داشبورد استریمرها
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              value={bcTitle}
              onChange={(e) => setBcTitle(e.target.value)}
              placeholder="عنوان اعلان"
              className="glass-input rounded-xl px-3 py-2 text-xs sm:col-span-2"
            />
            <select
              value={bcAud}
              onChange={(e) => setBcAud(e.target.value as 'all' | 'pro' | 'free')}
              className="glass-input rounded-xl px-3 py-2 text-xs"
            >
              <option value="all">همه‌ی کانال‌ها</option>
              <option value="pro">فقط کانال‌های Pro</option>
              <option value="free">فقط کانال‌های رایگان</option>
            </select>
          </div>
          <textarea
            rows={2}
            value={bcMsg}
            onChange={(e) => setBcMsg(e.target.value)}
            placeholder="متن پیام سراسری..."
            className="glass-input w-full rounded-xl px-3 py-2 text-xs"
          />
          <AmberButton
            onClick={() => publishAdminBroadcast(bcTitle, bcMsg, bcAud)}
            className="text-xs"
          >
            انتشار در بالای همه‌ی داشبوردها
          </AmberButton>
        </GlassCard>

        {/* PATOGHbot Bot Account Connection (ONLY in Admin Panel) + Health */}
        <GlassCard className="lg:col-span-5 space-y-3.5">
          <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
            <Activity className="w-4 h-4 text-[var(--accent-ink)]" />
            اکانت مرکزی ربات (<Bdi>PATOGHbot</Bdi>)
          </div>
          <div className="glass-panel rounded-xl px-3.5 py-3 flex items-center justify-between text-xs">
            <div>
              <div className="font-bold">اتصال اصلی ربات به Kick Relay</div>
              <div className="text-[11px] text-[var(--text-muted)]">
                فقط در پنل ادمین مدیریت می‌شود
              </div>
            </div>
            <SwitchToggle
              checked={adminBotAccountConnected}
              onChange={() => setAdminBotAccountConnected((v) => !v)}
              label="وضعیت اکانت مرکزی PATOGHbot"
            />
          </div>
          <div className="space-y-1.5 text-xs">
            {serviceStatus.services.slice(0, 3).map((s) => (
              <div key={s.name} className="flex justify-between text-[var(--text-secondary)]">
                <span className="truncate">{s.name}</span>
                <span className="text-emerald-400 font-semibold shrink-0">سالم</span>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>

      {/* !باگ Reports + Tickets + Persian Kick & Twitch Directory (NO Twitch stats) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <GlassCard className="space-y-3">
          <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
            <Bug className="w-4 h-4 text-[var(--accent-ink)]" />
            گزارش‌های چتی (<Bdi>!باگ</Bdi>)
          </div>
          <div className="space-y-2.5">
            {bugReports.map((b) => (
              <div key={b.id} className="glass-panel rounded-xl p-3 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold">
                    <Bdi>{b.channel}</Bdi> · توسط <Bdi>{b.reporter}</Bdi>
                  </span>
                  {b.status === 'new' ? (
                    <GlassButton
                      onClick={() => markBugReviewed(b.id)}
                      className="min-h-[28px] px-2.5 py-0.5 text-[10px]"
                    >
                      علامت بررسی‌شده
                    </GlassButton>
                  ) : (
                    <span className="text-[10px] text-emerald-400 font-semibold">بررسی‌شده</span>
                  )}
                </div>
                <div className="text-[var(--text-primary)]">{b.message}</div>
                <div className="text-[11px] text-[var(--text-muted)] bg-[var(--bg-elevated)] rounded-lg px-2 py-1">
                  {b.chatContext}
                </div>
              </div>
            ))}
          </div>
        </GlassCard>

        <GlassCard className="space-y-3">
          <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
            <Globe className="w-4 h-4 text-[var(--accent-ink)]" />
            دایرکتوری استریمرهای فارسی <Bdi>Kick</Bdi> و <Bdi>Twitch</Bdi>
          </div>
          <p className="text-[11px] text-[var(--text-muted)]">
            برای کانال‌های Twitch تنها نام کانال و دسته‌بندی ثبت می‌شود (بدون نمایش آمار توییچ).
          </p>
          <div className="space-y-2">
            {directoryStreamers.map((d) => (
              <div
                key={d.id}
                className="glass-panel rounded-xl px-3 py-2 flex items-center justify-between text-xs"
              >
                <div>
                  <span className="font-bold text-[var(--text-primary)]">{d.displayName}</span>
                  <span className="text-[var(--text-muted)] mx-1.5">
                    (<Bdi>{d.handle}</Bdi>)
                  </span>
                  <span className="text-[11px] text-[var(--text-secondary)]">· {d.category}</span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                    d.platform === 'kick'
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                      : 'bg-[#8B7CF6]/20 text-[#C4B5FD]'
                  }`}
                >
                  {d.platform}
                </span>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
