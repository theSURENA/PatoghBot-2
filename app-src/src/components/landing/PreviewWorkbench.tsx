import React, { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
} from 'motion/react';
import {
  ArrowUp,
  Check,
  Coins,
  Heart,
  MessageSquare,
  Pin,
  Play,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import { formatFaNumber } from '../../utils/formatters';

type WorkbenchTab = 'chat' | 'donation' | 'rewards';

interface SampleMessage {
  id: string;
  sender: string;
  role: string;
  text: string;
  isStreamer?: boolean;
  pinned?: boolean;
}

const INITIAL_MESSAGES: SampleMessage[] = [
  { id: 'm1', sender: 'بیننده ۱', role: 'دنبال‌کننده', text: 'درود! امشب چه بازی‌ای قراره بریم؟' },
  { id: 'm2', sender: 'همراه کانال', role: 'پرسش پین‌شدنی', text: 'میشه صدای میکروفون رو کمی بالاتر ببری؟' },
  { id: 'm3', sender: 'بیننده ۲', role: 'عضو پاتوق', text: 'تصویر خیلی تمیز شده، خسته نباشی.' },
];

const SAMPLE_REWARDS = [
  { id: 'cheer', label: 'تشویق صوتی', cost: 500, outcome: 'پخش افکت تشویق و ثبت در چت' },
  { id: 'water', label: 'یادآور آب', cost: 300, outcome: 'یادآور کوتاه روی اتاق کنترل' },
  { id: 'highlight', label: 'پیام ویژه', cost: 800, outcome: 'نمایش برجستهٔ پیام در صف چت' },
];

const TABS: { id: WorkbenchTab; label: string; desc: string; icon: typeof MessageSquare }[] = [
  { id: 'chat', label: 'چت زنده', desc: 'پین کردن سؤال مهم و پاسخ سریع', icon: MessageSquare },
  { id: 'donation', label: 'هدف دونیت', desc: 'دونوفا و ریمیت روی یک نوار واحد', icon: Heart },
  { id: 'rewards', label: 'چنل‌پوینت', desc: 'اجرای زنجیرهٔ صدا و پیام خودکار', icon: Coins },
];

const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const GOAL_TARGET = 1_000_000;

function playGentleChime(): AudioContext | undefined {
  if (typeof window === 'undefined' || !window.AudioContext) return undefined;
  const ctx = new AudioContext();
  [523.25, 659.25, 783.99].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime + i * 0.09;
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.04, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.42);
  });
  return ctx;
}

function ChatTab() {
  const [messages, setMessages] = useState<SampleMessage[]>(INITIAL_MESSAGES);
  const [draft, setDraft] = useState('');

  const sorted = [...messages].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));

  function togglePin(id: string) {
    setMessages((prev) =>
      prev.map((m) => (m.id === id ? { ...m, pinned: !m.pinned } : { ...m, pinned: false }))
    );
  }

  function sendSample(e: React.FormEvent) {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    setMessages((prev) => [
      ...prev.slice(-2),
      {
        id: `m-${Date.now()}`,
        sender: 'اتاق کنترل',
        role: 'استریمر',
        text: clean,
        isStreamer: true,
      },
    ]);
    setDraft('');
  }

  return (
    <div className="lp-wb-panel">
      <div className="lp-wb-panel-head">
        <h3>گفت‌وگوی زنده</h3>
        <span className="lp-wb-meta tabular-nums">{formatFaNumber(messages.length)} پیام</span>
      </div>

      <ul className="lp-wb-list">
        <AnimatePresence initial={false}>
          {sorted.map((msg) => (
            <motion.li
              key={msg.id}
              layout
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ layout: { type: 'spring', stiffness: 400, damping: 34 }, duration: 0.24, ease: EASE }}
              className={`lp-wb-msg ${msg.pinned ? 'is-pinned' : ''} ${msg.isStreamer ? 'is-owner' : ''}`}
            >
              <div className="lp-wb-msg-body">
                <div className="lp-wb-msg-meta">
                  <strong>{msg.sender}</strong>
                  <span aria-hidden="true">·</span>
                  <span>{msg.pinned ? 'پین‌شده' : msg.role}</span>
                </div>
                <p>{msg.text}</p>
              </div>
              <button
                type="button"
                className="lp-wb-pin-btn"
                aria-pressed={!!msg.pinned}
                aria-label={msg.pinned ? 'برداشتن پین پیام' : 'پین کردن پیام'}
                onClick={() => togglePin(msg.id)}
              >
                <Pin size={14} fill={msg.pinned ? 'currentColor' : 'none'} />
              </button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>

      <form className="lp-wb-compose" onSubmit={sendSample}>
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="پیام آزمایشی بنویس..."
          maxLength={120}
          aria-label="پیام آزمایشی در چت"
        />
        <button type="submit" disabled={!draft.trim()} aria-label="ارسال پیام آزمایشی">
          <ArrowUp size={15} />
          <span>ارسال</span>
        </button>
      </form>
    </div>
  );
}

