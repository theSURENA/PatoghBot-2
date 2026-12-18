import {requestApi} from '../api/client';
import { PrivateInput } from '../components/PrivateInput';
import { TelegramLink } from '../components/TelegramLink';
import React, { useState } from 'react';
import { Bell, CheckCircle2, Copy, Send, Smartphone } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { formatToman } from '../utils/formatters';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';
import { SwitchToggle } from '../components/ui/SwitchToggle';

const WEEKDAYS = ['شنبه', 'یک‌شنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه'];

export function TelegramPage() {
  const {
    telegramConfig,
    updateTelegramConfig,
    session,
    sendTelegramTest,

    showToast,
  } = usePatogh();

  const [handleInput, setHandleInput] = useState(telegramConfig.handle);
  const [miniAppUrl,launch]=useState('');
  React.useEffect(()=>{
    if(session.isDemo)return;
    void requestApi<{url:string}>('/api/telegram/launch').then(r=>{
      if(r.ok && r.data?.url?.startsWith('https://t.me/'))launch(r.data.url);
    });
  },[session.isDemo]);
  const handleCopyMiniApp = async () => {
    try {
      await navigator.clipboard.writeText(miniAppUrl);
      showToast('لینک مستقیم مینی‌اپ تلگرام کپی شد.', 'success');
    } catch {
      showToast('امکان کپی خودکار نبود.', 'error');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <GlassCard className="lg:col-span-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
            <Send className="w-4 h-4 text-[var(--accent-ink)]" />
            اتصال به ربات تلگرام
          </h2>
          {telegramConfig.connected && (
            <span className="text-xs font-semibold text-[var(--success)] inline-flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4" />
              متصل
            </span>
          )}
        </div>

        {session.isDemo ? <>
        <ol className="space-y-2 text-xs text-[var(--text-secondary)] leading-6">
          <li>
            ۱. در تلگرام <a className="text-[var(--accent-ink)] font-bold" href="https://t.me/PatoghKickBot">ربات پاتوق‌بات</a>{' '}
            را باز کنید و دکمه‌ی <Bdi mono>/start</Bdi> را بزنید.
          </li>
          <li>۲. آیدی تلگرام یا شناسه‌ی عددی خود را در کادر زیر وارد و تست کنید.</li>
        </ol>

        <div className="flex gap-2">
          <PrivateInput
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

        </> : <TelegramLink />}
        <div className="glass-panel rounded-2xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-[var(--accent-ink)]" />
                مینی‌اپ تلگرام (نمایش موبایلی)
              </div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                مدیریت سریع اتاق کنترل، چت زنده، دونیت‌ها و قرعه‌کشی از داخل گوشی
              </p>
            </div>
            {miniAppUrl?<a className="glass-btn rounded-xl px-3 py-2" rel="noreferrer" href={miniAppUrl}>باز کردن مینی‌اپ در تلگرام</a>:<span>از منوی ربات، اتاق کنترل را باز کنید.</span>}
          </div>

          <div className="flex items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <input
              type="text"
              readOnly
              dir="ltr"
              value={miniAppUrl}
              className="glass-input flex-1 rounded-xl px-3 py-1.5 text-[11px] text-left font-mono"
            />
            <GlassButton disabled={!miniAppUrl} onClick={() => void handleCopyMiniApp()} className="min-h-[32px] px-3 py-1 text-[11px]">
              <Copy className="w-3.5 h-3.5" />
              کپی لینک
            </GlassButton>
          </div>
        </div>

        {/* Bot Quick Commands in Telegram */}
        <div className="glass-panel rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-xs">
          <div>
            <div className="font-bold text-[var(--text-primary)]">
              دستورهای سریع مدیریتی در چت ربات تلگرام
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              اجازه به دستورهای <Bdi mono>/status</Bdi>، <Bdi mono>/queue</Bdi>، <Bdi mono>/skip</Bdi>، <Bdi mono>/musicpause</Bdi>، <Bdi mono>/musicresume</Bdi> و ارسال پیام به چت کانال
            </div>
          </div>
          <SwitchToggle
            checked={Boolean(telegramConfig.allowBotQuickCommands)}
            onChange={() =>
              updateTelegramConfig({
                allowBotQuickCommands: !telegramConfig.allowBotQuickCommands,
              })
            }
            label="دستورهای سریع تلگرام"
          />
        </div>
      </GlassCard>

      <GlassCard className="lg:col-span-6 space-y-4">
        <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
          <Bell className="w-4 h-4 text-[var(--accent-ink)]" />
          تنظیمات دقیق اعلان‌های تلگرام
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
              <div className="font-bold text-[var(--text-primary)]">گزارش خلاصه پایان استریم</div>
              <div className="text-[11px] text-[var(--text-muted)]">
                ارسال مدت پخش، اوج بیننده و جمع دونیت پس از آفلاین شدن
              </div>
            </div>
            <SwitchToggle
              checked={Boolean(telegramConfig.notifyStreamOffline)}
              onChange={() =>
                updateTelegramConfig({ notifyStreamOffline: !telegramConfig.notifyStreamOffline })
              }
              label="گزارش پایان استریم"
            />
          </div>

          <div className="glass-panel rounded-xl px-4 py-3 space-y-2.5">
            <div className="flex items-center justify-between">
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

            {telegramConfig.notifyDonations && (
              <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-[var(--text-secondary)]">
                  حداقل مبلغ دونیت برای اعلان فوری:
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    step={10000}
                    defaultValue={telegramConfig.minDonationAlert ?? 20000}
                    onBlur={(e) =>
                      updateTelegramConfig({
                        minDonationAlert: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="glass-input w-28 rounded-xl px-2.5 py-1 text-xs tabular-nums"
                  />
                  <span className="text-[11px] text-[var(--accent-ink)] font-semibold">
                    ({formatToman(telegramConfig.minDonationAlert ?? 20000)})
                  </span>
                </div>
              </div>
            )}
          </div>

          {session.isDemo && <>
          <div className="glass-panel rounded-xl px-4 py-3 flex items-center justify-between">
            <div>
              <div className="font-bold text-[var(--text-primary)]">هشدار گزارش باگ (!باگ)</div>
              <div className="text-[11px] text-[var(--text-muted)]">
                اطلاع فوری هنگام ثبت گزارش مشکل توسط بیننده‌ها
              </div>
            </div>
            <SwitchToggle
              checked={Boolean(telegramConfig.notifyBugReports)}
              onChange={() =>
                updateTelegramConfig({ notifyBugReports: !telegramConfig.notifyBugReports })
              }
              label="اعلان گزارش باگ"
            />
          </div>

          <div className="glass-panel rounded-xl px-4 py-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-bold text-[var(--text-primary)]">جمع‌بندی هفتگی عملکرد</div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  آمار پیام‌ها، فالوورهای جدید و دونیت‌های هفته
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

            {telegramConfig.notifyWeeklyReport && (
              <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                <span className="text-[11px] text-[var(--text-secondary)]">روز ارسال گزارش هفتگی:</span>
                <select
                  value={telegramConfig.weeklyReportDay || 'جمعه'}
                  onChange={(e) => updateTelegramConfig({ weeklyReportDay: e.target.value })}
                  className="glass-input rounded-xl px-3 py-1.5 text-xs"
                >
                  {WEEKDAYS.map((day) => (
                    <option key={day} value={day}>
                      هر {day} شب
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          </>}
        </div>
      </GlassCard>
    </div>
  );
}
