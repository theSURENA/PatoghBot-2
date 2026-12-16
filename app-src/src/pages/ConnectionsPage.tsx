import { TelegramLink } from '../components/TelegramLink';
import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Link2,
  Mic,
  Monitor,
  Palette,
  RefreshCw,
  Send,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { KICK_OAUTH_START_URL } from '../api/client';
import { usePatogh } from '../context/PatoghContext';
import type { ObsDockLayout, WidgetThemePack } from '../types/patogh';
import { buildObsMonitorUrl, formatFaNumber } from '../utils/formatters';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';
import { SwitchToggle } from '../components/ui/SwitchToggle';
import { ObsMonitorDockPreview } from './ObsMonitorDockPage';

const DOCK_THEMES: Array<{ id: WidgetThemePack; label: string }> = [
  { id: 'amber-glass', label: 'شیشه‌ای کهربایی' },
  { id: 'purple-glass', label: 'شیشه‌ای یاسی' },
  { id: 'minimal-dark', label: 'مشکی مینیمال' },
  { id: 'warm-light', label: 'روشن گرم' },
];

const DOCK_ACCENTS = ['#F5B544', '#FFC966', '#8B7CF6', '#34D399', '#60A5FA'];

const DOCK_LAYOUTS: Array<{ id: ObsDockLayout; label: string }> = [
  { id: 'chat-top', label: 'چت بالا + هدف و رویداد پایین' },
  { id: 'goal-top', label: 'هدف دونیت بالا + چت وسط' },
  { id: 'compact-split', label: 'خلاصه بالا + چت پایین' },
  { id: 'chat-only', label: 'فقط چت سریع (داک باریک)' },
];

