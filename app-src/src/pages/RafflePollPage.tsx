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
import { AmberButton, GlassButton, GlassCard, SegmentedTabs, StatusBadge } from '../components/ui/GlassPrimitives';
import { SurfaceState } from '../components/ui/SurfaceState';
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

  const [view, setView] = useState<'raffle' | 'poll'>(() => { try { return sessionStorage.getItem('pb-raffle-target') === 'poll' ? 'poll' : 'raffle'; } catch { return 'raffle'; } });
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptsRaw, setPollOptsRaw] = useState('Counter-Strike 2\nValorant\nگپ‌وگفت');

  const drawing = useRef(false);
  const [drawEntries, setDrawEntries] = useState<string[]>([]);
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
    () => new Set(!session.isDemo && raffle.excludedEntries ? raffle.excludedEntries : raffle.winnerHistory.map((h) => h.username)),
    [session.isDemo, raffle.excludedEntries, raffle.winnerHistory]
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
    if (!raffle.active || drawing.current || raffle.entries.length === 0 || spinning) return;
    if (eligiblePool.length === 0) {
      showToast('همهٔ شرکت‌کننده‌ها قبلاً برنده شده‌اند.', 'error');
      return;
    }

    // Select weighted winners beforehand so the wheel lands accurately on the primary winner
    drawing.current = true;
    const pool = [...eligiblePool];
    setDrawEntries(pool);
    const targetCount = Math.min(Math.max(1, raffle.winnerCount), pool.length);
    const remaining = [...pool];
    const picked: string[] = [];

    if (!session.isDemo) {
      setSpinning(true);
      const winner = await drawRaffleWinner();
      if (!winner) { drawing.current = false; setSpinning(false); return; }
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
    if (!pool.includes(primaryWinner)) {
      pool.push(primaryWinner);
      setDrawEntries([...pool]);
    }
    const sliceIndex = pool.indexOf(primaryWinner);
    const sliceDeg = 360 / pool.length;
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
      drawing.current = false;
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
    <div className="draw-desk space-y-5" data-view={view}>
      <div className="pb-toolbar">
        <SegmentedTabs layoutId="raffle-poll-switch" ariaLabel="قرعه‌کشی یا نظرسنجی" value={view}
          onChange={v=>{setView(v);try{sessionStorage.setItem('pb-raffle-target',v)}catch{}}}
          items={[
            { id: 'raffle', label: 'قرعه‌کشی', icon: Gift },
            { id: 'poll', label: 'نظرسنجی', icon: BarChart2 },
          ]} />
        {view==='raffle'&&<GlassButton onClick={() => window.open('/app/#/raffle-overlay','_blank','noopener')}>گردونه در تب جدا ↗</GlassButton>}
      </div>
      {view==='raffle'&&<div className="draw-grid">
        <div className="draw-stage">
          <GlassCard className="space-y-4">
            <div className="pb-card-head">
              <h2 id="pb-raffle-title" className="scroll-mt-28"><Gift className="w-4 h-4" /> گردونهٔ شانس</h2>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone={raffle.active ? 'success' : 'muted'}>
                  {raffle.active ? 'باز در چت' : 'پایان‌یافته'}
                </StatusBadge>
                <GlassButton
                  aria-pressed={soundEnabled}
                  onClick={() => setSoundEnabled((prev) => !prev)}
                  className="text-xs"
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
                </GlassButton>
              </div>
            </div>

            <div className="draw-summary">
              <div><small>جایزه</small><bdi>{raffle.prize||'—'}</bdi></div>
              <div><small>شرکت‌کننده</small><b>{formatFaNumber(raffle.entries.length)}</b></div>
              <div><small>واژهٔ ورود</small><bdi>{raffle.keyword}</bdi></div>
            </div>
            <div className="draw-wheel glass-panel p-4 sm:p-5 flex flex-col items-center gap-4 relative overflow-hidden">
              {raffle.active && <p role="status" className="text-sm">
                {formatFaNumber(eligiblePool.length)} نفر مجاز از {formatFaNumber(raffle.entries.length)}
                {eligiblePool.length < raffle.entries.length && ' · برندگان قبلی از گردونه کنار گذاشته شدند'}
              </p>}
              <RouletteWheelVisual
                entries={spinning || (!raffle.active && drawEntries.includes(raffle.winner ?? "")) ? drawEntries : eligiblePool}
                rotationDeg={wheelAngle}
                spinning={spinning}
                sizePx={326}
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
                    <div className="h-full rounded-full bg-[var(--accent)] transition-all duration-1000 ease-linear"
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
                    className="glass-panel w-full border border-[var(--accent-border)] p-4 text-center space-y-2"
                  >
                    <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[var(--accent-ink)]">
                      <Trophy className="w-4 h-4" />
                      اعلام برنده‌ی نهایی روی صحنه
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      {raffle.lastWinners.map((winnerName, idx) => (
                        <span
                          key={`${winnerName}-${idx}`}
                          className="glass-panel px-3.5 py-1.5 border border-[var(--accent-border)] text-sm font-black text-[var(--text-primary)] inline-flex items-center gap-1.5"
                        >
                          <span className="text-[11px] text-[var(--accent-ink)] font-bold">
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
                  disabled={spinning || !raffle.active || !eligiblePool.length}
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

          </GlassCard>


        </div>

        {/* Right Column: OBS Overlay Link, Winner History, Live Poll */}
        <div className="draw-options space-y-4">
          <GlassCard className="space-y-4">
            <h3>تنظیم دور جدید</h3>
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
                    aria-label="عنوان جایزه" placeholder="عنوان جایزه"
                    className="glass-input w-full px-3 py-2 text-xs"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--text-muted)] font-semibold">کلیدواژه‌ی ورود در چت</span>
                  <input
                    type="text"
                    value={keywordInput}
                    onChange={(e) => setKeywordInput(e.target.value)}
                    onBlur={() => { const clean = keywordInput.trim().replace(/^[!؟?]/, '').trim() || 'شرکت'; setKeywordInput(clean); updateRaffleConfig({ keyword: clean }); }}
                    aria-label="شرکت (بدون !)" placeholder="شرکت (بدون !)"
                    className="glass-input w-full px-3 py-2 text-xs"
                  />
                </label>
              </div>

              <div className="glass-panel p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold">مدت چرخش گردونه</span>
                  <span className="text-xs font-black text-[var(--accent-ink)] tabular-nums">{formatFaNumber(raffle.spinDurationSec)} ثانیه</span>
                </div>
                <div className="pb-segmented" role="group" aria-label="مدت چرخش گردونه">
                  {[{v:3,l:'سریع'},{v:5,l:'هیجانی'},{v:8,l:'سینمایی'},{v:12,l:'تعلیقی'}].map((o) => (
                    <button key={o.v} type="button" disabled={spinning} aria-pressed={raffle.spinDurationSec === o.v}
                      className="disabled:opacity-45"
                      onClick={() => updateRaffleConfig({ spinDurationSec: o.v })}>
                      {o.l} · {formatFaNumber(o.v)} ثانیه
                    </button>
                  ))}
                </div>
                <input type="range" min={2} max={15} step={1} value={raffle.spinDurationSec} disabled={spinning}
                  aria-label="مدت چرخش گردونه به ثانیه"
                  onChange={(e) => updateRaffleConfig({ spinDurationSec: Number(e.target.value) })}
                  className="w-full accent-[var(--accent)]" />
                <p className="pb-card-sub">در دور بعدی و در نمای جدا/OBS همین مدت اعمال می‌شود؛ چرخش طولانی‌تر تعلیق را بیشتر می‌کند.</p>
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
                    aria-label="نام کاربری شرکت‌کننده" placeholder="نام کاربری شرکت‌کننده"
                    dir="ltr"
                    className="glass-input flex-1 px-3 py-2 text-xs text-left min-w-0"
                  />
                  <GlassButton
                    onClick={() => {
                      addDemoRaffleEntry(demoEntry);
                      setDemoEntry('');
                    }}
                    className="text-xs shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    افزودن
                  </GlassButton>
                </div>
          </>)}
              </div>

              <p className="pb-card-sub">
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
            <div className="pb-card-head">
              <h3><Scale className="w-4 h-4" /> قوانین قرعه‌کشی و وزن‌دهی شانس</h3>
              <span className="pb-card-sub tabular-nums">
                شرکت‌کننده‌ی مجاز: {formatFaNumber(eligiblePool.length)} از {formatFaNumber(raffle.entries.length)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Exclude previous winners */}
              <div className="glass-panel p-3.5 flex items-center justify-between gap-3">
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
              <div className="glass-panel p-3.5 flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-[var(--text-primary)]">تعداد برنده‌ها</div>
                  <div className="text-[11px] text-[var(--text-muted)]">انتخاب هم‌زمان ۱ تا ۵ برنده</div>
                </div>
                <div className="pb-segmented" role="group" aria-label="تعداد برنده‌ها">
                  {[1, 2, 3, 4, 5].map((count) => (
                    <button
                      key={count}
                      type="button"
                      aria-pressed={raffle.winnerCount === count}
                      onClick={() => updateRaffleConfig({ winnerCount: count })}
                      className="tabular-nums !px-3"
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
                    aria-pressed={active}
                    className={`glass-panel p-3.5 text-right border transition-colors ${
                      active
                        ? 'border-[var(--accent-border)] text-[var(--text-primary)]'
                        : 'border-transparent text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="text-xs font-extrabold text-[var(--text-primary)]">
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
                <SurfaceState compact title="هنوز شرکت‌کننده‌ای وارد نشده است">با دستور چت یا فرم بالا نفر اضافه کنید.</SurfaceState>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {entryStats.map((entry) => (
                    <div
                      key={entry.user}
                      className={`glass-panel px-3 py-1.5 border text-xs inline-flex items-center gap-2 ${
                        entry.excluded
                          ? 'border-[var(--border-subtle)] text-[var(--text-muted)] opacity-80'
                          : 'border-transparent text-[var(--text-primary)]'
                      }`}
                    >
                      <Bdi className="font-bold">{entry.user}</Bdi>
                      <span className="text-[10.5px] font-bold text-[var(--accent-ink)] tabular-nums">
                        {entry.excluded ? 'برندهٔ قبلی' : session.isDemo ? formatFaNumber(entry.chancePercent)+'٪' : ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </GlassCard>
          </fieldset>

           {session.isDemo && (<>
           {/* OBS Wheel Link Card */}
          <GlassCard className="space-y-4">
            <div className="pb-card-head">
              <h3><MonitorPlay className="w-4 h-4" /> لینک نمایش گردونه در OBS</h3>
              <button
                type="button"
                onClick={() => setPage('raffle-overlay')}
                className="text-xs font-bold text-[var(--accent-ink)] hover:underline inline-flex items-center gap-1"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                پیش‌نمایش صحنه
              </button>
            </div>

            <p className="pb-card-sub">
              این لینک را به عنوان <Bdi className="font-semibold">Browser Source</Bdi> با ابعاد{' '}
              <Bdi className="font-semibold">800×700</Bdi> در OBS اضافه کنید تا گردونه‌ی شانس به شکل
              شفاف روی استریم نمایش داده شود.
            </p>

            <div className="glass-panel p-2.5 flex items-center gap-2">
              <input
                type="text"
                readOnly
                dir="ltr"
                value={obsOverlayUrl}
                className="glass-input flex-1 px-3 py-2 text-[11px] font-mono min-w-0"
              />
              <GlassButton onClick={handleCopyOverlayUrl} className="text-xs shrink-0">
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
              </GlassButton>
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
            <div className="pb-card-head">
              <h3><History className="w-4 h-4" /> تاریخچه‌ی برنده‌ها</h3>
              {session.isDemo && raffle.winnerHistory.length > 0 && (
                <button type="button" onClick={clearRaffleHistory} className="pb-btn-danger">
                  <Trash2 className="w-3.5 h-3.5" />
                  پاک‌سازی تاریخچه
                </button>
              )}
            </div>

            {raffle.winnerHistory.length === 0 ? (
              <SurfaceState compact title="هنوز برنده‌ای در این کانال ثبت نشده است" />
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pl-1">
                {raffle.winnerHistory.map((item) => (
                  <div
                    key={item.id}
                    className="glass-panel px-3.5 py-2.5 flex items-center justify-between gap-2"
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

        </div>
      </div>}
      {view==='poll'&&<div className="poll-desk">
        <GlassCard className="poll-live space-y-5">
          <div className="pb-card-head"><h2 id="pb-poll-title"><BarChart2 size={20}/>نتیجهٔ رأی‌گیری</h2>
            <StatusBadge tone={poll.active?'success':'muted'}>{poll.active?'در حال رأی‌گیری':'غیرفعال'}</StatusBadge>
          </div>
          <div className="poll-count"><b>{formatFaNumber(totalVotes)}</b> رأی ثبت‌شده</div>
            <div className="glass-panel p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-[var(--text-primary)]">{poll.question}</span>
                {poll.active && (
                  <button type="button" onClick={closePoll} className="pb-btn-danger shrink-0">
                    پایان نظرسنجی
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                {pollWithPercent.map((opt, idx) => (
                  <div key={opt.id} className="poll-result space-y-1.5">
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
                          background: 'var(--accent)',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

          <p className="pb-card-sub">برای رأی دادن، دستور <bdi dir="ltr">!vote 1</bdi> را با شمارهٔ گزینهٔ دلخواه در چت بفرستید.</p>
        </GlassCard>
        <div className="space-y-4">
          <GlassCard><form onSubmit={handleCreatePoll} className="space-y-3">
              <h3>ساخت نظرسنجی جدید</h3>
              <input
                type="text"
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                required aria-label="سؤال نظرسنجی" placeholder="سؤال نظرسنجی"
                className="glass-input w-full px-3.5 py-2 text-xs sm:text-sm"
              />
              {pollOptsRaw.split('\n').map((opt,i,all) => <div key={i} className="flex items-center gap-2">
                <input required maxLength={80} className="glass-input px-3.5 py-2 w-full text-xs" value={opt} placeholder={'گزینه '+formatFaNumber(i+1)}
                  onChange={e => setPollOptsRaw(all.map((v,n) => n===i ? e.target.value : v).join('\n'))}/>
                {all.length>2 && <GlassButton className="text-xs shrink-0" onClick={()=>setPollOptsRaw(all.filter((_,n)=>n!==i).join('\n'))}>حذف</GlassButton>}
              </div>)}
              {pollOptsRaw.split('\n').length<6 && <GlassButton className="text-xs" onClick={()=>setPollOptsRaw(pollOptsRaw+'\n')}><Plus className="w-3.5 h-3.5" /> افزودن گزینه</GlassButton>}
              <AmberButton type="submit" className="w-full text-xs">
                شروع نظرسنجی پاتوق در چت
              </AmberButton>
            </form>
          </GlassCard>
          <details className="poll-help glass-panel"><summary>راهنمای نظرسنجی در چت کانال</summary>
            <div className="glass-panel p-3.5 space-y-2 text-xs leading-6 text-[var(--text-secondary)]">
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

          </details>
        </div>
      </div>}
    </div>
  );
}
