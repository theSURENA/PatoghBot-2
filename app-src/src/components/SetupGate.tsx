import { useState } from 'react';
import { usePatogh } from '../context/PatoghContext';
import { ChannelPicker } from './ChannelPicker';
import { KICK_OAUTH_START_URL, channelPost } from '../api/client';

export function SetupGate() {
  const { connections, session, verifyBotModOnboarding, logout, saveChatroomSetup, showToast } = usePatogh();
  const [room, setRoom] = useState('');
  const [busy, setBusy] = useState(false);
  async function check(send = false) {
    setBusy(true);
    try {
      if (send) {
        const sent = await channelPost('/chat/test');
        if (!sent.ok) return showToast(sent.error || 'پیام آزمایشی ارسال نشد.', 'error');
      }
      await verifyBotModOnboarding();
    } finally { setBusy(false); }
  }
  return <main className="min-h-dvh grid place-items-center p-4">
    <section className="glass-panel w-full max-w-2xl p-6 sm:p-10 rounded-3xl space-y-5 leading-8 text-sm">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-black">راه‌اندازی کانال</h1>
        <button onClick={logout}>خروج</button>
      </div>
      <p>برای ورود به اتاق کنترل <bdi>{session.channel}</bdi> هر دو مرحله را کامل کنید.</p>
      <h2 className="font-bold">۱. اتصال حساب استریم · {connections.kickConnected ? 'متصل ✓' : 'ضروری'}</h2>
      {(!connections.kickConnected || session.missingScopes) &&
        <a href={KICK_OAUTH_START_URL} className="underline text-[var(--accent-ink)]">اتصال حساب با دسترسی کامل</a>}
      <div className="glass-panel rounded-2xl p-5 space-y-3">
        <h2 className="font-bold">۲. دسترسی مدیریت پاتوق‌بات · ضروری</h2>
        <p>این دستور را در چت کانال خودتان بفرستید و سپس دسترسی را بررسی کنید.</p>
        <div dir="ltr" className="flex flex-wrap items-center justify-between gap-2">
          <code className="text-lg text-[var(--accent-ink)]">/mod PATOGHbot</code>
          <button className="glass-btn px-3 rounded-xl" onClick={async () => {
            try { await navigator.clipboard.writeText('/mod PATOGHbot'); showToast('دستور کپی شد.', 'success'); }
            catch { showToast('کپی خودکار ممکن نیست. دستور را انتخاب کنید.', 'error'); }
          }}>کپی دستور</button>
        </div>
        <div className="flex flex-wrap gap-3">
          <button disabled={busy || !connections.kickConnected} className="amber-cta rounded-full px-5 py-2" onClick={() => check()}>{busy ? 'در حال بررسی…' : 'بررسی دسترسی ربات'}</button>
          <button disabled={busy || !connections.kickConnected} onClick={() => check(true)}>ارسال پیام آزمایشی به چت</button>
        </div>
        {connections.chatroomId ? <p>شناسه ثبت شده است. چت کانال به‌صورت خودکار بررسی می‌شود.</p> :
          <details><summary>اگر اتصال خودکار چت انجام نشد</summary>
            <input className="glass-input p-2" dir="ltr" inputMode="numeric" placeholder="شناسهٔ اتاق چت" value={room} onChange={e => setRoom(e.target.value)}/>
            <button className="px-3" onClick={() => saveChatroomSetup(room)}>ثبت شناسه</button>
          </details>}
      </div>
      <p>بعد از ورود، اتصال تلگرام اختیاری است. برای دریافت حمایت، اتصال دونوفا و ریمیت را پیشنهاد می‌کنیم.</p>
      <ChannelPicker />
    </section>
  </main>;
}
