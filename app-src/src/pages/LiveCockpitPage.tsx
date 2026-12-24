import {LiveStrip, GoalDial} from '../components/StudioSignals';
import {Activity, Focus, PanelsLeftRight, PanelsTopLeft, Vote, UserRoundPlus} from 'lucide-react';
import { SurfaceState } from '../components/ui/SurfaceState';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  Clock3,
  MonitorPlay,
  Music,
  Sparkles,
  Terminal,
  Flame,
  Gamepad2,
  Gift,
  HeartHandshake,
  Pin,
  PinOff,
  Plus,
  Reply,
  Search,
  Send,
  Smile,
  Trash2,
  UserCheck,
  XCircle,
  Zap,
} from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { patoghApi } from '../api/client';
import type { ChatBadge, ChatFilter, ChatMessage } from '../types/patogh';
import {
  filterChatMessages,
  formatDurationMinutes,
  formatFaNumber,
  formatLocalTimeFa,
  formatToman,
} from '../utils/formatters';
import {
  KICK_GAME_CATEGORIES,
  searchGameCategories,
  type GameCategoryItem,
} from '../data/gameCategories';
import { Bdi } from '../components/ui/Bdi';
import { ChatMessageText, EmotePickerPanel, KICK_EMOTES } from '../components/chat/KickEmotes';
import { AmberButton, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';
import { LivePulse } from '../components/ui/LivePulse';

import { Badges, BadgePicker } from '../components/chat/Badges';
import { DockDialog } from './DockBuilder';
import StreamStatus from './obs/StreamStatus.tsx';
import { useCategories } from '../data/useCategories';

function EventTime({at, timestamp}: {at?:number;timestamp:string}) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  if (!at) return <>{timestamp}</>;
  const minutes = Math.floor((now-at)/60000);
  return <time dateTime={new Date(at).toISOString()}>{timestamp} · {minutes < 1 ? 'همین حالا' :
    minutes < 60 ? formatFaNumber(minutes)+' دقیقه پیش' : formatFaNumber(Math.floor(minutes/60))+' ساعت پیش'}</time>;
}

const QUICK_EMOTES = ['🔥', '👏', '❤️', '😂', '⚡', '🎮', '☕', '🌟'];

// A category option is either a Persian-searchable local entry
// (src/data/gameCategories.ts) or a real Kick category returned by
// GET /api/categories/search, which carries the numeric id + thumbnail
// that POST /api/stream/category requires.
type CategoryOption = GameCategoryItem & { remoteId?: number; thumb?: string };

// Real Kick emotes must be sent as [emote:id:name]; invented Patogh codes
// stay plain text (they only render inside Patogh surfaces).
function emoteToken(code: string): string {
  const def = KICK_EMOTES.find((e) => e.code === code);
  return def?.kickStyle ? `[emote:${def.id}:${def.code}]` : code;
}

