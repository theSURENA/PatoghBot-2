import { ManualFlows } from './automations/ManualFlows';
import { SurfaceState } from '../components/ui/SurfaceState';
import { requestApi } from '../api/client';
import { reconnectDelayMs } from '../lib/reconnect';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  Check,
  ChevronDown,
  ChevronUp,
  Gift,
  HeartHandshake,
  MessageSquare,
  Pencil,
  Pin,
  Radio,
  RefreshCw,
  Reply,
  Send,
  ShieldCheck,
  Smile,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { useCategories } from '../data/useCategories';
import { Badges } from '../components/chat/Badges';
import type { ChatBadge, ChatMessage, ObsDockConfig, StreamEvent } from '../types/patogh';
import {
  filterChatMessages,
  formatFaNumber,
  formatLocalTimeFa,
  formatToman,
} from '../utils/formatters';
import { searchGameCategories } from '../data/gameCategories';
import { Bdi } from '../components/ui/Bdi';
import { ChatMessageText, EmotePickerPanel, KICK_EMOTES } from '../components/chat/KickEmotes';

interface ObsMonitorDockPreviewProps {
  config?: ObsDockConfig;
  embedded?: boolean;
  maxWidthPx?: number;
}

import { DOCK_PALETTES, dockTheme, readableDockColor } from './dockPalette';

const palette = {
  shell: 'dock-palette-shell',
  card: 'dock-palette-card',
  textPrimary: 'dock-palette-text',
  textMuted: 'dock-palette-muted',
  inputBg: 'dock-palette-input',
};

function resolveConfigFromQuery(fallback: ObsDockConfig): ObsDockConfig {
  if (typeof window === 'undefined') return fallback;
  const search =
    window.location.search ||
    (window.location.hash.includes('?') ? `?${window.location.hash.split('?')[1]}` : '');
  if (!search) return fallback;
  const params = new URLSearchParams(search);
  const theme = params.get('theme') as ObsDockConfig['theme'] | null;
  const accent = params.get('accent');
  const font = Number(params.get('font'));
  const layout = params.get('layout') as ObsDockConfig['layout'] | null;
  const hidden = new Set((params.get('hide') || '').split(',').filter(Boolean));

  return {
    family: params.get('family') === 'system' ? 'system' : params.get('family') === 'serif' ? 'serif' : 'dastkhat',
    lineHeight: Math.min(2.4,Math.max(1.25,Number(params.get('spacing'))||1.75)),
    bold: params.get('bold')==='1',
    theme: theme && Object.hasOwn(DOCK_PALETTES,theme) ? theme : fallback.theme,
    accentColor: accent && /^#[0-9a-f]{6}$/i.test(accent) ? accent : fallback.accentColor,
    fontSize: Number.isFinite(font) && font >= 11 && font <= 18 ? font : fallback.fontSize,
    layout:
      layout && ['chat-top', 'goal-top', 'chat-only', 'compact-split'].includes(layout)
        ? layout
        : fallback.layout,
    showHeader: !hidden.has('header'),
    showPinned: !hidden.has('pinned'),
    showGoal: !hidden.has('goal'),
    showEvents: !hidden.has('events'),
    showComposer: !hidden.has('composer'),
    hiddenBadges: [...hidden].filter(s => s.startsWith('badge-')).map(s => s.slice(6) as ChatBadge),
    showBadges: !hidden.has('badges'),
  };
}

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

// Monitor chat rows (server/monitor.js): badges are [{type,text}], color
// and reply fields come straight from chat_messages.
function mapMonitorChat(rows: any[]): ChatMessage[] {
  const badgeMap: Record<string, ChatBadge> = {
    broadcaster: 'streamer',
    moderator: 'mod',
    vip: 'vip',
    subscriber: 'sub',
    founder: 'founder', og: 'og', top_chatter:'top_chatter', verified:'verified', staff:'staff', sub_gifter:'sub_gifter',
    bot: 'bot', level: 'level',
  };
  return rows.map((m) => {
    const badges: ChatBadge[] = [];
    for (const b of Array.isArray(m.badges) ? m.badges : []) {
      const mapped = badgeMap[String(typeof b === 'string' ? b : b?.type || '').toLowerCase()];
      if (mapped && !badges.includes(mapped)) badges.push(mapped);
    }
    if (m.guest_streamer) {
      const i = badges.indexOf('streamer'); if (i >= 0) badges.splice(i, 1);
      if (!badges.includes('guest')) badges.push('guest');
    }
    const username = String(m.username || '');
    return {
      id: String(m.id),
      username,
      displayName: username,
      nameColor: typeof m.color === 'string' && m.color ? m.color : '#2A5C42',
      avatarInitials: username.slice(0, 2).toUpperCase() || '?',
      text: String(m.content || ''),
      timestampMs: Number(m.created_at) || Date.now(),
      badges,
      guestEndorsed: m.guest_endorsed === true,
      level: Number.isSafeInteger(m.kick_level) && m.kick_level > 0 ? m.kick_level : null,
      replyTo: m.reply_to_username
        ? { username: String(m.reply_to_username), text: String(m.reply_to_content || '') }
        : undefined,
    };
  });
}

