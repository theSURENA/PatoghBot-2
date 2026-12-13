import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BookOpen, Flame, RefreshCw, Sparkles, X } from 'lucide-react';
import { usePatogh } from '../../context/PatoghContext';

const HAFEZ_OMENS: Array<{
  title: string;
  couplet: string;
  meaning: string;
}> = [
  {
    title: 'ستاره‌ی بخت بیدار',
    couplet: 'ستاره‌ای بدرخشید و ماه مجلس شد / دل رمیده‌ی ما را رفیق و مونس شد',
    meaning:
      'شب و جریان استریم امشب با حضور همراهان صمیمی روشن می‌شود؛ نیتت برای شروع پروژه‌ی تازه کاملاً مبارک است.',
  },
  {
    title: 'پیام خوش بهار در دل زمستان',
    couplet: 'یوسف گم‌گشته بازآید به کنعان غم مخور / کلبه احزان شود روزی گلستان غم مخور',
    meaning:
      'اگر خستگی یا چالشی در مسیر ساخت محتوا داشته‌ای، به‌زودی ثمره‌اش را با رشد جامعه و انرژی خوب چت می‌بینی.',
  },
  {
    title: 'فراغت و همدلی پاتوق',
    couplet: 'درخت دوستی بنشان که کام دل به بار آرد / نهال دشمنی برکن که رنج بی‌شمار آرد',
    meaning:
      'صمیمیت با مخاطبان و هم‌تیمی‌ها بهترین سرمایه‌ی توست؛ امشب وقت قدردانی از رفقای قدیمی پاتوق است.',
  },
  {
    title: 'روشنی چراغ شب یلدا',
    couplet: 'شب تاریک و بیم موج و گردابی چنین هایل / کجا دانند حال ما سبکباران ساحل‌ها',
    meaning:
      'پشتکار تو در شب‌های طولانی تفاوت اصلی را می‌سازد؛ با آرامش و تمرکز ادامه بده که نتیجه‌ی درخشان نزدیک است.',
  },
  {
    title: 'مژده‌ی گشایش و لبخند',
    couplet: 'بیا تا گل برافشانیم و می در ساغر اندازیم / فلک را سقف بشکافیم و طرحی نو دراندازیم',
    meaning:
      'ایده‌ی تازه‌ای که در ذهن داری زمان اجرایش رسیده؛ از امتحان کردن سبک جدید در استریم نترس.',
  },
];

const SEEDS = [
  { id: 1, left: '6%', delay: 0, duration: 9, size: 7 },
  { id: 2, left: '19%', delay: 2.1, duration: 11, size: 6 },
  { id: 3, left: '34%', delay: 4.5, duration: 10, size: 8 },
  { id: 4, left: '62%', delay: 1.4, duration: 12, size: 6 },
  { id: 5, left: '78%', delay: 3.3, duration: 9.5, size: 7 },
  { id: 6, left: '91%', delay: 0.7, duration: 10.5, size: 6 },
];

