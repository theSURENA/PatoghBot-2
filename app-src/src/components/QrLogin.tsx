import { useEffect, useRef, useState } from 'react';
import { KICK_OAUTH_START_URL, requestApi } from '../api/client';
import { usePatogh } from '../context/PatoghContext';

type Ticket = { code: string; qr: string; poll_token: string; expires_at: number };
const post = (body: object) => ({ method: 'POST', body: JSON.stringify(body) });
const POLL_MS = 2200;

export function QrLogin({code}: {code?: string}) {
  const {session, loadingSession} = usePatogh();
  const [ticket, setTicket] = useState<Ticket>();
  const [attempt, retry] = useState(0);
  const [message, setMessage] = useState('');
  const [valid, setValid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const ticketRef = useRef<Ticket | undefined>(undefined);
  ticketRef.current = ticket;

  // Countdown for the rotating desktop code.
  useEffect(() => {
    if (!ticket) { setSecondsLeft(null); return; }
    const tick = () => setSecondsLeft(Math.max(0, Math.ceil((ticket.expires_at - Date.now()) / 1000)));
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [ticket]);

  useEffect(() => {
    let stopped = false;
    let timer: number | undefined;
    const later = (fn: () => void, ms: number) => { timer = window.setTimeout(fn, ms); };

    // Phone side: is the scanned code still alive? Opening this page extends
    // the code server-side (capped), so a Kick OAuth round-trip on the phone
    // does not run into an already-expired desktop code.
    async function checkPhoneCode() {
      const info = await requestApi<{valid: boolean}>('/qr/info?code=' + code);
      if (stopped) return;
      if (!info.data?.valid) setMessage(info.error || 'کد منقضی شده یا قبلاً استفاده شده است. کد تازهٔ روی رایانه را اسکن کنید.');
      else setValid(true);
    }

    // Desktop side: create a code, poll it, and ROTATE automatically when it
    // expires (or is cancelled) instead of dying on an error message. A
    // transient poll failure (network blip, 429, 5xx) retries the same code
    // until its real expiry — it must never kill a still-valid code.
    async function create() {
      const created = await requestApi<Ticket>('/qr/create', post({}));
      if (stopped) return;
      const data = created.data;
      if (!data?.qr) {
        setTicket(undefined);
        setMessage(created.error || 'ساخت کد انجام نشد؛ دوباره تلاش می‌شود…');
        later(create, 4000);
        return;
      }
      setMessage('');
      setTicket(data);
      later(() => poll(data), POLL_MS);
    }

    async function poll(t: Ticket) {
      if (stopped || ticketRef.current?.poll_token !== t.poll_token) return;
      const result = await requestApi<{status: string; expires_at?: number}>('/qr/status', post({poll_token: t.poll_token}));
      if (stopped || ticketRef.current?.poll_token !== t.poll_token) return;
      const status = result.data?.status;
      if (status === 'approved') { location.replace('/app/#/dashboard'); location.reload(); return; }
      if (status === 'pending') {
        // The phone opening the QR page extends expiry server-side; adopt it
        // so the countdown/rotation follows the server, not the first TTL.
        const expiresAt = Number(result.data?.expires_at) || t.expires_at;
        const current = expiresAt === t.expires_at ? t : { ...t, expires_at: expiresAt };
        if (current !== t) setTicket(current);
        if (Date.now() < expiresAt) return later(() => poll(current), POLL_MS);
        return rotate();
      }
      if (status === 'expired' || result.status === 404) return rotate();
      // Transient failure: keep polling the same code until it truly expires.
      if (Date.now() < t.expires_at) return later(() => poll(t), POLL_MS * 2);
      return rotate();
    }

    function rotate() {
      if (stopped) return;
      setTicket(undefined);
      setMessage('کد تازه ساخته می‌شود…');
      later(create, 300);
    }

    later(() => { if (code) void checkPhoneCode(); else void create(); }, 0);
    return () => { stopped = true; if (timer) clearTimeout(timer); };
  }, [attempt, code]);

  async function decide(action: 'approve' | 'cancel') {
    setBusy(true);
    const result = await requestApi('/qr/' + action, post({code}));
    setBusy(false);
    if (result.ok) setValid(false);
    setMessage(result.ok ? (action === 'approve' ? 'تأیید شد. به رایانه برگردید.' : 'ورود لغو شد.') : result.error || 'درخواست انجام نشد.');
  }

  return <section className="grid justify-items-center gap-4 text-center text-sm leading-7">
    <h2 className="font-bold">{code ? 'تأیید ورود رایانه' : 'ورود به دسکتاپ با گوشی'}</h2>
    {message && <p role="status">{message}</p>}
    {code ? valid && !loadingSession && <>
      <p>فقط اگر این کد روی رایانهٔ خودتان دیده می‌شود، ورود را تأیید کنید.</p>
      <bdi dir="ltr" className="tracking-widest text-xl">{code}</bdi>
      {session.missingScopes && <p role="alert">برای تأیید ورود، دسترسی‌های ناقص حساب را کامل کنید.</p>}
      {session.authenticated && session.role === 'streamer' && !session.isDemo && !session.missingScopes ?
        <><button className="amber-cta rounded-full p-3" disabled={busy} onClick={() => decide('approve')}>تأیید با حساب <bdi>{session.channel}</bdi></button>
        <button disabled={busy} onClick={() => decide('cancel')}>لغو ورود</button></> :
        <a className="amber-cta rounded-full p-3" href={KICK_OAUTH_START_URL} onClick={() => {
          // 10 minutes: the OAuth round-trip must not outlive the return
          // cookie (the code itself is extended server-side on page open).
          document.cookie = 'pb_qr_return=' + encodeURIComponent('/qr.html?code=' + code) + '; Path=/; Max-Age=600; SameSite=Lax';
        }}>ورود با حساب کانال و بررسی دسترسی‌ها</a>}
    </> : <>
      <p>با دوربین گوشی اسکن کنید و کد را پیش از تأیید تطبیق دهید. کد هر دو دقیقه خودکار تازه می‌شود.</p>
      {ticket && <><img alt="کد ورود با گوشی" className="p-2 bg-white rounded-xl" src={ticket.qr} width="216"/>
        <bdi dir="ltr" className="tracking-widest">{ticket.code}</bdi>
        {secondsLeft !== null && <p className="text-xs text-[var(--text-muted)]">کد تازه تا {secondsLeft.toLocaleString('fa-IR')} ثانیهٔ دیگر</p>}</>}
      <button className="glass-btn rounded-xl p-2" disabled={!message && !ticket}
        onClick={() => {setMessage(''); setTicket(undefined); retry(n => n+1);}}>ساخت کد تازه</button>
    </>}
  </section>;
}