async function postJson(path: string, body: Record<string, unknown>) {
  const res = await fetch(path, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  return { ok: res.ok, data };
}

function CategoryCoverArt({ cat }: { cat: CategoryOption }) {
  if (cat.thumb) {
    return (
      <img
        src={cat.thumb}
        alt=""
        className="w-10 h-12 rounded-lg border border-white/20 object-cover shrink-0"
        loading="lazy"
      />
    );
  }
  return (
    <div
      className={`w-10 h-12 rounded-lg bg-gradient-to-br ${cat.gradient} border border-white/20 flex flex-col items-center justify-center text-white shadow-inner shrink-0 relative overflow-hidden`}
    >
      <span className="text-[11px] font-black relative z-10">{cat.glyph}</span>
      <span className="text-[8px] opacity-85 relative z-10">{cat.tag}</span>
    </div>
  );
}

export function LiveCockpitPage() {
  const {
    session,
    backendReachable, obsDockConfig,
    streamMeta,
    updateStreamMeta,
    refreshControlRoom,
    toggleStreamLive,
    chatMessages,
    sendChatMessage,
    togglePinMessage,
    deleteChatMessage,
    timeoutChatUser,
    quickCommands,
    setQuickCommands,
    events,
    triggerTestAlert,
    donationGoal,
    donations,
    raffle,
    drawRaffleWinner,
    setPage,


  } = usePatogh();

  const [filter, setFilter] = useState<ChatFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [messageInput, setMessageInput] = useState('');
  const [replyingTo, setReplyingTo] = useState<ChatMessage['replyTo'] | null>(null);
  const [emotesOpen, setEmotesOpen] = useState(false);
  const [editingQuick, setEditingQuick] = useState(false);
  const [newQuickCmd, setNewQuickCmd] = useState('');

  const [streamTitleDraft, setStreamTitleDraft] = useState(streamMeta.title);
  const [streamCatDraft, setStreamCatDraft] = useState(streamMeta.category);
  const [catDropdownOpen, setCatDropdownOpen] = useState(false);
  const [confirmMetaOpen, setConfirmMetaOpen] = useState(false);
  const [metaFeedback, setMetaFeedback] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const catPickerRef = useRef<HTMLDivElement>(null);

  const feedRef = useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll] = useState(true);
  const [pendingUnread, setPendingUnread] = useState(0);
  const lastChatId = chatMessages.at(-1)?.id;
  const previousChatId = useRef(lastChatId);

  // Pinned message is rendered once cleanly at top (and excluded by filterChatMessages)
  const pinnedMessage = useMemo(
    () => chatMessages.find((m) => m.pinned && !m.deleted) ?? null,
    [chatMessages]
  );

  const visibleMessages = useMemo(
    () => filterChatMessages(chatMessages, filter, searchQuery),
    [chatMessages, filter, searchQuery]
  );


  const {items: matchingCategories, hint} = useCategories(streamCatDraft,catDropdownOpen,session.isDemo);
  const selectedCategoryObj = useMemo<CategoryOption | null>(
    () =>
      matchingCategories.find(
        (c) =>
          c.name.toLowerCase() === streamCatDraft.trim().toLowerCase() ||
          c.faName === streamCatDraft.trim()
      ) ??
      KICK_GAME_CATEGORIES.find(
        (c) =>
          c.name.toLowerCase() === streamCatDraft.trim().toLowerCase() ||
          c.faName === streamCatDraft.trim()
      ) ??
      null,
    [matchingCategories, streamCatDraft]
  );

  // Apply title+category for real. Demo keeps the local context path; a
  // real session posts to the server's Kick-backed endpoints
  // (POST /api/stream/title, POST /api/stream/category — the latter needs
  // the numeric Kick category id, resolved via /api/categories/search
  // when the pick came from the Persian local list). Never claims success
  // the server did not confirm.
  const applyStreamMeta = async () => {
    const title = streamTitleDraft.trim();
    const catDraft = streamCatDraft.trim();
    if (!title) {
      setMetaFeedback({ kind: 'error', text: 'عنوان استریم لازم است.' });
      setConfirmMetaOpen(false);
      return;
    }
    if (session.isDemo) {
      await updateStreamMeta(title, catDraft);
      setConfirmMetaOpen(false);
      setMetaFeedback({ kind: 'success', text: `عنوان و دسته‌ی «${catDraft}» اعمال شد.` });
      return;
    }
    try {
      const changeTitle = title !== streamMeta.title;
      const changeCategory = catDraft && catDraft !== streamMeta.category;
      let category = selectedCategoryObj;
      if (changeCategory && !category?.remoteId) {
        const result = await patoghApi.searchCategories(category?.name || catDraft);
        const match = result.data?.items?.find((c:any) => c.name.toLowerCase() === (category?.name || catDraft).toLowerCase());
        if (!match) {
          setConfirmMetaOpen(false);
          return setMetaFeedback({kind:'error',text:result.error || 'دسته را از فهرست نتایج انتخاب کنید.'});
        }
        category = {...match,remoteId:match.id,thumb:match.thumbnail};
      }
      setConfirmMetaOpen(false);
      if (changeTitle) {
        const saved = await postJson('/api/stream/title', {title});
        if (!saved.ok || saved.data?.title !== title)
          return setMetaFeedback({kind:'error',text:saved.data?.message || 'ذخیرهٔ عنوان تأیید نشد.'});
      }
      if (changeCategory && category) {
        const saved = await postJson('/api/stream/category', {
          category_id:category.remoteId, name:category.name, thumb:category.thumb,
        });
        if (!saved.ok || !saved.data?.ok) return setMetaFeedback({kind:'error',
          text:(changeTitle ? 'عنوان ذخیره شد. ' : '') + (saved.data?.message || 'دسته ذخیره نشد.')});
      }
      await refreshControlRoom();
      setMetaFeedback({kind:'success',text:'اطلاعات استریم ثبت شد.'});
    } catch {
      setConfirmMetaOpen(false);
      setMetaFeedback({ kind: 'error', text: 'ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید.' });
    }
  };

  const previous = useRef(streamMeta);
  useEffect(() => {
    const {title,category} = previous.current;
    setStreamTitleDraft(value => value === title ? streamMeta.title : value);
    setStreamCatDraft(value => value === category ? streamMeta.category : value);
    previous.current = streamMeta;
  }, [streamMeta.category, streamMeta.title]);

  useEffect(() => {
    const onPointer = (e: MouseEvent) => {
      if (catPickerRef.current && !catPickerRef.current.contains(e.target as Node)) {
        setCatDropdownOpen(false);
      }
    };
    window.addEventListener('click', onPointer);
    return () => window.removeEventListener('click', onPointer);
  }, []);

  useEffect(() => {
    const el = feedRef.current;
    if (!el) return;
    if (autoScroll) {
      el.scrollTop = el.scrollHeight;
      setPendingUnread(0);
    } else if (lastChatId !== previousChatId.current) {
      const last = chatMessages.findIndex(m => m.id === previousChatId.current);
      if (last >= 0) setPendingUnread(n => n + chatMessages.length - last - 1);
    }
    previousChatId.current = lastChatId;
  }, [autoScroll, lastChatId, visibleMessages.length]);

  const handleFeedScroll = () => {
    const el = feedRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
    setAutoScroll(nearBottom);
    if (nearBottom) setPendingUnread(0);
  };

  const jumpToBottom = () => {
    const el = feedRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    setAutoScroll(true);
    setPendingUnread(0);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageInput.trim()) return;
    if (!await sendChatMessage(messageInput, replyingTo ?? undefined)) return;
    setMessageInput(prev => prev === messageInput ? '' : prev);
    setReplyingTo(null);
    setEmotesOpen(false);
    setAutoScroll(true);
  };

  const handleAddQuickCmd = () => {
    const clean = newQuickCmd.trim();
    if (!clean) return;
    const normalized = clean.startsWith('!') ? clean : `!${clean}`;
    if (!quickCommands.includes(normalized)) {
      setQuickCommands((prev) => [...prev, normalized]);
    }
    setNewQuickCmd('');
  };

  const [editingStream,showStream]=useState(false);
  const [mobileView,view]=useState<'chat'|'tools'>('chat');
  const [focus,focusChat]=useState(false);
  const [swap,swapColumns]=useState(()=>{try{return localStorage.getItem('patogh:chat-left')==='1'}catch{return false}});
  useEffect(()=>{
    const back=(e:KeyboardEvent)=>{
      if(e.key!=='Escape'||e.defaultPrevented||document.querySelector('dialog[open]'))return;
      if(emotesOpen)setEmotesOpen(false);
      else if(editingStream)showStream(false);
      else focusChat(false);
    };
    window.addEventListener('keydown',back);
    return ()=>window.removeEventListener('keydown',back);
  },[editingStream,emotesOpen]);

  return (
    <div className="studio-room pb-live" data-focus={focus} data-order={swap?'left':'right'} data-panel={mobileView}>
      <div className="pb-room-bar">
        <div className="pb-room-switch">
          <button aria-pressed={mobileView==='chat'} onClick={()=>view('chat')}>چت زنده</button>
          <button aria-pressed={mobileView==='tools'} onClick={()=>{view('tools');focusChat(false)}}>رویدادها و ابزارها</button>
        </div>
        {session.role==='streamer' && !focus && <div className="pb-build-dock"><DockDialog/></div>}
        <button aria-pressed={swap} className="pb-swap" onClick={()=>{
          swapColumns(!swap);try{localStorage.setItem('patogh:chat-left',swap?'0':'1')}catch{}
        }}><PanelsLeftRight size={17}/>جابه‌جایی ستون‌ها</button>
        <button aria-pressed={focus} onClick={()=>{focusChat(!focus);view('chat');showStream(false)}}>
          <Focus size={17}/>{focus?'خروج از تمرکز':'تمرکز روی چت'}</button>
      </div>
      {!focus&&<LiveStrip open={editingStream} edit={()=>showStream(v=>!v)}/>}
      {!session.isDemo && !backendReachable && (
        <div className="pb-full">
          <SurfaceState compact kind="error" title="ارتباط با چت قطع شد. دوباره تلاش می‌کنیم." />
        </div>
      )}
        {/* Stream Live Controls */}
        {editingStream&&<GlassCard className="pb-meta space-y-3.5">
          {/* Viewers/live/uptime live ONLY in the status card above for a
              real streamer; demo/moderator have no such card, so they get
              this one compact line instead of a second copy. */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-extrabold text-[var(--text-primary)]">عنوان و دسته‌ی استریم</span>
            {(session.isDemo || session.role !== 'streamer') && (
              <span className="inline-flex items-center gap-2 text-[11px] text-[var(--text-muted)] tabular-nums">
                <Eye className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
                {streamMeta.isLive
                  ? `${formatFaNumber(streamMeta.viewers)} بیننده · ${formatDurationMinutes(streamMeta.uptimeMinutes)}`
                  : 'آفلاین'}
                {session.isDemo && (
                  <button type="button" onClick={toggleStreamLive} className="glass-btn px-2.5 py-0.5 rounded-full font-bold">
                    {streamMeta.isLive ? 'پایان پیش‌نمایش پخش' : 'شروع پیش‌نمایش پخش'}
                  </button>
                )}
              </span>
            )}
          </div>

          <div className="space-y-2.5">
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              عنوان استریم
            </label>
            <input
              type="text"
              maxLength={140} value={streamTitleDraft}
              onChange={(e) => {
                setStreamTitleDraft(e.target.value);
                setMetaFeedback(null);
              }}
              placeholder="عنوان استریم را بنویسید..."
              className="glass-input w-full rounded-xl px-3 py-2 text-xs"
            />

            <div className="space-y-1.5 relative" ref={catPickerRef}>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                جست‌وجو و انتخاب دسته‌ی بازی (فارسی یا انگلیسی)
              </label>
              <div className="flex items-center gap-2">
                {selectedCategoryObj ? (
                  <CategoryCoverArt cat={selectedCategoryObj} />
                ) : (
                  <div className="w-10 h-12 rounded-lg glass-panel flex items-center justify-center shrink-0">
                    <Gamepad2 className="w-4 h-4 text-[var(--accent-ink)]" />
                  </div>
                )}

                <div className="relative flex-1 min-w-0">
                  <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={streamCatDraft}
                    onFocus={() => setCatDropdownOpen(true)}
                    onKeyDown={e => {
                      if (e.key === 'Escape' && catDropdownOpen) {
                        e.preventDefault();
                        setCatDropdownOpen(false);
                      }
                    }}
                    onChange={(e) => {
                      setStreamCatDraft(e.target.value);
                      setCatDropdownOpen(true);
                      setMetaFeedback(null);
                    }}
                    placeholder="مثلاً: کانتر، گپ‌وگفت، Valorant..."
                    className="glass-input w-full rounded-xl pr-8 pl-3 py-2.5 text-xs"
                  />
                </div>
              </div>

              {catDropdownOpen && (
                <div className="relative mt-1.5 glass-card p-2 max-h-64 overflow-y-auto space-y-1 shadow-2xl border border-[var(--accent-border)]">
                  <button type="button" className="text-xs p-1" onClick={() => setCatDropdownOpen(false)}>بستن فهرست</button>
                  {matchingCategories.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-[var(--text-muted)]">
                      {hint}
                    </div>
                  ) : (
                    matchingCategories.map((cat) => {
                      const active = cat.name.toLowerCase() === streamCatDraft.trim().toLowerCase();
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => {
                            setStreamCatDraft(cat.name);
                            setCatDropdownOpen(false);
                            setConfirmMetaOpen(true);
                            setMetaFeedback(null);
                          }}
                          className={`w-full rounded-xl p-2 flex items-center justify-between gap-2.5 text-right transition-colors ${
                            active
                              ? 'bg-[var(--accent-soft)] border border-[var(--accent-border)]'
                              : 'hover:bg-[var(--bg-elevated)]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <CategoryCoverArt cat={cat} />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                                <Bdi>{cat.name}</Bdi>
                              </div>
                              <div className="text-[11px] text-[var(--text-secondary)] truncate">
                                {cat.faName} · {cat.tag}
                              </div>
                            </div>
                          </div>
                          {active && <Check className="w-4 h-4 text-[var(--accent-ink)] shrink-0" />}
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            {!confirmMetaOpen ? (
              <AmberButton
                onClick={() => {
                  if (!streamTitleDraft.trim()) {
                    setMetaFeedback({
                      kind: 'error',
                      text: 'عنوان استریم نمی‌تواند خالی باشد.',
                    });
                    return;
                  }
                  setCatDropdownOpen(false);
                  setMetaFeedback(null);
                  setConfirmMetaOpen(true);
                }}
                className="w-full min-h-[38px] text-xs"
              >
                بررسی و اعمال عنوان و دسته
              </AmberButton>
            ) : (
              <div className="rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] p-3 space-y-2 text-xs">
                <div className="font-bold text-[var(--accent-ink)]">
                  تأیید اعمال تغییرات روی کانال زنده:
                </div>
                <div className="text-[11px] text-[var(--text-primary)] space-y-0.5">
                  <div className="truncate">عنوان: {streamTitleDraft}</div>
                  <div>
                    دسته: <Bdi className="font-bold">{streamCatDraft}</Bdi>
                  </div>
                </div>
                <div className="flex gap-2">
                  <AmberButton
                    onClick={() => void applyStreamMeta()}
                    className="flex-1 min-h-[32px] py-1 text-[11px]"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    تأیید و اعمال
                  </AmberButton>
                  <GlassButton
                    onClick={() => setConfirmMetaOpen(false)}
                    className="min-h-[32px] px-3 py-1 text-[11px]"
                  >
                    انصراف
                  </GlassButton>
                </div>
              </div>
            )}

            {metaFeedback && (
              <div
                className={`rounded-xl px-3 py-2 text-[11px] font-semibold flex items-center gap-2 ${
                  metaFeedback.kind === 'success'
                    ? 'bg-[var(--success-soft)] border border-[var(--success-border)] text-[var(--success)]'
                    : 'bg-[var(--danger-soft)] border border-[var(--danger-border)] text-[var(--danger)]'
                }`}
              >
                {metaFeedback.kind === 'success' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <XCircle className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{metaFeedback.text}</span>
              </div>
            )}
          </div>
        <GlassButton onClick={()=>showStream(false)}>بستن ویرایش</GlassButton></GlassCard>}

      {/* BIGGEST PANEL: LIVE CHAT (8 cols on xl) */}
      <GlassCard padding="p-0" className="studio-chat xl:col-span-8 flex flex-col h-[calc(100dvh-150px)] lg:h-[calc(100dvh-104px)] min-h-[540px] overflow-hidden xl:sticky xl:top-4">
        {/* Chat Toolbar */}
        <div className="studio-chat-tools p-4 border-b border-[var(--border-subtle)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <LivePulse active={streamMeta.isLive} label={streamMeta.isLive ? 'چت زنده' : 'آفلاین'} />
              <span className="text-xs text-[var(--text-muted)]">
                ({formatFaNumber(visibleMessages.length)} پیام)
              </span>
              {session.role === 'moderator' && (
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-ink)] text-[11px] font-semibold inline-flex items-center gap-1">
                  <UserCheck className="w-3 h-3" />
                  مادریتور <Bdi>{session.displayName}</Bdi> در <Bdi>{session.channel}</Bdi>
                </span>
              )}
            </div>

            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجو در پیام‌ها..."
                className="glass-input w-full rounded-full pr-8 pl-3 py-1.5 text-xs"
              />
            </div>
          </div>

          <BadgePicker/>
          {/* Filter pills */}
          <div className="studio-filters flex items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'همه' },
                { id: 'commands', label: 'دستورها' },
                { id: 'donations', label: 'دونیت‌ها' },
                { id: 'mods', label: 'فقط مادها' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                  filter === f.id
                    ? 'amber-cta'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span>{f.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Separated Pinned Message Banner (Never duplicated inside feed) */}
        {pinnedMessage && (
          <div className="mx-4 mt-3 rounded-xl px-3.5 py-2.5 bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-between gap-3 text-xs shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <Pin className="w-3.5 h-3.5 text-[var(--accent-ink)] shrink-0" />
              <span className="font-bold text-[var(--accent-ink)] shrink-0">
                {pinnedMessage.displayName}:
              </span>
              <span className="text-[var(--text-primary)] truncate">
                <ChatMessageText text={pinnedMessage.text} />
              </span>
            </div>
            <button
              type="button"
              onClick={() => togglePinMessage(pinnedMessage.id)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0 inline-flex items-center gap-1 text-[11px]"
              title="برداشتن پین"
            >
              <PinOff className="w-3.5 h-3.5" />
              برداشتن
            </button>
          </div>
        )}

        {/* Chat Feed */}
        <div
          ref={feedRef}
          onScroll={handleFeedScroll}
          className="pb-feed flex-1 overflow-y-auto p-4 space-y-2 relative"
        >
          {visibleMessages.length === 0 ? (
            <SurfaceState
              title={filter !== 'all' || searchQuery ? 'پیامی با این مشخصات پیدا نشد' : 'هنوز پیامی نرسیده'}
              action="نمایش همهٔ پیام‌ها"
              onAction={filter !== 'all' || searchQuery ? () => { setFilter('all'); setSearchQuery(''); } : undefined}
            >{!searchQuery && filter === 'all' && 'پیام‌های تازهٔ کانال اینجا نمایش داده می‌شن.'}</SurfaceState>
          ) : (
            visibleMessages.map((msg) => (
              <div
                key={msg.id}
                className={`group rounded-2xl px-3 py-2.5 transition-colors flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-3 ${
                  msg.isDonationNotice
                    ? 'bg-[var(--accent-soft)] border border-[var(--accent-border)]'
                    : 'hover:bg-[var(--bg-elevated)]'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="pb-avatar" aria-hidden="true">{(msg.avatarInitials||msg.displayName||msg.username||'').slice(0,2)}</span>
                  <div className="min-w-0 space-y-1">
                    {msg.replyTo && (
                      <div className="text-[11px] text-[var(--text-muted)] flex items-center gap-1">
                        <Reply className="w-3 h-3" />
                        <span>در پاسخ به</span>
                        <Bdi className="font-semibold">{msg.replyTo.username}</Bdi>:
                        <span className="truncate max-w-[200px]">{msg.replyTo.text}</span>
                      </div>
                    )}
                    <div className="text-xs sm:text-sm leading-6 flex flex-wrap items-center gap-1.5">
                      <Badges items={msg.badges} hidden={obsDockConfig.hiddenBadges} level={msg.level} endorsed={msg.guestEndorsed}/>
                      <bdi className="font-bold" style={{color:msg.nameColor}}>{msg.displayName || msg.username}</bdi>
                      <span className="text-[var(--text-primary)] break-words">
                        <bdi dir="auto"><ChatMessageText text={msg.text} /></bdi>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end sm:justify-start gap-1 shrink-0">
                  {/* Hover actions */}
                  <div className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setReplyingTo({ id: msg.id, username: msg.username, text: msg.text })}
                      className="p-1.5 rounded-lg hover:bg-[var(--bg-glass-strong)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      title="پاسخ"
                    >
                      <Reply className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => togglePinMessage(msg.id)}
                      className="p-1.5 rounded-lg hover:bg-[var(--bg-glass-strong)] text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
                      title="پین در بالای چت"
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => timeoutChatUser(msg.username, 5)}
                      className="p-1.5 rounded-lg hover:bg-[var(--bg-glass-strong)] text-[var(--text-muted)] hover:text-[var(--accent-ink)]"
                      title="تایم‌اوت ۵ دقیقه‌ای"
                    >
                      <Clock className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteChatMessage(msg.id)}
                      className="p-1.5 rounded-lg hover:bg-[var(--danger-soft)] text-[var(--text-muted)] hover:text-[var(--danger)]"
                      title="حذف پیام"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <span className="text-[10px] text-[var(--text-muted)] tabular-nums mr-1">
                    {formatLocalTimeFa(msg.timestampMs)}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Jump to bottom button when auto-scroll paused */}
        {!autoScroll && (
          <div className="px-4 pb-2 flex justify-center">
            <button
              type="button"
              onClick={jumpToBottom}
              className="amber-cta px-4 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 shadow-lg"
            >
              <ArrowDown className="w-3.5 h-3.5" />
              پرش به آخر
              {pendingUnread > 0 && ` (${formatFaNumber(pendingUnread)} پیام جدید)`}
            </button>
          </div>
        )}

        {/* Composer + Editable Quick Commands */}
        <div className="p-3.5 border-t border-[var(--border-subtle)] space-y-2.5 bg-[var(--bg-elevated)]/40">
          {/* Quick commands row */}
          <div className="flex flex-wrap items-center gap-1.5">
            {quickCommands.map((cmd) => (
              <div key={cmd} className="inline-flex items-center">
                <button
                  type="button"
                  onClick={() => sendChatMessage(cmd)}
                  className="glass-btn px-2.5 py-1 rounded-full text-[11px] font-semibold hover:text-[var(--accent-ink)]"
                >
                  <Bdi mono>{cmd}</Bdi>
                </button>
                {editingQuick && (
                  <button
                    type="button"
                    onClick={() => setQuickCommands((prev) => prev.filter((q) => q !== cmd))}
                    className="text-[var(--danger)] text-xs px-1"
                    aria-label={`حذف ${cmd}`}
                  >
                    ×
                  </button>
                )}
              </div>
            ))}
            <button
              type="button"
              onClick={() => setEditingQuick((v) => !v)}
              className="text-[11px] text-[var(--text-muted)] hover:text-[var(--accent-ink)] px-2"
            >
              {editingQuick ? 'اتمام ویرایش' : 'ویرایش دکمه‌ها'}
            </button>
          </div>

          {editingQuick && (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newQuickCmd}
                onChange={(e) => setNewQuickCmd(e.target.value)}
                placeholder="افزودن دستور سریع مثل !یوتیوب"
                className="glass-input rounded-xl px-3 py-1.5 text-xs flex-1"
              />
              <GlassButton onClick={handleAddQuickCmd} className="min-h-[34px] py-1 text-xs">
                <Plus className="w-3.5 h-3.5" />
                افزودن
              </GlassButton>
            </div>
          )}

          {replyingTo && (
            <div className="flex items-center justify-between rounded-xl px-3 py-1.5 bg-[var(--accent-soft)] text-xs">
              <span className="truncate">
                پاسخ به <Bdi className="font-bold">{replyingTo.username}</Bdi>: {replyingTo.text}
              </span>
              <button
                type="button"
                onClick={() => setReplyingTo(null)}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                لغو
              </button>
            </div>
          )}

          <form onSubmit={handleSend} className="relative flex items-center gap-2">
            <button
              type="button"
              onClick={() => setEmotesOpen((v) => !v)}
              className="glass-btn w-10 h-10 rounded-full flex items-center justify-center shrink-0"
              aria-label="ایموت‌ها"
            >
              <Smile className="w-4 h-4 text-[var(--accent-ink)]" />
            </button>

            {emotesOpen && (
              <div className="absolute bottom-12 right-0 w-72 sm:w-80 glass-card p-3 space-y-2.5 z-20 shadow-2xl border border-[var(--accent-border)]">
                <EmotePickerPanel
                  onSelect={(token) =>
                    setMessageInput(
                      (prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${emoteToken(token)} `
                    )
                  }
                />
                <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-1">
                  {QUICK_EMOTES.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setMessageInput((prev) => `${prev}${em} `)}
                      className="w-7 h-7 rounded-lg hover:bg-[var(--bg-elevated)] text-sm"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <input
              type="text"
              value={messageInput}
              onChange={(e) => setMessageInput(e.target.value)}
              placeholder="ارسال پیام در چت با اکانت خود یا اجرای دستور (!دلار)..."
              className="glass-input flex-1 rounded-full px-4 py-2.5 text-xs sm:text-sm"
            />

            <AmberButton type="submit" className="min-h-[40px] px-4 text-xs">
              <Send className="w-3.5 h-3.5" />
              ارسال
            </AmberButton>
          </form>
        </div>
      </GlassCard>

      {/* SIDE CONTROL RAIL (4 cols on xl) */}
      <div className="studio-tools">
        {!session.isDemo && session.role === 'streamer' && (
          <StreamStatus fallback={{ isLive: streamMeta.isLive, viewers: streamMeta.viewers, uptimeMinutes: streamMeta.uptimeMinutes }} />
        )}
        <GoalDial/>
        <div className="pb-pads glass-card">
          {([['raffle','قرعه‌کشی',Gift],['raffle','نظرسنجی',Vote],['dock','داک پخش',PanelsTopLeft]] as const).map(([dest,t,Icon])=>
            <button key={t} onClick={()=>{
              if(dest==='raffle')try { sessionStorage.setItem('pb-raffle-target',Icon===Vote?'poll':'raffle'); } catch { /* opening both sections is still possible */ }
              setPage(dest);
            }}><i className="pb-key"><Icon size={21}/></i>{t}</button>)}
        </div>
        <details className="pb-extra"><summary>دسترسی سریع و تست اعلان</summary>
        <GlassCard className="space-y-3">
          <div className="text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5">
            <Zap className="w-4 h-4 text-[var(--accent-ink)]" />
            دسترسی سریع
          </div>

          <div className="glass-panel rounded-xl p-3 flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <div className="font-semibold text-[var(--text-primary)] truncate">
                <Gift className="w-3.5 h-3.5 text-[var(--accent-ink)] inline ml-1" />
                {raffle.prize}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                {formatFaNumber(raffle.entries.length)} شرکت‌کننده
              </div>
            </div>
            <AmberButton
              onClick={() => drawRaffleWinner()}
              className="min-h-[34px] px-3 py-1 text-[11px]"
            >
              قرعه‌کشی
            </AmberButton>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {([
              ['songs', Music, 'صف آهنگ', 'مدیریت درخواست‌ها'],
              ['obs', MonitorPlay, 'کنترل OBS', 'صحنه و سلامت پخش'],
              ['automations', Sparkles, 'اتوماسیون', 'فلوها و شرط‌ها'],
              ['timers', Clock3, 'تایمرها', 'پیام‌های دوره‌ای چت'],
              ['commands', Terminal, 'دستورها', 'فرمان‌های ربات'],
              ['donations', HeartHandshake, 'حمایت‌ها', 'دونوفا و ریمیت'],
            ] as const).map(([page, Icon, label, hint]) => (
              <button
                key={page}
                type="button"
                onClick={() => setPage(page)}
                className="glass-panel rounded-2xl p-3 text-right space-y-0.5 hover:border-[var(--accent-border)] transition-colors"
              >
                <span className="flex items-center gap-1.5 text-xs font-extrabold text-[var(--text-primary)]">
                  <Icon className="w-4 h-4 text-[var(--accent-ink)]" />{label}
                </span>
                <span className="block text-[10px] text-[var(--text-muted)]">{hint}</span>
              </button>
            ))}
          </div>

          <GlassButton onClick={() => triggerTestAlert()} className="w-full text-xs">
            <Flame className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
            ارسال آلرت آزمایشی به <Bdi>OBS</Bdi>
          </GlassButton>
        </GlassCard>

        </details>
        {/* Recent Events */}
        <GlassCard className="pb-events">
          <h3><Activity size={20}/>رویدادها</h3>
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {!events.length && <p className="text-xs">هنوز اتفاقی ثبت نشده است.</p>}
            {events.slice(0, 20).map((ev) => (
              <div key={ev.id} className="pb-event" data-kind={ev.type}>
                <i>{ev.type==='follow'?<UserRoundPlus/>:ev.type==='donation'?<HeartHandshake/>:ev.type==='sub'?<Gift/>:<Activity/>}</i>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)] truncate">
                    {ev.title}
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)] shrink-0">
                    <EventTime at={ev.at} timestamp={ev.timestamp}/>
                  </span>
                </div>
                <div className="text-[11px] text-[var(--text-secondary)] truncate"><bdi>{ev.detail}</bdi> {ev.amount ? formatFaNumber(ev.amount) + (ev.type === 'donation' ? ' تومان' : '') : ''}</div>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
