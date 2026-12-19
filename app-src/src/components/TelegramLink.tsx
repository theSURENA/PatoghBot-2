import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Copy, QrCode, Send } from 'lucide-react';
import { requestApi } from '../api/client';
import { usePatogh } from '../context/PatoghContext';
import { AmberButton, GlassButton } from './ui/GlassPrimitives';

type Link = { url: string; bot_username: string; code: string; expires_at?: number };

export function TelegramLink() {
  const { session, showToast, sendTelegramTest } = usePatogh();
  const [link, setLink] = useState<Link | null>(null);
  const [qr, setQr] = useState('');
  const [busy, setBusy] = useState(false);
  const [linked, setLinked] = useState(false);
  const [left, setLeft] = useState(0);
  const poll = useRef<number | null>(null);

  useEffect(() => () => { if (poll.current) window.clearInterval(poll.current); }, []);
  useEffect(() => {
    if (!link?.expires_at) return;
    const tick = () => setLeft(Math.max(0, Math.round((link.expires_at! - Date.now()) / 1000)));
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, [link?.expires_at]);

  async function make() {
    if (busy) return;
    setBusy(true); setLink(null); setQr(''); setLinked(false);
    const result = await requestApi<Link>(
      session.role === 'moderator' ? '/api/moderator/telegram-link' : '/api/telegram/link',
      { method: 'POST' });
    setBusy(false);
    if (!result.ok || !result.data?.url?.startsWith('https://t.me/')) {
      showToast(result.error || 'لینک اتصال دریافت نشد.', 'error');
      return;
    }
    setLink(result.data);
    try {
      const qrcode = await import('qrcode');
      setQr(await qrcode.toDataURL(result.data.url, { width: 220, margin: 1 }));
    } catch { /* QR is a convenience; link and code still work */ }
    if (poll.current) window.clearInterval(poll.current);
    poll.current = window.setInterval(async () => {
      const r = await requestApi<{ linked: boolean }>('/api/telegram', { cache: 'no-store' });
      if (r.ok && r.data?.linked) {
        setLinked(true);
        if (poll.current) window.clearInterval(poll.current);
      }
    }, 3000);
  }
  const copy = async (text: string, label: string) => {
    try { await navigator.clipboard.writeText(text); showToast(label + ' کپی شد.', 'success'); }
    catch { showToast('کپی خودکار انجام نشد؛ دستی کپی کنید.', 'error'); }
  };
  const expired = !!link && left <= 0;

  return <div className="space-y-3 text-xs leading-6">
    <p>سه راه برای اتصال هست؛ هر کدام راحت‌تر است همان را بروید. کد یک‌بارمصرف است و ۱۰ دقیقه اعتبار دارد.</p>
    <div className="flex flex-wrap gap-2 items-center">
      <AmberButton disabled={busy} onClick={make}>{busy ? 'در حال ساخت…' : link ? 'ساخت کد تازه' : 'شروع اتصال تلگرام'}</AmberButton>
      <GlassButton onClick={() => void sendTelegramTest('')}>ارسال پیام تست</GlassButton>
      {linked && <span className="inline-flex items-center gap-1 font-bold text-[var(--success)]">
        <CheckCircle2 className="w-4 h-4" /> اتصال انجام شد؛ پیام تست را بزنید.</span>}
    </div>
    {link && <div className="grid sm:grid-cols-3 gap-3">
      <div className="glass-panel rounded-2xl p-3 space-y-2">
        <div className="font-bold inline-flex items-center gap-1.5"><Send className="w-4 h-4 text-[var(--accent-ink)]" /> ۱. دکمه مستقیم</div>
        <p className="text-[var(--text-secondary)]">روی همین گوشی یا رایانه ربات باز می‌شود؛ Start را بزنید.</p>
        <a href={link.url} target="_blank" rel="noreferrer"
          className="glass-btn rounded-xl px-3 py-2 inline-block">باز کردن ربات در تلگرام</a>
      </div>
      <div className="glass-panel rounded-2xl p-3 space-y-2">
        <div className="font-bold inline-flex items-center gap-1.5"><QrCode className="w-4 h-4 text-[var(--accent-ink)]" /> ۲. QR با گوشی</div>
        {qr
          ? <img src={qr} alt="کد QR اتصال تلگرام" width={150} height={150} className="rounded-xl bg-white p-1.5" />
          : <p className="text-[var(--text-secondary)]">QR ساخته نشد؛ از راه اول یا سوم بروید.</p>}
        <p className="text-[var(--text-secondary)]">دوربین گوشی را بگیرید روی کد، بعد Start.</p>
      </div>
      <div className="glass-panel rounded-2xl p-3 space-y-2">
        <div className="font-bold">۳. آیدی ربات + کد</div>
        <p className="text-[var(--text-secondary)]">در تلگرام این آیدی را جست‌وجو کنید و فرمان زیر را برایش بفرستید:</p>
        <div className="flex items-center gap-2">
          <code dir="ltr" className="glass-panel rounded-lg px-2 py-1 select-all">@{link.bot_username}</code>
          <button type="button" aria-label="کپی آیدی ربات" className="p-1.5"
            onClick={() => copy('@' + link.bot_username, 'آیدی ربات')}><Copy className="w-4 h-4" /></button>
        </div>
        <div className="flex items-center gap-2">
          <code dir="ltr" className="glass-panel rounded-lg px-2 py-1 select-all break-all">/start {link.code}</code>
          <button type="button" aria-label="کپی فرمان اتصال" className="p-1.5 shrink-0"
            onClick={() => copy('/start ' + link.code, 'فرمان اتصال')}><Copy className="w-4 h-4" /></button>
        </div>
      </div>
    </div>}
    {link && <p role="status" className={expired ? 'text-[var(--danger)] font-bold' : 'text-[var(--text-secondary)]'}>
      {expired ? 'کد منقضی شد؛ کد تازه بسازید.'
        : `کد تا ${Math.floor(left / 60).toLocaleString('fa-IR')}:${String(left % 60).padStart(2, '0')} دیگر معتبر است؛ بعد از Start، اتصال همین‌جا خودش نشان داده می‌شود.`}
    </p>}
  </div>;
}
