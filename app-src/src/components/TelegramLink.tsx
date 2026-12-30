import { useEffect, useState } from 'react';
import { CheckCircle2, Copy, QrCode, Send } from 'lucide-react';
import { requestApi } from '../api/client';
import { usePatogh } from '../context/PatoghContext';
import { AmberButton, GlassButton } from './ui/GlassPrimitives';
import { TelegramUsernameLink } from './TelegramUsernameLink';

type Link = { url: string; bot_username: string; code: string; issued_at: number; expires_at: number };

export function TelegramLink() {
  const { session, showToast, sendTelegramTest, confirmTelegramLink, telegramConfig } = usePatogh();
  const [link, setLink] = useState<Link | null>(null);
  const [qr, setQr] = useState('');
  const [busy, setBusy] = useState(false);
  const [linked, setLinked] = useState(false);
  const [left, setLeft] = useState(0);
  const [testing, test] = useState(false);
  const moderator = session.role === 'moderator';
  useEffect(() => {
    if (!moderator && !telegramConfig.connected) setLinked(false);
  }, [moderator, telegramConfig.connected]);
  useEffect(() => {
    if (!link) return;
    let active = true,
      checking = false;
    const remaining = () => Math.max(0, Math.ceil((link.expires_at - Date.now()) / 1000));
    const tick = window.setInterval(() => {
      setLeft(remaining());
      if (!remaining()) {
        window.clearInterval(tick);
        window.clearInterval(poll);
      }
    }, 1000);
    const poll = window.setInterval(async () => {
      if (checking || !remaining()) return;
      checking = true;
      const r = await requestApi<{ personal_linked_at: number | null }>('/api/telegram', {
        cache: 'no-store',
      });
      checking = false;
      if (active && r.ok && r.data?.personal_linked_at && r.data.personal_linked_at >= link.issued_at) {
        setLink(null);
        setQr('');
        setLinked(true);
        if (!moderator) confirmTelegramLink();
      }
    }, 3000);
    void import('qrcode')
      .then((q) => q.toDataURL(link.url, { width: 220, margin: 1 }))
      .then((url) => {
        if (active) setQr(url);
      })
      .catch(() => {
        /* The text code remains available. */
      });
    return () => {
      active = false;
      window.clearInterval(tick);
      window.clearInterval(poll);
    };
  }, [link, moderator, confirmTelegramLink]);

  async function make() {
    if (busy) return;
    setBusy(true);
    setLink(null);
    setQr('');
    setLinked(false);
    const result = await requestApi<Link>(
      session.role === 'moderator' ? '/api/moderator/telegram-link' : '/api/telegram/link',
      { method: 'POST' },
    );
    setBusy(false);
    if (!result.ok || !result.data?.url?.startsWith('https://t.me/')) {
      showToast(result.error || 'لینک اتصال دریافت نشد.', 'error');
      return;
    }
    const duration = result.data.expires_at - result.data.issued_at;
    setLeft(Math.ceil(duration / 1000));
    setLink({ ...result.data, expires_at: Date.now() + duration });
  }
  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(label + ' کپی شد.', 'success');
    } catch {
      showToast('کپی خودکار انجام نشد؛ دستی کپی کنید.', 'error');
    }
  };
  const expired = !!link && left <= 0;

  return (
    <div className="space-y-3 text-xs leading-6">
      <TelegramUsernameLink key={session.channel} />
      <p>برای اتصال از لینک، کد یا QR استفاده کن. کد خصوصی و یک‌بارمصرف است و ۱۰ دقیقه اعتبار دارد.</p>
      <div className="flex flex-wrap gap-2 items-center">
        <AmberButton disabled={busy} onClick={make}>
          {busy
            ? 'در حال ساخت…'
            : link
              ? 'ساخت کد تازه'
              : linked || (!moderator && telegramConfig.connected)
                ? 'اتصال دوباره'
                : 'شروع اتصال تلگرام'}
        </AmberButton>
        {!moderator && telegramConfig.connected && (
          <GlassButton
            disabled={testing}
            onClick={async () => {
              test(true);
              try {
                await sendTelegramTest();
              } finally {
                test(false);
              }
            }}
          >
            ارسال پیام تست
          </GlassButton>
        )}
        {linked && (
          <span className="inline-flex items-center gap-1 font-bold text-[var(--success)]">
            <CheckCircle2 className="w-4 h-4" /> اتصال تأیید شد.
          </span>
        )}
      </div>
      {link && !expired && (
        <div className="grid gap-3">
          <div className="glass-panel rounded-2xl p-3 space-y-2">
            <div className="font-bold inline-flex items-center gap-1.5">
              <Send className="w-4 h-4 text-[var(--accent-ink)]" /> ۱. دکمه مستقیم
            </div>
            <p className="text-[var(--text-secondary)]">
              روی همین گوشی یا رایانه ربات باز می‌شود؛ Start را بزنید.
            </p>
            <a
              href={link.url}
              target="_blank"
              rel="noreferrer"
              className="glass-btn rounded-xl px-3 py-2 inline-block"
            >
              باز کردن ربات در تلگرام
            </a>
          </div>
          <div className="glass-panel rounded-2xl p-3 space-y-2">
            <div className="font-bold inline-flex items-center gap-1.5">
              <QrCode className="w-4 h-4 text-[var(--accent-ink)]" /> ۲. QR با گوشی
            </div>
            {qr ? (
              <img
                src={qr}
                alt="کد QR اتصال تلگرام"
                width={150}
                height={150}
                className="rounded-xl bg-white p-1.5"
              />
            ) : (
              <p className="text-[var(--text-secondary)]">QR ساخته نشد؛ از راه اول یا سوم بروید.</p>
            )}
            <p className="text-[var(--text-secondary)]">دوربین گوشی را بگیرید روی کد، بعد Start.</p>
          </div>
          <div className="glass-panel rounded-2xl p-3 space-y-2">
            <div className="font-bold">۳. آیدی ربات + کد</div>
            <p className="text-[var(--text-secondary)]">
              در تلگرام این آیدی را جست‌وجو کنید و فرمان زیر را برایش بفرستید:
            </p>
            <div className="flex items-center gap-2">
              <code dir="ltr" className="glass-panel rounded-lg px-2 py-1 select-all">
                @{link.bot_username}
              </code>
              <button
                type="button"
                aria-label="کپی آیدی ربات"
                className="p-1.5"
                onClick={() => copy('@' + link.bot_username, 'آیدی ربات')}
              >
                <Copy className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center gap-2">
              <code dir="ltr" className="glass-panel rounded-lg px-2 py-1 select-all break-all">
                /start {link.code}
              </code>
              <button
                type="button"
                aria-label="کپی فرمان اتصال"
                className="p-1.5 shrink-0"
                onClick={() => copy('/start ' + link.code, 'فرمان اتصال')}
              >
                <Copy className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
      {link && (
        <p
          role="status"
          className={expired ? 'text-[var(--danger)] font-bold' : 'text-[var(--text-secondary)]'}
        >
          {expired
            ? 'کد منقضی شد؛ کد تازه بسازید.'
            : `کد تا ${Math.floor(left / 60).toLocaleString('fa-IR')}:${String(left % 60).padStart(2, '0')} دیگر معتبر است؛ بعد از Start، اتصال همین‌جا خودش نشان داده می‌شود.`}
        </p>
      )}
    </div>
  );
}
