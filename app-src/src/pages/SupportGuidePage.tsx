import { requestApi } from '../api/client';
import type { SupportTicket } from '../types/patogh';
import React, { useMemo, useState } from 'react';
import { BookOpen, LifeBuoy, MessageCircle, Plus, Search } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { DEMO_COMMAND_TEMPLATES, DEMO_HELP_ARTICLES } from '../data/demoData';
import { formatFaNumber } from '../utils/formatters';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';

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
    <div className="space-y-6">
      {/* Top Support Banner */}
      <GlassCard className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
            <LifeBuoy className="w-4 h-4 text-[var(--accent-ink)]" />
            مرکز راهنما، قالب‌های آماده و تیکت پشتیبانی
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            پاسخ سریع از دستیار هوشمند بگیرید، قالب دستور نصب کنید یا تیکت ثبت کنید.
          </p>
        </div>

        <AmberButton onClick={() => setSupportChatOpen(true)} className="text-xs shrink-0">
          <MessageCircle className="w-4 h-4" />
          گفتگو با دستیار پشتیبانی
        </AmberButton>
      </GlassCard>

      {/* Searchable Guides + 1-Click Command Templates */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[var(--accent-ink)]" />
            مقالات راهنما
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جستجو در راهنما..."
              className="glass-input w-full rounded-full pr-10 pl-4 py-2 text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredArticles.map((art) => (
            <GlassCard key={art.id} className="space-y-2.5">
              <span className="px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)] text-[10px] font-bold">
                {art.category}
              </span>
              <h3 className="text-sm font-bold text-[var(--text-primary)]">{art.title}</h3>
              <p className="text-xs text-[var(--text-secondary)]">{art.summary}</p>
              <ol className="space-y-1 text-xs text-[var(--text-primary)] pt-1">
                {art.steps.map((s, idx) => (
                  <li key={s}>
                    <span className="text-[var(--accent-ink)] font-bold ml-1.5">
                      {formatFaNumber(idx + 1)}.
                    </span>
                    {s}
                  </li>
                ))}
              </ol>
            </GlassCard>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {!readOnly && DEMO_COMMAND_TEMPLATES.map((tpl) => (
            <GlassCard key={tpl.id} className="flex flex-col justify-between gap-3">
              <div className="space-y-1.5">
                <Bdi mono className="text-sm font-bold text-[var(--accent-ink)]">
                  {tpl.trigger}
                </Bdi>
                <p className="text-xs text-[var(--text-secondary)]">{tpl.description}</p>
              </div>
              <GlassButton
                onClick={async () => {
                  await addCustomCommand(tpl.trigger, tpl.response, 'everyone', 15);
                }}
                className="w-full text-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                نصب یک‌کلیک در دستورها
              </GlassButton>
            </GlassCard>
          ))}
        </div>
      </div>

      {!enabled ? <GlassButton disabled={loadingSession} onClick={() => setPage('login')}>ورود برای ثبت درخواست خصوصی</GlassButton> : (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <GlassCard className="lg:col-span-5 space-y-3.5">
          <div className="text-sm font-extrabold text-[var(--text-primary)]">ثبت تیکت جدید</div>
          <form onSubmit={handleSubmitTicket} className="space-y-3">
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              required maxLength={120} placeholder="موضوع تیکت"
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-xs sm:text-sm"
            />
            <textarea
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              required maxLength={1500} placeholder="شرح مشکل بدون کلید، لینک خصوصی و اطلاعات شخصی"
              className="glass-input w-full rounded-xl px-3.5 py-2.5 text-xs sm:text-sm"
            />
            <AmberButton disabled={busy} type="submit" className="w-full text-xs">
              ارسال تیکت به پشتیبانی
            </AmberButton>
          </form>
        </GlassCard>

        <GlassCard className="lg:col-span-7 space-y-3">
          <div className="text-sm font-extrabold text-[var(--text-primary)]">
            تیکت‌های ثبت‌شده ({formatFaNumber(tickets.length)})
          </div>
          <div className="space-y-2.5">
            {tickets.map((tk) => (
              <div key={tk.id} className="glass-panel rounded-2xl p-3.5 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[var(--text-primary)]">{tk.subject}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      tk.status === 'open'
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                        : 'bg-[var(--success-soft)] text-[var(--success)]'
                    }`}
                  >
                    {tk.status === 'open' ? 'باز' : tk.status === 'closed' ? 'بسته' : 'پاسخ‌داده‌شده'}
                  </span>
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
