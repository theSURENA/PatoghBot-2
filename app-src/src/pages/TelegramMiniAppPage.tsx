import {TelegramPreferences} from '../components/TelegramPreferences';
import {channelPost} from '../api/client';
import {miniSession} from '../api/miniSession';
import {Quick} from './assistant/shared';
import { ManualFlows } from './automations/ManualFlows';
import { SurfaceState } from '../components/ui/SurfaceState';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  CloudOff,
  CornerUpLeft,
  Flame,
  Gift,
  HeartHandshake,
  History,
  MessageSquare,
  Pin,
  Plus,
  Radio,
  RefreshCw,
  Reply,
  Send,
  Settings,
  ShieldAlert,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { miniAppApi } from '../api/miniapp';
import { usePatogh } from '../context/PatoghContext';
import { ChatMessageText } from '../components/chat/KickEmotes';
import type { ChatMessage } from '../types/patogh';
import {
  formatDurationMinutes,
  formatFaNumber,
  formatJalaliDateTimeFa,
  formatLocalTimeFa,
  formatRelativeTimeFa,
  formatToman,
} from '../utils/formatters';
import {
  getTelegramWebApp,
  resolveSafeTelegramPalette,
  triggerTelegramHaptic,
} from '../utils/telegramWebApp';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassButton } from '../components/ui/GlassPrimitives';
import { LivePulse } from '../components/ui/LivePulse';
import { PatoghLogo } from '../components/ui/PatoghLogo';
import { SwitchToggle } from '../components/ui/SwitchToggle';
import { RouletteWheelVisual } from './RaffleOverlayPage';

type MiniTab = 'cockpit' | 'stream' | 'donations' | 'raffle' | 'quick';
type MiniChatFilter = 'all' | 'commands' | 'donations';

const QUICK_CATEGORIES = ['Just Chatting', 'Counter-Strike 2', 'Valorant', 'GTA V', 'IRL'];