export function YaldaAtmosphere() {
  const { yaldaEnabled, page } = usePatogh();
  const [falOpen, setFalOpen] = useState(false);
  const [falIdx, setFalIdx] = useState(0);

  const currentOmen = useMemo(() => HAFEZ_OMENS[falIdx % HAFEZ_OMENS.length], [falIdx]);

  if (!yaldaEnabled || page === 'obs-monitor' || page === 'raffle-overlay') {
    return null;
  }

  const drawNewOmen = () => {
    setFalIdx((prev) => (prev + 1 + Math.floor(Math.random() * 2)) % HAFEZ_OMENS.length);
  };

  return (
    <>
      {/* Gentle non-intrusive Yalda pomegranate seeds & corner motif layer */}
      <div
        className="pointer-events-none fixed inset-0 z-10 overflow-hidden"
        aria-hidden="true"
      >
        {/* Subtle ruby-amber glow at top corner */}
        <div
          className="absolute -top-24 -right-24 w-80 h-80 rounded-full opacity-20 blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(225,29,72,0.55) 0%, rgba(245,181,68,0.22) 55%, transparent 75%)',
          }}
        />

        {/* Floating pomegranate ruby seeds */}
        {SEEDS.map((s) => (
          <motion.span
            key={s.id}
            initial={{ y: -24, opacity: 0 }}
            animate={{
              y: ['0vh', '104vh'],
              opacity: [0, 0.55, 0.45, 0],
              rotate: [0, 120, 260],
            }}
            transition={{
              duration: s.duration,
              delay: s.delay,
              repeat: Infinity,
              ease: 'linear',
            }}
            className="absolute -top-4 rounded-full"
            style={{
              left: s.left,
              width: `${s.size}px`,
              height: `${s.size + 2}px`,
              background: 'linear-gradient(135deg, #FB7185 0%, #BE123C 100%)',
              boxShadow: '0 0 8px rgba(244, 63, 94, 0.45)',
            }}
          />
        ))}

        {/* Top-left delicate Yalda emblem (Pomegranate + Watermelon + Candlelight) */}
        <motion.div
          animate={{ y: [0, -4, 0] }}
          transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
          className="hidden sm:flex fixed top-20 left-5 items-center gap-2 px-3 py-1.5 rounded-full bg-[#2a0a16]/70 backdrop-blur-md border border-rose-500/35 text-[11px] text-rose-100 shadow-lg"
        >
          <span className="text-sm leading-none">🍎</span>
          <span className="font-bold">شب یلدای پاتوق</span>
          <span className="text-sm leading-none">🍉</span>
          <span className="inline-flex items-center text-[#FFC966]">
            <Flame className="w-3.5 h-3.5" />
          </span>
        </motion.div>
      </div>

      {/* Collapsible Hafez Omen & Korsi corner button */}
      <div className="fixed bottom-[76px] lg:bottom-6 right-3 sm:right-6 z-30">
        {!falOpen ? (
          <button
            type="button"
            onClick={() => setFalOpen(true)}
            className="px-3.5 py-2 rounded-full bg-[#360d1c]/85 hover:bg-[#491226]/95 backdrop-blur-xl border border-rose-400/40 text-rose-100 text-xs font-bold inline-flex items-center gap-2 shadow-[0_12px_30px_-8px_rgba(225,29,72,0.5)] transition-transform hover:-translate-y-0.5"
          >
            <span className="text-sm leading-none">🪔</span>
            <span className="hidden sm:inline">فال حافظ یلدا</span>
            <span className="sm:hidden">فال یلدا</span>
          </button>
        ) : null}
      </div>

      {/* Blurred Glass Modal for Hafez Omen & Korsi */}
      <AnimatePresence>
        {falOpen && (
          <div
            className="fixed inset-0 z-50 bg-[#12060c]/65 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setFalOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl bg-[#1f0a14]/92 backdrop-blur-2xl border border-rose-400/35 p-5 space-y-4 shadow-2xl text-[#FCE7F3]"
              role="dialog"
              aria-label="فال حافظ شب یلدا"
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-rose-300/15">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-2xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center text-lg">
                    🪔
                  </span>
                  <div>
                    <div className="text-sm font-black text-rose-100 inline-flex items-center gap-1.5">
                      <span>کُرسی و فال حافظ یلدا</span>
                      <Sparkles className="w-3.5 h-3.5 text-[#FFC966]" />
                    </div>
                    <div className="text-[11px] text-rose-200/75">
                      نیت کنید و یک غزل یلدایی بخوانید
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setFalOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
                  aria-label="بستن فال حافظ"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-2xl bg-black/25 border border-rose-300/20 p-4 space-y-3 text-center">
                <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-rose-500/20 text-[#FFC966] text-[11px] font-bold">
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>{currentOmen.title}</span>
                </div>
                <p className="text-sm sm:text-base font-bold leading-8 text-white">
                  «{currentOmen.couplet}»
                </p>
                <p className="text-xs leading-6 text-rose-100/85 border-t border-white/10 pt-2.5">
                  {currentOmen.meaning}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="inline-flex items-center gap-1.5 text-rose-200/80 text-[11px]">
                  <span>🍉</span>
                  <span>انار و شمع یلدا روشن است</span>
                </div>
                <button
                  type="button"
                  onClick={drawNewOmen}
                  className="amber-cta px-4 py-2 rounded-full text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  فال دوباره
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
