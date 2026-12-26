import React, { useState } from 'react';
import { AlertCircle, BookOpen, LifeBuoy, MessageCircle, Send, Sparkles, X } from 'lucide-react';
import { usePatogh } from '../../context/PatoghContext';
import { Bdi } from './Bdi';

interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

const SUGGESTIONS = [
  'چطور ربات را با /mod PATOGHbot وصل کنم؟',
  'نحوه‌ی اتصال کلید خام دونوفا بدون خطا چیست؟',
  'چطور هدف دونیت بسازم؟',
];

export function SupportChatWidget() {
  const { page, supportChatOpen, setSupportChatOpen, setPage, setPublicTab, hasActiveSession } =
    usePatogh();

  const [messages, setMessages] = useState<ChatTurn[]>([
    {
      role: 'assistant',
      text: 'درود! من دستیار پشتیبانی پاتوق‌بات هستم. درباره اتصال کانال، دونوفا، چنل‌پوینت یا تلگرام چه کمکی از من برمی‌آید؟',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const sendQuestion = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || loading) return;
    const nextHistory = [...messages, { role: 'user' as const, text: clean }];
    setMessages(nextHistory);
    setInput('');
    setErrorMsg(null);
    setLoading(true);

    try {
      const res = await fetch('/api/support/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: clean,
        }),
      });
      const data = (await res.json()) as { reply?: string; error?: string; message?: string };
      if (!res.ok || !data.reply) {
        setErrorMsg(
          data.message || 'پاسخ‌گوی هوشمند اکنون در دسترس نیست. می‌توانید تیکت پشتیبانی ثبت کنید.'
        );
      } else {
        setMessages((prev) => [...prev, { role: 'assistant', text: data.reply! }]);
      }
    } catch {
      setErrorMsg('ارتباط با سرور پشتیبانی برقرار نشد. لطفاً دوباره تلاش کنید.');
    } finally {
      setLoading(false);
    }
  };

  const [escalating, setEscalating] = useState(false);
  const escalate = async () => {
    if (escalating) return;
    setEscalating(true);
    const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.text || input.trim();
    try {
      const res = await fetch('/api/support/escalate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: lastUser || 'درخواست پشتیبانی انسانی',
          transcript: messages.map((m) => `${m.role === 'user' ? 'کاربر' : 'دستیار'}: ${m.text}`).join('\n') }),
      });
      const data = (await res.json()) as { reply?: string; message?: string };
      if (res.ok && data.reply) setMessages((prev) => [...prev, { role: 'assistant', text: data.reply! }]);
      else setErrorMsg(data.message || 'ثبت تیکت انسانی انجام نشد.');
    } catch { setErrorMsg('ارتباط با سرور پشتیبانی برقرار نشد.'); }
    finally { setEscalating(false); }
  };

  const openGuide = () => {
    setSupportChatOpen(false);
    if (hasActiveSession) {
      setPage('support');
    } else {
      setPublicTab('guide');
      setPage('public');
    }
  };

  if ((page === 'landing' || page === 'cockpit') && !supportChatOpen) return null;

  return (
    <div className={`fixed bottom-[92px] lg:bottom-6 left-3 sm:left-6 z-40 ${!supportChatOpen && hasActiveSession && page !== 'public' && page !== 'login' ? 'hidden lg:block' : ''}`}>
      {!supportChatOpen ? (
        <button
          type="button"
          onClick={() => setSupportChatOpen(true)}
          className="support-launcher amber-cta h-11 sm:h-12 px-3.5 sm:px-4 rounded-full font-bold text-xs inline-flex items-center gap-2 shadow-[0_14px_34px_-10px_rgba(19,138,99,0.65)]"
          aria-label="پشتیبانی هوشمند پاتوق‌بات"
        >
          <MessageCircle className="w-4 h-4" />
          <span className="hidden sm:inline">پشتیبانی و راهنما</span>
        </button>
      ) : (
        <div
          className="max-h-[calc(100dvh-110px)] overflow-y-auto w-[350px] max-w-[calc(100vw-2rem)] glass-card p-3.5 space-y-3 shadow-2xl"
          role="dialog"
          aria-label="پشتیبانی آنلاین پاتوق‌بات"
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border-subtle)]">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-ink)] flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </span>
              <div>
                <div className="text-xs font-extrabold text-[var(--text-primary)]">
                  پشتیبانی پاتوق‌بات
                </div>
                <div className="text-[10px] text-[var(--text-muted)]">
                  پاسخ‌گویی سریع درباره تنظیمات و <Bdi>OBS</Bdi>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSupportChatOpen(false)}
              className="glass-btn w-8 h-8 rounded-full flex items-center justify-center"
              aria-label="بستن پشتیبانی"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="max-h-64 overflow-y-auto space-y-2 text-xs">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`rounded-2xl px-3 py-2 leading-6 ${
                  m.role === 'user'
                    ? 'bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--text-primary)] mr-6'
                    : 'glass-panel text-[var(--text-primary)] ml-6'
                }`}
              >
                {m.text}
              </div>
            ))}
            {loading && (
              <div className="glass-panel rounded-2xl px-3 py-2 text-[11px] text-[var(--text-muted)] ml-6">
                در حال نوشتن پاسخ...
              </div>
            )}
          </div>

          {/* Honest error surface if GEMINI_API_KEY missing or unreachable */}
          {errorMsg && (
            <div className="rounded-xl p-2.5 bg-[var(--danger-soft)] border border-[var(--danger-border)] text-[11px] text-[var(--danger)] flex items-start gap-2 leading-5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Quick suggestions */}
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => void sendQuestion(s)}
                className="glass-btn px-2.5 py-1 rounded-full text-[10px] text-[var(--text-secondary)] hover:text-[var(--accent-ink)] text-right"
              >
                {s}
              </button>
            ))}
          </div>

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendQuestion(input);
            }}
            className="flex gap-1.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="سوال خود را بپرسید..."
              className="glass-input flex-1 rounded-full px-3.5 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={loading}
              className="amber-cta w-9 h-9 rounded-full flex items-center justify-center shrink-0 disabled:opacity-50"
              aria-label="ارسال سوال"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>

          {/* Guide & Ticket Links */}
          <div className="pt-1 border-t border-[var(--border-subtle)] flex items-center justify-between text-[11px]">
            <button
              type="button"
              onClick={openGuide}
              className="text-[var(--accent-ink)] hover:underline inline-flex items-center gap-1"
            >
              <BookOpen className="w-3 h-3" />
              راهنمای تنظیم و قالب‌ها
            </button>
            <button
              type="button" disabled={escalating} onClick={() => void escalate()}
              className="text-[var(--accent-ink)] hover:underline inline-flex items-center gap-1 disabled:opacity-50"
            >
              <LifeBuoy className="w-3 h-3" />
              {escalating ? 'در حال ثبت تیکت…' : 'پشتیبانی انسانی'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
