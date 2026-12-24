import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart2,
  Check,
  Copy,
  ExternalLink,
  Gift,
  History,
  MonitorPlay,
  Plus,
  RefreshCw,
  Scale,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { usePatogh } from '../context/PatoghContext';
import type { RaffleWeightMode } from '../types/patogh';
import {
  buildRaffleOverlayUrl,
  calculatePollPercentages,
  formatFaNumber,
} from '../utils/formatters';
import { Bdi } from '../components/ui/Bdi';
import { SwitchToggle } from '../components/ui/SwitchToggle';
import { AmberButton, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';
import { RouletteWheelVisual } from './RaffleOverlayPage';

const WEIGHT_MODE_LABELS: Record<RaffleWeightMode, { label: string; hint: string }> = {
  equal: {
    label: 'شانس مساوی',
    hint: 'همه‌ی شرکت‌کننده‌ها شانس کاملاً برابر دارند',
  },
  'sub-2x': {
    label: '۲ برابری ساب و ماد',
    hint: 'ساب‌اسکرایبرها و مدیران شانس دو برابر دریافت می‌کنند',
  },
  points: {
    label: 'بر اساس سکه تماشا',
    hint: 'شانس بر اساس سکه کسب‌شده در کانال وزن‌دهی می‌شود',
  },
};

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  return new Ctor();
}

