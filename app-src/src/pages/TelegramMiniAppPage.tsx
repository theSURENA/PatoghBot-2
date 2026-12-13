import React, { useState } from 'react';
import {
  ArrowRight,
  Gift,
  HeartHandshake,
  MessageSquare,
  Radio,
  Send,
  Settings,
} from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { formatFaNumber, formatLocalTimeFa, formatToman } from '../utils/formatters';
import { AmberButton, GlassCard } from '../components/ui/GlassPrimitives';
import { LivePulse } from '../components/ui/LivePulse';
import { PatoghLogo } from '../components/ui/PatoghLogo';
import { SwitchToggle } from '../components/ui/SwitchToggle';

type MiniTab = 'cockpit' | 'stream' | 'donations' | 'raffle' | 'quick';

export function TelegramMiniAppPage() {
  const {
    setPage,
    chatMessages,
    sendChatMessage,
    streamMeta,
    toggleStreamLive,
    donationGoal,
    donations,
    raffle,
    drawRaffleWinner,
    settings,
    updateSettings,
  } = usePatogh();

  const [tab, setTab] = useState<MiniTab>('cockpit');
  const [msgText, setMsgText] = useState('');

  const goalPct = Math.min(
    100,
    Math.round((donationGoal.currentAmount / Math.max(1, donationGoal.targetAmount)) * 100)
  );

  return (
    <div className="min-h-screen flex flex-col max-w-md mx-auto px-3 pt-3 pb-24">
      {/* Mini-App Header */}
      <header className="glass-panel rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 mb-4">
        <PatoghLogo showBeta={false} size="sm" />
        <span className="text-[11px] font-bold text-[var(--accent-ink)]">مینی‌اپ تلگرام</span>
        <button
          type="button"
          onClick={() => setPage('cockpit')}
          className="glass-btn px-3 py-1 rounded-full text-[11px] inline-flex items-center gap-1"
        >
          <ArrowRight className="w-3 h-3" />
          داشبورد کامل
        </button>
      </header>

      {/* Content */}
      <main className="flex-1 space-y-3">
        {tab === 'cockpit' && (
          <GlassCard padding="p-3.5" className="space-y-3">
            <div className="flex items-center justify-between">
              <LivePulse active={streamMeta.isLive} label="چت سریع موبایل" />
              <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                {formatFaNumber(streamMeta.viewers)} بیننده
              </span>
            </div>

            <div className="space-y-2 max-h-[54vh] overflow-y-auto">
              {chatMessages
                .filter((m) => !m.deleted)
                .slice(-8)
                .map((m) => (
                  <div key={m.id} className="glass-panel rounded-xl px-3 py-2 text-xs">
                    <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                      <span className="font-bold" style={{ color: m.nameColor }}>
                        {m.displayName}
                      </span>
                      <span>{formatLocalTimeFa(m.timestampMs)}</span>
                    </div>
                    <div className="text-[var(--text-primary)] mt-0.5">{m.text}</div>
                  </div>
                ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!msgText.trim()) return;
                sendChatMessage(msgText);
                setMsgText('');
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={msgText}
                onChange={(e) => setMsgText(e.target.value)}
                placeholder="ارسال پیام سریع..."
                className="glass-input flex-1 rounded-full px-3.5 py-2 text-xs"
              />
              <AmberButton type="submit" className="min-h-[36px] px-3.5 py-1 text-xs">
                <Send className="w-3.5 h-3.5" />
              </AmberButton>
            </form>
          </GlassCard>
        )}

        {tab === 'stream' && (
          <GlassCard className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold">وضعیت استریم</span>
              <LivePulse active={streamMeta.isLive} label={streamMeta.isLive ? 'آنلاین' : 'آفلاین'} />
            </div>
            <div className="glass-panel rounded-xl p-3 text-xs space-y-1">
              <div className="font-bold">{streamMeta.title}</div>
              <div className="text-[var(--text-secondary)]">دسته‌بندی: {streamMeta.category}</div>
              <div className="text-[var(--accent-ink)] font-bold tabular-nums">
                {formatFaNumber(streamMeta.viewers)} بیننده‌ی زنده
              </div>
            </div>
            <AmberButton onClick={toggleStreamLive} className="w-full text-xs">
              تغییر وضعیت پخش زنده
            </AmberButton>
          </GlassCard>
        )}

        {tab === 'donations' && (
          <GlassCard className="space-y-3">
            <div className="flex justify-between text-xs font-bold">
              <span>{donationGoal.title}</span>
              <span className="text-[var(--accent-ink)]">{formatFaNumber(goalPct)}٪</span>
            </div>
            <div className="h-2.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
              <div className="h-full bg-[#F5B544]" style={{ width: `${goalPct}%` }} />
            </div>
            <div className="space-y-2 pt-2">
              {donations.slice(0, 4).map((d) => (
                <div key={d.id} className="glass-panel rounded-xl p-2.5 text-xs flex justify-between">
                  <span className="font-bold">{d.donorName}</span>
                  <span className="text-[var(--accent-ink)] font-bold">
                    {formatToman(d.amount)}
                  </span>
                </div>
              ))}
            </div>
          </GlassCard>
        )}

        {tab === 'raffle' && (
          <GlassCard className="space-y-4 text-center">
            <div className="text-sm font-extrabold">{raffle.prize}</div>
            <div className="text-xs text-[var(--text-secondary)]">
              {formatFaNumber(raffle.entries.length)} شرکت‌کننده ثبت‌شده
            </div>
            {raffle.winner && (
              <div className="text-sm font-black text-[var(--accent-ink)]">
                برنده: {raffle.winner}
              </div>
            )}
            <AmberButton onClick={() => drawRaffleWinner()} className="w-full text-xs">
              انتخاب برنده‌ی قرعه‌کشی
            </AmberButton>
          </GlassCard>
        )}

        {tab === 'quick' && (
          <GlassCard className="space-y-3 text-xs">
            <div className="font-bold text-sm">تنظیمات سریع ربات</div>
            <div className="glass-panel rounded-xl px-3.5 py-3 flex items-center justify-between">
              <span>پاسخگویی کل ربات</span>
              <SwitchToggle
                checked={settings.botEnabled}
                onChange={() => void updateSettings({ ...settings, botEnabled: !settings.botEnabled })}
                label="وضعیت ربات"
              />
            </div>
            <div className="glass-panel rounded-xl px-3.5 py-3 flex items-center justify-between">
              <span>تشکر خودکار دونیت</span>
              <SwitchToggle
                checked={settings.donationThanksEnabled}
                onChange={() =>
                  void updateSettings({
                    ...settings,
                    donationThanksEnabled: !settings.donationThanksEnabled,
                  })
                }
                label="تشکر دونیت"
              />
            </div>
          </GlassCard>
        )}
      </main>

      {/* Bottom Mini-App Tab Bar (5 tabs) */}
      <nav className="fixed bottom-3 inset-x-3 max-w-md mx-auto glass-panel rounded-2xl px-1.5 py-1.5 flex items-center justify-around z-40">
        {(
          [
            { id: 'cockpit', label: 'اتاق کنترل', icon: MessageSquare },
            { id: 'stream', label: 'استریم', icon: Radio },
            { id: 'donations', label: 'دونیت‌ها', icon: HeartHandshake },
            { id: 'raffle', label: 'قرعه‌کشی', icon: Gift },
            { id: 'quick', label: 'تنظیمات', icon: Settings },
          ] as Array<{ id: MiniTab; label: string; icon: React.ComponentType<{ className?: string }> }>
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-xl text-[10px] font-semibold ${
                active ? 'text-[var(--accent-ink)] bg-[var(--accent-soft)]' : 'text-[var(--text-muted)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
