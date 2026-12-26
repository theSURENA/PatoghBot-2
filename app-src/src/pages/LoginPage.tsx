import React, { useState } from 'react';
import {
  ArrowRight,
  ExternalLink,
  Moon,
  Shield,
  Sparkles,
  Sun,
} from 'lucide-react';
import { KICK_OAUTH_START_URL } from '../api/client';
import { usePatogh } from '../context/PatoghContext';
import { GlassButton, GlassCard, SegmentedTabs } from '../components/ui/GlassPrimitives';
import { PatoghLogo } from '../components/ui/PatoghLogo';
import { LoadingBars } from '../components/ui/SurfaceState';
import { QrLogin } from '../components/QrLogin';

type LoginTab = 'streamer' | 'qr';

// Kick mark as inline SVG (green tile + black K) so the login button carries
// the real brand without an external asset.
export function KickLogo({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} role="img" aria-label="نشان پلتفرم پخش">
      <rect width="24" height="24" rx="5" fill="#53FC18" />
      <path fill="#0B0E0F" d="M6.2 4.5h3.4v5.1l4.7-5.1h4.4l-5.6 6 5.9 9h-4.1l-4.1-6.3-1.2 1.3v5H6.2z" />
    </svg>
  );
}

export function LoginPage() {
  const { setPage, theme, toggleTheme, enterDemoMode } = usePatogh();
  const [leaving,start] = useState(false);
  React.useEffect(()=>{
    if(!leaving) return;
    const clear=()=>start(false);
    const id=window.setTimeout(clear,12000);
    window.addEventListener('pageshow',clear);
    return ()=>{window.clearTimeout(id);window.removeEventListener('pageshow',clear)};
  },[leaving]);
  const [tab, setTab] = useState<LoginTab>('streamer');
  const params = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
  const code = params.get('code') || '';
  const phone = /^[A-HJ-NP-Z2-9]{8}$/.test(code);
  return (
    <div className="studio-login min-h-screen flex flex-col justify-between px-4 sm:px-6 py-6">
      {/* Top minimal bar */}
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setPage('landing')}
          className="glass-btn px-3.5 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
        >
          <ArrowRight className="w-3.5 h-3.5" />
          بازگشت به صفحه اصلی
        </button>

        <span aria-hidden="true"/>

        <button
          type="button"
          onClick={toggleTheme}
          className="glass-btn w-10 h-10 rounded-full flex items-center justify-center"
          aria-label="تغییر تم"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </header>

      {/* Main Login Hub */}
      <main className="max-w-xl w-full mx-auto my-8 space-y-5">
        <div className="text-center space-y-2">
          <div className="ob-seal"><PatoghLogo size="lg"/></div>
          <h1 className="text-2xl sm:text-3xl font-black text-[var(--text-primary)]">
            ورود به پاتوق‌بات
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            روش ورودت رو انتخاب کن.
          </p>
        </div>

        {params.get('auth') === 'failed' && <p role="alert" className="glass-panel p-4 rounded-2xl text-sm">ورود کامل نشد. اتصال و دسترسی‌های حساب را بررسی کنید و دوباره تلاش کنید.</p>}
        {phone ? <GlassCard><QrLogin code={code} /></GlassCard> : <>
        <div className="flex justify-center">
          <SegmentedTabs
            layoutId="login-method-tabs"
            ariaLabel="روش ورود"
            value={tab}
            onChange={setTab}
            items={[
              { id: 'streamer', label: 'ورود با حساب کانال' },
              { id: 'qr', label: 'ورود با QR دسکتاپ' },
            ]}
          />
        </div>

        <GlassCard padding="p-6" className="space-y-5">
          {tab === 'streamer' && (
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center shrink-0 text-[var(--accent-ink)]">
                  <Shield className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-base font-bold text-[var(--text-primary)]">
                    اتصال کانال استریم
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] leading-6">
                    در صفحهٔ ورود، دسترسی‌های کانالت رو بررسی و تأیید کن.
                  </p>
                </div>
              </div>

              <a
                href={KICK_OAUTH_START_URL}
                aria-busy={leaving}
                onClick={e=>{
                  if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
                  if(leaving)e.preventDefault();
                  else start(true);
                }}
                className="amber-cta w-full min-h-[46px] px-5 py-3 rounded-full font-bold text-sm inline-flex items-center justify-center gap-2"
              >
                {leaving?<><LoadingBars/>در حال اتصال به حساب…</>:<>
                  <KickLogo /> ادامه با حساب کانال <ExternalLink className="w-4 h-4" />
                </>}
              </a>
            </div>
          )}

          {tab === 'qr' && <QrLogin />}
        </GlassCard>
        </>}

        <div className="glass-panel rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="space-y-0.5 text-center sm:text-right">
            <div className="text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
              <span>امتحان نسخهٔ نمایشی</span>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              چت، دونیت و چنل‌پوینت رو با داده‌های نمایشی امتحان کن.
            </p>
          </div>
          <GlassButton onClick={() => enterDemoMode('cockpit')} className="text-xs shrink-0">
            ورود به حالت نمایشی
          </GlassButton>
        </div>
      </main>

      <footer className="text-center text-xs text-[var(--text-muted)]">
        © {new Date().getFullYear().toLocaleString('fa-IR',{useGrouping:false})} تیم پاتوق‌بات (PatoghBot Team) · همهٔ حقوق محفوظ است.
      </footer>
    </div>
  );
}
