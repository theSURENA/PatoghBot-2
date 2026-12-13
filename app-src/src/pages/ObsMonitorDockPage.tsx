import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Gift,
  HeartHandshake,
  MessageSquare,
  Pin,
  Radio,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import type { ObsDockConfig, WidgetThemePack } from '../types/patogh';
import {
  filterChatMessages,
  formatFaNumber,
  formatLocalTimeFa,
  formatToman,
} from '../utils/formatters';
import { Bdi } from '../components/ui/Bdi';

interface ObsMonitorDockPreviewProps {
  config?: ObsDockConfig;
  embedded?: boolean;
  maxWidthPx?: number;
}

const THEME_STYLES: Record<
  WidgetThemePack,
  {
    shell: string;
    card: string;
    textPrimary: string;
    textMuted: string;
    inputBg: string;
  }
> = {
  'amber-glass': {
    shell: 'bg-[#0e0b14]/92 border-[#F5B544]/30 text-[#F7F3EB]',
    card: 'bg-[#1b1525]/78 border-[#F5B544]/22',
    textPrimary: 'text-[#F7F3EB]',
    textMuted: 'text-[#BDB3A3]',
    inputBg: 'bg-[#120e1a]/90 border-[#F5B544]/25 text-[#F7F3EB]',
  },
  'purple-glass': {
    shell: 'bg-[#0f0b1a]/94 border-[#8B7CF6]/35 text-[#F4F1FF]',
    card: 'bg-[#1d1732]/78 border-[#8B7CF6]/25',
    textPrimary: 'text-[#F4F1FF]',
    textMuted: 'text-[#B9B0D8]',
    inputBg: 'bg-[#130f22]/90 border-[#8B7CF6]/30 text-[#F4F1FF]',
  },
  'minimal-dark': {
    shell: 'bg-[#09090d]/96 border-white/12 text-[#F5F5F5]',
    card: 'bg-white/[0.04] border-white/10',
    textPrimary: 'text-[#F5F5F5]',
    textMuted: 'text-[#A1A1AA]',
    inputBg: 'bg-white/[0.06] border-white/15 text-[#F5F5F5]',
  },
  'warm-light': {
    shell: 'bg-[#FAF6EE]/95 border-[#D69E2E]/35 text-[#1E160A]',
    card: 'bg-white/85 border-[#D69E2E]/25',
    textPrimary: 'text-[#1E160A]',
    textMuted: 'text-[#6B5A40]',
    inputBg: 'bg-white border-[#D69E2E]/30 text-[#1E160A]',
  },
};

function resolveConfigFromQuery(fallback: ObsDockConfig): ObsDockConfig {
  if (typeof window === 'undefined') return fallback;
  const search = window.location.search || (window.location.hash.includes('?') ? `?${window.location.hash.split('?')[1]}` : '');
  if (!search) return fallback;
  const params = new URLSearchParams(search);
  const theme = params.get('theme') as WidgetThemePack | null;
  const accent = params.get('accent');
  const font = Number(params.get('font'));
  const layout = params.get('layout') as ObsDockConfig['layout'] | null;
  const hidden = new Set((params.get('hide') || '').split(',').filter(Boolean));

  return {
    theme: theme && THEME_STYLES[theme] ? theme : fallback.theme,
    accentColor: accent || fallback.accentColor,
    fontSize: Number.isFinite(font) && font >= 11 && font <= 18 ? font : fallback.fontSize,
    layout:
      layout && ['chat-top', 'goal-top', 'chat-only', 'compact-split'].includes(layout)
        ? layout
        : fallback.layout,
    showHeader: !hidden.has('header') && fallback.showHeader,
    showPinned: !hidden.has('pinned') && fallback.showPinned,
    showGoal: !hidden.has('goal') && fallback.showGoal,
    showEvents: !hidden.has('events') && fallback.showEvents,
    showComposer: !hidden.has('composer') && fallback.showComposer,
    showBadges: !hidden.has('badges') && fallback.showBadges,
  };
}