function DonationTab() {
  const [raised, setRaised] = useState(650_000);
  const [provider, setProvider] = useState<'دونوفا' | 'ریمیت'>('دونوفا');
  const [latest, setLatest] = useState({ id: 1, amount: 150_000, source: 'دونوفا', note: 'برای میکروفون جدید' });

  const pct = Math.min(100, Math.round((raised / GOAL_TARGET) * 100));

  function addDonation(amount: number) {
    setRaised((prev) => Math.min(GOAL_TARGET, prev + amount));
    setLatest({ id: Date.now(), amount, source: provider, note: 'حمایت آزمایشی ثبت شد' });
  }

  function reset() {
    setRaised(650_000);
    setLatest({ id: 1, amount: 150_000, source: 'دونوفا', note: 'برای میکروفون جدید' });
  }

  return (
    <div className="lp-wb-panel">
      <div className="lp-wb-panel-head">
        <h3>هدف میکروفون استودیو</h3>
        <strong className="lp-wb-percent tabular-nums" aria-live="polite">
          {formatFaNumber(pct)}٪
        </strong>
      </div>

      <div className="lp-wb-progress-wrap">
        <div className="lp-wb-progress-track" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <motion.div
            className="lp-wb-progress-fill"
            initial={false}
            animate={{ scaleX: pct / 100 }}
            transition={{ type: 'spring', stiffness: 190, damping: 28 }}
          />
        </div>
        <div className="lp-wb-progress-labels tabular-nums">
          <span>{formatFaNumber(raised)} تومان</span>
          <span>از {formatFaNumber(GOAL_TARGET)} تومان</span>
        </div>
      </div>

      <div className="lp-wb-controls-row">
        <div className="lp-wb-seg pb-segmented" role="group" aria-label="انتخاب درگاه آزمایشی">
          {(['دونوفا', 'ریمیت'] as const).map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={provider === name}
              onClick={() => setProvider(name)}
            >
              {provider === name && (
                <motion.span
                  layoutId="lp-provider-pill"
                  className="lp-wb-seg-bg"
                  transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                />
              )}
              <span className="relative z-10">{name}</span>
            </button>
          ))}
        </div>

        <div className="lp-wb-donate-actions">
          <button
            type="button"
            className="lp-wb-action-btn"
            disabled={raised >= GOAL_TARGET}
            onClick={() => addDonation(100_000)}
          >
            <Heart size={14} />
            <span>+{formatFaNumber(100_000)}</span>
          </button>
          <button type="button" className="lp-wb-ghost-btn" onClick={reset} aria-label="بازنشانی هدف">
            <RotateCcw size={14} />
          </button>
        </div>
      </div>

      <div className="lp-wb-feed">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={latest.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: EASE }}
            className="lp-wb-feed-row"
          >
            <div>
              <span className="lp-wb-feed-src">{latest.source}</span>
              <span aria-hidden="true"> · </span>
              <span>{latest.note}</span>
            </div>
            <strong className="tabular-nums">{formatFaNumber(latest.amount)} تومان</strong>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

