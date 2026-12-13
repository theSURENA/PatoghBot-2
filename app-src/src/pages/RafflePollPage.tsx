import React, { useMemo, useState } from 'react';
import { BarChart2, Gift, Plus, Sparkles, Trophy } from 'lucide-react';
import { usePatogh } from '../context/PatoghContext';
import { calculatePollPercentages, formatFaNumber } from '../utils/formatters';
import { Bdi } from '../components/ui/Bdi';
import { AmberButton, GlassButton, GlassCard } from '../components/ui/GlassPrimitives';

export function RafflePollPage() {
  const {
    raffle,
    startRaffle,
    addDemoRaffleEntry,
    drawRaffleWinner,
    closeRaffle,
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

  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptsRaw, setPollOptsRaw] = useState('Counter-Strike 2\nValorant\nگپ‌وگفت');

  const pollWithPercent = useMemo(() => calculatePollPercentages(poll.options), [poll.options]);
  const totalVotes = useMemo(
    () => poll.options.reduce((acc, o) => acc + o.votes, 0),
    [poll.options]
  );

  const handleSpinDraw = () => {
    if (raffle.entries.length === 0 || spinning) return;
    setSpinning(true);
    const pickedIndex = Math.floor(Math.random() * raffle.entries.length);
    const chosen = raffle.entries[pickedIndex];
    const sliceDeg = 360 / raffle.entries.length;
    const nextAngle = wheelAngle + 1440 + pickedIndex * sliceDeg;
    setWheelAngle(nextAngle);
    window.setTimeout(() => {
      drawRaffleWinner(chosen);
      setSpinning(false);
    }, 1150);
  };

  const handleCreatePoll = (e: React.FormEvent) => {
    e.preventDefault();
    const opts = pollOptsRaw
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    createPoll(pollQuestion, opts);
    setPollQuestion('');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      {/* Roulette Raffle Section */}
      <GlassCard className="space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
            <Gift className="w-4 h-4 text-[var(--accent-ink)]" />
            قرعه‌کشی زنده با گردونه‌ی رولت
          </h2>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
              raffle.active
                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/35'
                : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
            }`}
          >
            {raffle.active ? 'باز در چت' : 'پایان‌یافته'}
          </span>
        </div>

        {/* Visual Roulette Wheel */}
        <div className="glass-panel rounded-2xl p-5 flex flex-col items-center gap-4">
          <div className="relative w-44 h-44 flex items-center justify-center">
            {/* Pointer */}
            <div className="absolute -top-2 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[8px] border-l-transparent border-r-[8px] border-r-transparent border-t-[14px] border-t-[#FFC966] z-10" />
            <div
              className="w-40 h-40 rounded-full border-4 border-[#F5B544]/60 shadow-[0_0_32px_-8px_rgba(245,181,68,0.55)] flex items-center justify-center transition-transform duration-1000 ease-out"
              style={{
                transform: `rotate(${wheelAngle}deg)`,
                background:
                  'conic-gradient(from 0deg, rgba(245,181,68,0.42) 0deg 60deg, rgba(139,124,246,0.35) 60deg 120deg, rgba(255,201,102,0.45) 120deg 180deg, rgba(24,18,38,0.85) 180deg 240deg, rgba(245,181,68,0.35) 240deg 300deg, rgba(139,124,246,0.4) 300deg 360deg)',
              }}
            >
              <div className="w-16 h-16 rounded-full glass-card flex flex-col items-center justify-center text-center">
                <span className="text-sm font-black text-[var(--accent-ink)] tabular-nums">
                  {formatFaNumber(raffle.entries.length)}
                </span>
                <span className="text-[9px] text-[var(--text-muted)]">شرکت‌کننده</span>
              </div>
            </div>
          </div>

          {raffle.winner && (
            <div className="px-4 py-2 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-xs font-bold text-[var(--accent-ink)] inline-flex items-center gap-2">
              <Trophy className="w-4 h-4" />
              برنده‌ی نهایی: <Bdi>{raffle.winner}</Bdi>
            </div>
          )}

          <div className="flex flex-wrap justify-center gap-2 w-full">
            <AmberButton onClick={handleSpinDraw} disabled={spinning || raffle.entries.length === 0}>
              <Sparkles className="w-4 h-4" />
              {spinning ? 'در حال چرخش گردونه...' : 'چرخش گردونه و انتخاب برنده'}
            </AmberButton>
            {raffle.active && (
              <GlassButton onClick={closeRaffle} className="text-xs">
                بستن ثبت‌نام
              </GlassButton>
            )}
          </div>
        </div>

        {/* Start New Raffle + Add Demo Entry */}
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              value={prizeInput}
              onChange={(e) => setPrizeInput(e.target.value)}
              placeholder="عنوان جایزه"
              className="glass-input rounded-xl px-3 py-2 text-xs"
            />
            <input
              type="text"
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
              placeholder="کلیدواژه (!شرکت)"
              className="glass-input rounded-xl px-3 py-2 text-xs"
            />
          </div>
          <GlassButton
            onClick={() => startRaffle(prizeInput, keywordInput)}
            className="w-full text-xs"
          >
            شروع قرعه‌کشی تازه
          </GlassButton>

          <div className="flex gap-2">
            <input
              type="text"
              value={demoEntry}
              onChange={(e) => setDemoEntry(e.target.value)}
              placeholder="نام کاربری آزمایشی برای افزودن"
              dir="ltr"
              className="glass-input flex-1 rounded-xl px-3 py-2 text-xs text-left"
            />
            <GlassButton
              onClick={() => {
                addDemoRaffleEntry(demoEntry);
                setDemoEntry('');
              }}
              className="min-h-[36px] text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              افزودن
            </GlassButton>
          </div>
        </div>
      </GlassCard>

      {/* Poll Section */}
      <GlassCard className="space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-extrabold text-[var(--text-primary)] inline-flex items-center gap-2">
            <BarChart2 className="w-4 h-4 text-[var(--accent-ink)]" />
            نظرسنجی زنده‌ی چت (<Bdi>{poll.command}</Bdi>)
          </h2>
          <span className="text-xs text-[var(--text-muted)] tabular-nums">
            مجموع آرا: {formatFaNumber(totalVotes)}
          </span>
        </div>

        <div className="glass-panel rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-[var(--text-primary)]">{poll.question}</span>
            {poll.active && (
              <button
                type="button"
                onClick={closePoll}
                className="text-[11px] text-rose-400 hover:underline shrink-0"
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
                    onClick={() => votePollOption(opt.id)}
                    className="font-semibold text-[var(--text-primary)] hover:text-[var(--accent-ink)]"
                  >
                    {formatFaNumber(idx + 1)}. {opt.label} (+۱ رای تست)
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
          <textarea
            rows={3}
            value={pollOptsRaw}
            onChange={(e) => setPollOptsRaw(e.target.value)}
            placeholder="هر گزینه را در یک خط بنویسید"
            className="glass-input w-full rounded-xl px-3.5 py-2 text-xs"
          />
          <AmberButton type="submit" className="w-full text-xs">
            شروع نظرسنجی در چت
          </AmberButton>
        </form>
      </GlassCard>
    </div>
  );
}
