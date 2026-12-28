import { useEffect, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, RefreshCw, ShieldCheck } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { ChannelPicker } from './ChannelPicker';
import { KICK_OAUTH_START_URL } from '../api/client';

export function SetupGate() {
  const { connections, session, verifyBotModOnboarding, logout, saveChatroomSetup } = usePatogh();
  const [room, setRoom] = useState(''),
    [busy, setBusy] = useState(false),
    [hint, say] = useState(''),
    [copied, copy] = useState(false);
  const lock = useRef(false),
    lastCheck = useRef(0);
  const linked = connections.kickConnected;
  async function check(mode: 'check' | 'status' | 'test' = 'check') {
    if (lock.current || !linked) return;
    lock.current = true;
    if (mode !== 'status') {
      setBusy(true);
      lastCheck.current = Date.now();
      say(mode === 'test' ? 'در حال ارسال یک پیام از طرف ربات…' : 'در حال بررسی دسترسی ربات در همین کانال…');
    }
    try {
      const message = await verifyBotModOnboarding(mode);
      if (mode !== 'status') say(message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!linked) return;
    void check();
    const resume = () => {
      if (!document.hidden && Date.now() - lastCheck.current > 10000) void check();
    };
    const poll = window.setInterval(() => {
      if (!document.hidden) void check('status');
    }, 6000);
    window.addEventListener('focus', resume);
    return () => {
      clearInterval(poll);
      window.removeEventListener('focus', resume);
    };
  }, [linked, verifyBotModOnboarding]);
  return (
    <main className="studio-gate min-h-dvh grid place-items-center p-4" dir="rtl">
      <section className="glass-panel w-full max-w-xl p-5 sm:p-8 rounded-3xl space-y-5 leading-8 text-sm">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-xl font-black flex items-center gap-2">
            <ShieldCheck className="text-[var(--accent-ink)]" />
            راه‌اندازی کانال
          </h1>
          <button onClick={logout}>خروج</button>
        </div>
        <div className="flex flex-wrap justify-between gap-2 items-center">
          <bdi dir="ltr" className="font-bold break-all">
            @{session.channel}
          </bdi>
          <span className="inline-flex items-center gap-1">
            {linked && <Check size={16} className="text-[var(--accent-ink)]" />}
            {linked ? 'حساب متصل است' : 'حساب متصل نیست'}
          </span>
        </div>
        {connections.chatroomId && (
          <small>شناسه ثبت شده است. دریافت چت و مدیریت ربات جداگانه بررسی می‌شن.</small>
        )}
        {!linked ? (
          <a href={KICK_OAUTH_START_URL} className="amber-cta px-5 py-3 rounded-xl">
            اتصال حساب استریم
          </a>
        ) : (
          <>
            <div className="space-y-2">
              <h2 className="font-bold text-base">پاتوق‌بات رو مدیر چت کن</h2>
              <p>
                دستور زیر رو در چت کانال خودت بفرست. وقتی به این صفحه برگردی، دسترسی ربات رو بررسی می‌کنیم.
              </p>
              <div
                className="glass-panel rounded-2xl p-3 flex items-center justify-between flex-wrap gap-2"
                dir="ltr"
              >
                <code className="select-all text-base font-bold text-[var(--accent-ink)]">
                  /mod PATOGHbot
                </code>
                <button
                  type="button"
                  className="glass-btn px-3 py-2 rounded-xl flex items-center gap-2"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText('/mod PATOGHbot');
                      copy(true);
                    } catch {
                      say('کپی خودکار ممکن نشد. متن دستور رو انتخاب کن.');
                    }
                  }}
                >
                  {copied ? <Check size={16} /> : <Copy size={16} />}
                  {copied ? 'کپی شد' : 'کپی دستور'}
                </button>
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <a
                target="_blank"
                rel="noopener noreferrer"
                href={'https://kick.com/popout/' + encodeURIComponent(session.channel) + '/chat'}
                className="glass-btn flex items-center gap-2 rounded-xl justify-center py-3"
              >
                <ExternalLink size={16} />
                باز کردن چت کانال
              </a>
              <button
                disabled={busy}
                className="amber-cta rounded-xl flex gap-2 items-center justify-center py-3"
                onClick={() => check()}
              >
                <RefreshCw size={16} className={busy ? 'animate-spin' : ''} />
                {busy ? 'در حال بررسی…' : 'بررسی دسترسی ربات'}
              </button>
            </div>
            <p role="status" aria-live="polite" className="text-[var(--text-secondary)]">
              {hint}
            </p>
            <details className="text-sm space-y-3">
              <summary className="cursor-pointer">دستور رو زدم ولی هنوز وارد نشدم</summary>
              <p>
                برای بررسی نشان مدیریت، می‌تونی یک پیام عمومی از حساب پاتوق‌بات به چت همین کانال بفرستی. فقط
                بعد از تأیید نقش ربات وارد پنل می‌شی.
              </p>
              <button className="glass-btn px-3 rounded-xl" disabled={busy} onClick={() => check('test')}>
                ارسال یک پیام آزمایشی به چت
              </button>
              {!connections.chatroomId && (
                <div className="flex flex-wrap gap-2">
                  <input
                    className="glass-input p-2 min-w-0"
                    dir="ltr"
                    inputMode="numeric"
                    placeholder="شناسهٔ اتاق چت"
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                  />
                  <button disabled={busy || !room.trim()} onClick={() => saveChatroomSetup(room)}>
                    ثبت شناسه
                  </button>
                </div>
              )}
              <a className="block underline" href="/#/support">
                راهنما و پشتیبانی
              </a>
            </details>
          </>
        )}
        <ChannelPicker />
      </section>
    </main>
  );
}