export function TelegramMiniAppPage() {
  const {
    session,
    nowPlaying,
    showToast,
    chatMessages,
    sendChatMessage,
    togglePinMessage,
    deleteChatMessage,
    timeoutChatUser,
    quickCommands,

    applyMiniAppStatus,
    streamMeta,
    toggleStreamLive,
    updateStreamMeta,
    events,
    reports,
    donationGoal,
    donations,
    syncDonofaNow,
    raffle,
    startRaffle,
    closeRaffle,
    addDemoRaffleEntry,
    drawRaffleWinner,
    updateRaffleConfig,
    settings,
    updateSettings,

    connections,
    backendReachable,
  } = usePatogh();

  const [music,setMusic]=useState<{id:number;title:string;paused:boolean}|null>(null);
  const [tab, setTab] = useState<MiniTab>('cockpit');
  const [chatFilter, setChatFilter] = useState<MiniChatFilter>('all');
  const [msgText, setMsgText] = useState('');
  const [replyTarget, setReplyTarget] = useState<ChatMessage | null>(null);
  const [selectedMsg, setSelectedMsg] = useState<ChatMessage | null>(null);

  const [titleInput, setTitleInput] = useState(streamMeta.title);
  const [categoryInput, setCategoryInput] = useState(streamMeta.category);

  const [demoEntry, setDemoEntry] = useState('');
  const [wheelSpinning, setWheelSpinning] = useState(false);
  const [wheelAngle, setWheelAngle] = useState(0);

  const [followTgTheme, setFollowTgTheme] = useState(true);
  const [tgThemeTick, setTgThemeTick] = useState(0);
  const [miniDataSource, setMiniDataSource] = useState<'live' | 'fallback'>(
    backendReachable ? 'live' : 'fallback'
  );
  const [miniSyncing, setMiniSyncing] = useState(false);
  const [miniSyncError, setMiniSyncError] = useState<string | null>(null);
  const [tgViewportHeight, setTgViewportHeight] = useState<number | null>(null);

  const [toolsOpen,setToolsOpen] = useState(false);
  const [unread,setUnread] = useState(false);
  const following = useRef(true);
  const shell = useRef<HTMLDivElement>(null);
  const chatFeedRef = useRef<HTMLDivElement | null>(null);
  const spinTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setTitleInput(streamMeta.title);
  }, [streamMeta.title]);

  useEffect(() => {
    setCategoryInput(streamMeta.category);
  }, [streamMeta.category]);

  const tgPalette = useMemo(
    () => resolveSafeTelegramPalette(followTgTheme),
    // tgThemeTick triggers re-read when Telegram WebApp themeChanged event fires
    [followTgTheme, tgThemeTick]
  );

  const [sending, setSending] = useState(false);
  useEffect(() => {
    const back = getTelegramWebApp()?.BackButton;
    if (!selectedMsg && !replyTarget && !toolsOpen && tab === 'cockpit') return;
    const goBack = () => {
      if (selectedMsg) setSelectedMsg(null);
      else if (tab !== 'cockpit') setTab('cockpit');
      else if(toolsOpen)setToolsOpen(false);
      else setReplyTarget(null);
    };
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape' && !e.defaultPrevented) {e.preventDefault(); goBack();}
    }
    document.addEventListener('keydown',escape);
    try {back?.onClick(goBack);back?.show();} catch { /* Legacy webviews have no native back control */ }
    return () => {
      document.removeEventListener('keydown',escape);
      try {back?.offClick(goBack);back?.hide();} catch { /* Unsupported on older clients */ }
    };
  },[selectedMsg,replyTarget,tab,toolsOpen]);
  useEffect(()=>{
    const vv=window.visualViewport;
    const root=shell.current;
    if(!vv||!root)return;
    const adjust=()=>{
      if(vv.scale!==1)return;
      root.style.setProperty('--visible-height',vv.height+'px');
      root.style.setProperty('--visible-top',vv.offsetTop+'px');
      const editing=document.activeElement?.matches('input,textarea');
      root.toggleAttribute('data-keyboard',window.innerHeight-vv.height>120||!!editing&&vv.height<540);
    };
    adjust();
    vv.addEventListener('resize',adjust);
    vv.addEventListener('scroll',adjust);
    document.addEventListener('focusin',adjust);
    document.addEventListener('focusout',adjust);
    return ()=>{
      vv.removeEventListener('resize',adjust);
      vv.removeEventListener('scroll',adjust);
      document.removeEventListener('focusin',adjust);
      document.removeEventListener('focusout',adjust);
    };
  },[]);
  // Initialize Telegram WebApp SDK hooks when running inside Telegram
  useEffect(() => {
    const tg = getTelegramWebApp();
    if (!tg) return;
    try {
      tg.ready?.();
      tg.expand?.();
      tg.setHeaderColor?.(tgPalette.canvasBg);
      tg.setBackgroundColor?.(tgPalette.canvasBg);
      if (typeof tg.viewportStableHeight === 'number' && tg.viewportStableHeight > 320) {
        setTgViewportHeight(tg.viewportStableHeight);
      }
      const onThemeChanged = () => setTgThemeTick((v) => v + 1);
      const onViewportChanged = () => {
        if (typeof tg.viewportStableHeight === 'number' && tg.viewportStableHeight > 320) {
          setTgViewportHeight(tg.viewportStableHeight);
        }
      };
      tg.onEvent?.('themeChanged', onThemeChanged);
      tg.onEvent?.('viewportChanged', onViewportChanged);
      return () => {
        tg.offEvent?.('themeChanged', onThemeChanged);
        tg.offEvent?.('viewportChanged', onViewportChanged);
      };
    } catch {
      return undefined;
    }
  }, [tgPalette.canvasBg]);

  useEffect(() => {
    return () => {
      if (spinTimerRef.current !== null) {
        window.clearTimeout(spinTimerRef.current);
      }
    };
  }, []);

  const refreshMiniAppBootstrap = useCallback(async () => {
    if(session.isDemo)return;
    setMiniSyncing(true);
    setMiniSyncError(null);
    const res = await miniAppApi.getBootstrap(tgPalette.initData);
    setMiniSyncing(false);
    if (res.ok && res.data?.channel?.id===miniSession.channel && res.data?.status) {
      setMusic(res.data.songs?.current ? {...res.data.songs.current,paused:res.data.songs.paused}:null);
      applyMiniAppStatus(res.data);
      setMiniDataSource('live');
      triggerTelegramHaptic('success');
      showToast('اطلاعات مینی‌اپ از سرور به‌روزرسانی شد.', 'success');
    } else {
      setMiniDataSource(backendReachable ? 'live' : 'fallback');
      setMiniSyncError(
        res.error || 'دریافت داده انجام نشد.'
      );
    }
  }, [session.isDemo, applyMiniAppStatus, backendReachable, showToast, tgPalette.initData]);

  useEffect(() => {
    if (session.isDemo) return;
    let active = true;
    async function initialSync() {
      const res = await miniAppApi.getBootstrap(tgPalette.initData);
      if (!active) return;
      if (res.ok && res.data?.channel?.id===miniSession.channel) {
        setMusic(res.data.songs?.current ? {...res.data.songs.current,paused:res.data.songs.paused}:null);
        setMiniDataSource('live');
      }
    }
    void initialSync();
    return () => {
      active = false;
    };
  }, [tgPalette.initData,nowPlaying?.id,session.isDemo]);

  const pinnedMessage = useMemo(
    () => chatMessages.find((m) => m.pinned && !m.deleted) ?? null,
    [chatMessages]
  );

  const visibleMessages = useMemo(() => {
    return chatMessages
      .filter((m) => {
        if (m.deleted || m.pinned) return false;
        if (chatFilter === 'commands') return Boolean(m.isCommand || m.text.startsWith('!'));
        if (chatFilter === 'donations') return Boolean(m.isDonationNotice);
        return true;
      })
      .slice(-24);
  }, [chatFilter, chatMessages]);

  const latest=visibleMessages.at(-1)?.id;
  const showLatest=useCallback(()=>{
    following.current=true;
    setUnread(false);
    const feed=chatFeedRef.current;
    if(feed)feed.scrollTop=feed.scrollHeight;
  },[]);
  React.useLayoutEffect(()=>{
    if(tab!=='cockpit'||!chatFeedRef.current)return;
    showLatest();
    const resize=new ResizeObserver(()=>{if(following.current)showLatest()});
    resize.observe(chatFeedRef.current);
    return ()=>resize.disconnect();
  },[tab,chatFilter,showLatest]);
  React.useLayoutEffect(()=>{
    if(tab!=='cockpit')return;
    if(following.current)showLatest();
    else if(latest)setUnread(true);
  },[latest,tab,showLatest]);

  const currentStreamDonations = useMemo(
    () => donations.filter((d) => d.isCurrentStream),
    [donations]
  );

  const currentStreamTotal = useMemo(
    () => currentStreamDonations.reduce((acc, d) => acc + d.amount, 0),
    [currentStreamDonations]
  );

  const goalPct = Math.min(
    100,
    Math.round((donationGoal.currentAmount / Math.max(1, donationGoal.targetAmount)) * 100)
  );

  const handleTabSwitch = (next: MiniTab) => {
    triggerTelegramHaptic('tap');
    setToolsOpen(false);
    setTab(next);
  };

  const handleSendChat = async (textToSend?: string) => {
    const raw = (textToSend ?? msgText).trim();
    if (!raw || sending) return;
    setSending(true);
    const sent = await sendChatMessage(raw, replyTarget || undefined).finally(()=>setSending(false));
    triggerTelegramHaptic(sent ? 'success' : 'error');
    if (!sent) return;
    showLatest();
    if (!textToSend) {
      setMsgText(current=>current===msgText ? '' : current);
      setReplyTarget(current=>current===replyTarget ? null : current);
    }
  };

  const handleSaveStreamMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    const saved = await updateStreamMeta(titleInput, categoryInput);
    triggerTelegramHaptic(saved ? 'success' : 'error');
  };

  const handleSpinWheel = async () => {
    if (raffle.entries.length === 0 || wheelSpinning) {
      triggerTelegramHaptic('error');
      return;
    }
    triggerTelegramHaptic('tap');
    setWheelSpinning(true);

    const previouslyWonSet = new Set(raffle.winnerHistory.map((h) => h.username));
    const filteredPool = raffle.excludePreviousWinners
      ? raffle.entries.filter((entry) => !previouslyWonSet.has(entry))
      : [...raffle.entries];
    const pool = filteredPool.length > 0 ? filteredPool : [...raffle.entries];
    const chosen = session.isDemo ? pool[Math.floor(Math.random() * pool.length)] : await drawRaffleWinner();
    if (!chosen) { setWheelSpinning(false); return; }

    const sliceIdx = Math.max(0, raffle.entries.indexOf(chosen));
    const sliceDeg = 360 / raffle.entries.length;
    const centerClockwise = sliceIdx * sliceDeg + sliceDeg / 2;
    const desiredMod = (360 - (centerClockwise % 360)) % 360;
    const currentMod = ((wheelAngle % 360) + 360) % 360;
    const deltaMod = (desiredMod - currentMod + 360) % 360;
    setWheelAngle((prev) => prev + Math.max(3, raffle.spinDurationSec) * 360 + deltaMod);

    spinTimerRef.current = window.setTimeout(async () => {
      if (session.isDemo) void drawRaffleWinner(chosen);
      setWheelSpinning(false);
      triggerTelegramHaptic('success');
    }, raffle.spinDurationSec * 1000 + 80);
  };

  const miniAppThemeVars = {
    '--bg-canvas': tgPalette.canvasBg,
    '--glass-bg': tgPalette.glassSurface,
    '--bg-elevated': tgPalette.glassElevated,
    '--text-primary': tgPalette.textPrimary,
    '--text-secondary': tgPalette.textSecondary,
    '--accent': tgPalette.accentHex,
    '--tg-height': tgViewportHeight ? `${tgViewportHeight}px` : '100dvh',
  } as React.CSSProperties;

  const tabs: Array<{
    id: MiniTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'cockpit', label: 'اتاق کنترل', icon: MessageSquare },
    { id: 'stream', label: 'استریم', icon: Radio },
    { id: 'donations', label: 'دونیت‌ها', icon: HeartHandshake },
    { id: 'raffle', label: 'قرعه‌کشی', icon: Gift },
    { id: 'quick', label: 'تنظیمات', icon: Settings },
  ];

  return (
    <div
      dir="rtl"
      ref={shell}
      className="studio-mini dark w-full flex flex-col relative text-[var(--text-primary)] bg-[var(--bg-canvas)] selection:bg-[var(--accent)] selection:text-[var(--accent-on)]"
      style={miniAppThemeVars}
    >
      <header className="sticky top-0 z-30 h-14 px-3 sm:px-5 bg-[var(--bg-canvas)]/85 backdrop-blur-xl border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <PatoghLogo compact showBeta={false} size="sm" />
          <div className="min-w-0">
            <div className="text-xs font-extrabold text-[var(--text-primary)] truncate flex items-center gap-1.5">
              <Bdi>@{session.channel}</Bdi>
              <span aria-hidden="true" className="text-[var(--text-muted)]">·</span>
              <span className={streamMeta.isLive ? 'text-[var(--success)]' : 'text-[var(--text-muted)]'}>
                {streamMeta.isLive ? 'زنده' : 'آفلاین'}
              </span>
            </div>
            <div className="text-[10.5px] text-[var(--text-muted)] truncate">
              {tgPalette.tgUserLabel ? (
                <>
                  تلگرام <Bdi>{tgPalette.tgUserLabel}</Bdi>
                </>
              ) : (
                'مینی‌اپ تلگرام پاتوق‌بات'
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {tgPalette.initData && <Quick key={miniSession.channel} mini/>}
          {tgPalette.initData && <ManualFlows initData={tgPalette.initData} />}
          {!session.isDemo && <button
            type="button"
            onClick={() => void refreshMiniAppBootstrap()}
            disabled={miniSyncing}
            aria-label="همگام‌سازی داده‌ی مینی‌اپ"
            className="glass-btn min-h-[44px] min-w-[44px] rounded-xl inline-flex items-center justify-center text-[var(--accent-ink)]"
          >
            <RefreshCw className={`w-4 h-4 ${miniSyncing ? 'animate-spin' : ''}`} />
          </button>}

          {session.isDemo&&<button type="button" onClick={()=>window.location.assign('/app/#/telegram')}
            className="glass-btn min-h-[44px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap">
            <ArrowRight size={15}/>بازگشت به پنل
          </button>}
        </div>
      </header>

      {/* Main Responsive Full-Screen Content */}
      <main key={tab} data-tab={tab} className="relative z-10 flex-1 w-full max-w-2xl lg:max-w-4xl mx-auto px-3.5 sm:px-5 pt-3 space-y-3.5">
        {!session.isDemo && !backendReachable && <p role="alert">ارتباط قطع است. اطلاعات آخرین دریافت نمایش داده می‌شود.</p>}
        {miniSession.links.length>1 && <label className="flex gap-2 items-center text-xs">کانال فعال
          <select className="glass-input p-2 rounded-xl" value={miniSession.channel} onChange={e=>{
            const target=miniSession.links.find(c=>c.channel_id===Number(e.target.value));
            if(!target)return;
            sessionStorage.setItem('patogh-mini-next',String(target.channel_id));
            location.reload();
          }}>{miniSession.links.map(c=><option key={c.channel_id} value={c.channel_id}>{c.slug} · {c.role==='owner'?'استریمر':'مادریتور'}</option>)}</select>
        </label>}

        {miniSyncing && <SurfaceState compact kind="loading" title="در حال همگام‌سازی…"/>}
        {miniSyncError && (
          <div role="alert" className="glass-panel rounded-xl px-3.5 py-2.5 text-xs text-[var(--accent-ink)] border border-[#2A5C42]/30 flex items-center justify-between gap-2">
            <span>{miniSyncError}</span><button className="glass-btn px-3 rounded-full shrink-0" onClick={refreshMiniAppBootstrap}>تلاش دوباره</button>
            <button
              type="button"
              onClick={() => setMiniSyncError(null)}
              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-[var(--text-muted)]"
              aria-label="بستن پیام"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="studio-mini-title">
          <h1>{tabs.find(item => item.id === tab)?.label}</h1>
          {tab !== 'cockpit' && <button className="pb-mini-back" onClick={()=>handleTabSwitch('cockpit')}>برگشت به چت</button>}
          <span>{session.isDemo ? 'پیش‌نمایش' : miniSyncError ? 'قطع ارتباط' : streamMeta.isLive ? 'در حال پخش' : 'آفلاین'}</span>
        </div>
        {/* TAB 1: COCKPIT & LIVE CHAT */}
        {tab === 'cockpit' && (
          <div className="mini-room">
            {/* Live Summary + Filters */}
            <div className="mini-overview glass-card p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <LivePulse
                  active={streamMeta.isLive}
                  label={streamMeta.isLive ? 'چت زنده کانال' : 'چت آماده است'}
                />
                <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)] tabular-nums">
                  <span>{formatFaNumber(streamMeta.viewers)} بیننده</span>
                  <span aria-hidden="true">·</span>
                  <span className={miniDataSource === 'live' ? 'text-[var(--success)]' : 'text-[var(--accent-ink)]'}>
                    {session.isDemo ? 'نمایشی' : miniSyncError ? 'قطع ارتباط' : miniDataSource === 'live' ? 'متصل' : 'پنل'}
                  </span>
                </div>
              </div>

              {/* Filter Tabs (Thumb-friendly >= 44px) */}
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'all', label: 'همه' },
                    { id: 'commands', label: 'دستورها' },
                    { id: 'donations', label: 'دونیت‌ها' },
                  ] as Array<{ id: MiniChatFilter; label: string }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      triggerTelegramHaptic('tap');
                      setChatFilter(item.id);
                    }}
                    aria-pressed={chatFilter===item.id}
                    className={`min-h-[44px] px-2 rounded-xl text-xs font-bold transition-colors ${
                      chatFilter === item.id
                        ? 'amber-cta'
                        : 'glass-panel text-[var(--text-secondary)]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Pinned Message Banner */}
            {pinnedMessage && (
              <div className="glass-panel rounded-2xl px-3.5 py-2.5 border border-[#2A5C42]/35 flex items-center justify-between gap-2.5">
                <div className="min-w-0 space-y-0.5">
                  <div className="text-[11px] font-bold text-[var(--accent-ink)] inline-flex items-center gap-1">
                    <Pin className="w-3.5 h-3.5" />
                    پیام پین‌شده از <Bdi>{pinnedMessage.displayName}</Bdi>
                  </div>
                  <p className="text-xs text-[var(--text-primary)] truncate">{pinnedMessage.text}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    triggerTelegramHaptic('tap');
                    togglePinMessage(pinnedMessage.id);
                  }}
                  className="glass-btn min-h-[44px] px-3 rounded-xl text-xs font-semibold shrink-0"
                >
                  برداشتن پین
                </button>
              </div>
            )}

            {/* Live Chat Stream */}
            <div className="mini-chat glass-card">
              <div
                ref={chatFeedRef}
                onScroll={e=>{
                  const feed=e.currentTarget;
                  following.current=feed.scrollHeight-feed.scrollTop-feed.clientHeight<32;
                  if(following.current)setUnread(false);
                }}
                className="mini-feed space-y-2 overflow-y-auto patogh-scroll"
              >
                {visibleMessages.length === 0 ? (
                  <SurfaceState title={chatFilter === 'all' ? 'منتظر اولین پیام چت' : 'این فیلتر پیامی ندارد'}
                    action="همهٔ پیام‌ها" onAction={chatFilter === 'all' ? undefined : () => setChatFilter('all')}/>
                ) : (
                  visibleMessages.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        triggerTelegramHaptic('tap');
                        setSelectedMsg(m);
                      }}
                      className={`w-full text-right rounded-2xl px-3.5 py-2.5 transition-colors border block ${
                        m.isDonationNotice
                          ? 'bg-[#2A5C42]/12 border-[#2A5C42]/35'
                            : 'glass-panel border-transparent hover:border-[var(--accent-border)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <div className="flex items-center gap-1.5 min-w-0 truncate">
                          <span className="font-extrabold truncate" style={{ color: m.badges.includes('bot')?'var(--accent-ink)':m.nameColor }}>
                            {m.displayName}
                          </span>
                          {m.badges.includes('level') && m.level>0 &&
                            <span className="text-[10px] font-bold text-[var(--accent-ink)]">لول {m.level.toLocaleString('fa-IR')}</span>}
                          {m.badges.includes('guest') && (
                            <span className="text-[10px] font-bold text-[var(--accent-ink)]">· استریمر مهمان</span>
                          )}
                          {m.badges.includes('streamer') && (
                            <span className="text-[10px] font-bold text-[var(--accent-ink)]">· استریمر</span>
                          )}
                          {m.badges.includes('mod') && (
                            <span className="text-[10px] font-bold text-[var(--success)]">· ماد</span>
                          )}
                          {m.badges.includes('bot') && (
                            <span className="text-[10px] font-bold text-[var(--accent-ink)]">· بات</span>
                          )}
                        </div>
                        <span className="text-[10.5px] text-[var(--text-muted)] shrink-0 tabular-nums">
                          {formatLocalTimeFa(m.timestampMs)}
                        </span>
                      </div>

                      {m.replyTo && (
                        <div className="mt-1 text-[10.5px] text-[var(--text-muted)] truncate flex items-center gap-1">
                          <CornerUpLeft className="w-3 h-3 shrink-0" />
                          <span>پاسخ به <Bdi>{m.replyTo.username}</Bdi>: {m.replyTo.text}</span>
                        </div>
                      )}

                      <div className="text-xs sm:text-sm text-[var(--text-primary)] mt-1 leading-6 break-words">
                        <bdi dir="auto"><ChatMessageText text={m.text} compact /></bdi>
                      </div>
                    </button>
                  ))
                )}
              </div>

              {unread&&<button className="mini-latest" onClick={showLatest}>پیام تازه ↓</button>}
              {toolsOpen&&<div className="flex items-center gap-2 overflow-x-auto patogh-scroll pb-1">
                {quickCommands.map((cmd) => (
                  <button
                    key={cmd}
                    type="button"
                    onClick={() => void handleSendChat(cmd)}
                    className="glass-btn min-h-[44px] px-3.5 rounded-xl text-xs font-bold shrink-0 text-[var(--accent-ink)]"
                  >
                    <Bdi mono>{cmd}</Bdi>
                  </button>
                ))}
              </div>}

              {/* Reply Target Banner */}
              {replyTarget && (
                <div className="glass-panel rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <span className="truncate text-[var(--text-secondary)]">
                    در حال پاسخ به <strong className="text-[var(--accent-ink)]">{replyTarget.displayName}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setReplyTarget(null)}
                    className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-[var(--text-muted)]"
                    aria-label="لغو پاسخ"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Touch-Friendly Message Composer */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendChat();
                }}
                className="flex items-center gap-2"
              >
                <button type="button" aria-label="دستورهای سریع" aria-expanded={toolsOpen}
                  className="glass-btn size-11 shrink-0 grid place-items-center" onClick={()=>setToolsOpen(v=>!v)}><Zap size={17}/></button>
                <input
                  aria-label="متن پیام چت"
                  type="text"
                  enterKeyHint="send"
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  placeholder="پیام یا دستور…"
                  className="glass-input flex-1 min-h-[46px] rounded-2xl px-4 text-sm min-w-0"
                />
                <AmberButton
                  type="submit"
                  aria-label="ارسال پیام به چت" disabled={sending || !msgText.trim()}
                  className="min-h-[46px] min-w-[48px] px-4 rounded-2xl shrink-0"
                >
                  <Send className="w-4 h-4" />
                </AmberButton>
              </form>
            </div>
          </div>
        )}

        {/* TAB 2: STREAM STATUS & QUICK METADATA */}
        {tab === 'stream' && (
          <div className="space-y-3.5">
            <div className="glass-card p-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold text-[var(--text-primary)]">وضعیت پخش زنده</h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    مدیریت سریع کانال <Bdi>@{session.channel}</Bdi>
                  </p>
                </div>
                <LivePulse
                  active={streamMeta.isLive}
                  label={streamMeta.isLive ? 'در حال پخش' : 'آفلاین'}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="glass-panel rounded-2xl p-3 space-y-0.5">
                  <div className="text-[11px] text-[var(--text-muted)]">بیننده‌ی زنده</div>
                  <div className="text-lg font-black text-[var(--accent-ink)] tabular-nums">
                    {formatFaNumber(streamMeta.viewers)}
                  </div>
                  <div className="text-[10.5px] text-[var(--success)] font-semibold">{streamMeta.viewersDelta}</div>
                </div>

                <div className="glass-panel rounded-2xl p-3 space-y-0.5">
                  <div className="text-[11px] text-[var(--text-muted)]">مدت استریم</div>
                  <div className="text-sm font-black text-[var(--text-primary)] pt-1">
                    {formatDurationMinutes(streamMeta.uptimeMinutes)}
                  </div>
                  <div className="text-[10.5px] text-[var(--text-muted)] tabular-nums">
                    {formatFaNumber(reports.today.messages)} پیام امروز
                  </div>
                </div>
              </div>

              {session.isDemo ? <AmberButton
                onClick={toggleStreamLive}
                className="w-full min-h-[48px] text-sm"
              >
                <Radio className="w-4 h-4" />
                {streamMeta.isLive ? 'تغییر وضعیت به آفلاین' : 'تغییر وضعیت به پخش زنده'}
              </AmberButton> : <p className="text-xs">وضعیت پخش از سرویس پخش دریافت می‌شود.</p>}
            </div>

            {/* Edit Stream Title & Category */}
            <form onSubmit={(e) => void handleSaveStreamMeta(e)} className="glass-card p-4 space-y-3">
              <h3 className="text-sm font-extrabold text-[var(--text-primary)]">
                عنوان و دسته‌بندی استریم
              </h3>

              <label className="block space-y-1">
                <span className="text-xs text-[var(--text-secondary)] font-semibold">عنوان استریم</span>
                <input
                  type="text"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  className="glass-input w-full min-h-[44px] rounded-xl px-3.5 text-sm"
                  placeholder="عنوان استریم..."
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs text-[var(--text-secondary)] font-semibold">دسته‌بندی / بازی</span>
                <input
                  type="text"
                  value={categoryInput}
                  onChange={(e) => setCategoryInput(e.target.value)}
                  className="glass-input w-full min-h-[44px] rounded-xl px-3.5 text-sm"
                  placeholder="نام بازی یا دسته..."
                />
              </label>

              <div className="flex flex-wrap gap-1.5">
                {QUICK_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      triggerTelegramHaptic('tap');
                      setCategoryInput(cat);
                    }}
                    className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold ${
                      categoryInput === cat
                        ? 'bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-ink)]'
                        : 'glass-panel text-[var(--text-secondary)]'
                    }`}
                  >
                    <Bdi>{cat}</Bdi>
                  </button>
                ))}
              </div>

              <GlassButton type="submit" className="w-full min-h-[46px] text-sm">
                اعمال عنوان و دسته‌بندی
              </GlassButton>
            </form>

            {/* Recent Events */}
            <div className="glass-card p-4 space-y-2.5">
              <h3 className="text-sm font-extrabold text-[var(--text-primary)]">آخرین رویدادهای کانال</h3>
              <div className="space-y-2">
                {events.slice(0, 5).map((ev) => (
                  <div
                    key={ev.id}
                    className="glass-panel rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-[var(--text-primary)] truncate">{ev.title}</div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">{ev.detail}</div>
                    </div>
                    <span className="text-[11px] text-[var(--text-muted)] shrink-0">{ev.timestamp}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: DONATIONS & GOAL */}
        {tab === 'donations' && (
          <div className="space-y-3.5">
            {/* Current Stream Donations Card */}
            <div className="glass-card p-4 space-y-3 border border-[#2A5C42]/30">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                  <Flame className="w-4 h-4 text-[var(--accent-ink)]" />
                  دونیت‌های این استریم
                </h2>
                <span className="text-xs font-bold text-[var(--accent-ink)] tabular-nums">
                  {formatFaNumber(currentStreamDonations.length)} حمایت
                </span>
              </div>

              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs text-[var(--text-secondary)]">مجموع این استریم</span>
                <span className="text-xl font-black text-[var(--accent-ink)] tabular-nums">
                  {currentStreamDonations.some(d=>d.currency)&&'حدود '}{formatToman(currentStreamTotal)}
                </span>
              </div>
            </div>

            {/* Donation Goal */}
            <div className="glass-card p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-[var(--text-primary)] truncate">
                    {donationGoal.title}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
                    {formatToman(donationGoal.currentAmount)} از {formatToman(donationGoal.targetAmount)}
                  </div>
                </div>
                <span className="text-base font-black text-[var(--accent-ink)] tabular-nums shrink-0">
                  {formatFaNumber(goalPct)}٪
                </span>
              </div>

              <div className="h-3 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${goalPct}%`,
                    background: 'linear-gradient(90deg, #b8f7e4, #459d82)',
                  }}
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-[var(--text-muted)]">
                  آخرین همگام‌سازی: {donationGoal.lastSyncedAt}
                </span>
                <GlassButton
                  onClick={() => {
                    triggerTelegramHaptic('tap');
                    void syncDonofaNow();
                  }}
                  className="min-h-[44px] px-3.5 text-xs"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  همگام‌سازی دونوفا
                </GlassButton>
              </div>
            </div>

            {/* Recent Donations Feed */}
            <div className="glass-card p-4 space-y-2.5">
              <h3 className="text-sm font-extrabold text-[var(--text-primary)]">حمایت‌های اخیر</h3>
              <div className="space-y-2">
                {donations.slice(0, 8).map((d) => (
                  <div key={d.id} className="glass-panel rounded-2xl p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-extrabold text-[var(--text-primary)] truncate">
                        {d.donorName}
                      </span>
                      <span className="text-sm font-black text-[var(--accent-ink)] tabular-nums shrink-0">
                        {d.currency&&d.original_amount?<bdi>{d.original_amount} {d.currency}</bdi>:formatToman(d.amount)}
                      </span>
                    </div>
                    {d.message && (
                      <p className="text-xs text-[var(--text-secondary)] leading-6">{d.message}</p>
                    )}
                    <div className="mini-receipt text-[var(--text-muted)] pt-0.5">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatRelativeTimeFa(d.createdAtMs)}
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatJalaliDateTimeFa(d.createdAtMs)}</span>
                      </span>
                      <span>{d.currency?'ارزی':d.platform === 'reymit' ? 'ریمیت' : 'دونوفا'}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: ROULETTE RAFFLE */}
        {tab === 'raffle' && (
          <div className="space-y-3.5">
            <div className="glass-card p-4 space-y-4 text-center">
              <div className="flex items-center justify-between gap-2 text-right">
                <div className="min-w-0">
                  <h2 className="text-base font-extrabold text-[var(--text-primary)] truncate">
                    {raffle.prize}
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                    کلیدواژه ورود (بدون !):{' '}
                    <Bdi mono className="text-[var(--accent-ink)] font-bold">
                      {raffle.keyword}
                    </Bdi>
                  </p>
                </div>
                <span
                  className={`text-xs font-bold shrink-0 ${
                    raffle.active ? 'text-[var(--success)]' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {raffle.active ? 'باز در چت' : 'پایان‌یافته'}
                </span>
              </div>

              <div className="flex justify-center py-1">
                <RouletteWheelVisual
                  entries={raffle.entries}
                  rotationDeg={wheelAngle}
                  spinning={wheelSpinning}
                  sizePx={196}
                  winner={wheelSpinning ? null : raffle.winner}
                  prize={raffle.prize}
                  durationSec={raffle.spinDurationSec}
                />
              </div>

              {raffle.winner && !wheelSpinning && (
                <div className="glass-panel rounded-2xl p-3 border border-[#2A5C42]/45 inline-flex items-center justify-center gap-2 text-sm font-black text-[var(--accent-ink)] w-full">
                  <Trophy className="w-4 h-4 shrink-0" />
                  <span>برنده‌ی نهایی:</span>
                  <Bdi>{raffle.winner}</Bdi>
                </div>
              )}

              <AmberButton
                onClick={handleSpinWheel}
                disabled={wheelSpinning || !raffle.active || raffle.entries.length === 0}
                className="w-full min-h-[48px] text-sm"
              >
                <Sparkles className="w-4 h-4" />
                {wheelSpinning
                  ? 'در حال چرخش گردونه...'
                  : 'چرخش گردونه و انتخاب برنده‌ی قرعه‌کشی'}
              </AmberButton>

              <div className="grid grid-cols-2 gap-2">
                <GlassButton
                  onClick={() => {
                    triggerTelegramHaptic('tap');
                    startRaffle(raffle.prize, raffle.keyword);
                  }}
                  className="min-h-[44px] text-xs"
                >
                  شروع دور تازه
                </GlassButton>
                <GlassButton
                  onClick={() => {
                    triggerTelegramHaptic('tap');
                    closeRaffle();
                  }}
                  disabled={!raffle.active}
                  className="min-h-[44px] text-xs"
                >
                  بستن ثبت‌نام
                </GlassButton>
              </div>
            </div>

             {session.isDemo && (<>
             {/* Add Entry & Quick Rule */}
            <div className="glass-card p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[var(--accent-ink)]" />
                  شرکت‌کننده‌ها ({formatFaNumber(raffle.entries.length)} نفر)
                </span>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  dir="ltr"
                  value={demoEntry}
                  onChange={(e) => setDemoEntry(e.target.value)}
                  placeholder="نام کاربری جدید..."
                  className="glass-input flex-1 min-h-[44px] rounded-xl px-3.5 text-sm text-left min-w-0"
                />
                <GlassButton
                  onClick={() => {
                    if (!demoEntry.trim()) return;
                    triggerTelegramHaptic('success');
                    addDemoRaffleEntry(demoEntry);
                    setDemoEntry('');
                  }}
                  className="min-h-[44px] px-4 text-xs shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  افزودن
                </GlassButton>
              </div>

              <div className="glass-panel rounded-2xl px-3.5 py-3 flex items-center justify-between gap-3">
                <div className="text-xs">
                  <div className="font-bold text-[var(--text-primary)]">حذف برنده‌ی قبلی از دور بعد</div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    جلوگیری از برنده شدن تکراری
                  </div>
                </div>
                <SwitchToggle
                  checked={raffle.excludePreviousWinners}
                  onChange={() => {
                    triggerTelegramHaptic('tap');
                    updateRaffleConfig({
                      excludePreviousWinners: !raffle.excludePreviousWinners,
                    });
                  }}
                  label="حذف برنده‌ی قبلی"
                />
              </div>
            </div>

          </>)}
            {/* Winner History */}
            {raffle.winnerHistory.length > 0 && (
              <div className="glass-card p-4 space-y-2.5">
                <h3 className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                  <History className="w-4 h-4 text-[var(--accent-ink)]" />
                  آخرین برنده‌ها
                </h3>
                <div className="space-y-2">
                  {raffle.winnerHistory.slice(0, 4).map((w) => (
                    <div
                      key={w.id}
                      className="glass-panel rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs"
                    >
                      <span className="font-extrabold text-[var(--text-primary)]">
                        <Bdi>{w.username}</Bdi>
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)]">{w.drawnAt}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 5: QUICK SETTINGS & CONNECTIONS */}
        {tab === 'quick' && (
          <div className="space-y-3.5">
            <div className="glass-card p-4 space-y-3">
              <h2 className="text-base font-extrabold text-[var(--text-primary)]">
                تنظیمات سریع ربات و تلگرام
              </h2>
              <div className="rounded-xl border border-white/10 p-3 space-y-2">
                <p>پخش موسیقی · {music?.title || 'صف خالی است'}</p>
                {music && miniSession.grants.music!==false && <div className="flex gap-2">
                  {[music.paused?'resume':'pause','skip'].map(action=><GlassButton key={action} onClick={async()=>{
                    const result=await channelPost('/songs/control',{id:music.id,action});
                    if(!result.ok)return showToast(result.error || 'تغییر پخش انجام نشد.','error');
                    await refreshMiniAppBootstrap();
                  }}>{action==='skip'?'آهنگ بعدی':action==='pause'?'مکث':'ادامه'}</GlassButton>)}</div>}
              </div>

              {[
                {
                  title: 'پاسخگویی کل ربات در چت',
                  hint: 'فعال یا غیرفعال‌سازی آنی دستورات چت',
                  checked: settings.botEnabled,
                  onToggle: async () => {
                    const next = { ...settings, botEnabled: !settings.botEnabled };
                    await updateSettings(next);
                  },
                },
                {
                  title: 'تشکر خودکار دونیت در چت',
                  hint: 'ارسال پیام تشکر پس از ثبت دونیت جدید',
                  checked: settings.donationThanksEnabled,
                  onToggle: async () => {
                    const next = {
                      ...settings,
                      donationThanksEnabled: !settings.donationThanksEnabled,
                    };
                    await updateSettings(next);
                  },
                },
                {
                  title: 'پیام خوش‌آمدگویی بیننده',
                  hint: 'خوش‌آمد خودکار به کاربران تازه در چت',
                  checked: settings.welcomeEnabled,
                  onToggle: async () => {
                    const next = { ...settings, welcomeEnabled: !settings.welcomeEnabled };
                    await updateSettings(next);
                  },
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="glass-panel rounded-2xl px-4 py-3 min-h-[60px] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{item.hint}</div>
                  </div>
                  <SwitchToggle
                    checked={item.checked}
                    onChange={() => {
                      triggerTelegramHaptic('tap');
                      void item.onToggle();
                    }}
                    label={item.title}
                  />
                </div>
              ))}
            </div>

            <TelegramPreferences/>
            {/* Telegram Theme Adaptation & Diagnostics */}
            <div className="glass-card p-4 space-y-3">
              <div className="glass-panel rounded-2xl px-4 py-3 min-h-[60px] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                    هماهنگی با تم تلگرام (با حفظ خوانایی)
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                    رنگ پس‌زمینه‌ی تیره‌ی تلگرام را با کنتراست بالا و سبک کهربایی تطبیق می‌دهد
                  </div>
                </div>
                <SwitchToggle
                  checked={followTgTheme}
                  onChange={() => {
                    triggerTelegramHaptic('tap');
                    setFollowTgTheme((prev) => !prev);
                  }}
                  label="هماهنگی با تم تلگرام"
                />
              </div>

              <div className="glass-panel rounded-2xl p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-secondary)]">وضعیت دسترسی مدیریت در کانال</span>
                  <span
                    className={`font-bold inline-flex items-center gap-1 ${
                      connections.botIsMod ? 'text-[var(--success)]' : 'text-[var(--accent-ink)]'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {connections.botIsMod ? 'تاییدشده' : 'نیاز به /mod'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-secondary)]">اتصال ربات تلگرام</span>
                  <span className="font-bold text-[var(--accent-ink)]">
                    {session.isDemo?'پیش‌نمایش':session.role==='moderator'?'مادریتور متصل':'استریمر متصل'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-secondary)]">وضعیت داده‌ی مینی‌اپ</span>
                  <span className="font-bold inline-flex items-center gap-1 text-[var(--text-primary)]">
                    {session.isDemo?'نمایشی':miniDataSource === 'live' ? (
                      <>
                        <Wifi className="w-3.5 h-3.5 text-[var(--success)]" />
                        متصل به سرور زنده
                      </>
                    ) : (
                      <>
                        <CloudOff className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
                        ارتباط برقرار نیست
                      </>
                    )}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {!session.isDemo&&<AmberButton
                  onClick={() => void refreshMiniAppBootstrap()}
                  disabled={miniSyncing}
                  className="w-full min-h-[46px] text-xs"
                >
                  <RefreshCw className={`w-4 h-4 ${miniSyncing ? 'animate-spin' : ''}`} />
                  همگام‌سازی داده با سرور
                </AmberButton>}
                <GlassButton
                  onClick={() => {
                    triggerTelegramHaptic('tap');
                    handleTabSwitch('cockpit');
                  }}
                  className="w-full min-h-[46px] text-xs"
                >
                  <Bell className="w-4 h-4 text-[var(--accent-ink)]" />
                  بازگشت به اتاق کنترل
                </GlassButton>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Action Sheet for Tapped Chat Message */}
      <AnimatePresence>
        {selectedMsg && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 studio-backdrop flex items-end justify-center"
            onClick={() => setSelectedMsg(null)}
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog" aria-label="عملیات پیام"
              className="mini-actions w-full max-w-lg glass-card rounded-t-3xl rounded-b-none p-4 pb-6 space-y-3 border-t border-[#2A5C42]/35"
            >
              <div className="w-10 h-1.5 rounded-full bg-white/20 mx-auto" aria-hidden="true" />
              <div className="glass-panel rounded-2xl p-3 space-y-1 text-right">
                <div className="text-xs font-extrabold" style={{ color: selectedMsg.badges.includes('bot')?'var(--accent-ink)':selectedMsg.nameColor }}>
                  {selectedMsg.displayName}
                </div>
                <p className="text-xs text-[var(--text-primary)] leading-6">{selectedMsg.text}</p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    triggerTelegramHaptic('tap');
                    setReplyTarget(selectedMsg);
                    setSelectedMsg(null);
                  }}
                  className="glass-btn min-h-[48px] rounded-2xl text-xs font-bold inline-flex items-center justify-center gap-2"
                >
                  <Reply className="w-4 h-4 text-[var(--accent-ink)]" />
                  پاسخ به پیام
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerTelegramHaptic('success');
                    togglePinMessage(selectedMsg.id);
                    setSelectedMsg(null);
                  }}
                  className="glass-btn min-h-[48px] rounded-2xl text-xs font-bold inline-flex items-center justify-center gap-2"
                >
                  <Pin className="w-4 h-4 text-[var(--accent-ink)]" />
                  {selectedMsg.pinned ? 'برداشتن پین' : 'پین پیام'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerTelegramHaptic('error');
                    timeoutChatUser(selectedMsg.username, 5);
                    setSelectedMsg(null);
                  }}
                  className="glass-btn min-h-[48px] rounded-2xl text-xs font-bold text-[var(--accent-ink)] inline-flex items-center justify-center gap-2"
                >
                  <ShieldAlert className="w-4 h-4" />
                  تایم‌اوت ۵ دقیقه
                </button>
                <button
                  type="button"
                  onClick={() => {
                    triggerTelegramHaptic('error');
                    deleteChatMessage(selectedMsg.id);
                    setSelectedMsg(null);
                  }}
                  className="glass-btn min-h-[48px] rounded-2xl text-xs font-bold text-[var(--danger)] inline-flex items-center justify-center gap-2"
                >
                  <Trash2 className="w-4 h-4" />
                  حذف پیام
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Fixed Bottom Mobile Tab Bar (Touch Targets >= 48px) */}
      <nav
        aria-label="ناوبری مینی‌اپ تلگرام"
        className="relative z-40 bg-[var(--bg-canvas)]/92 backdrop-blur-xl border-t border-[var(--border-subtle)] px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="max-w-2xl lg:max-w-4xl mx-auto grid grid-cols-5 gap-1">
          {tabs.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => handleTabSwitch(item.id)}
                className={`relative min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-1 px-1 transition-colors ${
                  active
                    ? 'text-[var(--accent-ink)] bg-[var(--accent-soft)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-4 h-0.5 rounded-full bg-[var(--accent)]"
                  />
                )}
                <Icon className="w-5 h-5 shrink-0" />
                <span className="text-[10.5px] font-bold whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
