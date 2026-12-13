import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Link2,
  Mic,
  Monitor,
  RefreshCw,
  Send,
  Sparkles,
} from 'lucide-react';
import { KICK_OAUTH_START_URL } from '../api/client';
import { usePatogh } from '../context/PatoghContext';
import { buildObsMonitorUrl } from '../utils/formatters';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';

export function ConnectionsPage() {
  const {
    connections,
    saveChatroomSetup,
    rotateMonitorToken,
    sendTelegramTest,
    setPage,
    showToast,
  } = usePatogh();

  const [chatroomId, setChatroomId] = useState(connections.chatroomId);
  const [tgHandle, setTgHandle] = useState(connections.telegramHandle);
  const [copiedMod, setCopiedMod] = useState(false);
  const [copiedMon, setCopiedMon] = useState(false);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://patoghbot-2.fly.dev';
  const monitorUrl = buildObsMonitorUrl(origin, connections.obsMonitorToken);

  const copyModCmd = () => {
    if (navigator.clipboard) void navigator.clipboard.writeText('/mod PATOGHbot');
    setCopiedMod(true);
    showToast('دستور /mod PATOGHbot کپی شد.', 'success');
    setTimeout(() => setCopiedMod(false), 1800);
  };

  const copyMonitorUrl = () => {
    if (navigator.clipboard) void navigator.clipboard.writeText(monitorUrl);
    setCopiedMon(true);
    showToast('لینک مانیتور خصوصی داک OBS کپی شد.', 'success');
    setTimeout(() => setCopiedMon(false), 1800);
  };

  return (
    <div className="space-y-5">
      {/* 5 Numbered Connection Steps */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Step 1 */}
        <GlassCard className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-extrabold text-[var(--text-primary)]">
              ۱. اتصال حساب استریمر <Bdi>Kick</Bdi>
            </span>
            <span className="text-xs font-semibold text-emerald-400 inline-flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4" />
              {connections.kickConnected ? 'متصل' : 'نیاز به ورود'}
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-6">
            احراز هویت رسمی بدون نیاز به رمز عبور و فیلترشکن از طریق درگاه امن پاتوق‌بات.
          </p>
          <a
            href={KICK_OAUTH_START_URL}
            className="glass-btn px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-2"
          >
            <Link2 className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
            اتصال مجدد با <Bdi>Kick OAuth</Bdi>
          </a>
        </GlassCard>

        {/* Step 2 */}
        <GlassCard className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-extrabold text-[var(--text-primary)]">
              ۲. ماد کردن <Bdi>PATOGHbot</Bdi> و شناسه‌ی چت‌روم
            </span>
            <span className="text-xs font-semibold text-emerald-400">
              {connections.botIsMod ? 'ربات مدیر است' : 'در انتظار /mod'}
            </span>
          </div>
          <button
            type="button"
            onClick={copyModCmd}
            className="glass-panel w-full rounded-xl px-3 py-2 flex items-center justify-between text-xs"
          >
            <Bdi mono className="font-bold text-[var(--accent-ink)]">
              /mod PATOGHbot
            </Bdi>
            <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
              {copiedMod ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedMod ? 'کپی شد' : 'کپی دستور'}
            </span>
          </button>
          <div className="flex gap-2">
            <input
              type="text"
              value={chatroomId}
              onChange={(e) => setChatroomId(e.target.value)}
              placeholder="chatroom_id"
              dir="ltr"
              className="glass-input flex-1 rounded-xl px-3 py-2 text-xs text-left"
            />
            <AmberButton
              onClick={() => void saveChatroomSetup(chatroomId)}
              className="min-h-[36px] px-4 py-1 text-xs"
            >
              بررسی و ذخیره
            </AmberButton>
          </div>
        </GlassCard>

        {/* Step 3 */}
        <GlassCard className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-extrabold text-[var(--text-primary)]">
              ۳. اتصال ربات تلگرام (<Bdi>@PatoghKickBot</Bdi>)
            </span>
            <span className="text-xs font-semibold text-emerald-400">
              {connections.telegramConnected ? 'متصل' : 'ثبت‌نشده'}
            </span>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={tgHandle}
              onChange={(e) => setTgHandle(e.target.value)}
              placeholder="@username یا Chat ID"
              dir="ltr"
              className="glass-input flex-1 rounded-xl px-3 py-2 text-xs text-left"
            />
            <AmberButton
              onClick={() => void sendTelegramTest(tgHandle)}
              className="min-h-[36px] px-4 py-1 text-xs"
            >
              <Send className="w-3.5 h-3.5" />
              ارسال پیام تست
            </AmberButton>
          </div>
        </GlassCard>

        {/* Step 4 */}
        <GlassCard className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-extrabold text-[var(--text-primary)]">
              ۴. اتصال دونوفا و ریمیت
            </span>
            <span className="text-xs font-semibold text-emerald-400">
              {connections.donofaConnected ? 'دونوفا فعال' : 'در انتظار اتصال'}
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-6">
            برای ثبت کلید خام دونوفا یا توکن ریمیت بدون پیشوند اضافه به صفحه‌ی دونیت‌ها بروید.
          </p>
          <div className="flex flex-wrap gap-2">
            <GlassButton onClick={() => setPage('donations')} className="text-xs">
              تنظیم دونوفا
            </GlassButton>
            <GlassButton onClick={() => setPage('gif-donations')} className="text-xs">
              تنظیم گیف دونیت و ریمیت
            </GlassButton>
          </div>
        </GlassCard>
      </div>

      {/* Step 5: Separate Private OBS Monitor Dock + Future Controls */}
      <GlassCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
              <Monitor className="w-4 h-4 text-[var(--accent-ink)]" />
              ۵. داک مانیتور خصوصی در <Bdi>OBS Studio</Bdi>
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              این لینک مخصوص شماست و چت + کنترل‌ها را در پنل <Bdi>Custom Browser Docks</Bdi> در OBS نمایش می‌دهد. با لینک ویجت‌های عمومی متفاوت است.
            </p>
          </div>
          <GlassButton onClick={() => setPage('widgets')} className="text-xs">
            مدیریت ۲۴ ویجت صحنه
          </GlassButton>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            readOnly
            dir="ltr"
            value={monitorUrl}
            className="glass-input flex-1 rounded-xl px-3 py-2 text-xs font-mono text-left"
          />
          <AmberButton onClick={copyMonitorUrl} className="text-xs">
            {copiedMon ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedMon ? 'کپی شد' : 'کپی لینک داک'}
          </AmberButton>
          <GlassButton onClick={rotateMonitorToken} className="text-xs">
            <RefreshCw className="w-3.5 h-3.5" />
            چرخش توکن
          </GlassButton>
        </div>

        <div className="glass-panel rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs opacity-80">
          <div className="flex items-center gap-2">
            <Mic className="w-4 h-4 text-[var(--accent-ink)]" />
            <span>کنترل مستقیم صحنه‌های OBS و قطع‌کردن میکروفون از چت یا داشبورد</span>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)] text-[11px] font-bold inline-flex items-center gap-1">
            <Sparkles className="w-3 h-3" />
            به‌زودی
          </span>
        </div>
      </GlassCard>
    </div>
  );
}
