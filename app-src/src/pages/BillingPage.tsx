import React from 'react';
import { Check, Crown, Sparkles } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';

export function BillingPage() {
  const { session, showToast, setPage } = usePatogh();

  return (
    <div className="space-y-6">
      <GlassCard className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs text-[var(--text-muted)]">وضعیت فعلی اشتراک کانال</div>
          <div className="text-lg font-black text-[var(--text-primary)] inline-flex items-center gap-2">
            <Crown className="w-5 h-5 text-[var(--accent-ink)]" />
            {session.plan === 'pro' ? 'طرح حرفه‌ای (Pro)' : 'طرح رایگان'}
          </div>
          <p className="text-xs text-[var(--text-secondary)]">
            هم‌اکنون در دوره‌ی آزمایشی تمام امکانات حرفه‌ای برای تست فعال است.
          </p>
        </div>

        <GlassButton onClick={() => setPage('support')} className="text-xs">
          سوال درباره تعرفه‌ها؟ گفتگو با پشتیبانی
        </GlassButton>
      </GlassCard>

      {/* ONLY Free and Pro — Pro highlighted, price = به‌زودی */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <GlassCard className="flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold">رایگان</h2>
              <span className="px-3 py-1 rounded-full bg-[var(--bg-elevated)] text-xs text-[var(--text-muted)]">
                پایه
              </span>
            </div>
            <div className="text-2xl font-black">۰ تومان</div>
            <ul className="space-y-2 text-xs text-[var(--text-primary)]">
              {[
                'اتاق کنترل کامل و فیلتر چت',
                'دستورات بومی فارسی و تا ۱۵ دستور سفارشی',
                'اتصال دونوفا و هدف دونیت',
                'ویجت‌های اصلی OBS و ربات تلگرام',
              ].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-[var(--accent-ink)] shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <GlassButton
            onClick={() => showToast('طرح رایگان برای همه‌ی استریمرها فعال است.', 'info')}
            className="w-full text-xs"
          >
            طرح پایه رایگان
          </GlassButton>
        </GlassCard>

        <div className="glass-card p-5 flex flex-col justify-between gap-6 border-[#F5B544]/55 shadow-[0_24px_60px_-24px_rgba(245,181,68,0.45)]">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold inline-flex items-center gap-2">
                <Crown className="w-5 h-5 text-[var(--accent-ink)]" />
                حرفه‌ای (<Bdi>Pro</Bdi>)
              </h2>
              <span className="px-3 py-1 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-xs font-bold text-[var(--accent-ink)]">
                پیشنهادی
              </span>
            </div>
            <div className="text-2xl font-black text-[var(--accent-ink)]">به‌زودی</div>
            <ul className="space-y-2 text-xs text-[var(--text-primary)]">
              {[
                'دستورها و تایمرهای نامحدود',
                'زنجیره‌ی اکشن چنل‌پوینت و گیف دونیت با TTS',
                'همگام‌سازی هم‌زمان دونوفا و ریمیت',
                'تمام ۲۴ ویجت Liquid Glass و پوسته‌های اختصاصی',
              ].map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[var(--accent-ink)] shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <AmberButton
            onClick={() =>
              showToast('قیمت و پرداخت اشتراک Pro به‌زودی اعلام می‌شود؛ هم‌اکنون رایگان تست کنید.', 'info')
            }
            className="w-full text-xs"
          >
            اطلاع از زمان عرضه‌ی Pro
          </AmberButton>
        </div>
      </div>
    </div>
  );
}