export function ConnectionsPage() {
  const {
    connections,
    obsDockConfig,
    updateObsDockConfig,
    saveChatroomSetup,
    rotateMonitorToken,
    session,
    sendTelegramTest,
    setPage,
    showToast,
  } = usePatogh();

  const [listening, setListening] = useState<boolean | null>(null);
  React.useEffect(() => {
    if (session.isDemo) return;
    let stopped = false;
    const check = async () => {
      const res = await fetch('/api/chat/status', { signal: AbortSignal.timeout(8000) }).catch(() => null);
      const data = res?.ok ? await res.json().catch(() => null) : null;
      if (!stopped) setListening(data ? Boolean(data.listening && data.subscribed && data.chatroom_id) : null);
    };
    void check();
    const timer = setInterval(() => { if (!document.hidden) void check(); }, 15000);
    return () => { stopped = true; clearInterval(timer); };
  }, [session.isDemo, connections.chatroomId]);
  const [chatroomId, setChatroomId] = useState(connections.chatroomId);
  React.useEffect(() => setChatroomId(connections.chatroomId), [connections.chatroomId]);
  const [tgHandle, setTgHandle] = useState(connections.telegramHandle);
  const [copiedMod, setCopiedMod] = useState(false);
  const [copiedMon, setCopiedMon] = useState(false);
  const [previewWidth, setPreviewWidth] = useState<300 | 360 | 420>(340 as never);

  const effectivePreviewWidth =
    previewWidth === 300 || previewWidth === 360 || previewWidth === 420 ? previewWidth : 360;

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://patoghbot-2.fly.dev';
  const monitorUrl = buildObsMonitorUrl(origin, connections.obsMonitorToken, obsDockConfig);

  const copyModCmd = async () => {
    try { await navigator.clipboard.writeText('/mod PATOGHbot'); }
    catch { return showToast('کپی انجام نشد. دستور را دستی در چت کانال خودتان بفرستید.', 'error'); }
    setCopiedMod(true);
    showToast('دستور /mod PATOGHbot کپی شد.', 'success');
    setTimeout(() => setCopiedMod(false), 1800);
  };

  const copyMonitorUrl = () => {
    if (navigator.clipboard) void navigator.clipboard.writeText(monitorUrl);
    setCopiedMon(true);
    showToast('لینک شخصی‌سازی‌شده‌ی داک OBS کپی شد.', 'success');
    setTimeout(() => setCopiedMon(false), 1800);
  };

  return (
    <div className="space-y-5">
      {/* Steps 1 to 4 */}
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
            برای تمدید دسترسی، دوباره با حساب Kick وارد شوید.
            {!session.isDemo && <span role="status" className="block">{listening === null ? 'وضعیت چت نامشخص است.' :
              listening ? 'ارتباط سرور با چت Kick برقرار است و شناسه ثبت شده است.' : 'دریافت پیام از این اتاق هنوز تأیید نشده است.'}</span>}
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
              ۲. این دستور را در چت کانال خودتان بفرستید تا ربات بتواند پاسخ بدهد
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
          {!connections.chatroomId && !session.isDemo && session.channel && (
            <a className="block text-xs underline" target="_blank" rel="noopener noreferrer"
              href={`https://kick.com/api/v2/channels/${encodeURIComponent(session.channel)}`}>
              اگر اتصال خودکار نشد، اطلاعات کیک را باز کنید و عدد <Bdi mono>chatroom.id</Bdi> را اینجا وارد کنید.
            </a>
          )}
          <div className="flex gap-2">
            <input
              type="text"
              value={chatroomId}
              onChange={(e) => setChatroomId(e.target.value)}
              placeholder="chatroom.id"
              dir="ltr"
              className="glass-input flex-1 min-w-0 rounded-xl px-3 py-2 text-xs text-left"
            />
            <AmberButton
              onClick={() => void saveChatroomSetup(chatroomId)}
              className="min-h-[36px] px-4 py-1 text-xs shrink-0"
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
        {session.isDemo ? <>
          <div className="flex gap-2">
            <input
              type="text"
              value={tgHandle}
              onChange={(e) => setTgHandle(e.target.value)}
              placeholder="@username یا Chat ID"
              dir="ltr"
              className="glass-input flex-1 min-w-0 rounded-xl px-3 py-2 text-xs text-left"
            />
            <AmberButton
              onClick={() => void sendTelegramTest(tgHandle)}
              className="min-h-[36px] px-4 py-1 text-xs shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              ارسال پیام تست
            </AmberButton>
          </div>
        </> : <TelegramLink />}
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

      {/* Step 5: Customizable Private OBS Monitor Dock + Live Narrow Preview */}
      <GlassCard className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
              <Monitor className="w-4 h-4 text-[var(--accent-ink)]" />
              ۵. طراحی و پیش‌نمایش داک مانیتور <Bdi>OBS Studio</Bdi>
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              پیش از کپی کردن لینک، تم، رنگ کهربایی، اندازه‌ی متن، چیدمان چت و بخش‌های داک را شخصی‌سازی کنید.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <GlassButton onClick={() => setPage('obs-monitor')} className="text-xs">
              <ExternalLink className="w-3.5 h-3.5" />
              پیش‌نمایش تمام‌صفحه
            </GlassButton>
            <GlassButton onClick={() => setPage('widgets')} className="text-xs">
              مدیریت ۲۴ ویجت صحنه
            </GlassButton>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Customizer Controls */}
          <div className="lg:col-span-7 space-y-4">
            <div className="glass-panel rounded-2xl p-4 space-y-4">
              <div className="text-xs font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                <Palette className="w-4 h-4 text-[var(--accent-ink)]" />
                ظاهر، رنگ و تایپوگرافی داک
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {DOCK_THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => updateObsDockConfig({ theme: t.id })}
                    className={`px-2.5 py-2 rounded-xl text-[11px] font-bold border transition-all ${
                      obsDockConfig.theme === t.id
                        ? 'amber-cta border-transparent'
                        : 'glass-panel border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[var(--text-secondary)]">رنگ تاکید:</span>
                  {DOCK_ACCENTS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => updateObsDockConfig({ accentColor: hex })}
                      className={`w-6 h-6 rounded-full border-2 transition-transform ${
                        obsDockConfig.accentColor === hex
                          ? 'scale-110 border-white'
                          : 'border-transparent opacity-80'
                      }`}
                      style={{ backgroundColor: hex }}
                      aria-label={`انتخاب رنگ ${hex}`}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[var(--text-secondary)]">اندازه‌ی متن:</span>
                  <input
                    type="range"
                    min={11}
                    max={18}
                    value={obsDockConfig.fontSize}
                    onChange={(e) => updateObsDockConfig({ fontSize: Number(e.target.value) })}
                    className="accent-[#F5B544] w-24"
                  />
                  <span className="font-bold text-[var(--accent-ink)] tabular-nums">
                    {formatFaNumber(obsDockConfig.fontSize)}px
                  </span>
                </div>
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-4 space-y-3.5">
              <div className="text-xs font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[var(--accent-ink)]" />
                چیدمان و روشن/خاموش بخش‌های داک
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {DOCK_LAYOUTS.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => updateObsDockConfig({ layout: l.id })}
                    className={`px-3 py-2 rounded-xl text-xs font-bold text-right border transition-all ${
                      obsDockConfig.layout === l.id
                        ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-ink)]'
                        : 'glass-panel border-[var(--border-subtle)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                {[
                  { key: 'showHeader' as const, label: 'نمایش نوار عنوان و بیننده' },
                  { key: 'showPinned' as const, label: 'نمایش پیام پین‌شده' },
                  { key: 'showGoal' as const, label: 'نمایش نوار هدف دونیت' },
                  { key: 'showEvents' as const, label: 'نمایش آخرین رویدادها' },
                  { key: 'showComposer' as const, label: 'کادر ارسال پیام سریع' },
                  { key: 'showBadges' as const, label: 'بج‌های استریمر، ماد و بات' },
                ].map((toggle) => (
                  <label
                    key={toggle.key}
                    className="rounded-xl bg-[var(--bg-elevated)] px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <span className="text-[var(--text-primary)]">{toggle.label}</span>
                    <SwitchToggle
                      checked={obsDockConfig[toggle.key]}
                      onChange={() =>
                        updateObsDockConfig({ [toggle.key]: !obsDockConfig[toggle.key] })
                      }
                      label={toggle.label}
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Generated URL Copy Bar */}
            <div className="space-y-2">
              <div className="text-xs font-bold text-[var(--text-secondary)]">
                لینک اختصاصی داک OBS (همراه با تنظیمات بالا):
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  readOnly
                  dir="ltr"
                  value={monitorUrl}
                  className="glass-input flex-1 min-w-0 rounded-xl px-3 py-2 text-xs font-mono text-left"
                />
                <AmberButton onClick={copyMonitorUrl} className="text-xs shrink-0">
                  {copiedMon ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedMon ? 'کپی شد' : 'کپی لینک داک'}
                </AmberButton>
                <GlassButton onClick={rotateMonitorToken} className="text-xs shrink-0">
                  <RefreshCw className="w-3.5 h-3.5" />
                  چرخش توکن
                </GlassButton>
              </div>
            </div>
          </div>

          {/* Live Narrow OBS Dock Preview */}
          <div className="lg:col-span-5 flex flex-col items-center gap-3">
            <div className="flex items-center justify-between w-full text-xs">
              <span className="font-bold text-[var(--text-primary)]">
                پیش‌نمایش زنده (مناسب داک OBS):
              </span>
              <div className="flex items-center gap-1">
                {([300, 360, 420] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setPreviewWidth(w as never)}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                      effectivePreviewWidth === w
                        ? 'amber-cta'
                        : 'glass-panel text-[var(--text-secondary)]'
                    }`}
                  >
                    {formatFaNumber(w)}px
                  </button>
                ))}
              </div>
            </div>

            <div className="w-full flex justify-center overflow-x-auto pb-1">
              <ObsMonitorDockPreview
                config={obsDockConfig}
                embedded
                maxWidthPx={effectivePreviewWidth}
              />
            </div>
          </div>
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