export function ObsMonitorDockPreview({
  config,
  embedded = false,
  maxWidthPx,
}: ObsMonitorDockPreviewProps) {
  const {
    obsDockConfig,
    streamMeta,
    peakViewers,
    showToast, refreshControlRoom,
    updateStreamMeta,
    chatMessages,
    events,
    donations,
    donationGoal,
    sendChatMessage,
    deleteChatMessage,
    session,
  } = usePatogh();

  const effective = useMemo(
    () => config ?? resolveConfigFromQuery(obsDockConfig),
    [config, obsDockConfig]
  );

  const { p: themePalette, ink, action, actionFg, success, variables } = useMemo(
    () => dockTheme(effective.theme, effective.accentColor),
    [effective.theme, effective.accentColor]
  );
  const readableColor = (color:string) => readableDockColor(color, themePalette);

  const [focusChat, setFocusChat] = useState(false);
  useEffect(()=>setFocusChat(false),[effective.layout]);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');
  const [replyingTo, setReplyingTo] = useState<(NonNullable<ChatMessage['replyTo']> & { id?: string }) | null>(null);
  const [emotesOpen, setEmotesOpen] = useState(false);

  // Header live title & category editor
  const [editingHeader, setEditingHeader] = useState(false);
  const [titleDraft, setTitleDraft] = useState(streamMeta.title);
  const [catDraft, setCatDraft] = useState(streamMeta.category);
  const [refreshing, setRefreshing] = useState(false);
  const [headerError, setHeaderError] = useState<string | null>(null);

  // Auto-scroll + scroll-up "پیام جدید" jump button
  const feedRef = useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll] = useState(true);
  const [pendingUnread, setPendingUnread] = useState(0);
  const highlightTimerRef = useRef<number|undefined>(undefined);
  const chatScopeRef = useRef('');

  // Highlight newly arriving messages for ~5s
  const seenMsgIdsRef = useRef<Set<string>>(new Set());
  const [highlightedMsgIds, setHighlightedMsgIds] = useState<Record<string, number>>({});

  // Events expansion & highlighted new donation alert
  const [eventsExpanded, setEventsExpanded] = useState(true);
  const lastDonationIdRef = useRef<string | null>(null);
  const [freshDonation, setFreshDonation] = useState<{ id: string; donorName: string; amount: number; message: string } | null>(null);

  // Real dock data: when opened with the private monitor token
  // (/monitor.html?token=...), everything shown comes from
  // GET /api/monitor/data and sends go to POST /api/monitor/send — the
  // dashboard/demo context is never shown in that session. Without a
  // token this is the dashboard preview driven by context.
  const monitorToken =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('token') || ''
      : '';
  const isMonitor = Boolean(monitorToken);
  const [dockData, setDockData] = useState<any>(null);
  const [dockError, setDockError] = useState<string | null>(null);
  const [dockPeakViewers, setDockPeakViewers] = useState(0);

  const [fastChat,setFastChat]=useState<{chat:any[];fetched_at:number}|null>(null);
  const [chatError,setChatError]=useState('');
  const dockRequest=useRef<AbortController|null>(null);
  const monitorRevoked=useRef(false);
  const dockFailures = useRef(0);
  const dockRetryAt = useRef(0);
  const loadDockData = useCallback(async (force = false) => {
    if (!monitorToken || dockRequest.current || monitorRevoked.current) return;
    // Backoff after consecutive failures (VPN/IP change); an 'online'
    // event or refocus forces an immediate retry below.
    if (!force && Date.now() < dockRetryAt.current) return;
    const request=new AbortController();
    dockRequest.current=request;
    const timeout=window.setTimeout(()=>request.abort(),8000);
    try {
      const res = await fetch(`/api/monitor/data?token=${encodeURIComponent(monitorToken)}`, {
        signal: request.signal, cache:'no-store',
      });
      if(dockRequest.current!==request || monitorRevoked.current)return;
      if (res.ok) {
        const data = await res.json();
        if(dockRequest.current!==request || monitorRevoked.current)return;
        dockFailures.current = 0;
        dockRetryAt.current = 0;
        setDockData(data);
        setDockError(null);
        if (typeof data?.viewers === 'number') {
          setDockPeakViewers((prev) => Math.max(prev, data.viewers));
        }
      } else if (res.status === 401) {
        // Never hang on «در حال بارگذاری» with a dead/rotated link.
        monitorRevoked.current=true;
        setDockData(null);
        setFastChat(null);
        setDockError('این لینک داک معتبر نیست یا چرخانده شده است؛ لینک تازه را از بخش داک کپی کنید.');
      } else {
        dockRetryAt.current = Date.now() + reconnectDelayMs(dockFailures.current++, 15_000);
        setDockError('داده‌ی داک فعلاً در دسترس نیست؛ در حال تلاش دوباره…');
      }
    } catch {
      if(dockRequest.current!==request || monitorRevoked.current)return;
      dockRetryAt.current = Date.now() + reconnectDelayMs(dockFailures.current++, 15_000);
      setDockError('اتصال به سرور داک برقرار نشد؛ در حال تلاش دوباره…');
    } finally {
      window.clearTimeout(timeout);
      if(dockRequest.current===request)dockRequest.current=null;
    }
  }, [monitorToken]);

  useEffect(() => {
    if (!monitorToken) return;
    monitorRevoked.current=false;
    setDockData(null);
    setFastChat(null);
    setChatError('');
    dockFailures.current=0;
    dockRetryAt.current=0;
    void loadDockData(true);
    // Keep heavyweight goals and emotes separate from the chat feed. A
    // mixed network outage must not delay the chat reading path.
    const id = setInterval(() => {if(!document.hidden)void loadDockData()}, 6000);
    const onVis = () => { if (!document.hidden) void loadDockData(true); };
    const onOnline = () => { dockFailures.current = 0; void loadDockData(true); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', onVis);
    window.addEventListener('online', onOnline);
    return () => {
      clearInterval(id);
      const old=dockRequest.current; dockRequest.current=null; old?.abort();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', onVis);
      window.removeEventListener('online', onOnline);
    };
  }, [monitorToken, loadDockData]);

  useEffect(()=>{
    if(!monitorToken)return;
    let stopped=false,request:AbortController|null=null,failures=0,retryAt=0;
    const read=async(force=false)=>{
      if(stopped || request || monitorRevoked.current || (!force&&Date.now()<retryAt))return;
      const current=request=new AbortController();
      const timeout=window.setTimeout(()=>current.abort(),6000);
      try {
        const response=await fetch('/api/monitor/chat',{signal:current.signal,credentials:'omit',
          headers:{Authorization:'Bearer '+monitorToken},cache:'no-store'});
        if(stopped||monitorRevoked.current)return;
        if(response.status===401){
          monitorRevoked.current=true;
          setFastChat(null);setDockData(null);
          setDockError('این لینک داک معتبر نیست یا چرخانده شده است؛ لینک تازه را از بخش داک کپی کنید.');
          return;
        }
        if(!response.ok)throw Error('chat');
        const data=await response.json();
        if(stopped||monitorRevoked.current)return;
        if(!Array.isArray(data?.chat)||!Number.isFinite(data?.fetched_at))throw Error('snapshot');
        failures=0;retryAt=0;setChatError('');setFastChat(data);
      }catch{
        if(stopped||monitorRevoked.current)return;
        retryAt=Date.now()+reconnectDelayMs(failures++,15000);
        setChatError('ارتباط چت قطع شده؛ در حال اتصال دوباره…');
      }finally{window.clearTimeout(timeout);request=null}
    };
    void read(true);
    const timer=window.setInterval(()=>{if(!document.hidden)void read()},1000);
    const resume=()=>{if(!document.hidden)void read(true)};
    document.addEventListener('visibilitychange',resume);
    window.addEventListener('focus',resume);
    window.addEventListener('online',resume);
    return()=>{stopped=true;clearInterval(timer);request?.abort();
      document.removeEventListener('visibilitychange',resume);
      window.removeEventListener('focus',resume);
      window.removeEventListener('online',resume)};
  },[monitorToken]);

  const dockChat = useMemo<ChatMessage[]>(() => {
    const data=fastChat && (!dockData || fastChat.fetched_at>=Number(dockData.fetched_at||0)) ? fastChat : dockData;
    return Array.isArray(data?.chat) ? mapMonitorChat(data.chat) : [];
  },[dockData,fastChat]);
  // Monitor data carries no pinned message; never show the preview's pin.
  const pinnedMessage = isMonitor
    ? undefined
    : chatMessages.find((m) => m.pinned && !m.deleted);
  const visibleChat = useMemo(
    () =>
      isMonitor
        ? dockChat.slice(-40)
        : filterChatMessages(chatMessages, 'all', '').slice(-40),
    [isMonitor, dockChat, chatMessages]
  );

  // Header / goal / events: real monitor snapshot in token mode.
  const headerTitle = isMonitor ? String(dockData?.title || '') : streamMeta.title;
  const headerCategory = isMonitor
    ? String(dockData?.category_name || '')
    : streamMeta.category;
  const headerViewers = isMonitor ? Number(dockData?.viewers || 0) : streamMeta.viewers;
  const headerIsLive = isMonitor ? Boolean(dockData?.live) : streamMeta.isLive;
  const headerChannel = isMonitor
    ? String(dockData?.channel?.slug || '')
    : session.channel;
  const effectiveGoal = isMonitor
    ? {
        title: String(dockData?.goal?.title || 'هدف دونیت'),
        currentAmount: Number(dockData?.goal?.current || 0),
        targetAmount: Number(dockData?.goal?.target || 0),
      }
    : donationGoal;
  const effectivePeakViewers = isMonitor ? dockPeakViewers : peakViewers;

  const monitorLastDonation = isMonitor ? dockData?.last_donation : null;
  const latestDonation = isMonitor
    ? monitorLastDonation
      ? {
          id: monitorLastDonation.id != null ? String(monitorLastDonation.id) : `md-${monitorLastDonation.created_at || ''}-${monitorLastDonation.donor || ''}-${monitorLastDonation.amount || ''}`,
          donorName: String(monitorLastDonation.donor || ''),
          amount: Number(monitorLastDonation.amount || 0),
          message: String(monitorLastDonation.message || ''),
        }
      : null
    : donations[0]
    ? {
        id: donations[0].id,
        donorName: donations[0].donorName,
        amount: donations[0].amount,
        message: donations[0].message || '',
      }
    : null;

  const effectiveEvents = useMemo<StreamEvent[]>(() => {
    if (!isMonitor) return events;
    const labels:Record<string,string> = {sub:'ساب تازه',renew:'تمدید ساب',gift:'گیفت ساب',raid:'رید',kicks:'هدیهٔ پلتفرم'};
    const list = (dockData?.events || []).map((ev:any)=>({
      id:'ev-'+ev.id,type:ev.type,title:labels[ev.type],at:ev.created_at,
      detail:ev.username+(ev.amount?' · '+formatFaNumber(ev.amount):''),timestamp:formatLocalTimeFa(ev.created_at)
    }));
    if (latestDonation) list.push({id:'don-'+latestDonation.id,type:'donation',title:'دونیت '+latestDonation.donorName,
      at:monitorLastDonation?.created_at,detail:formatToman(latestDonation.amount),amount:latestDonation.amount,
      timestamp:monitorLastDonation?.created_at?formatLocalTimeFa(monitorLastDonation.created_at):''});
    return list.sort((a:any,b:any)=>b.at-a.at);
  }, [isMonitor, events, dockData]);
  const seen = useRef<Set<string>|null>(null);
  const [alerts,queue] = useState<StreamEvent[]>([]);
  useEffect(()=>{
    if (!isMonitor || !dockData) return;
    const prev = seen.current;
    seen.current = new Set(effectiveEvents.map(e=>e.id));
    if (!prev) return;
    const fresh = effectiveEvents.filter(e=>!prev.has(e.id) && (e.at || 0)>Date.now()-90000);
    if (fresh.length) queue(old=>[...old,...fresh.reverse()].slice(-12));
  },[dockData,effectiveEvents,isMonitor]);
  const alert=alerts[0];
  useEffect(()=>{
    if(!alert) return;
    const timer=setTimeout(()=>queue(old=>old.slice(1)),5500);
    return ()=>clearTimeout(timer);
  },[alert]);

  useEffect(() => {
    if (editingHeader) return;
    setTitleDraft(headerTitle);
    setCatDraft(headerCategory);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [headerTitle, headerCategory, editingHeader]);

  const sortedEvents = useMemo(
    () => [...effectiveEvents].slice(0, eventsExpanded ? 8 : 3),
    [effectiveEvents, eventsExpanded]
  );

  const {items: matchingCategories} = useCategories(catDraft,editingHeader,!isMonitor && session.isDemo,monitorToken);

  const goalPercent = Math.min(
    100,
    Math.round((effectiveGoal.currentAmount / Math.max(1, effectiveGoal.targetAmount)) * 100)
  );

  const isAtPeak =
    effectivePeakViewers > 0 && headerViewers >= effectivePeakViewers && headerViewers > 0;

  // Compare identities, not lengths: in a full rolling window an incoming
  // message replaces an old one without changing the array length.
  useEffect(() => {
    const scope=isMonitor?monitorToken:session.channel;
    if(chatScopeRef.current!==scope){
      chatScopeRef.current=scope;seenMsgIdsRef.current.clear();
      setHighlightedMsgIds({});setPendingUnread(0);
    }
    const seen=seenMsgIdsRef.current;
    const first=!seen.size;
    const newIds=visibleChat.filter(msg=>!seen.has(msg.id)).map(msg=>msg.id);
    for(const id of newIds)seen.add(id);
    while(seen.size>200)seen.delete(seen.values().next().value!);
    if(!first && newIds.length){
      const now=Date.now();
      setHighlightedMsgIds(prev=>{
        const next=Object.fromEntries(Object.entries(prev).filter(([,expiry])=>expiry>now));
        for(const id of newIds)next[id]=now+5000;
        return next;
      });
      window.clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current=window.setTimeout(()=>setHighlightedMsgIds({}),5200);
    }
    const el=feedRef.current;
    if(el && autoScroll){el.scrollTop=el.scrollHeight;setPendingUnread(0)}
    else if(!first && newIds.length)setPendingUnread(n=>Math.min(999,n+newIds.length));
  },[autoScroll,visibleChat,isMonitor,monitorToken,session.channel]);
  useEffect(()=>()=>window.clearTimeout(highlightTimerRef.current),[]);

  // Highlight brand-new donations prominently inside the dock
  useEffect(() => {
    if (!latestDonation) return;
    if (lastDonationIdRef.current && latestDonation.id !== lastDonationIdRef.current) {
      setFreshDonation(latestDonation);
      setEventsExpanded(true);
      const timer = window.setTimeout(() => setFreshDonation(null), 6500);
      lastDonationIdRef.current = latestDonation.id;
      return () => window.clearTimeout(timer);
    }
    lastDonationIdRef.current = latestDonation.id;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latestDonation?.id]);

  const handleFeedScroll = () => {
    const el = feedRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 44;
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
    if(embedded)return showToast('در پیش‌نمایش پیام فرستاده نمی‌شود.','info');
    if (sending || !draft.trim()) return;
    setSending(true);
    try {
    if (isMonitor) {
      const sent = await requestApi<any>('/api/monitor/send', { method: 'POST', body: JSON.stringify({
        token: monitorToken,
        text: draft.trim(),
        reply_to_message_id: replyingTo?.id || null,
      }) });
      if (!sent.ok || !sent.data?.ok) return showToast(sent.error || 'پیام ارسال نشد.', 'error');
      void loadDockData();
    } else {
      if (!await sendChatMessage(draft, replyingTo ?? undefined)) return;
    }
    setDraft(prev => prev === draft ? '' : prev);
    setReplyingTo(prev => prev === replyingTo ? null : prev);
    setEmotesOpen(false);
    setAutoScroll(true);
    } finally { setSending(false); }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      if (isMonitor) await loadDockData();
      else await refreshControlRoom();
    } finally {
      window.setTimeout(() => setRefreshing(false), 450);
    }
  };

  const handleSaveHeader = async (e: React.FormEvent) => {
    e.preventDefault();
    if(embedded){setEditingHeader(false);return showToast('اطلاعات استریم در پیش‌نمایش تغییر نمی‌کند.','info')}
    const title = titleDraft.trim();
    const catDraftClean = catDraft.trim();
    if (!title) return setHeaderError('عنوان لازم است.');
    setHeaderError(null);
    // Persian pick -> English Kick name via the local category list.
    const localMatch = searchGameCategories(catDraftClean).find(
      (c) =>
        c.faName === catDraftClean ||
        c.name.toLowerCase() === catDraftClean.toLowerCase() ||
        c.aliases.some((a) => a.toLowerCase() === catDraftClean.toLowerCase())
    );
    const catName = localMatch?.name || catDraftClean;
    try {
      if (!isMonitor && session.isDemo) {
        await updateStreamMeta(title,catName);
        setEditingHeader(false);
        return;
      }
      const prefix = isMonitor ? '/api/monitor/' : '/api/stream/';
      const auth = isMonitor ? {token:monitorToken} : {};
      const changeCategory = catName && catName !== headerCategory;
      const exact = matchingCategories.find(c => c.name.toLowerCase()===catName.toLowerCase());
      if (changeCategory && !exact?.remoteId) return setHeaderError('دسته را از پیشنهادها انتخاب کنید.');
      if (title !== headerTitle) {
        const saved = await postJson(prefix+'title',{...auth,title});
        if (!saved.ok || !saved.data?.ok) return setHeaderError(saved.data?.message || 'ذخیرهٔ عنوان تأیید نشد.');
      }
      if (changeCategory && exact) {
        const saved = await postJson(prefix+'category',{...auth,category_id:exact.remoteId,name:exact.name,thumb:exact.thumb});
        if (!saved.ok || !saved.data?.ok) return setHeaderError(saved.data?.message || 'تغییر دسته تأیید نشد.');
      }
      setEditingHeader(false);
      if (isMonitor) await loadDockData();
      else await refreshControlRoom();
    } catch {
      setHeaderError('ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید.');
    }
  };

  const renderGoalBlock = () => {
    if (!effective.showGoal || effective.layout === 'chat-only') return null;
    return (
      <div className={`dock-goal rounded-2xl border p-2.5 shrink-0 ${palette.card}`}>
        <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
          <span className="inline-flex items-center gap-1.5 font-bold truncate">
            <HeartHandshake className="w-3.5 h-3.5 shrink-0" style={{ color: ink }} />
            <span className="truncate">{effectiveGoal.title}</span>
          </span>
          <span className="font-extrabold shrink-0 tabular-nums" style={{ color: ink }}>
            {formatFaNumber(goalPercent)}٪
          </span>
        </div>
        <div className="dock-goal-track h-2 rounded-full overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${goalPercent}%`,
              background: ink,
            }}
          />
        </div>
        <div className={`flex items-center justify-between text-xs mt-1 tabular-nums ${palette.textMuted}`}>
          <span>{formatToman(effectiveGoal.currentAmount)}</span>
          <span>هدف: {formatToman(effectiveGoal.targetAmount)}</span>
        </div>
      </div>
    );
  };

  const renderEventsBlock = () => {
    if (!effective.showEvents || effective.layout === 'chat-only') return null;
    return (
      <div className={`dock-events rounded-2xl border p-2.5 shrink-0 ${palette.card}`}>
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-xs font-bold inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" style={{ color: ink }} />
            آخرین رویدادها ({formatFaNumber(effectiveEvents.length)})
          </span>
          <button
            type="button"
            onClick={() => setEventsExpanded((v) => !v)}
            className={`text-xs inline-flex items-center gap-1 hover:opacity-100 ${palette.textMuted}`}
          >
            <span>{eventsExpanded ? 'جمع‌کردن' : 'بازکردن'}</span>
            {eventsExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>

        <div className={`space-y-1.5 overflow-y-auto ${eventsExpanded ? 'max-h-36' : 'max-h-20'}`}>
          {sortedEvents.length === 0 && (
            <div className={`text-xs px-1 py-1 ${palette.textMuted}`}>
              {isMonitor && !dockData ? (dockError || 'در حال بارگذاری…') : 'رویدادی ثبت نشده است.'}
            </div>
          )}
          {sortedEvents.map((ev, idx) => {
            const isDonationEv = ev.type === 'donation';
            const isLatest = idx === 0;
            return (
              <div
                key={ev.id}
                className={`flex items-center justify-between gap-2 text-xs rounded-xl px-2.5 py-1.5 transition-colors ${
                  isDonationEv && isLatest
                    ? 'dock-notice'
                    : 'dock-raised'
                }`}
              >
                <div className="min-w-0 flex items-center gap-1.5">
                  <Gift
                    className="w-3 h-3 shrink-0"
                    style={{ color: isDonationEv ? success : ink }}
                  />
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{ev.title}</div>
                    {eventsExpanded && ev.detail && (
                      <div className={`text-xs truncate ${palette.textMuted}`}>{ev.detail}</div>
                    )}
                  </div>
                </div>
                <span className={`text-xs shrink-0 ${palette.textMuted}`}>{ev.timestamp}</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderChatFeed = () => (
    <div
      className={`dock-chat flex-1 min-h-0 rounded-2xl border p-2.5 flex flex-col gap-2 overflow-hidden relative ${palette.card}`}
    >
      {effective.showPinned && pinnedMessage && (
        <div
          className="dock-pinned rounded-xl px-2.5 py-1.5 text-xs flex items-start gap-2 border shrink-0"
        >
          <Pin className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: ink }} />
          <p className="leading-5 line-clamp-2">
            <span className="font-bold ml-1">{pinnedMessage.displayName}:</span>
            <ChatMessageText text={pinnedMessage.text} compact />
          </p>
        </div>
      )}

      <div
        ref={feedRef}
        onScroll={handleFeedScroll}
        className="dock-feed flex-1 min-h-0 overflow-y-auto space-y-1.5 pl-0.5"
      >
        {!visibleChat.length && (!isMonitor || dockData || fastChat) &&
          <SurfaceState compact title="منتظر اولین پیام چت"/>}
        {visibleChat.map((msg) => {
          const isFresh = Boolean(highlightedMsgIds[msg.id]);
          return (
            <div
              key={msg.id}
              className={`group rounded-xl px-2 py-1.5 transition-colors flex items-start justify-between gap-1.5 ${
                msg.isDonationNotice
                  ? 'dock-notice'
                  : isFresh
                  ? 'dock-fresh'
                  : 'dock-message'
              }`}
              style={{fontSize:effective.fontSize,lineHeight:effective.lineHeight,fontWeight:effective.bold?700:400,fontFamily:effective.family==='system'?'system-ui':effective.family==='serif'?'serif':'Dastkhat'}}
            >
              <div className="min-w-0 break-words flex-1">
                {msg.replyTo && (
                  <div className={`text-xs flex items-center gap-1 mb-0.5 ${palette.textMuted}`}>
                    <Reply className="w-2.5 h-2.5 shrink-0" />
                    <span>پاسخ به</span>
                    <Bdi className="font-bold">{msg.replyTo.username}</Bdi>:
                    <span className="truncate max-w-[140px]">{msg.replyTo.text}</span>
                  </div>
                )}

                <span className={`text-xs ml-1.5 tabular-nums ${palette.textMuted}`}>
                  {formatLocalTimeFa(msg.timestampMs)}
                </span>
                {effective.showBadges && <Badges items={msg.badges} hidden={effective.hiddenBadges} level={msg.level} endorsed={msg.guestEndorsed}/>}
                <span className="font-extrabold ml-1.5" style={{ color: msg.nameColor ? readableColor(msg.nameColor) : 'inherit' }}>
                  {msg.displayName}:
                </span>
                <span className={palette.textPrimary}>
                  <bdi dir="auto"><ChatMessageText text={msg.text} compact /></bdi>
                </span>
              </div>

              <div className="flex items-center gap-0.5 shrink-0 transition-opacity">
                <button
                  type="button"
                  disabled={!effective.showComposer} hidden={!effective.showComposer}
                  onClick={() => setReplyingTo({ username: msg.username, text: msg.text, id: msg.id })}
                  className="p-1 rounded-lg dock-action text-[var(--accent-ink)]"
                  title="پاسخ به پیام"
                  aria-label={`پاسخ به ${msg.displayName}`}
                >
                  <Reply className="w-3 h-3" />
                </button>
                {!isMonitor && !embedded && (
                <button
                  type="button"
                  onClick={() => deleteChatMessage(msg.id)}
                  className="p-1 rounded-lg hover:bg-[var(--danger-soft)] text-[var(--danger)]"
                  title="حذف سریع پیام"
                  aria-label="حذف سریع پیام"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Floating "پیام جدید" jump button when scrolled up */}
      {!autoScroll && (
        <div className="flex justify-center pt-1 shrink-0">
          <button
            type="button"
            onClick={jumpToBottom}
            className="px-3.5 py-1 rounded-full text-xs font-extrabold text-[#1A1206] inline-flex items-center gap-1.5 shadow-lg animate-bounce"
            style={{ backgroundColor: action, color: actionFg }}
          >
            <ArrowDown className="w-3 h-3" />
            پیام جدید
            {pendingUnread > 0 && ` (${formatFaNumber(pendingUnread)})`}
          </button>
        </div>
      )}
    </div>
  );

  useEffect(()=>{
    function back(e:KeyboardEvent){
      if(e.key!=='Escape' || !(emotesOpen||editingHeader||replyingTo||focusChat))return;
      e.preventDefault();
      if(emotesOpen)setEmotesOpen(false);
      else if(editingHeader){setEditingHeader(false);setHeaderError(null)}
      else if(replyingTo)setReplyingTo(null);
      else setFocusChat(false);
    }
    document.addEventListener('keydown',back);
    return ()=>document.removeEventListener('keydown',back);
  },[editingHeader,emotesOpen,replyingTo,focusChat]);
  if (isMonitor && !dockData && !fastChat) {
    return <div className="studio-wait studio-dock dock-palette-shell" style={{...variables, colorScheme:themePalette.light ? 'light' : 'dark'} as React.CSSProperties} dir="rtl">
      <SurfaceState kind={dockError ? 'error' : 'loading'} title={dockError || 'در حال اتصال به اتاق کنترل…'}
        onAction={dockError ? loadDockData : undefined}/>
    </div>;
  }

  return (
    <div
      data-theme={effective.theme} data-layout={effective.layout} data-embedded={embedded}
      data-chat-focus={focusChat}
      className={`studio-dock flex flex-col gap-2.5 p-3 rounded-[22px] border backdrop-blur-2xl shadow-2xl overflow-hidden ${palette.shell} ${
        embedded ? 'h-[620px] w-full' : 'h-screen w-full rounded-none border-0'
      }`}
      style={{maxWidth:maxWidthPx, colorScheme:themePalette.light ? 'light' : 'dark', ...variables} as React.CSSProperties}
    >
      {alert && <button key={alert.id} role="status" onClick={()=>queue(old=>old.slice(1))}
        className="absolute inset-x-3 top-[22%] z-50 p-6 rounded-3xl text-center dock-raised border-2 shadow-2xl break-words"
        style={{borderColor:ink}}>
        <strong className="block text-2xl" style={{color:ink}}>{alert.title}</strong>
        <span className="text-lg">{alert.detail}</span><small className="block mt-3">بستن ×</small></button>}
      {isMonitor && dockData?.obsWarning && <div role="alert" className="dock-raised rounded-xl p-2 text-[var(--accent-ink)]">{dockData.obsWarning}</div>}
      {isMonitor && dockError && (dockData||fastChat) &&
        <SurfaceState compact kind="error" title="اطلاعات استریم به‌روز نیست؛ چت اتصال جداگانه دارد." onAction={loadDockData}/>}
      {isMonitor && chatError && fastChat &&
        <SurfaceState compact kind="error" title={chatError}/>}
      {/* Header with Live Stream Title, Editable Category, Peak Viewers & Refresh */}
      {!editingHeader && (focusChat || effective.showHeader || effective.layout !== 'chat-only') && (
        <div className="pb-dock-strip" data-live={headerIsLive}>
          <span><Radio size={14}/>{headerIsLive ? 'زنده' : 'آفلاین'} · {formatFaNumber(headerViewers)} بیننده</span>
          <button type="button" aria-pressed={focusChat} onClick={()=>setFocusChat(v=>!v)}>
            {focusChat?'نمای کامل':'فقط چت'}
          </button>
        </div>
      )}
      {!focusChat && effective.showHeader && (
        <div className={`dock-head rounded-2xl border px-3 py-2 space-y-2 shrink-0 ${palette.card}`}>
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0 mt-1.5"
                style={{
                  backgroundColor: headerIsLive ? success : ink,
                }}
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-extrabold truncate flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 shrink-0" style={{ color: ink }} />
                  <span className="truncate">{headerTitle || (isMonitor && !dockData ? (dockError ? 'داک متصل نیست' : 'در حال بارگذاری…') : 'بدون عنوان استریم')}</span>
                  <button
                    type="button"
                    onClick={() => setEditingHeader((v) => !v)}
                    className="p-1 rounded-lg dock-action text-[var(--accent-ink)] shrink-0"
                    title="ویرایش عنوان و دسته استریم"
                    aria-label="ویرایش عنوان و دسته"
                  >
                    {editingHeader ? <X className="w-3 h-3" /> : <Pencil className="w-3 h-3" />}
                  </button>
                </div>
                <div className={`text-xs truncate flex items-center gap-1.5 ${palette.textMuted}`}>
                  <span className="font-semibold text-[var(--accent-ink)]">{headerCategory}</span>
                  <span>·</span>
                  <Bdi>{headerChannel}</Bdi>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <span
                className={`px-2 py-0.5 rounded-full text-xs font-bold inline-flex items-center gap-1 tabular-nums border ${
                  isAtPeak
                    ? 'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--success)] shadow-[0_0_12px_rgba(52,211,153,0.3)]'
                    : 'dock-raised border-[var(--dock-border)]'
                }`}
                title={`اوج بیننده ثبت‌شده: ${formatFaNumber(effectivePeakViewers)}`}
              >
                <Users className="w-3 h-3" style={{ color: isAtPeak ? success : ink }} />
                اوج {formatFaNumber(effectivePeakViewers)}
                {isAtPeak && (
                  <span className="inline-flex items-center gap-0.5 text-xs font-extrabold text-[var(--success)] mr-0.5">
                    <TrendingUp className="w-2.5 h-2.5" />

                  </span>
                )}
              </span>

              {isMonitor && <ManualFlows token={monitorToken} />}
              <button
                type="button"
                onClick={() => void handleRefresh()}
                className="p-1.5 rounded-full dock-action text-[var(--accent-ink)]"
                title="تازه‌سازی وضعیت استریم و بینندگان"
                aria-label="تازه‌سازی"
              >
                <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin' : ''}`} />
              </button>

            </div>
          </div>

          {/* Inline quick edit for Stream Title & Category */}
          {editingHeader && (
            <form onSubmit={handleSaveHeader} className="pt-2 border-t border-[var(--dock-border)] space-y-1.5 text-xs">
              <input
                type="text"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                placeholder="عنوان زنده استریم..."
                className={`w-full rounded-xl border px-2.5 py-1.5 text-xs focus:outline-none ${palette.inputBg}`}
              />
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={catDraft}
                  onChange={(e) => setCatDraft(e.target.value)}
                  placeholder="جست‌وجو دسته بازی..."
                  className={`flex-1 min-w-0 rounded-xl border px-2.5 py-1.5 text-xs focus:outline-none ${palette.inputBg}`}
                />
                <button
                  type="submit"
                  className="px-2.5 py-1.5 rounded-xl font-extrabold text-[#1A1206] inline-flex items-center gap-1 shrink-0"
                  style={{ backgroundColor: action, color: actionFg }}
                >
                  <Check className="w-3 h-3" />
                  اعمال
                </button>
              </div>
              <button type="button" className="text-xs underline" onClick={() => {setEditingHeader(false); setHeaderError(null);}}>لغو و بازگشت</button>
              {headerError && (
                <div className="rounded-xl px-2.5 py-1.5 bg-[var(--danger-soft)] border border-[var(--danger-border)] text-[var(--danger)] text-xs font-semibold">
                  {headerError}
                </div>
              )}
              {matchingCategories.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {matchingCategories.slice(0,6).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCatDraft(c.name)}
                      className="px-2 py-0.5 rounded-full dock-action text-xs"
                    >
                      {c.thumb && <img width="24" className="inline rounded" src={c.thumb} alt=""/>} {c.faName}
                    </button>
                  ))}
                </div>
              )}
            </form>
          )}
        </div>
      )}

      {/* Highlighted Fresh Donation Banner */}
      {freshDonation && (
        <div className="dock-notice rounded-2xl border px-3 py-2 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <div className="text-xs font-black text-[var(--success)] flex items-center gap-1.5">
              <Gift className="w-3.5 h-3.5 shrink-0" />
              دونیت جدید از {freshDonation.donorName} · {formatToman(freshDonation.amount)}
            </div>
            {freshDonation.message && (
              <div className="text-xs truncate text-[var(--text-secondary)]">{freshDonation.message}</div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setFreshDonation(null)}
            className="p-1 rounded-lg dock-action shrink-0"
            aria-label="بستن اعلان دونیت"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Main Dock Sections */}
      {focusChat ? renderChatFeed() : effective.layout === 'goal-top' ? (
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

      {/* Quick Reply Composer + Kick Emotes */}
      {effective.showComposer && (
        <div className="dock-composer space-y-1.5 shrink-0 relative">
          {replyingTo && (
            <div className="dock-pinned flex items-center justify-between rounded-xl px-2.5 py-1 border text-xs">
              <span className="truncate">
                پاسخ به <Bdi className="font-bold">{replyingTo.username}</Bdi>: {replyingTo.text}
              </span>
              <button
                type="button"
                onClick={() => setReplyingTo(null)}
                className="text-[var(--danger)] px-1 font-bold"
              >
                لغو
              </button>
            </div>
          )}

          {emotesOpen && (
            <div className={`rounded-2xl border p-2 shadow-2xl ${palette.card}`}>
              <button type="button" className="mb-2 text-xs underline" onClick={()=>setEmotesOpen(false)}>بستن و بازگشت به چت</button>
              <EmotePickerPanel
                compact
                onSelect={(token) =>
                  setDraft((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${emoteToken(token)} `)
                }
              />
            </div>
          )}

          <form onSubmit={handleSend} className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setEmotesOpen((v) => !v)}
              className="p-2 rounded-xl dock-action shrink-0"
              title="ایموت‌های چت"
              aria-label="ایموت‌ها"
            >
              <Smile className="w-4 h-4" style={{ color: ink }} />
            </button>
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={replyingTo ? `پاسخ به ${replyingTo.username}...` : 'ارسال سریع پیام یا !دستور...'}
              className={`flex-1 min-w-0 rounded-xl border px-3 py-2 text-xs focus:outline-none ${palette.inputBg}`}
            />
            <button
              type="submit"
              className="px-3 py-2 rounded-xl text-xs font-extrabold text-[#1A1206] inline-flex items-center gap-1 shrink-0"
              style={{ backgroundColor: action, color: actionFg }}
              aria-label="ارسال در چت" disabled={sending || !draft.trim()}
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}

      {!effective.showHeader && !embedded && (
        <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] px-1 shrink-0">
          <span className="inline-flex items-center gap-1">
            <Radio className="w-3 h-3" />
            <ShieldCheck className="w-3 h-3" />
            مانیتور خصوصی OBS
          </span>
        </div>
      )}
    </div>
  );
}

export function ObsMonitorDockPage() {
  const {obsDockConfig} = usePatogh();
  const effective = resolveConfigFromQuery(obsDockConfig);
  const {p, variables} = dockTheme(effective.theme,effective.accentColor);
  return (
    <div className="min-h-screen w-full flex justify-center" style={{...variables,background:p.shell,color:p.primary,colorScheme:p.light?'light':'dark'} as React.CSSProperties}>
      {!new URLSearchParams(typeof location === 'undefined' ? '' : location.search).has('token') && <a className="fixed bottom-16 left-3 z-30 glass-btn p-2" href="/app/#/dock">بازگشت به داک</a>}
      <ObsMonitorDockPreview embedded={false} />
    </div>
  );
}
