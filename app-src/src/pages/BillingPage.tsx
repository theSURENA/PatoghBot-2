import React from 'react';
import { Check, Crown, Sparkles } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassButton, GlassCard, StatusBadge } from '../components/ui/GlassPrimitives';

const FREE_FEATURES = [
  'اتاق کنترل کامل و فیلتر چت',
  'دستورات بومی فارسی و تا ۱۵ دستور سفارشی',
  'اتصال دونوفا و هدف دونیت',
  'داک OBS و ربات تلگرام',
];

const PRO_FEATURES = [
  'دستورها و تایمرهای نامحدود',
  'زنجیره‌ی اکشن چنل‌پوینت و گیف دونیت با TTS',
  'همگام‌سازی هم‌زمان دونوفا و ریمیت',
];

function FeatureList({ items, pro = false }: { items: string[]; pro?: boolean }) {
  const Icon = pro ? Sparkles : Check;
  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <li
          key={item}
          className="glass-panel flex items-center gap-2.5 px-3.5 py-2.5 text-[13px] text-[var(--text-primary)]"
        >
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent-ink)]">
            <Icon className="h-3.5 w-3.5" />
          </span>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

export function BillingPage() {
  const { session, showToast, setPage } = usePatogh();
  const isPro = session.plan === 'pro';

  return (
    <div className="space-y-5">
      <div className="pb-toolbar">
        <p className="pb-intro">
          وضعیت اشتراک کانال و امکانات هر طرح؛ در دوره‌ی آزمایشی همه‌ی امکانات حرفه‌ای برای تست
          فعال است.
        </p>
        <GlassButton onClick={() => setPage('support')} className="shrink-0">
          سوال درباره تعرفه‌ها؟ گفتگو با پشتیبانی
        </GlassButton>
      </div>

      <GlassCard className="space-y-2">
        <div className="pb-card-head">
          <h2>
            <Crown className="h-4 w-4" />
            وضعیت فعلی اشتراک کانال
          </h2>
          <StatusBadge tone={isPro ? 'accent' : 'muted'}>
            {isPro ? 'طرح حرفه‌ای (Pro)' : 'طرح رایگان'}
          </StatusBadge>
        </div>
        <p className="pb-card-sub">
          هم‌اکنون در دوره‌ی آزمایشی تمام امکانات حرفه‌ای برای تست فعال است.
        </p>
      </GlassCard>

      <div className="pb-section-head">
        <h2>طرح‌ها</h2>
        <p>رایگان برای شروع، حرفه‌ای برای امکانات نامحدود</p>
      </div>

      {/* ONLY Free and Pro — Pro highlighted, price = به‌زودی */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:gap-5">
        <GlassCard className="flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="pb-card-head">
              <h3>رایگان</h3>
              <StatusBadge>پایه</StatusBadge>
            </div>
            <FeatureList items={FREE_FEATURES} />
          </div>
          <GlassButton
            onClick={() => showToast('طرح رایگان برای همه‌ی استریمرها فعال است.', 'info')}
            className="w-full"
          >
            طرح پایه رایگان
          </GlassButton>
        </GlassCard>

        <GlassCard className="flex flex-col justify-between gap-5 border-[var(--accent-border)] shadow-[0_20px_50px_-24px_rgba(245,181,68,0.4)]">
          <div className="space-y-4">
            <div className="pb-card-head">
              <h3>
                <Crown className="h-4 w-4" />
                حرفه‌ای (<Bdi>Pro</Bdi>)
              </h3>
              <StatusBadge tone="accent">پیشنهادی</StatusBadge>
            </div>
            <div className="text-2xl font-black text-[var(--accent-ink)]">به‌زودی</div>
            <FeatureList items={PRO_FEATURES} pro />
          </div>
          <AmberButton
            onClick={() =>
              showToast('قیمت و پرداخت اشتراک Pro به‌زودی اعلام می‌شود؛ هم‌اکنون رایگان تست کنید.', 'info')
            }
            className="w-full"
          >
            اطلاع از زمان عرضه‌ی Pro
          </AmberButton>
        </GlassCard>
      </div>
    </div>
  );
}