function RewardsTab() {
  const [selectedId, setSelectedId] = useState(SAMPLE_REWARDS[0].id);
  const [phase, setPhase] = useState<'idle' | 'deduct' | 'play' | 'done'>('idle');
  const audioRef = useRef<AudioContext | undefined>(undefined);
  const shouldReduceMotion = useReducedMotion();

  const selected = SAMPLE_REWARDS.find((r) => r.id === selectedId) ?? SAMPLE_REWARDS[0];

  useEffect(() => {
    if (phase === 'idle' || phase === 'done') return;
    const next = phase === 'deduct' ? 'play' : 'done';
    const timer = window.setTimeout(() => setPhase(next), 680);
    return () => window.clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    return () => {
      void audioRef.current?.close();
    };
  }, []);

  function runReward() {
    setPhase('deduct');
    try {
      audioRef.current?.close();
      audioRef.current = playGentleChime();
    } catch {
      /* Audio context may be blocked inside embedded previews. */
    }
  }

  const steps = [
    { key: 'deduct', label: 'کسر سکه' },
    { key: 'play', label: 'اجرای افکت' },
    { key: 'done', label: 'ثبت در چت' },
  ] as const;

  const activeStepIndex = phase === 'idle' ? -1 : phase === 'deduct' ? 0 : phase === 'play' ? 1 : 2;

  return (
    <div className="lp-wb-panel">
      <div className="lp-wb-panel-head">
        <h3>زنجیرهٔ چنل‌پوینت</h3>
        <span className="lp-wb-meta tabular-nums">{formatFaNumber(selected.cost)} سکه</span>
      </div>

      <div className="lp-wb-reward-choices" role="group" aria-label="انتخاب پاداش آزمایشی">
        {SAMPLE_REWARDS.map((reward) => (
          <button
            key={reward.id}
            type="button"
            aria-pressed={reward.id === selectedId}
            onClick={() => {
              setSelectedId(reward.id);
              setPhase('idle');
            }}
          >
            <span>{reward.label}</span>
            <span className="tabular-nums lp-wb-reward-cost">{formatFaNumber(reward.cost)}</span>
          </button>
        ))}
      </div>

      <div className="lp-wb-chain">
        {steps.map((step, i) => {
          const reached = activeStepIndex >= i;
          return (
            <div key={step.key} className={`lp-wb-chain-step ${reached ? 'is-active' : ''}`}>
              <span className="lp-wb-chain-num tabular-nums">
                {reached ? <Check size={12} /> : formatFaNumber(i + 1)}
              </span>
              <span>{step.label}</span>
            </div>
          );
        })}
      </div>

      <div className="lp-wb-reward-footer">
        <div className="lp-wb-wave" aria-hidden="true">
          {[8, 15, 10, 20, 13, 18, 9, 16, 12, 19].map((h, i) => (
            <motion.i
              key={i}
              animate={
                !shouldReduceMotion && (phase === 'deduct' || phase === 'play')
                  ? { scaleY: [0.35, 1, 0.25, 0.85, 0.35] }
                  : { scaleY: phase === 'done' ? 0.55 : 0.3 }
              }
              transition={
                !shouldReduceMotion && (phase === 'deduct' || phase === 'play')
                  ? { duration: 0.6, repeat: Infinity, delay: i * 0.045, ease: 'easeInOut' }
                  : { duration: 0.22 }
              }
              style={{ height: h }}
            />
          ))}
        </div>

        <button
          type="button"
          className="lp-wb-action-btn"
          disabled={phase === 'deduct' || phase === 'play'}
          onClick={runReward}
        >
          {phase === 'done' ? <RotateCcw size={14} /> : <Play size={14} />}
          <span>{phase === 'done' ? 'تکرار' : 'اجرای پاداش'}</span>
          <Volume2 size={13} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function PreviewWorkbench() {
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('chat');
  const shouldReduceMotion = useReducedMotion();
  const frameRef = useRef<HTMLDivElement>(null);

  const spotX = useMotionValue(50);
  const spotY = useMotionValue(20);
  const spotlight = useMotionTemplate`radial-gradient(420px circle at ${spotX}% ${spotY}%, rgba(245, 181, 68, 0.085), transparent 65%)`;

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (shouldReduceMotion || e.pointerType !== 'mouse' || !frameRef.current) return;
    const rect = frameRef.current.getBoundingClientRect();
    spotX.set(((e.clientX - rect.left) / rect.width) * 100);
    spotY.set(((e.clientY - rect.top) / rect.height) * 100);
  }

  return (
    <section className="lp-section" id="lp-preview" aria-labelledby="lp-preview-title" tabIndex={-1}>
      <div className="lp-wb-layout">
        {/* Right column (RTL Start): Heading + vertical sleek tab switcher */}
        <motion.div
          className="lp-wb-aside"
          initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.48, ease: EASE }}
        >
          <p className="lp-eyebrow">پیش‌نمایش تعاملی</p>
          <h2 id="lp-preview-title">قبل از ورود، امتحانش کن.</h2>
          <p className="lp-section-sub lp-wb-aside-sub">
            این محیط نمایشی به کانال واقعی وصل نیست؛ همین‌جا اجزای اصلی اتاق کنترل را لمس کن.
          </p>

          <div className="lp-tab-stack" role="tablist" aria-label="بخش‌های اتاق کنترل">
            {TABS.map(({ id, label, desc, icon: Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`lp-stack-tab ${isActive ? 'is-active' : ''}`}
                  onClick={() => setActiveTab(id)}
                >
                  {isActive && (
                    <motion.span
                      layoutId="lp-workbench-rail"
                      className="lp-stack-tab-bg"
                      transition={{ type: 'spring', stiffness: 400, damping: 34 }}
                    />
                  )}
                  <span className="lp-stack-tab-icon relative z-10" aria-hidden="true">
                    <Icon size={16} />
                  </span>
                  <span className="lp-stack-tab-text relative z-10">
                    <strong>{label}</strong>
                    <small>{desc}</small>
                  </span>
                </button>
              );
            })}
          </div>
        </motion.div>

        {/* Left column (RTL End): Crisp compact interactive surface */}
        <motion.div
          ref={frameRef}
          className="lp-wb-frame"
          onPointerMove={handlePointerMove}
          initial={shouldReduceMotion ? false : { opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.52, delay: 0.05, ease: EASE }}
        >
          {!shouldReduceMotion && (
            <motion.div className="lp-wb-spotlight" aria-hidden="true" style={{ background: spotlight }} />
          )}

          <div className="lp-wb-chrome">
            <span>اتاق کنترل · محیط آزمایشی</span>
            <span className="lp-wb-chrome-note">کاملاً فارسی و سریع</span>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={shouldReduceMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: EASE }}
            >
              {activeTab === 'chat' && <ChatTab />}
              {activeTab === 'donation' && <DonationTab />}
              {activeTab === 'rewards' && <RewardsTab />}
            </motion.div>
          </AnimatePresence>
        </motion.div>
      </div>
    </section>
  );
}