export function ObsMonitorDockPreview({
  config,
  embedded = false,
  maxWidthPx,
}: ObsMonitorDockPreviewProps) {
  const {
    obsDockConfig,
    streamMeta,
    chatMessages,
    events,
    donationGoal,
    sendChatMessage,
    deleteChatMessage,
    session,
    setPage,
  } = usePatogh();

  const effective = useMemo(
    () => config ?? resolveConfigFromQuery(obsDockConfig),
    [config, obsDockConfig]
  );

  const palette = THEME_STYLES[effective.theme] ?? THEME_STYLES['amber-glass'];
  const [draft, setDraft] = useState('');

  // Real dock data: when opened with the private monitor token
  // (/monitor.html?token=...), poll /api/monitor/data and send via
  // /api/monitor/send. Without a token this is the dashboard preview.
  const monitorToken = typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search).get('token') || '' : '';
  const [dockData, setDockData] = useState<any>(null);
  useEffect(() => {
    if (!monitorToken) return;
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`/api/monitor/data?token=${encodeURIComponent(monitorToken)}`);
        if (res.ok && alive) setDockData(await res.json());
      } catch { /* keep last */ }
    };
    void load();
    const id = setInterval(load, 4000);
    return () => { alive = false; clearInterval(id); };
  }, [monitorToken]);
  const dockChat = dockData?.chat?.map((m: any) => ({
    id: String(m.id), username: m.username, text: m.content, badges: [],
    timestamp: m.created_at ? new Date(m.created_at).toLocaleTimeString('fa-IR') : '',
  }));
  const pinnedMessage = chatMessages.find((m) => m.pinned && !m.deleted);
  const visibleChat = useMemo(
    () => (dockChat ? dockChat.slice(-14) : filterChatMessages(chatMessages, 'all', '').slice(-14)),
    [chatMessages, dockData]
  );
  const goalPercent = Math.min(
    100,
    Math.round((donationGoal.currentAmount / Math.max(1, donationGoal.targetAmount)) * 100)
  );

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    if (monitorToken) {
      void fetch('/api/monitor/send', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: monitorToken, text: draft.trim() }) });
    } else {
      sendChatMessage(draft);
    }
    setDraft('');
  };

  const renderGoalBlock = () => {
    if (!effective.showGoal || effective.layout === 'chat-only') return null;
    return (
      <div className={`rounded-2xl border p-2.5 shrink-0 ${palette.card}`}>
        <div className="flex items-center justify-between gap-2 text-[11px] mb-1.5">
          <span className="inline-flex items-center gap-1.5 font-bold truncate">
            <HeartHandshake className="w-3.5 h-3.5 shrink-0" style={{ color: effective.accentColor }} />
            <span className="truncate">{donationGoal.title}</span>
          </span>
          <span className="font-extrabold shrink-0" style={{ color: effective.accentColor }}>
            {formatFaNumber(goalPercent)}٪
          </span>
        </div>
        <div className="h-2 rounded-full bg-black/25 overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${goalPercent}%`,
              background: `linear-gradient(90deg, ${effective.accentColor}, #FFC966)`,
            }}
          />
        </div>
        <div className={`flex items-center justify-between text-[10px] mt-1 ${palette.textMuted}`}>
          <span>{formatToman(donationGoal.currentAmount)}</span>
          <span>هدف: {formatToman(donationGoal.targetAmount)}</span>
        </div>
      </div>
    );
  };

  const renderEventsBlock = () => {
    if (!effective.showEvents || effective.layout === 'chat-only') return null;
    return (
      <div className={`rounded-2xl border p-2.5 shrink-0 ${palette.card}`}>
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] font-bold inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" style={{ color: effective.accentColor }} />
            آخرین رویدادها
          </span>
          <span className={`text-[10px] ${palette.textMuted}`}>زنده</span>
        </div>
        <div className="space-y-1.5 max-h-24 overflow-y-auto">
          {events.slice(0, 3).map((ev) => (
            <div
              key={ev.id}
              className="flex items-center justify-between gap-2 text-[11px] rounded-xl px-2 py-1 bg-black/15"
            >
              <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                <Gift className="w-3 h-3 shrink-0" style={{ color: effective.accentColor }} />
                <span className="truncate">{ev.title}</span>
              </span>
              <span className={`text-[10px] shrink-0 ${palette.textMuted}`}>{ev.timestamp}</span>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderChatFeed = () => (
    <div
      className={`flex-1 min-h-0 rounded-2xl border p-2.5 flex flex-col gap-2 overflow-hidden ${palette.card}`}
    >
      {effective.showPinned && pinnedMessage && (
        <div
          className="rounded-xl px-2.5 py-1.5 text-[11px] flex items-start gap-2 border shrink-0"
          style={{
            borderColor: `${effective.accentColor}44`,
            backgroundColor: `${effective.accentColor}16`,
          }}
        >
          <Pin className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: effective.accentColor }} />
          <p className="leading-5 line-clamp-2">
            <span className="font-bold ml-1">{pinnedMessage.displayName}:</span>
            {pinnedMessage.text}
          </p>
        </div>
      )}

      <div className="flex-1 overflow-y-auto space-y-1.5 pl-0.5">
        {visibleChat.map((msg) => (
          <div
            key={msg.id}
            className="group rounded-xl px-2 py-1.5 hover:bg-black/15 transition-colors flex items-start justify-between gap-1.5"
            style={{ fontSize: `${effective.fontSize}px` }}
          >
            <div className="min-w-0 leading-relaxed break-words">
              <span className={`text-[10px] ml-1.5 ${palette.textMuted}`}>
                {formatLocalTimeFa(msg.timestampMs)}
              </span>
              {effective.showBadges && msg.badges.includes('mod') && (
                <span className="inline-flex items-center px-1.5 py-0.2 rounded-md bg-emerald-500/20 text-emerald-300 text-[9px] font-bold ml-1">
                  ماد
                </span>
              )}
              {effective.showBadges && msg.badges.includes('bot') && (
                <span
                  className="inline-flex items-center px-1.5 py-0.2 rounded-md text-[9px] font-bold ml-1"
                  style={{
                    backgroundColor: `${effective.accentColor}26`,
                    color: effective.accentColor,
                  }}
                >
                  بات
                </span>
              )}
              {effective.showBadges && msg.badges.includes('streamer') && (
                <span className="inline-flex items-center px-1.5 py-0.2 rounded-md bg-[#8B7CF6]/25 text-[#C4B5FD] text-[9px] font-bold ml-1">
                  استریمر
                </span>
              )}
              <span className="font-extrabold ml-1.5" style={{ color: msg.nameColor }}>
                {msg.displayName}:
              </span>
              <span className={palette.textPrimary}>{msg.text}</span>
            </div>

            <button
              type="button"
              onClick={() => deleteChatMessage(msg.id)}
              className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded-lg hover:bg-rose-500/20 text-rose-400 shrink-0 transition-opacity"
              title="حذف سریع پیام"
              aria-label="حذف سریع پیام"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div
      className={`flex flex-col gap-2.5 p-3 rounded-[22px] border backdrop-blur-2xl shadow-2xl overflow-hidden ${palette.shell} ${
        embedded ? 'h-[580px] w-full' : 'h-screen w-full rounded-none border-0'
      }`}
      style={maxWidthPx ? { maxWidth: `${maxWidthPx}px` } : undefined}
    >
      {/* Header */}
      {effective.showHeader && (
        <div className={`rounded-2xl border px-3 py-2 flex items-center justify-between gap-2 shrink-0 ${palette.card}`}>
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{
                backgroundColor: streamMeta.isLive ? '#34D399' : effective.accentColor,
                boxShadow: streamMeta.isLive ? '0 0 10px #34D399' : undefined,
              }}
            />
            <div className="min-w-0">
              <div className="text-xs font-extrabold truncate flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 shrink-0" style={{ color: effective.accentColor }} />
                <span>داک مانیتور پاتوق</span>
              </div>
              <div className={`text-[10px] truncate ${palette.textMuted}`}>
                <Bdi>{session.channel}</Bdi> · {streamMeta.category}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="px-2 py-0.5 rounded-full bg-black/20 text-[10px] font-bold inline-flex items-center gap-1">
              <Users className="w-3 h-3" style={{ color: effective.accentColor }} />
              {formatFaNumber(streamMeta.viewers)}
            </span>
            {!embedded && (
              <button
                type="button"
                onClick={() => setPage('connections')}
                className="px-2 py-1 rounded-full bg-black/25 hover:bg-black/40 text-[10px] font-semibold inline-flex items-center gap-1"
                title="بازگشت به تنظیمات داک"
              >
                <ArrowRight className="w-3 h-3" />
                تنظیمات
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Dock Sections */}
      {effective.layout === 'goal-top' ? (
        <>
          {renderGoalBlock()}
          {renderChatFeed()}
          {renderEventsBlock()}
        </>
      ) : effective.layout === 'compact-split' ? (
        <>
          <div className="grid grid-cols-1 gap-2 shrink-0">
            {renderGoalBlock()}
            {renderEventsBlock()}
          </div>
          {renderChatFeed()}
        </>
      ) : (
        <>
          {renderChatFeed()}
          {renderGoalBlock()}
          {renderEventsBlock()}
        </>
      )}

      {/* Quick Reply Composer */}
      {effective.showComposer && (
        <form onSubmit={handleSend} className="flex items-center gap-2 shrink-0">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="ارسال سریع پیام یا !دستور..."
            className={`flex-1 min-w-0 rounded-xl border px-3 py-2 text-xs focus:outline-none ${palette.inputBg}`}
          />
          <button
            type="submit"
            className="px-3 py-2 rounded-xl text-xs font-extrabold text-[#1A1206] inline-flex items-center gap-1 shrink-0"
            style={{ backgroundColor: effective.accentColor }}
            aria-label="ارسال در چت"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      )}

      {!effective.showHeader && !embedded && (
        <div className="flex items-center justify-between text-[10px] opacity-70 px-1 shrink-0">
          <span className="inline-flex items-center gap-1">
            <Radio className="w-3 h-3" />
            <ShieldCheck className="w-3 h-3" />
            مانیتور خصوصی OBS
          </span>
          <button type="button" onClick={() => setPage('connections')} className="underline">
            تنظیمات
          </button>
        </div>
      )}
    </div>
  );
}

export function ObsMonitorDockPage() {
  return (
    <div className="min-h-screen w-full flex justify-center bg-[#09070d]">
      <ObsMonitorDockPreview embedded={false} />
    </div>
  );
}
