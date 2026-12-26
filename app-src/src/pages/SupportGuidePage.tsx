import { requestApi } from '../api/client';
import type { SupportTicket } from '../types/patogh';
import React, { useMemo, useState } from 'react';
import { BookOpen, LifeBuoy, MessageCircle, Plus, Search, Terminal, Ticket } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { DEMO_COMMAND_TEMPLATES, DEMO_HELP_ARTICLES } from '../data/demoData';
import { formatFaNumber } from '../utils/formatters';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassButton, GlassCard, StatusBadge } from '../components/ui/GlassPrimitives';
import { SurfaceState } from '../components/ui/SurfaceState';

export function SupportGuidePage({readOnly = false}: {readOnly?: boolean}) {
  const {
    session, setPage, loadingSession,
    addCustomCommand,
    setSupportChatOpen,
    showToast,
  } = usePatogh();

  const [search, setSearch] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');

  const filteredArticles = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return DEMO_HELP_ARTICLES;
    return DEMO_HELP_ARTICLES.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q) ||
        a.steps.some((s) => s.toLowerCase().includes(q))
    );
  }, [search]);

  const [tickets,setTickets] = useState<SupportTicket[]>([]);
  const [busy,setBusy] = useState(false);
  const enabled = session.authenticated && !session.isDemo && session.role !== 'admin';
  React.useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    requestApi<{items:SupportTicket[]}>('/api/tickets').then(res => {
      if (cancelled) return;
      if (res.data?.items) setTickets(res.data.items);
      else showToast(res.error || 'دریافت تیکت‌ها انجام نشد.', 'error');
    });
    return () => {cancelled=true;};
  },[enabled,showToast]);

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !enabled) return;
    setBusy(true);
    const res = await requestApi<{items:SupportTicket[]}>('/api/tickets', {method:'POST',body:JSON.stringify({subject,message})});
    setBusy(false);
    if (!res.ok || !res.data?.items?.length) return showToast(res.error || 'تیکت ثبت نشد.', 'error');
    setTickets(res.data.items);
    setSubject('');
    setMessage('');
    showToast('تیکت ثبت شد.', 'success');
  };

  return (
    <div className="space-y-5">
      <div className="pb-toolbar">
        <p className="pb-intro">
          پاسخ سریع از دستیار هوشمند بگیرید، قالب دستور نصب کنید یا تیکت ثبت کنید.
        </p>
        <AmberButton onClick={() => setSupportChatOpen(true)} className="shrink-0">
          <MessageCircle className="w-4 h-4" />
          گفتگو با دستیار پشتیبانی
        </AmberButton>
      </div>

      {/* Searchable Guides + 1-Click Command Templates */}
      <div className="space-y-4">
        <div className="pb-toolbar">
          <div className="pb-section-head">
            <h2 className="inline-flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[var(--accent-ink)]" />
              مقالات راهنما
            </h2>
            <p>{formatFaNumber(filteredArticles.length)} مقاله</p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جستجو در راهنما..."
              className="glass-input w-full py-2.5 pr-10 pl-4 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:gap-5">
          {filteredArticles.map((art) => (
            <GlassCard key={art.id} className="space-y-3">
              <div className="pb-card-head">
                <h3>{art.title}</h3>
                <StatusBadge tone="accent">{art.category}</StatusBadge>
              </div>
              <p className="pb-card-sub">{art.summary}</p>
              <ol className="space-y-2 pt-1 text-[13px] text-[var(--text-primary)]">
                {art.steps.map((s, idx) => (
                  <li key={s} className="glass-panel flex items-start gap-2.5 px-3.5 py-2.5 leading-6">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-[var(--accent-soft)] text-[11px] font-extrabold tabular-nums text-[var(--accent-ink)]">
                      {formatFaNumber(idx + 1)}
                    </span>
                    <span>{s}</span>
                  </li>
                ))}
              </ol>
            </GlassCard>
          ))}
        </div>
        {filteredArticles.length === 0 && (
          <SurfaceState title="مقاله‌ای با این جستجو پیدا نشد">
            عبارت دیگری را امتحان کنید یا از دستیار پشتیبانی بپرسید.
          </SurfaceState>
        )}

        {!readOnly && (
          <div className="pb-section-head">
            <h2 className="inline-flex items-center gap-2">
              <Terminal className="h-4 w-4 text-[var(--accent-ink)]" />
              قالب‌های آماده‌ی دستور
            </h2>
            <p>نصب یک‌کلیک در دستورها</p>
          </div>
        )}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:gap-5">
          {!readOnly && DEMO_COMMAND_TEMPLATES.map((tpl) => (
            <GlassCard key={tpl.id} className="flex flex-col justify-between gap-3">
              <div className="space-y-1.5">
                <Bdi mono className="text-sm font-bold text-[var(--accent-ink)]">
                  {tpl.trigger}
                </Bdi>
                <p className="pb-card-sub">{tpl.description}</p>
              </div>
              <GlassButton
                onClick={async () => {
                  await addCustomCommand(tpl.trigger, tpl.response, 'everyone', 15);
                }}
                className="w-full"
              >
                <Plus className="w-4 h-4" />
                نصب یک‌کلیک در دستورها
              </GlassButton>
            </GlassCard>
          ))}
        </div>
      </div>

      {!enabled ? (
        <GlassCard className="flex flex-wrap items-center justify-between gap-3">
          <div className="pb-card-head">
            <h2>
              <Ticket className="w-4 h-4" />
              تیکت پشتیبانی
            </h2>
          </div>
          <GlassButton disabled={loadingSession} onClick={() => setPage('login')}>ورود برای ثبت درخواست خصوصی</GlassButton>
        </GlassCard>
      ) : (
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12 lg:gap-5">
        <GlassCard className="space-y-4 lg:col-span-5">
          <div className="pb-card-head">
            <h2>
              <Ticket className="w-4 h-4" />
              ثبت تیکت جدید
            </h2>
          </div>
          <form onSubmit={handleSubmitTicket} className="space-y-3">
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              required maxLength={120} placeholder="موضوع تیکت"
              className="glass-input w-full px-3.5 py-2.5 text-sm"
            />
            <textarea
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              required maxLength={1500} placeholder="شرح مشکل بدون کلید، لینک خصوصی و اطلاعات شخصی"
              className="glass-input w-full px-3.5 py-2.5 text-sm"
            />
            <AmberButton aria-busy={busy} disabled={busy} type="submit" className="w-full">
              ارسال تیکت به پشتیبانی
            </AmberButton>
          </form>
        </GlassCard>

        <GlassCard className="space-y-4 lg:col-span-7">
          <div className="pb-card-head">
            <h2>
              <LifeBuoy className="w-4 h-4" />
              تیکت‌های ثبت‌شده
            </h2>
            <StatusBadge tone="accent">{formatFaNumber(tickets.length)} تیکت</StatusBadge>
          </div>
          <div className="space-y-2.5">
            {tickets.length === 0 && <SurfaceState compact title="هنوز تیکتی ثبت نشده است" />}
            {tickets.map((tk) => (
              <div key={tk.id} className="glass-panel space-y-1.5 p-3.5 text-[13px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[var(--text-primary)]">{tk.subject}</span>
                  <StatusBadge tone={tk.status === 'open' ? 'accent' : 'success'}>
                    {tk.status === 'open' ? 'باز' : tk.status === 'closed' ? 'بسته' : 'پاسخ‌داده‌شده'}
                  </StatusBadge>
                </div>
                <p className="text-[var(--text-secondary)]">{tk.lastMessage}</p>
                <div className="text-[10px] text-[var(--text-muted)]">{tk.createdAt}</div>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>)}
    </div>
  );
}
