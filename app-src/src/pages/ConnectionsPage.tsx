import { PrivateInput } from '../components/PrivateInput';
import { TelegramLink } from '../components/TelegramLink';
import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Link2,
  Send,
} from 'lucide-react';
import { KICK_OAUTH_START_URL } from '../api/client';
import { usePatogh } from '../context/PatoghContext';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';


export function ConnectionsPage() {
  const {
    connections,
    saveChatroomSetup,
    session,
    sendTelegramTest,
    setPage,
    showToast,
  } = usePatogh();

  const [listening, setListening] = useState<boolean | null>(null);
  React.useEffect(() => {
    if (session.isDemo) return;
    let stopped = false;
    const check = async () => {
      const res = await fetch('/api/chat/status', { signal: AbortSignal.timeout(8000) }).catch(() => null);
      const data = res?.ok ? await res.json().catch(() => null) : null;
      if (!stopped) setListening(data ? Boolean(data.listening && data.subscribed && data.chatroom_id) : null);
    };
    void check();
    const timer = setInterval(() => { if (!document.hidden) void check(); }, 15000);
    return () => { stopped = true; clearInterval(timer); };
  }, [session.isDemo, connections.chatroomId]);
  const [chatroomId, setChatroomId] = useState(connections.chatroomId);
  React.useEffect(() => setChatroomId(connections.chatroomId), [connections.chatroomId]);
  const [tgHandle, setTgHandle] = useState(connections.telegramHandle);
  const [copiedMod, setCopiedMod] = useState(false);
  const copyModCmd = async () => {
    try { await navigator.clipboard.writeText('/mod PATOGHbot'); }
    catch { return showToast('کپی انجام نشد. دستور را دستی در چت کانال خودتان بفرستید.', 'error'); }
    setCopiedMod(true);
    showToast('دستور /mod PATOGHbot کپی شد.', 'success');
    setTimeout(() => setCopiedMod(false), 1800);
  };

  return (
    <div className="space-y-5">
      {/* Steps 1 to 4 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Step 1 */}
        <GlassCard className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-extrabold text-[var(--text-primary)]">
              ۱. اتصال حساب استریمر
            </span>
            <span className="text-xs font-semibold text-[var(--success)] inline-flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4" />
              {connections.kickConnected ? 'متصل' : 'نیاز به ورود'}
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-6">
            برای تمدید دسترسی، دوباره با حساب استریم وارد شوید.
            {!session.isDemo && <span role="status" className="block">{listening === null ? 'وضعیت چت نامشخص است.' :
              listening ? 'ارتباط سرور با چت کانال برقرار است و شناسه ثبت شده است.' : 'دریافت پیام از این اتاق هنوز تأیید نشده است.'}</span>}
          </p>
          <a
            href={KICK_OAUTH_START_URL}
            className="glass-btn px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-2"
          >
            <Link2 className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
            اتصال مجدد حساب
          </a>
        </GlassCard>

        {/* Step 2 */}
        <GlassCard className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-extrabold text-[var(--text-primary)]">
              ۲. این دستور را در چت کانال خودتان بفرستید تا ربات بتواند پاسخ بدهد
            </span>
            <span className="text-xs font-semibold text-[var(--success)]">
              {connections.botIsMod ? 'ربات مدیر است' : 'در انتظار /mod'}
            </span>
          </div>
          <button
            type="button"
            onClick={copyModCmd}
            className="glass-panel w-full rounded-xl px-3 py-2 flex items-center justify-between text-xs"
          >
            <Bdi mono className="font-bold text-[var(--accent-ink)]">
              /mod PATOGHbot
            </Bdi>
            <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
              {copiedMod ? <Check className="w-3.5 h-3.5 text-[var(--success)]" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedMod ? 'کپی شد' : 'کپی دستور'}
            </span>
          </button>
          {!connections.chatroomId && !session.isDemo && session.channel && (
            <a className="block text-xs underline" target="_blank" rel="noopener noreferrer"
              href={`https://kick.com/api/v2/channels/${encodeURIComponent(session.channel)}`}>
              اگر اتصال خودکار نشد، اطلاعات کانال را باز کنید و عدد <Bdi mono>chatroom.id</Bdi> را اینجا وارد کنید.
            </a>
          )}
          <div className="flex gap-2">
            <PrivateInput
              value={chatroomId}
              onChange={(e) => setChatroomId(e.target.value)}
              placeholder="chatroom.id"
              dir="ltr"
              className="glass-input flex-1 min-w-0 rounded-xl px-3 py-2 text-xs text-left"
            />
            <AmberButton
              onClick={() => void saveChatroomSetup(chatroomId)}
              className="min-h-[36px] px-4 py-1 text-xs shrink-0"
            >
              بررسی و ذخیره
            </AmberButton>
          </div>
        </GlassCard>

        {/* Step 3 */}
        <GlassCard className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-extrabold text-[var(--text-primary)]">
              ۳. اتصال ربات تلگرام پاتوق‌بات
            </span>
            <span className="text-xs font-semibold text-[var(--success)]">
              {connections.telegramConnected ? 'متصل' : 'ثبت‌نشده'}
            </span>
          </div>
        {session.isDemo ? <>
          <div className="flex gap-2">
            <PrivateInput
              type="text"
              value={tgHandle}
              onChange={(e) => setTgHandle(e.target.value)}
              placeholder="@username یا Chat ID"
              dir="ltr"
              className="glass-input flex-1 min-w-0 rounded-xl px-3 py-2 text-xs text-left"
            />
            <AmberButton
              onClick={() => void sendTelegramTest(tgHandle)}
              className="min-h-[36px] px-4 py-1 text-xs shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              ارسال پیام تست
            </AmberButton>
          </div>
        </> : <TelegramLink />}
        </GlassCard>

        {/* Step 4 */}
        <GlassCard className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-extrabold text-[var(--text-primary)]">
              ۴. اتصال دونوفا و ریمیت
            </span>
            <span className="text-xs font-semibold text-[var(--success)]">
              {connections.donofaConnected ? 'دونوفا فعال' : 'دونوفا ثبت نشده'} · {connections.reymitConnected ? 'ریمیت فعال' : 'ریمیت ثبت نشده'}
            </span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-6">
            برای ثبت کلید خام دونوفا یا توکن ریمیت بدون پیشوند اضافه به صفحه‌ی دونیت‌ها بروید.
          </p>
          <div className="flex flex-wrap gap-2">
            <GlassButton onClick={() => setPage('donations')} className="text-xs">
              کلیدهای دونوفا و ریمیت
            </GlassButton>
            <GlassButton onClick={() => setPage('gif-donations')} className="text-xs">
              تنظیم گیف دونیت
            </GlassButton>
          </div>
        </GlassCard>
      </div>

    </div>
  );
}
