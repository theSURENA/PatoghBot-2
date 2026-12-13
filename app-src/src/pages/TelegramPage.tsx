import React, { useState } from 'react';
import { Bell, CheckCircle2, Send, Smartphone } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';
import { SwitchToggle } from '../components/ui/SwitchToggle';

export function TelegramPage() {
  const {
    telegramConfig,
    updateTelegramConfig,
    sendTelegramTest,
    setPage,
  } = usePatogh();

  const [handleInput, setHandleInput] = useState(telegramConfig.handle);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <GlassCard className="lg:col-span-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
            <Send className="w-4 h-4 text-[var(--accent-ink)]" />
            اتصال به ربات <Bdi>@PatoghKickBot</Bdi>
          </h2>
          {telegramConfig.connected && (
            <span className="text-xs font-semibold text-emerald-400 inline-flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4" />
              متصل
            </span>
          )}
        </div>

        <ol className="space-y-2 text-xs text-[var(--text-secondary)] leading-6">
          <li>
            ۱. در تلگرام ربات <Bdi className="text-[var(--accent-ink)] font-bold">@PatoghKickBot</Bdi>{' '}
            را باز کنید و دکمه‌ی <Bdi mono>/start</Bdi> را بزنید.
          </li>
          <li>۲. آیدی تلگرام یا شناسه‌ی عددی خود را در کادر زیر وارد و تست کنید.</li>
        </ol>

        <div className="flex gap-2">
          <input
            type="text"
            dir="ltr"
            value={handleInput}
            onChange={(e) => setHandleInput(e.target.value)}
            placeholder="@username or chat_id"
            className="glass-input flex-1 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-left"
          />
          <AmberButton onClick={() => void sendTelegramTest(handleInput)} className="text-xs">
            ارسال پیام تست
          </AmberButton>
        </div>

        <div className="glass-panel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-[var(--accent-ink)]" />
              مینی‌اپ تلگرام (نمایش موبایلی)
            </div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              مدیریت سریع اتاق کنترل، دونیت و قرعه‌کشی از داخل گوشی
            </p>
          </div>
          <GlassButton onClick={() => setPage('miniapp')} className="text-xs shrink-0">
            باز کردن مینی‌اپ
          </GlassButton>
        </div>
      </GlassCard>

      <GlassCard className="lg:col-span-6 space-y-4">
        <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
          <Bell className="w-4 h-4 text-[var(--accent-ink)]" />
          تنظیمات اعلان‌های تلگرام
        </div>

        <div className="space-y-3 text-xs">
          <div className="glass-panel rounded-xl px-4 py-3 flex items-center justify-between">
            <div>
              <div className="font-bold text-[var(--text-primary)]">اعلان شروع استریم</div>
              <div className="text-[11px] text-[var(--text-muted)]">
                ارسال پیام خودکار هنگام آنلاین شدن کانال
              </div>
            </div>
            <SwitchToggle
              checked={telegramConfig.notifyStreamStart}
              onChange={() =>
                updateTelegramConfig({ notifyStreamStart: !telegramConfig.notifyStreamStart })
              }
              label="اعلان شروع استریم"
            />
          </div>

          <div className="glass-panel rounded-xl px-4 py-3 flex items-center justify-between">
            <div>
              <div className="font-bold text-[var(--text-primary)]">گزارش لحظه‌ای دونیت‌ها</div>
              <div className="text-[11px] text-[var(--text-muted)]">
                ارسال مبلغ و پیام دونیت دونوفا و ریمیت
              </div>
            </div>
            <SwitchToggle
              checked={telegramConfig.notifyDonations}
              onChange={() =>
                updateTelegramConfig({ notifyDonations: !telegramConfig.notifyDonations })
              }
              label="گزارش دونیت"
            />
          </div>

          <div className="glass-panel rounded-xl px-4 py-3 flex items-center justify-between">
            <div>
              <div className="font-bold text-[var(--text-primary)]">جمع‌بندی هفتگی عملکرد</div>
              <div className="text-[11px] text-[var(--text-muted)]">
                آمار پیام‌ها، فالوورهای جدید و دونیت هر جمعه شب
              </div>
            </div>
            <SwitchToggle
              checked={telegramConfig.notifyWeeklyReport}
              onChange={() =>
                updateTelegramConfig({ notifyWeeklyReport: !telegramConfig.notifyWeeklyReport })
              }
              label="گزارش هفتگی"
            />
          </div>
        </div>
      </GlassCard>
    </div>
  );
}
