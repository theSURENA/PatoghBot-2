import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  Flame,
  Gamepad2,
  Gift,
  HeartHandshake,
  Music2,
  Pin,
  PinOff,
  Plus,
  Reply,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  SkipForward,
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

const BADGE_LABELS: Record<ChatBadge, { label: string; cls: string }> = {
  streamer: { label: 'استریمر', cls: 'bg-[#F5B544]/20 text-[#FFC966] border-[#F5B544]/40' },
  mod: { label: 'ماد', cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35' },
  vip: { label: 'VIP', cls: 'bg-[#8B7CF6]/20 text-[#C4B5FD] border-[#8B7CF6]/40' },
  sub: { label: 'ساب', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  follower: { label: 'فالوور', cls: 'bg-white/10 text-[var(--text-muted)] border-white/10' },
  bot: { label: 'ربات', cls: 'bg-[#F5B544]/15 text-[#F5B544] border-[#F5B544]/40' },
};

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
    streamMeta,
    updateStreamMeta,
    refreshControlRoom,
    toggleStreamLive,
    chatMessages,
    sendChatMessage,
    togglePinMessage,
    approveChatMessage,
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
    nowPlaying,
    skipSong,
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
  const prevCountRef = useRef(chatMessages.length);

  // Pinned message is rendered once cleanly at top (and excluded by filterChatMessages)
  const pinnedMessage = useMemo(
    () => chatMessages.find((m) => m.pinned && !m.deleted) ?? null,
    [chatMessages]
  );

  const visibleMessages = useMemo(
    () => filterChatMessages(chatMessages, filter, searchQuery),
    [chatMessages, filter, searchQuery]
  );

  const suspiciousCount = useMemo(
    () => chatMessages.filter((m) => !m.deleted && !m.pinned && m.isSuspicious).length,
    [chatMessages]
  );

  // Live wiring: real Kick categories from GET /api/categories/search
  // (server/routes.js -> categories.search, name search, min 3 chars).
  const [remoteCategories, setRemoteCategories] = useState<CategoryOption[] | null>(null);
  useEffect(() => {
    const q = streamCatDraft.trim();
    if (q.length < 3 || !catDropdownOpen || session.isDemo) {
      setRemoteCategories(null);
      return;
    }
    const timer = setTimeout(async () => {
      const res = await patoghApi.searchCategories(q);
      if (res.ok && Array.isArray(res.data?.items)) {
        setRemoteCategories(
          res.data.items.map((c: any) => ({
            id: String(c.id),
            remoteId: Number(c.id),
            name: c.name || '',
            faName: c.name || '',
            aliases: [],
            tag: c.viewers != null ? `${formatFaNumber(c.viewers)} بیننده` : 'Kick',
            gradient: 'from-[#F5B544] to-[#B45309]',
            glyph: (c.name || '?').slice(0, 3),
            thumb: c.thumbnail || c.thumb || undefined,
          }))
        );
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [streamCatDraft, catDropdownOpen, session.isDemo]);

  // Persian local matches first (faName/aliases), then real Kick results
  // that are not already listed locally.
  const matchingCategories = useMemo<CategoryOption[]>(() => {
    const local = searchGameCategories(streamCatDraft);
    if (!remoteCategories?.length) return local;
    const localNames = new Set(local.map((c) => c.name.toLowerCase()));
    const remoteByName = new Map(remoteCategories.map((c) => [c.name.toLowerCase(), c]));
    const mergedLocal = local.map((c) => {
      const remote = remoteByName.get(c.name.toLowerCase());
      return remote ? { ...c, remoteId: remote.remoteId, thumb: remote.thumb } : c;
    });
    return [
      ...mergedLocal,
      ...remoteCategories.filter((c) => !localNames.has(c.name.toLowerCase())),
    ];
  }, [streamCatDraft, remoteCategories]);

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
    if (!title || !catDraft) {
      setMetaFeedback({ kind: 'error', text: 'عنوان و دسته‌بندی هر دو الزامی هستند.' });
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
      let remoteId = selectedCategoryObj?.remoteId;
      let catName = selectedCategoryObj?.name || catDraft;
      let thumb = selectedCategoryObj?.thumb || null;
      if (!remoteId) {
        const res = await patoghApi.searchCategories(catName);
        const items: any[] = res.ok && Array.isArray(res.data?.items) ? res.data.items : [];
        const exact = items.find(
          (c) => String(c.name || '').toLowerCase() === catName.toLowerCase()
        );
        if (!exact) {
          setConfirmMetaOpen(false);
          setMetaFeedback({
            kind: 'error',
            text: `دسته‌ی «${catDraft}» در کیک پیدا نشد؛ یک دسته از فهرست انتخاب کنید.`,
          });
          return;
        }
        remoteId = Number(exact.id);
        catName = exact.name;
        thumb = exact.thumbnail || exact.thumb || null;
      }
      const titleRes = await postJson('/api/stream/title', { title });
      if (!titleRes.ok) {
        setConfirmMetaOpen(false);
        setMetaFeedback({
          kind: 'error',
          text: titleRes.data?.message || 'تغییر عنوان ناموفق بود — اتصال کیک را بررسی کنید.',
        });
        return;
      }
      const catRes = await postJson('/api/stream/category', {
        category_id: remoteId,
        name: catName,
        thumb,
      });
      setConfirmMetaOpen(false);
      if (!catRes.ok) {
        setMetaFeedback({
          kind: 'error',
          text:
            catRes.data?.message ||
            'عنوان اعمال شد ولی تغییر دسته ناموفق بود — اتصال کیک را بررسی کنید.',
        });
        return;
      }
      setStreamCatDraft(catName);
      await refreshControlRoom().catch(() => undefined);
      setMetaFeedback({
        kind: 'success',
        text: `عنوان و دسته‌ی «${catName}» با موفقیت روی کانال اعمال شد.`,
      });
    } catch {
      setConfirmMetaOpen(false);
      setMetaFeedback({ kind: 'error', text: 'ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید.' });
    }
  };

  useEffect(() => {
    setStreamTitleDraft(streamMeta.title);
    setStreamCatDraft(streamMeta.category);
  }, [streamMeta.category, streamMeta.title]);

  useEffect(() => {
    const onPointer = (e: MouseEvent) => {
      if (catPickerRef.current && !catPickerRef.current.contains(e.target as Node)) {
        setCatDropdownOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointer);
    return () => window.removeEventListener('mousedown', onPointer);
  }, []);

  useEffect(() => {
    const el = feedRef.current;
    if (!el) return;
    if (autoScroll) {
      el.scrollTop = el.scrollHeight;
      setPendingUnread(0);
    } else if (chatMessages.length > prevCountRef.current) {
      setPendingUnread((p) => p + (chatMessages.length - prevCountRef.current));
    }
    prevCountRef.current = chatMessages.length;
  }, [autoScroll, chatMessages.length, visibleMessages.length]);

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

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageInput.trim()) return;
    sendChatMessage(messageInput, replyingTo ?? undefined);
    setMessageInput('');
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

  const goalPct = Math.min(
    100,
    Math.round((donationGoal.currentAmount / Math.max(1, donationGoal.targetAmount)) * 100)
  );

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* BIGGEST PANEL: LIVE CHAT (8 cols on xl) */}
      <GlassCard padding="p-0" className="xl:col-span-8 flex flex-col h-[calc(100vh-128px)] min-h-[560px] overflow-hidden">
        {/* Chat Toolbar */}
        <div className="p-4 border-b border-[var(--border-subtle)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <LivePulse active={streamMeta.isLive} label={streamMeta.isLive ? 'چت زنده' : 'آفلاین'} />
              <span className="text-xs text-[var(--text-muted)]">
                ({formatFaNumber(visibleMessages.length)} پیام)
              </span>
              {session.role === 'moderator' && (
                <span className="px-2.5 py-0.5 rounded-full bg-[#8B7CF6]/15 border border-[#8B7CF6]/40 text-[#C4B5FD] text-[11px] font-semibold inline-flex items-center gap-1">
                  <UserCheck className="w-3 h-3" />
                  استریمر مهمان: <Bdi>{session.channel}</Bdi>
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

          {/* Filter pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'همه' },
                { id: 'commands', label: 'دستورها' },
                { id: 'donations', label: 'دونیت‌ها' },
                { id: 'suspicious', label: 'مشکوک' },
                { id: 'mods', label: 'فقط مادها' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                  filter === f.id
                    ? 'amber-cta'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span>{f.label}</span>
                {f.id === 'suspicious' && suspiciousCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-rose-500/25 text-rose-300 text-[10px] font-extrabold tabular-nums">
                    {formatFaNumber(suspiciousCount)}
                  </span>
                )}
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
          className="flex-1 overflow-y-auto p-4 space-y-2 relative"
        >
          {visibleMessages.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-[var(--text-muted)]">
              پیامی مطابق این فیلتر پیدا نشد.
            </div>
          ) : (
            visibleMessages.map((msg) => (
              <div
                key={msg.id}
                className={`group rounded-2xl px-3 py-2.5 transition-colors flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-3 ${
                  msg.isDonationNotice
                    ? 'bg-[var(--accent-soft)] border border-[var(--accent-border)]'
                    : msg.isSuspicious
                    ? 'bg-rose-500/10 border border-rose-500/30'
                    : 'hover:bg-[var(--bg-elevated)]'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div
                    className="w-8 h-8 rounded-xl flex items-center justify-center text-[11px] font-extrabold shrink-0 border border-white/10"
                    style={{
                      backgroundColor: `${msg.nameColor}22`,
                      color: msg.nameColor,
                    }}
                  >
                    {msg.avatarInitials}
                  </div>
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
                      {msg.badges.map((b) => (
                        <span
                          key={b}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${BADGE_LABELS[b].cls}`}
                        >
                          {BADGE_LABELS[b].label}
                        </span>
                      ))}
                      <span className="font-bold" style={{ color: msg.nameColor }}>
                        {msg.displayName}
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        (<Bdi>{msg.username}</Bdi>):
                      </span>
                      <span className="text-[var(--text-primary)] break-words">
                        <ChatMessageText text={msg.text} />
                      </span>
                      {msg.isSuspicious && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-bold">
                          <ShieldAlert className="w-3 h-3" />
                          پیام مشکوک
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end sm:justify-start gap-1 shrink-0">
                  {msg.isSuspicious && (
                    <button
                      type="button"
                      onClick={() => approveChatMessage(msg.id)}
                      className="px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1"
                      title="تأیید پیام و رفع برچسب مشکوک"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      مطمئن است
                    </button>
                  )}
                  {/* Hover actions */}
                  <div className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setReplyingTo({ username: msg.username, text: msg.text })}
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
                      className="p-1.5 rounded-lg hover:bg-[var(--bg-glass-strong)] text-[var(--text-muted)] hover:text-[#F5B544]"
                      title="تایم‌اوت ۵ دقیقه‌ای"
                    >
                      <Clock className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteChatMessage(msg.id)}
                      className="p-1.5 rounded-lg hover:bg-rose-500/15 text-[var(--text-muted)] hover:text-rose-400"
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
                    className="text-rose-400 text-xs px-1"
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
      <div className="xl:col-span-4 space-y-4">
        {/* Stream Live Controls */}
        <GlassCard className="space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Eye className="w-4 h-4 text-[var(--accent-ink)]" />
              <span className="text-sm font-extrabold text-[var(--text-primary)] tabular-nums">
                {formatFaNumber(streamMeta.viewers)} بیننده
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">
                ({formatDurationMinutes(streamMeta.uptimeMinutes)})
              </span>
            </div>
            <button
              type="button"
              onClick={toggleStreamLive}
              className={`px-3 py-1 rounded-full text-[11px] font-bold ${
                streamMeta.isLive
                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/35'
                  : 'glass-btn text-[var(--text-muted)]'
              }`}
            >
              {streamMeta.isLive ? 'در حال پخش' : 'آفلاین'}
            </button>
          </div>

          <div className="space-y-2.5">
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              عنوان استریم
            </label>
            <input
              type="text"
              value={streamTitleDraft}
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
                <div className="absolute right-0 left-0 top-full mt-1.5 z-30 glass-card p-2 max-h-64 overflow-y-auto space-y-1 shadow-2xl border border-[var(--accent-border)]">
                  {matchingCategories.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-[var(--text-muted)]">
                      دسته‌ای با نام «{streamCatDraft}» پیدا نشد؛ می‌توانید همین نام دلخواه را اعمال کنید.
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
                  if (!streamCatDraft.trim()) {
                    setMetaFeedback({
                      kind: 'error',
                      text: 'لطفاً یک دسته‌بندی بازی انتخاب یا وارد کنید.',
                    });
                    return;
                  }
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
                    ? 'bg-emerald-500/15 border border-emerald-500/35 text-emerald-300'
                    : 'bg-rose-500/15 border border-rose-500/35 text-rose-300'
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
        </GlassCard>

        {/* Donofa Goal & Latest Donations */}
        <GlassCard className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5">
              <HeartHandshake className="w-4 h-4 text-[var(--accent-ink)]" />
              هدف دونوفا
            </span>
            <span className="text-xs font-black text-[var(--accent-ink)] tabular-nums">
              {formatFaNumber(goalPct)}٪
            </span>
          </div>
          <div className="text-xs text-[var(--text-secondary)] truncate">{donationGoal.title}</div>
          <div className="h-2.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
            <div
              className="h-full rounded-full"
              style={{
                width: `${goalPct}%`,
                background: 'linear-gradient(90deg, #FFC966, #F5B544)',
              }}
            />
          </div>
          <div className="flex justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
            <span>{formatToman(donationGoal.currentAmount)}</span>
            <span>{formatToman(donationGoal.targetAmount)}</span>
          </div>
          {donations[0] && (
            <div className="glass-panel rounded-xl px-3 py-2 text-[11px] flex items-center justify-between gap-2">
              <span className="truncate text-[var(--text-primary)]">
                آخرین: <strong>{donations[0].donorName}</strong> ({formatToman(donations[0].amount)})
              </span>
            </div>
          )}
        </GlassCard>

        {/* Quick Actions: Raffle, Song, Test Alert */}
        <GlassCard className="space-y-3">
          <div className="text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5">
            <Zap className="w-4 h-4 text-[var(--accent-ink)]" />
            اکشن‌های فوری صحنه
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

          <div className="glass-panel rounded-xl p-3 flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <div className="font-semibold text-[var(--text-primary)] truncate">
                <Music2 className="w-3.5 h-3.5 text-[var(--accent-ink)] inline ml-1" />
                {nowPlaying ? nowPlaying.title : 'آهنگی در حال پخش نیست'}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] truncate">
                {nowPlaying ? nowPlaying.artist : 'صف خالی است'}
              </div>
            </div>
            <GlassButton onClick={skipSong} className="min-h-[34px] px-3 py-1 text-[11px]">
              <SkipForward className="w-3.5 h-3.5" />
              بعدی
            </GlassButton>
          </div>

          <GlassButton onClick={() => triggerTestAlert()} className="w-full text-xs">
            <Flame className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
            ارسال آلرت آزمایشی به <Bdi>OBS</Bdi>
          </GlassButton>
        </GlassCard>

        {/* Recent Events */}
        <GlassCard className="space-y-3">
          <div className="text-xs font-bold text-[var(--text-primary)]">آخرین رویدادهای زنده</div>
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {events.slice(0, 5).map((ev) => (
              <div key={ev.id} className="glass-panel rounded-xl px-3 py-2 text-xs space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text-primary)] truncate">
                    {ev.title}
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)] shrink-0">
                    {ev.timestamp}
                  </span>
                </div>
                <div className="text-[11px] text-[var(--text-secondary)] truncate">{ev.detail}</div>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
