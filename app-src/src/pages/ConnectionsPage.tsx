import { PrivateInput } from '../components/PrivateInput';
import { TelegramLink } from '../components/TelegramLink';
import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Link2, Radio, HeartHandshake, ShieldCheck, RefreshCw, LockKeyhole,
  Send,
} from 'lucide-react';
import { KICK_OAUTH_START_URL } from '../api/client';
import { usePatogh } from '../context/PatoghContext';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassButton, GlassCard, StatusBadge } from '../components/ui/GlassPrimitives';


export function ConnectionsPage() {
  const {
    connections,
    saveChatroomSetup, verifyBotModOnboarding,
    session,
    setPage,
    showToast,
  } = usePatogh();

  const [checking,checkingNow]=useState(false);
  const [revision,reset]=useState(0);
  const [verifying,verify]=useState(false);
  const [saving,setSaving]=useState(false);
  const [listening, setListening] = useState<boolean | null>(null);
  React.useEffect(() => {
    if (session.isDemo) return;
    let stopped = false;
    const check = async () => {
      checkingNow(true);
      const res = await fetch('/api/chat/status', { signal: AbortSignal.timeout(8000) }).catch(() => null);
      const data = res?.ok ? await res.json().catch(() => null) : null;
      if(!stopped)checkingNow(false);
      if (!stopped) setListening(data ? Boolean(data.listening && data.subscribed && data.chatroom_id) : null);
    };
    void check();
    const timer = setInterval(() => { if (!document.hidden) void check(); }, 15000);
    return () => { stopped = true; clearInterval(timer); };
  }, [session.isDemo, connections.chatroomId,revision]);
  const [chatroomId, setChatroomId] = useState(connections.chatroomId);
  React.useEffect(() => setChatroomId(connections.chatroomId), [connections.chatroomId]);
  const [copiedMod, setCopiedMod] = useState(false);
  const copyModCmd = async () => {
    try { await navigator.clipboard.writeText('/mod PATOGHbot'); }
    catch { return showToast('کپی انجام نشد. دستور را دستی در چت کانال خودتان بفرستید.', 'error'); }
    setCopiedMod(true);
    showToast('دستور /mod PATOGHbot کپی شد.', 'success');
    setTimeout(() => setCopiedMod(false), 1800);
  };

  const mod=session.role==='moderator';
  const checks=[['حساب',connections.kickConnected],['مدیریت ربات',connections.botIsMod],['دریافت چت',listening],['تلگرام',connections.telegramConnected],['حمایت',connections.donofaConnected||connections.reymitConnected]] as const;
  return (
    <div className="connect-board space-y-5">
      <GlassCard className="connect-strip">
        <div className="pb-card-head"><h2><Radio size={20}/>وضعیت اتصال کانال</h2>
          {!session.isDemo&&<GlassButton aria-busy={checking} disabled={checking} onClick={()=>reset(n=>n+1)}><RefreshCw size={15}/>بررسی چت</GlassButton>}
        </div>
        <div className="connect-signals">{checks.map(([name,ok])=><div key={name} data-ok={ok===true}><i/>{name}<small>{session.isDemo && name==='دریافت چت'?'چت نمایشی':ok?'فعال':ok==null?'نامشخص':'بررسی شود'}</small></div>)}</div>
      </GlassCard>
      {/* Steps 1 to 4 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 items-start">
        {/* Step 1 */}
        <GlassCard className="space-y-3">
          <div className="pb-card-head">
            <h3><Link2 size={18}/>حساب استریمر</h3>
            <StatusBadge tone={connections.kickConnected ? 'success' : 'danger'}>
              <CheckCircle2 className="w-3.5 h-3.5" />
              {connections.kickConnected ? 'متصل' : 'نیاز به ورود'}
            </StatusBadge>
          </div>
          <p className="pb-card-sub">
            برای تمدید دسترسی، دوباره با حساب استریم وارد شوید.
            {!session.isDemo && <span role="status" className="block">{listening === null ? 'وضعیت چت نامشخص است.' :
              listening ? 'شناسه ثبت شده است. اتصال چت برقرار است، دریافت آخرین پیام جداگانه تأیید می‌شود.' : 'دریافت پیام از این اتاق هنوز تأیید نشده است.'}</span>}
          </p>
          {mod?<GlassButton disabled><LockKeyhole size={16}/>اتصال مجدد با حساب استریمر</GlassButton>:<a
            href={KICK_OAUTH_START_URL}
            className="glass-btn min-h-[38px] px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Link2 className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
            اتصال مجدد حساب
          </a>}
        </GlassCard>

        {/* Step 2 */}
        <GlassCard className="space-y-3">
          <div className="pb-card-head">
            <h3><ShieldCheck size={18}/>دسترسی ربات در چت</h3>
            <StatusBadge tone={connections.botIsMod ? 'success' : 'muted'}>
              {connections.botIsMod ? 'ربات مدیر است' : 'در انتظار /mod'}
            </StatusBadge>
          </div>
          {!connections.botIsMod && <><p className="pb-card-sub">این دستور را در چت کانال خودتان بفرستید تا ربات بتواند پاسخ بدهد.</p>
          <button
            type="button"
            onClick={copyModCmd}
            className="glass-panel w-full min-h-[42px] px-3.5 py-2 flex items-center justify-between gap-2 text-xs"
          >
            <Bdi mono className="font-bold text-[var(--accent-ink)]">
              /mod PATOGHbot
            </Bdi>
            <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
              {copiedMod ? <Check className="w-3.5 h-3.5 text-[var(--success)]" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedMod ? 'کپی شد' : 'کپی دستور'}
            </span>
          </button>
          </>}
          {!mod && !session.isDemo && <GlassButton disabled={verifying} onClick={async()=>{
            verify(true);
            try{showToast(await verifyBotModOnboarding(),'info');reset(n=>n+1)}finally{verify(false)}
          }}>{verifying?'در حال بررسی…':'بررسی دوبارهٔ دسترسی ربات'}</GlassButton>}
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
              className="glass-input flex-1 min-w-0 min-h-[38px] px-3 py-2 text-xs text-left"
            />
            <AmberButton
              disabled={saving||!chatroomId.trim()} aria-busy={saving} onClick={async()=>{setSaving(true);try{await saveChatroomSetup(chatroomId);reset(n=>n+1)}finally{setSaving(false)}}}
              className="text-xs shrink-0"
            >
              بررسی و ذخیره
            </AmberButton>
          </div>
        </GlassCard>

        {/* Step 3 */}
        <GlassCard className="space-y-3">
          <div className="pb-card-head">
            <h3><Send size={18}/>تلگرام</h3>
            <StatusBadge tone={connections.telegramConnected ? 'success' : 'muted'}>
              {connections.telegramConnected ? 'متصل' : 'ثبت‌نشده'}
            </StatusBadge>
          </div>
          {session.isDemo ? <GlassButton onClick={()=>setPage('telegram')}><Send size={15}/>پیش‌نمایش امکانات تلگرام</GlassButton> : <TelegramLink />}
        </GlassCard>

        {/* Step 4 */}
        <GlassCard className="space-y-3">
          <div className="pb-card-head">
            <h3><HeartHandshake size={18}/>سرویس‌های حمایت</h3>
            <span className="inline-flex flex-wrap gap-1.5">
              <StatusBadge tone={connections.donofaConnected ? 'success' : 'muted'}>
                {connections.donofaConnected ? 'دونوفا فعال' : 'دونوفا ثبت نشده'}
              </StatusBadge>
              <StatusBadge tone={connections.reymitConnected ? 'success' : 'muted'}>
                {connections.reymitConnected ? 'ریمیت فعال' : 'ریمیت ثبت نشده'}
              </StatusBadge>
            </span>
          </div>
          <p className="pb-card-sub">
            برای ثبت کلید خام دونوفا یا توکن ریمیت بدون پیشوند اضافه به صفحه‌ی دونیت‌ها بروید.
          </p>
          <div className="flex flex-wrap gap-2">
            <GlassButton disabled={mod&&!session.permissions?.donations} onClick={() => {if(!mod)sessionStorage.setItem('pb-open-keys','1');setPage('donations')}}>
              {mod?'فهرست حمایت‌ها':'کلیدهای دونوفا و ریمیت'}
            </GlassButton>
            <GlassButton disabled={mod&&!session.permissions?.donations} onClick={() => setPage('gif-donations')}>
              تنظیم گیف دونیت
            </GlassButton>
          </div>
        </GlassCard>
      </div>

    </div>
  );
}