export function RafflePollPage() {
  useEffect(()=>{
    const frame=requestAnimationFrame(()=>{
      try {
        const poll=sessionStorage.getItem('pb-raffle-target')==='poll';
        sessionStorage.removeItem('pb-raffle-target');
        if(poll){
          const title=document.getElementById('pb-poll-title');
          title?.focus({preventScroll:true});
          title?.scrollIntoView({block:'start'});
        }
      } catch { /* storage may be disabled */ }
    });
    return ()=>cancelAnimationFrame(frame);
  },[]);
  const {
    session, raffle,
    leaderboard,
    startRaffle,
    updateRaffleConfig,
    addDemoRaffleEntry,
    drawRaffleWinner,
    closeRaffle,
    regenerateRaffleToken,
    clearRaffleHistory,
    setPage,
    showToast,
    poll,
    createPoll,
    votePollOption,
    closePoll,
  } = usePatogh();

  const [prizeInput, setPrizeInput] = useState(raffle.prize);
  const [keywordInput, setKeywordInput] = useState(raffle.keyword);
  const [demoEntry, setDemoEntry] = useState('');
  const [spinning, setSpinning] = useState(false);
  const [wheelAngle, setWheelAngle] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [stageCelebrationOpen, setStageCelebrationOpen] = useState(false);
  const [copiedOverlayUrl, setCopiedOverlayUrl] = useState(false);
  const [spinLeft, setSpinLeft] = useState(0);

  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptsRaw, setPollOptsRaw] = useState('Counter-Strike 2\nValorant\nگپ‌وگفت');

  const spinTimersRef = useRef<number[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    setPrizeInput(raffle.prize);
  }, [raffle.prize]);

  useEffect(() => {
    setKeywordInput(raffle.keyword);
  }, [raffle.keyword]);

  useEffect(() => {
    return () => {
      spinTimersRef.current.forEach((id) => window.clearTimeout(id));
      spinTimersRef.current = [];
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  const ensureAudioCtx = () => {
    if (!soundEnabled) return null;
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = getAudioContext();
      }
      if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
        void audioCtxRef.current.resume().catch(() => {});
      }
      return audioCtxRef.current;
    } catch {
      return null;
    }
  };

  const playWheelTick = (pitchFactor: number) => {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520 + pitchFactor * 260, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.045);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.055);
    } catch {
      // Ignore Web Audio blocks
    }
  };

  const playWinnerFanfare = () => {
    const ctx = ensureAudioCtx();
    if (!ctx) return;
    try {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const start = ctx.currentTime + idx * 0.095;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.11, start + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.42);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.45);
      });
    } catch {
      // Ignore Web Audio blocks
    }
  };

  const pollWithPercent = useMemo(() => calculatePollPercentages(poll.options), [poll.options]);
  const totalVotes = useMemo(
    () => poll.options.reduce((acc, o) => acc + o.votes, 0),
    [poll.options]
  );

  const previouslyWonSet = useMemo(
    () => new Set(raffle.winnerHistory.map((h) => h.username)),
    [raffle.winnerHistory]
  );

  const eligiblePool = useMemo(() => {
    const filtered = raffle.excludePreviousWinners
      ? raffle.entries.filter((entry) => !previouslyWonSet.has(entry))
      : [...raffle.entries];
    return filtered;
  }, [previouslyWonSet, raffle.entries, raffle.excludePreviousWinners]);

  const entryStats = useMemo(() => {
    const weights = raffle.entries.map((user) => {
      const excluded = raffle.excludePreviousWinners && previouslyWonSet.has(user);
      if (excluded) {
        return { user, weight: 0, excluded: true };
      }
      if (raffle.weightingMode === 'sub-2x') {
        return { user, weight: raffle.entryWeights?.[user] || 1, excluded: false };
      }
      if (raffle.weightingMode === 'points') {
        const found = leaderboard.find((l) => l.username === user);
        return {
          user,
          weight: found ? Math.max(1, Math.round(found.points / 3000)) : 1,
          excluded: false,
        };
      }
      return { user, weight: 1, excluded: false };
    });

    const totalWeight = weights.reduce((acc, item) => acc + item.weight, 0);
    return weights.map((item) => ({
      ...item,
      chancePercent: totalWeight > 0 ? Math.round((item.weight / totalWeight) * 100) : 0,
    }));
  }, [eligiblePool.length, leaderboard, previouslyWonSet, raffle.entries, raffle.entryWeights, raffle.excludePreviousWinners, raffle.weightingMode]);

  const obsOverlayUrl = useMemo(() => {
    const origin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'https://patoghbot.ir';
    return buildRaffleOverlayUrl(origin, raffle.obsOverlayToken, 'amber-glass');
  }, [raffle.obsOverlayToken]);

  const handleCopyOverlayUrl = async () => {
    try {
      await navigator.clipboard.writeText(obsOverlayUrl);
      setCopiedOverlayUrl(true);
      showToast('لینک گردونه‌ی OBS کپی شد.', 'success');
      window.setTimeout(() => setCopiedOverlayUrl(false), 1800);
    } catch {
      showToast('امکان کپی خودکار نبود؛ لینک را به صورت دستی کپی کنید.', 'info');
    }
  };

  const scheduleSpinTicks = (durationMs: number) => {
    spinTimersRef.current.forEach((id) => window.clearTimeout(id));
    spinTimersRef.current = [];
    if (!soundEnabled) return;

    let elapsed = 80;
    let step = 0;
    while (elapsed < durationMs - 120) {
      const progress = elapsed / durationMs;
      const interval = Math.round(68 + progress * progress * 310);
      const t = elapsed;
      const timerId = window.setTimeout(() => {
        playWheelTick(1 - progress);
      }, t);
      spinTimersRef.current.push(timerId);
      elapsed += interval;
      step += 1;
      if (step > 90) break;
    }
  };

  const handleSpinDraw = async () => {
    if (raffle.entries.length === 0 || spinning) return;
    if (eligiblePool.length === 0) {
      showToast('همهٔ شرکت‌کننده‌ها قبلاً برنده شده‌اند.', 'error');
      return;
    }

    // Select weighted winners beforehand so the wheel lands accurately on the primary winner
    const pool = [...eligiblePool];
    const targetCount = Math.min(Math.max(1, raffle.winnerCount), pool.length);
    const remaining = [...pool];
    const picked: string[] = [];

    if (!session.isDemo) {
      setSpinning(true);
      const winner = await drawRaffleWinner();
      if (!winner) { setSpinning(false); return; }
      picked.push(winner);
    }
    for (let i = 0; session.isDemo && i < targetCount && remaining.length > 0; i += 1) {
      const weights = remaining.map((user) => {
        if (raffle.weightingMode === 'sub-2x') {
          return raffle.entryWeights?.[user] || 1;
        }
        if (raffle.weightingMode === 'points') {
          const found = leaderboard.find((l) => l.username === user);
          return found ? Math.max(1, Math.round(found.points / 3000)) : 1;
        }
        return 1;
      });
      const totalWeight = weights.reduce((a, b) => a + b, 0);
      let roll = Math.random() * totalWeight;
      let chosenIdx = 0;
      for (let j = 0; j < remaining.length; j += 1) {
        roll -= weights[j];
        if (roll <= 0) {
          chosenIdx = j;
          break;
        }
      }
      picked.push(remaining[chosenIdx]);
      remaining.splice(chosenIdx, 1);
    }

    const primaryWinner = picked[0];
    const sliceIndex = Math.max(0, raffle.entries.indexOf(primaryWinner));
    const sliceDeg = 360 / raffle.entries.length;
    const sliceCenterClockwise = sliceIndex * sliceDeg + sliceDeg / 2;
    const desiredMod = (360 - (sliceCenterClockwise % 360)) % 360;
    const currentMod = ((wheelAngle % 360) + 360) % 360;
    const deltaMod = (desiredMod - currentMod + 360) % 360;
    const jitter = (Math.random() - 0.5) * Math.min(10, sliceDeg * 0.35);
    const durationSec = Math.min(15, Math.max(2, raffle.spinDurationSec || 5));
    const nextAngle = wheelAngle + Math.max(3, durationSec) * 360 + deltaMod + jitter;

    setStageCelebrationOpen(false);
    setSpinning(true);
    setSpinLeft(durationSec);
    const countdown = window.setInterval(() => setSpinLeft((v) => Math.max(0, v - 1)), 1000);
    spinTimersRef.current.push(countdown);
    setWheelAngle(nextAngle);
    scheduleSpinTicks(durationSec * 1000);

    const finishTimer = window.setTimeout(() => {
      window.clearInterval(countdown);
      setSpinLeft(0);
      if (session.isDemo) void drawRaffleWinner(picked);
      setSpinning(false);
      setStageCelebrationOpen(true);
      playWinnerFanfare();
    }, durationSec * 1000 + 80);

    spinTimersRef.current.push(finishTimer);
  };

  const handleCreatePoll = async (e: React.FormEvent) => {
    e.preventDefault();
    const opts = pollOptsRaw
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (await createPoll(pollQuestion, opts)) setPollQuestion('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3 items-center"><GlassButton onClick={() => window.open('/app/#/raffle-overlay','_blank','noopener')}>گردونه در تب جدا ↗</GlassButton>
      <span className="text-sm">برای ورود، فقط خود کلیدواژه را بدون ! در چت بفرستید؛ مثلاً «{raffle.keyword}».</span></div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Roulette Raffle Stage & Controls */}
        <div className="lg:col-span-7 space-y-6">
          <GlassCard className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                  <Gift className="w-4 h-4 text-[var(--accent-ink)]" />
                  قرعه‌کشی زنده با گردونه‌ی شانس
                </h2>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                    raffle.active
                      ? 'bg-[var(--success-soft)] text-[var(--success)] border border-[var(--success-border)]'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                  }`}
                >
                  {raffle.active ? 'باز در چت' : 'پایان‌یافته'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setSoundEnabled((prev) => !prev)}
                className="glass-btn px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {soundEnabled ? (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
                    صدای گردونه روشن
                  </>
                ) : (
                  <>
                    <VolumeX className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                    بی‌صدا
                  </>
                )}
              </button>
            </div>

            {/* Roulette Wheel Stage */}
            <div className="glass-panel rounded-2xl p-5 sm:p-6 flex flex-col items-center gap-4 relative overflow-hidden">
              <RouletteWheelVisual
                entries={raffle.entries}
                rotationDeg={wheelAngle}
                spinning={spinning}
                sizePx={272}
                winner={spinning ? null : raffle.winner}
                prize={raffle.prize}
                durationSec={raffle.spinDurationSec}
              />
              {spinning && (
                <div className="w-full max-w-sm space-y-1.5" role="status" aria-label="پیشرفت چرخش گردونه">
                  <div className="flex justify-between text-[11px] font-bold text-[var(--accent-ink)]">
                    <span>گردونه در حال چرخش…</span><span className="tabular-nums">{formatFaNumber(spinLeft)} ثانیه</span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                    <div className="h-full rounded-full bg-gradient-to-l from-[#FFC966] via-[#F5B544] to-[#8B7CF6] transition-all duration-1000 ease-linear"
                      style={{ width: `${Math.max(0, Math.min(100, (1 - spinLeft / Math.max(1, raffle.spinDurationSec)) * 100))}%` }} />
                  </div>
                </div>
              )}

              {/* Multi-winner & On-stage celebration reveal */}
              <AnimatePresence>
                {stageCelebrationOpen && raffle.lastWinners.length > 0 && !spinning && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.94, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    className="w-full rounded-2xl border border-[#F5B544]/55 bg-gradient-to-br from-[#F5B544]/20 via-[#1A1206]/90 to-[#8B7CF6]/15 p-4 text-center shadow-[0_0_36px_rgba(245,181,68,0.2)] space-y-2"
                  >
                    <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#FFC966]">
                      <Trophy className="w-4 h-4" />
                      اعلام برنده‌ی نهایی روی صحنه
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {raffle.lastWinners.map((winnerName, idx) => (
                        <span
                          key={`${winnerName}-${idx}`}
                          className="px-3.5 py-1.5 rounded-xl bg-[#F5B544]/25 border border-[#FFC966]/50 text-sm font-black text-white inline-flex items-center gap-1.5"
                        >
                          <span className="text-[11px] text-[#FFC966] font-bold">
                            #{formatFaNumber(idx + 1)}
                          </span>
                          <Bdi>{winnerName}</Bdi>
                        </span>
                      ))}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)]">
                      جایزه: <span className="font-bold text-[var(--text-primary)]">{raffle.prize}</span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="flex flex-wrap justify-center gap-2.5 w-full pt-1">
                <AmberButton
                  onClick={handleSpinDraw}
                  disabled={spinning || !raffle.active || raffle.entries.length === 0}
                  className="min-w-[210px]"
                >
                  <Sparkles className="w-4 h-4" />
                  {spinning
                    ? 'در حال چرخش گردونه...'
                    : `چرخش گردونه (${formatFaNumber(raffle.winnerCount)} برنده)`}
                </AmberButton>

                {raffle.active && (
                  <GlassButton onClick={closeRaffle} className="text-xs">
                    بستن ثبت‌نام چت
                  </GlassButton>
                )}
              </div>
            </div>

            {/* Start New Raffle + Keyword + Manual Add */}
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--text-muted)] font-semibold">عنوان جایزه</span>
                  <input
                    type="text"
                    value={prizeInput}
                    onChange={(e) => {
                      setPrizeInput(e.target.value);
                      updateRaffleConfig({ prize: e.target.value });
                    }}
                    placeholder="عنوان جایزه"
                    className="glass-input w-full rounded-xl px-3 py-2 text-xs"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--text-muted)] font-semibold">کلیدواژه‌ی ورود در چت</span>
                  <input
                    type="text"
                    value={keywordInput}
                    onChange={(e) => setKeywordInput(e.target.value)}
                    onBlur={() => { const clean = keywordInput.trim().replace(/^[!؟?]/, '').trim() || 'شرکت'; setKeywordInput(clean); updateRaffleConfig({ keyword: clean }); }}
                    placeholder="شرکت (بدون !)"
                    className="glass-input w-full rounded-xl px-3 py-2 text-xs"
                  />
                </label>
              </div>

              <div className="glass-panel rounded-2xl p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold">مدت چرخش گردونه</span>
                  <span className="text-xs font-black text-[var(--accent-ink)] tabular-nums">{formatFaNumber(raffle.spinDurationSec)} ثانیه</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[{v:3,l:'سریع'},{v:5,l:'هیجانی'},{v:8,l:'سینمایی'},{v:12,l:'تعلیقی'}].map((o) => (
                    <button key={o.v} type="button" disabled={spinning}
                      onClick={() => updateRaffleConfig({ spinDurationSec: o.v })}
                      className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold ${raffle.spinDurationSec === o.v ? 'amber-cta' : 'glass-btn'}`}>
                      {o.l} · {formatFaNumber(o.v)} ثانیه
                    </button>
                  ))}
                </div>
                <input type="range" min={2} max={15} step={1} value={raffle.spinDurationSec} disabled={spinning}
                  aria-label="مدت چرخش گردونه به ثانیه"
                  onChange={(e) => updateRaffleConfig({ spinDurationSec: Number(e.target.value) })}
                  className="w-full accent-[#F5B544]" />
                <p className="text-[11px] text-[var(--text-muted)]">در دور بعدی و در نمای جدا/OBS همین مدت اعمال می‌شود؛ چرخش طولانی‌تر تعلیق را بیشتر می‌کند.</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <GlassButton
                  onClick={() => {
                    setStageCelebrationOpen(false);
                    startRaffle(prizeInput, keywordInput);
                  }}
                  className="w-full text-xs"
                >
                  شروع دور جدید قرعه‌کشی
                </GlassButton>

                 {session.isDemo && (<>
                 <div className="flex gap-2">
                  <input
                    type="text"
                    value={demoEntry}
                    onChange={(e) => setDemoEntry(e.target.value)}
                    placeholder="نام کاربری شرکت‌کننده"
                    dir="ltr"
                    className="glass-input flex-1 rounded-xl px-3 py-2 text-xs text-left min-w-0"
                  />
                  <GlassButton
                    onClick={() => {
                      addDemoRaffleEntry(demoEntry);
                      setDemoEntry('');
                    }}
                    className="min-h-[36px] text-xs shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    افزودن
                  </GlassButton>
                </div>
          </>)}
              </div>

              <p className="text-[11px] text-[var(--text-muted)]">
                بینندگان زمانی که قرعه‌کشی باز باشد، فقط با نوشتن{' '}
                <Bdi mono className="text-[var(--accent-ink)] font-bold">
                  {raffle.keyword}
                </Bdi>{' '}
                (بدون !) در چت خودکار وارد گردونه می‌شوند.
              </p>
            </div>
          </GlassCard>

           <fieldset disabled={raffle.active && !session.isDemo}>
           {/* Raffle Rules: Exclude previous, Multi-winner, Weighted Odds & Entries */}
          <GlassCard className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                <Scale className="w-4 h-4 text-[var(--accent-ink)]" />
                قوانین قرعه‌کشی و وزن‌دهی شانس
              </h3>
              <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                شرکت‌کننده‌ی مجاز: {formatFaNumber(eligiblePool.length)} از {formatFaNumber(raffle.entries.length)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Exclude previous winners */}
              <div className="glass-panel rounded-2xl p-3.5 flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-[var(--text-primary)]">
                    حذف برنده‌ی قبلی در دور بعد
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    افراد برنده در تاریخچه، شانس تکراری نگیرند
                  </div>
                </div>
                <SwitchToggle
                  checked={raffle.excludePreviousWinners}
                  onChange={() =>
                    updateRaffleConfig({ excludePreviousWinners: !raffle.excludePreviousWinners })
                  }
                  label="حذف برنده‌ی قبلی"
                />
              </div>

              {/* Multi-winner count */}
              <div className="glass-panel rounded-2xl p-3.5 flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-[var(--text-primary)]">تعداد برنده‌ها</div>
                  <div className="text-[11px] text-[var(--text-muted)]">انتخاب هم‌زمان ۱ تا ۵ برنده</div>
                </div>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => updateRaffleConfig({ winnerCount: count })}
                      className={`w-7 h-7 rounded-lg text-xs font-extrabold transition-colors tabular-nums ${
                        raffle.winnerCount === count
                          ? 'bg-[var(--accent)] text-[var(--accent-on)]'
                          : 'glass-btn text-[var(--text-secondary)]'
                      }`}
                    >
                      {formatFaNumber(count)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Weighting Modes */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(Object.keys(WEIGHT_MODE_LABELS) as RaffleWeightMode[]).map((mode) => {
                const active = raffle.weightingMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => updateRaffleConfig({ weightingMode: mode })}
                    className={`rounded-xl p-3 text-right border transition-all ${
                      active
                        ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--text-primary)]'
                        : 'glass-panel border-transparent text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="text-xs font-extrabold text-[var(--accent-ink)]">
                      {WEIGHT_MODE_LABELS[mode].label}
                    </div>
                    <div className="text-[10.5px] text-[var(--text-muted)] mt-1 leading-relaxed">
                      {WEIGHT_MODE_LABELS[mode].hint}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Participant Pills */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
                  لیست شرکت‌کننده‌های فعلی
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  {session.isDemo ? 'درصد شانس بر اساس قوانین فعلی' : 'قوانین در شروع هر دور ثبت می‌شوند'}
                </span>
              </div>

              {entryStats.length === 0 ? (
                <div className="glass-panel rounded-xl p-4 text-center text-xs text-[var(--text-muted)]">
                  هنوز شرکت‌کننده‌ای وارد نشده است. با دستور چت یا فرم بالا نفر اضافه کنید.
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {entryStats.map((entry) => (
                    <div
                      key={entry.user}
                      className={`px-3 py-1.5 rounded-xl border text-xs inline-flex items-center gap-2 ${
                        entry.excluded
                          ? 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-muted)] opacity-60 line-through'
                          : 'glass-panel border-[var(--border-subtle)] text-[var(--text-primary)]'
                      }`}
                    >
                      <Bdi className="font-bold">{entry.user}</Bdi>
                      <span className="text-[10.5px] font-bold text-[var(--accent-ink)] tabular-nums">
                        {session.isDemo ? formatFaNumber(entry.chancePercent)+'٪' : ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </GlassCard>
          </fieldset>
        </div>

        {/* Right Column: OBS Overlay Link, Winner History, Live Poll */}
        <div className="lg:col-span-5 space-y-6">
           {session.isDemo && (<>
           {/* OBS Wheel Link Card */}
          <GlassCard className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                <MonitorPlay className="w-4 h-4 text-[var(--accent-ink)]" />
                لینک نمایش گردونه در OBS
              </h3>
              <button
                type="button"
                onClick={() => setPage('raffle-overlay')}
                className="text-xs font-bold text-[var(--accent-ink)] hover:underline inline-flex items-center gap-1"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                پیش‌نمایش صحنه
              </button>
            </div>

            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              این لینک را به عنوان <Bdi className="font-semibold">Browser Source</Bdi> با ابعاد{' '}
              <Bdi className="font-semibold">800×700</Bdi> در OBS اضافه کنید تا گردونه‌ی شانس به شکل
              شفاف روی استریم نمایش داده شود.
            </p>

            <div className="glass-panel rounded-xl p-2.5 flex items-center gap-2">
              <input
                type="text"
                readOnly
                dir="ltr"
                value={obsOverlayUrl}
                className="bg-transparent flex-1 text-[11px] font-mono text-[var(--text-secondary)] outline-none min-w-0"
              />
              <button
                type="button"
                onClick={handleCopyOverlayUrl}
                className="glass-btn px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 shrink-0"
              >
                {copiedOverlayUrl ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[var(--success)]" />
                    کپی شد
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    کپی لینک
                  </>
                )}
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <AmberButton onClick={() => setPage('raffle-overlay')} className="flex-1 text-xs">
                <MonitorPlay className="w-3.5 h-3.5" />
                پیش‌نمایش صحنه‌ی OBS
              </AmberButton>
              <GlassButton onClick={regenerateRaffleToken} className="text-xs">
                <RefreshCw className="w-3.5 h-3.5" />
                تغییر توکن
              </GlassButton>
            </div>
          </GlassCard>

          </>)}
          {/* Winner History */}
          <GlassCard className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                <History className="w-4 h-4 text-[var(--accent-ink)]" />
                تاریخچه‌ی برنده‌ها
              </h3>
              {session.isDemo && raffle.winnerHistory.length > 0 && (
                <button
                  type="button"
                  onClick={clearRaffleHistory}
                  className="text-[11px] text-[var(--danger)] hover:underline inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" />
                  پاک‌سازی تاریخچه
                </button>
              )}
            </div>

            {raffle.winnerHistory.length === 0 ? (
              <div className="glass-panel rounded-xl p-4 text-center text-xs text-[var(--text-muted)]">
                هنوز برنده‌ای در این کانال ثبت نشده است.
              </div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pl-1">
                {raffle.winnerHistory.map((item) => (
                  <div
                    key={item.id}
                    className="glass-panel rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-[var(--text-primary)] flex items-center gap-1.5">
                        <Trophy className="w-3.5 h-3.5 text-[var(--accent-ink)] shrink-0" />
                        <Bdi>{item.username}</Bdi>
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                        {item.prize} · {WEIGHT_MODE_LABELS[item.weightMode]?.label ?? 'شانس مساوی'}
                      </div>
                    </div>
                    <span className="text-[11px] text-[var(--text-secondary)] shrink-0">
                      {item.drawnAt}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </GlassCard>

          {/* Poll Section (Preserved intact) */}
          <GlassCard className="space-y-5">
            <div className="flex items-center justify-between">
              <h2 id="pb-poll-title" tabIndex={-1} className="scroll-mt-28 text-base font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-[var(--accent-ink)]" />
                نظرسنجی زنده‌ی چت (<Bdi>{poll.command}</Bdi>)
              </h2>
              <span className="text-xs text-[var(--text-muted)] tabular-nums">
                مجموع آرا: {formatFaNumber(totalVotes)}
              </span>
            </div>

            <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3.5 space-y-2 text-xs leading-6">
              <p><strong>این نظرسنجی پاتوق است، نه نظرسنجی بومی Kick.</strong> API رسمی Kick برای ساخت یا خواندن نظرسنجی بومی endpoint ندارد؛ پس پاتوق نمی‌تواند آن را از اینجا بسازد و ادعای دیگری هم نمی‌کند. رأی در نظرسنجی پاتوق <strong>هزینهٔ سکه ندارد</strong> و با <Bdi>!رای شماره</Bdi> ثبت می‌شود.</p>
              <p>برای نظرسنجی بومی، استریمر یا مادریتور باید در چت خود Kick بنویسد <Bdi mono className="font-black">/poll</Bdi> تا پنجرهٔ ساخت Kick باز شود؛ حذف زودهنگام آن هم با <Bdi mono className="font-black">/polldelete</Bdi> در همان چت است.</p>
              <div className="flex flex-wrap gap-2 pt-1">
                <GlassButton className="text-[11px]" onClick={async () => { try { await navigator.clipboard.writeText('/poll'); showToast('دستور /poll کپی شد؛ در چت Kick بچسبانید.', 'success'); } catch { showToast('کپی خودکار نشد؛ /poll را دستی در چت Kick بنویسید.', 'info'); } }}>کپی /poll</GlassButton>
                {session.channel && !session.isDemo && (
                  <a className="glass-btn px-3.5 py-2 rounded-full text-[11px] font-bold inline-flex items-center" target="_blank" rel="noreferrer"
                    href={`https://kick.com/${encodeURIComponent(session.channel)}`}>باز کردن چت کانال در Kick ↗</a>
                )}
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-[var(--text-primary)]">{poll.question}</span>
                {poll.active && (
                  <button
                    type="button"
                    onClick={closePoll}
                    className="text-[11px] text-[var(--danger)] hover:underline shrink-0"
                  >
                    پایان نظرسنجی
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                {pollWithPercent.map((opt, idx) => (
                  <div key={opt.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <button
                        type="button"
                        disabled={!session.isDemo} onClick={() => votePollOption(opt.id)}
                        className="font-semibold text-[var(--text-primary)] hover:text-[var(--accent-ink)]"
                      >
                        {formatFaNumber(idx + 1)}. {opt.label} {session.isDemo && '(+۱ رای تست)'}
                      </button>
                      <span className="font-bold text-[var(--accent-ink)] tabular-nums">
                        {formatFaNumber(opt.percent)}٪ ({formatFaNumber(opt.votes)})
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${opt.percent}%`,
                          background: 'linear-gradient(90deg, #FFC966, #F5B544)',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <form onSubmit={handleCreatePoll} className="space-y-3">
              <div className="text-xs font-bold text-[var(--text-primary)]">ساخت نظرسنجی جدید</div>
              <input
                type="text"
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                placeholder="سوال نظرسنجی..."
                className="glass-input w-full rounded-xl px-3.5 py-2 text-xs sm:text-sm"
              />
              {pollOptsRaw.split('\n').map((opt,i,all) => <div key={i} className="flex items-center gap-2">
                <input required maxLength={80} className="glass-input p-3 rounded-xl w-full" value={opt} placeholder={'گزینه '+formatFaNumber(i+1)}
                  onChange={e => setPollOptsRaw(all.map((v,n) => n===i ? e.target.value : v).join('\n'))}/>
                {all.length>2 && <button type="button" onClick={()=>setPollOptsRaw(all.filter((_,n)=>n!==i).join('\n'))}>حذف</button>}
              </div>)}
              {pollOptsRaw.split('\n').length<6 && <button type="button" onClick={()=>setPollOptsRaw(pollOptsRaw+'\n')}>＋ افزودن گزینه</button>}
              <AmberButton type="submit" className="w-full text-xs">
                شروع نظرسنجی پاتوق در چت
              </AmberButton>
            </form>
          </GlassCard>
        </div>
      </div>
    </div>
  );
}
