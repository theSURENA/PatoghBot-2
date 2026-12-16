import { useEffect, useState } from 'react';
import { KICK_OAUTH_START_URL, requestApi } from '../api/client';
import { usePatogh } from '../context/PatoghContext';

type Ticket = { code: string; qr: string; poll_token: string; expires_at: number };
const post = (body: object) => ({ method: 'POST', body: JSON.stringify(body) });

export function QrLogin({code}: {code?: string}) {
  const {session, loadingSession} = usePatogh();
  const [ticket, setTicket] = useState<Ticket>();
  const [attempt, retry] = useState(0);
  const [message, setMessage] = useState('');
  const [valid, setValid] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let stopped = false;
    let timer: number;
    async function start() {
      if (code) {
        const info = await requestApi<{valid: boolean}>('/qr/info?code=' + code);
        if (stopped) return;
        if (!info.data?.valid) setMessage(info.error || 'کد منقضی شده یا قبلاً استفاده شده است.');
        else setValid(true);
        return;
      }
      const created = await requestApi<Ticket>('/qr/create', post({}));
      if (stopped) return;
      const data = created.data;
      if (!data?.qr) return setMessage(created.error || 'ساخت کد انجام نشد.');
      setTicket(data);
      async function poll(t: Ticket) {
        const result = await requestApi<{status: string}>('/qr/status', post({poll_token: t.poll_token}));
        if (stopped) return;
        if (result.data?.status === 'approved') { location.replace('/app/#/dashboard'); location.reload(); return; }
        if (result.data?.status !== 'pending' || Date.now() >= t.expires_at) {
          setTicket(undefined);
          return setMessage(result.error || 'کد منقضی یا لغو شد.');
        }
        timer = window.setTimeout(() => poll(t), 2200);
      }
      timer = window.setTimeout(() => poll(data), 2200);
    }
    timer = window.setTimeout(start, 0);
    return () => { stopped = true; clearTimeout(timer); };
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
          document.cookie = 'pb_qr_return=' + encodeURIComponent('/qr.html?code=' + code) + '; Path=/; Max-Age=120; SameSite=Lax';
        }}>ورود با حساب خودم و بررسی دسترسی‌ها</a>}
    </> : <>
      <p>با دوربین گوشی اسکن کنید و کد را پیش از تأیید تطبیق دهید. اعتبار کد دو دقیقه است.</p>
      {ticket && <><img alt="کد ورود با گوشی" className="p-2 bg-white rounded-xl" src={ticket.qr} width="216"/>
        <bdi dir="ltr" className="tracking-widest">{ticket.code}</bdi></>}
      <button className="glass-btn rounded-xl p-2" disabled={!message && !ticket}
        onClick={() => {setMessage(''); setTicket(undefined); retry(n => n+1);}}>ساخت کد تازه</button>
    </>}
  </section>;
}
