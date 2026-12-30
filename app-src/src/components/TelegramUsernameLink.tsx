import { useEffect, useState } from 'react';
import { AtSign, CheckCircle2, Send } from 'lucide-react';
import { requestApi } from '../api/client';
import { usePatogh } from '../context/PatoghContext';
import { AmberButton, GlassButton } from './ui/GlassPrimitives';

type Challenge = { username: string; url: string; issued_at: number; expires_at: number };

export function TelegramUsernameLink() {
  const { session, telegramConfig, confirmTelegramLink } = usePatogh();
  const [username, setUsername] = useState('');
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [disconnecting, setDisconnecting] = useState(false);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (!challenge) return;
    const tick = () => setSeconds(Math.max(0, Math.ceil((challenge.expires_at - Date.now()) / 1000)));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [challenge]);

  if (session.role !== 'streamer' || session.isDemo) return null;

  async function begin() {
    setBusy(true);
    setError('');
    setChallenge(null);
    setCode('');
    try {
      const result = await requestApi<Challenge>('/api/telegram/username-link', {
        method: 'POST', body: JSON.stringify({ username }),
      });
      if (!result.ok || !result.data || !/^https:\/\/t\.me\/[a-z0-9_]+$/i.test(result.data.url)) {
        setError(result.error || 'درخواست اتصال ساخته نشد.');
        return;
      }
      const duration = result.data.expires_at - result.data.issued_at;
      setSeconds(Math.ceil(duration / 1000));
      setChallenge({ ...result.data, expires_at: Date.now() + duration });
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    setBusy(true);
    setError('');
    try {
      const result = await requestApi<{ ok: boolean; linked_at: number }>('/api/telegram/username-link/confirm', {
        method: 'POST', body: JSON.stringify({ code: code.trim() }),
      });
      if (!result.ok || !result.data?.ok) {
        setError(result.error || 'اتصال تأیید نشد.');
        return;
      }
      const read = await requestApi<{ linked: boolean; linked_at: number }>('/api/telegram', { cache: 'no-store' });
      if (!read.ok || !read.data?.linked || read.data.linked_at !== result.data.linked_at) {
        setError('تأیید نهایی اتصال در دسترس نیست؛ صفحه را تازه کنید و وضعیت اتصال را ببینید.');
        return;
      }
      setDone(true);
      setChallenge(null);
      setCode('');
      confirmTelegramLink();
    } finally {
      setBusy(false);
    }
  }

  async function cancelRequest() {
    setBusy(true);
    setError('');
    try {
      const result = await requestApi<{ok: boolean}>('/api/telegram/username-link', { method: 'DELETE' });
      if (!result.ok || !result.data?.ok) {
        setError(result.error || 'لغو درخواست تأیید نشد.');
        return;
      }
      setChallenge(null);
      setCode('');
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    setError('');
    try {
      const result = await requestApi<{ok: boolean}>('/api/telegram', { method: 'DELETE' });
      const read = await requestApi<{linked: boolean}>('/api/telegram', { cache: 'no-store' });
      if (!result.ok || !result.data?.ok || !read.ok || read.data?.linked !== false) {
        setError(result.error || 'قطع اتصال تأیید نشد؛ وضعیت را بررسی کنید.');
        return;
      }
      setDisconnecting(false);
      setDone(false);
      setChallenge(null);
      setCode('');
      confirmTelegramLink(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="glass-panel rounded-2xl p-3 space-y-3" aria-labelledby="tg-username-title">
      <h3 id="tg-username-title" className="font-bold flex items-center gap-2">
        <AtSign size={16} /> روش دیگر: نام کاربری شخصی
      </h3>
      {telegramConfig.connected ? (
        <>
          {done && <p role="status" className="flex items-center gap-2 font-bold text-[var(--success)]"><CheckCircle2 size={16} /> حساب شخصی متصل شد.</p>}
          <p>برای اتصال حساب شخصی تازه با این روش، ابتدا اتصال فعلی را قطع کنید.</p>
          {disconnecting ? (
            <div className="space-y-2">
              <p role="status">با قطع اتصال، ارسال اعلان‌ها و دسترسی ربات حساب فعلی متوقف می‌شود.</p>
              <div className="flex flex-wrap gap-2">
                <GlassButton disabled={busy} onClick={() => void disconnect()}>تأیید قطع اتصال فعلی</GlassButton>
                <GlassButton disabled={busy} onClick={() => setDisconnecting(false)}>انصراف</GlassButton>
              </div>
            </div>
          ) : <GlassButton disabled={busy} onClick={() => setDisconnecting(true)}>قطع اتصال فعلی</GlassButton>}
        </>
      ) : (
        <>
          <p>آیدی خودتان را وارد کنید و در چت خصوصی ربات Start را بزنید. برای امنیت، کدی که ربات برای همان حساب می‌فرستد را اینجا تأیید کنید.</p>
          {!challenge || seconds <= 0 ? (
            <form className="grid gap-2" onSubmit={e => { e.preventDefault(); void begin(); }}>
              <label htmlFor="tg-own-username">نام کاربری تلگرام شما</label>
              <input id="tg-own-username" className="glass-input rounded-xl p-2" dir="ltr" autoComplete="off" autoCapitalize="none"
                spellCheck={false} placeholder="@username" maxLength={33} value={username} onChange={e => setUsername(e.target.value)} required disabled={busy}/>
              <AmberButton type="submit" disabled={busy || !username.trim()}>{busy ? 'در حال ساخت…' : 'دریافت درخواست اتصال'}</AmberButton>
              {challenge && <p role="status">اعتبار درخواست تمام شد؛ دوباره درخواست بدهید.</p>}
            </form>
          ) : (
            <form className="grid gap-2" onSubmit={e => { e.preventDefault(); void confirm(); }}>
              <p>حساب مورد انتظار: <bdi dir="ltr">@{challenge.username}</bdi></p>
              <a className="glass-btn rounded-xl p-2 flex items-center justify-center gap-2" href={challenge.url} rel="noreferrer" target="_blank">
                <Send size={16} /> باز کردن ربات و Start
              </a>
              <p>اگر قبلاً ربات را باز کرده‌اید، دستور <bdi dir="ltr">/start</bdi> را بفرستید. اگر کد دریافت نشد، نام کاربری را بررسی کنید یا از روش لینک مستقیم استفاده کنید.</p>
              <label htmlFor="tg-username-proof">کد یک‌بارمصرف دریافتی از ربات</label>
              <input id="tg-username-proof" className="glass-input rounded-xl p-2" dir="ltr" autoComplete="off" autoCapitalize="none" spellCheck={false}
                maxLength={32} required value={code} onChange={e => setCode(e.target.value)} disabled={busy}
                onPaste={e => { const match = e.clipboardData.getData('text').match(/\b[a-f0-9]{32}\b/i); if (match) { e.preventDefault(); setCode(match[0]); } }}/>
              <AmberButton type="submit" disabled={busy || !/^[a-f0-9]{32}$/i.test(code.trim())}>{busy ? 'در حال تأیید…' : 'تأیید اتصال حساب شخصی'}</AmberButton>
              <GlassButton type="button" disabled={busy} onClick={() => void cancelRequest()}>ویرایش نام کاربری / درخواست تازه</GlassButton>
              <p role="status" className="text-[var(--text-secondary)]">اعتبار باقی‌مانده: {Math.floor(seconds / 60).toLocaleString('fa-IR')}:{String(seconds % 60).padStart(2, '0')}</p>
            </form>
          )}
        </>
      )}
      {error && <p role="alert" className="font-bold text-[var(--danger)]">{error}</p>}
    </section>
  );
}
