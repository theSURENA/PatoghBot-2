import React, { useState } from 'react';
import {
  ArrowRight,
  ExternalLink,
  Moon,
  QrCode,
  RefreshCw,
  Shield,
  Sparkles,
  Sun,
  UserCheck,
} from 'lucide-react';
import { KICK_OAUTH_START_URL } from '../api/client';
import { usePatogh } from '../context/PatoghContext';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';
import { PatoghLogo } from '../components/ui/PatoghLogo';
import { QrMatrix } from '../components/ui/QrMatrix';

type LoginTab = 'streamer' | 'qr' | 'moderator';

export function LoginPage() {
  const { setPage, theme, toggleTheme, enterDemoMode, loginAsModerator } = usePatogh();
  const [tab, setTab] = useState<LoginTab>('streamer');
  const [qrSeed, setQrSeed] = useState('patogh-qr-2026-01');
  const [modChannel, setModChannel] = useState('');
  const [modCode, setModCode] = useState('');

  const handleModSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loginAsModerator(modChannel, modCode);
  };

  return (
    <div className="min-h-screen flex flex-col justify-between px-4 sm:px-6 py-6">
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

        <PatoghLogo showBeta size="md" />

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
          <h1 className="text-2xl sm:text-3xl font-black text-[var(--text-primary)]">
            درود! ورود به پاتوق‌بات
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            روشی که برایتان راحت‌تر است را انتخاب کنید — بدون نیاز به فیلترشکن
          </p>
        </div>

        {/* Method selector tabs */}
        <div className="glass-panel rounded-full p-1.5 grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={() => setTab('streamer')}
            className={`py-2 px-3 rounded-full text-xs font-semibold transition-colors ${
              tab === 'streamer' ? 'amber-cta' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            ورود با <Bdi>Kick</Bdi>
          </button>
          <button
            type="button"
            onClick={() => setTab('qr')}
            className={`py-2 px-3 rounded-full text-xs font-semibold transition-colors ${
              tab === 'qr' ? 'amber-cta' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            ورود با <Bdi>QR</Bdi> دسکتاپ
          </button>
          <button
            type="button"
            onClick={() => setTab('moderator')}
            className={`py-2 px-3 rounded-full text-xs font-semibold transition-colors ${
              tab === 'moderator' ? 'amber-cta' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            ورود مادریتور
          </button>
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
                    اتصال رسمی استریمر با <Bdi>Kick OAuth</Bdi>
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] leading-6">
                    مستقیماً به درگاه تاییدشده‌ی پاتوق‌بات در کیک متصل شوید و بدون وارد کردن رمز عبور، کانال خود را مدیریت کنید.
                  </p>
                </div>
              </div>

              <a
                href={KICK_OAUTH_START_URL}
                className="amber-cta w-full min-h-[46px] px-5 py-3 rounded-full font-bold text-sm inline-flex items-center justify-center gap-2"
              >
                ورود با حساب <Bdi>Kick</Bdi>
                <ExternalLink className="w-4 h-4" />
              </a>

              <div className="text-[11px] text-[var(--text-muted)] text-center">
                بعد از ورود، کافی است در چت کانال دستور <Bdi mono>/mod PATOGHbot</Bdi> را بزنید.
              </div>
            </div>
          )}

          {tab === 'qr' && (
            <div className="space-y-4 text-center">
              <div className="space-y-1">
                <h2 className="text-base font-bold text-[var(--text-primary)] inline-flex items-center gap-2">
                  <QrCode className="w-4 h-4 text-[var(--accent-ink)]" />
                  ورود سریع دسکتاپ بدون <Bdi>VPN</Bdi>
                </h2>
                <p className="text-xs text-[var(--text-secondary)] leading-6">
                  اگر روی گوشی به کیک متصل هستید، این کد را اسکن کنید تا داشبورد روی کامپیوتر بدون نیاز به فیلترشکن باز شود.
                </p>
              </div>

              <div className="flex justify-center">
                <QrMatrix seed={qrSeed} size={172} />
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2">
                <GlassButton
                  onClick={() => setQrSeed(`patogh-qr-${Date.now()}`)}
                  className="text-xs"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  ساخت کد تازه
                </GlassButton>
                <AmberButton onClick={() => enterDemoMode('cockpit')} className="text-xs">
                  شبیه‌سازی تایید اسکن (نمایشی)
                </AmberButton>
              </div>
            </div>
          )}

          {tab === 'moderator' && (
            <form onSubmit={handleModSubmit} className="space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center shrink-0 text-[var(--accent-ink)]">
                  <UserCheck className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-base font-bold text-[var(--text-primary)]">
                    ورود مادریتور چت
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] leading-6">
                    اگر استریمر شما دسترسی مادریتور را در پنل فعال کرده است، نام کانال و کد دسترسی ۴ تا ۸ رقمی خود را وارد کنید.
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                    نام کانال استریمر در <Bdi>Kick</Bdi>
                  </label>
                  <input
                    type="text"
                    value={modChannel}
                    onChange={(e) => setModChannel(e.target.value)}
                    placeholder="مثلاً demo_streamer"
                    dir="ltr"
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-left"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
                    کد تایید مادریتور
                  </label>
                  <input
                    type="password"
                    value={modCode}
                    onChange={(e) => setModCode(e.target.value)}
                    placeholder="حداقل ۴ کاراکتر"
                    dir="ltr"
                    className="glass-input w-full rounded-xl px-3.5 py-2.5 text-sm text-left"
                  />
                </div>
              </div>

              <AmberButton type="submit" className="w-full">
                ورود به اتاق کنترل کانال
              </AmberButton>
            </form>
          )}
        </GlassCard>

        {/* Clearly labelled Demo Mode */}
        <div className="glass-panel rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="space-y-0.5 text-center sm:text-right">
            <div className="text-xs font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
              <span>حالت نمایشی (بدون نیاز به حساب کیک)</span>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              تمامی صفحات، ویجت‌ها، چنل‌پوینت و چت را با داده‌ی نمایشی تست کنید.
            </p>
          </div>
          <GlassButton onClick={() => enterDemoMode('cockpit')} className="text-xs shrink-0">
            ورود به حالت نمایشی
          </GlassButton>
        </div>
      </main>

      <footer className="text-center text-xs text-[var(--text-muted)]">
        پاتوق‌بات · تجربه‌ی فارسی و خوانای مدیریت استریم در <Bdi>Kick</Bdi>
      </footer>
    </div>
  );
}
