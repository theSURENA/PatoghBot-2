export interface BuiltinSoundItem {
  id: string;
  nameFa: string;
  moodFa: string;
}

export const BUILTIN_SOUNDS: BuiltinSoundItem[] = [
  { id: 'builtin:gentle-bell', nameFa: 'زنگ ملایم', moodFa: 'نرم و صمیمی' },
  { id: 'builtin:coin', nameFa: 'سکه', moodFa: 'سریع و کلاسیک' },
  { id: 'builtin:cheer', nameFa: 'تشویق', moodFa: 'آکورد شاد' },
  { id: 'builtin:drum', nameFa: 'طبل', moodFa: 'کوبنده و کوتاه' },
  { id: 'builtin:victory', nameFa: 'پیروزی', moodFa: 'فنفر قهرمانی' },
  { id: 'builtin:pop', nameFa: 'پاپ', moodFa: 'حباب سبک' },
  { id: 'builtin:spark', nameFa: 'جرقه', moodFa: 'برق الکترونیک' },
  { id: 'builtin:fresh-air', nameFa: 'هوای تازه', moodFa: 'پد آرام‌خش' },
  { id: 'builtin:level-up', nameFa: 'ارتقای سطح', moodFa: 'صعود پله‌ای' },
  { id: 'builtin:chime', nameFa: 'زنگوله کریستال', moodFa: 'شفاف و زلال' },
  { id: 'builtin:horn', nameFa: 'بوق صحنه', moodFa: 'تأکید فوری' },
  { id: 'builtin:tick', nameFa: 'تیک ساعت', moodFa: 'کوتاه برای چرخ' },
];

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType,
  gainPeak: number
): void {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.001, gainPeak), now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playWidgetSound(source: string, customUrl?: string | null, volume = 0.8): void {
  if (typeof window === 'undefined' || volume <= 0 || source === 'none') return;
  const vol = Math.max(0, Math.min(1, volume));

  if (source === 'custom' && customUrl) {
    try {
      const audio = new Audio(customUrl);
      audio.volume = vol;
      audio.play().catch(() => {});
    } catch {
      // Ignore autoplay errors gracefully
    }
    return;
  }

  const ctx = getAudioContext();
  if (!ctx) return;

  switch (source) {
    case 'builtin:gentle-bell':
      playTone(ctx, 880, 0, 0.35, 'sine', 0.22 * vol);
      playTone(ctx, 1318.5, 0.06, 0.4, 'sine', 0.14 * vol);
      break;
    case 'builtin:coin':
      playTone(ctx, 987.77, 0, 0.1, 'square', 0.12 * vol);
      playTone(ctx, 1318.51, 0.08, 0.28, 'square', 0.14 * vol);
      break;
    case 'builtin:cheer':
      playTone(ctx, 523.25, 0, 0.25, 'triangle', 0.2 * vol);
      playTone(ctx, 659.25, 0.07, 0.25, 'triangle', 0.2 * vol);
      playTone(ctx, 783.99, 0.14, 0.35, 'triangle', 0.22 * vol);
      playTone(ctx, 1046.5, 0.21, 0.45, 'sine', 0.24 * vol);
      break;
    case 'builtin:drum': {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.22);
      gain.gain.setValueAtTime(0.42 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.28);
      break;
    }
    case 'builtin:victory':
      playTone(ctx, 523.25, 0, 0.14, 'sawtooth', 0.14 * vol);
      playTone(ctx, 659.25, 0.12, 0.14, 'sawtooth', 0.14 * vol);
      playTone(ctx, 783.99, 0.24, 0.14, 'sawtooth', 0.14 * vol);
      playTone(ctx, 1046.5, 0.36, 0.48, 'triangle', 0.24 * vol);
      break;
    case 'builtin:pop': {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.08);
      gain.gain.setValueAtTime(0.28 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
      break;
    }
    case 'builtin:spark':
      playTone(ctx, 1480, 0, 0.08, 'sine', 0.18 * vol);
      playTone(ctx, 1975, 0.05, 0.1, 'triangle', 0.16 * vol);
      playTone(ctx, 2349, 0.1, 0.14, 'sine', 0.14 * vol);
      break;
    case 'builtin:fresh-air':
      playTone(ctx, 440, 0, 0.5, 'sine', 0.16 * vol);
      playTone(ctx, 554.37, 0.1, 0.5, 'sine', 0.14 * vol);
      playTone(ctx, 659.25, 0.2, 0.55, 'sine', 0.12 * vol);
      break;
    case 'builtin:level-up':
      playTone(ctx, 440, 0, 0.1, 'triangle', 0.18 * vol);
      playTone(ctx, 554.37, 0.09, 0.1, 'triangle', 0.18 * vol);
      playTone(ctx, 659.25, 0.18, 0.1, 'triangle', 0.18 * vol);
      playTone(ctx, 880, 0.27, 0.35, 'triangle', 0.22 * vol);
      break;
    case 'builtin:chime':
      playTone(ctx, 1174.66, 0, 0.38, 'sine', 0.18 * vol);
      playTone(ctx, 1567.98, 0.09, 0.42, 'sine', 0.14 * vol);
      break;
    case 'builtin:horn':
      playTone(ctx, 349.23, 0, 0.28, 'sawtooth', 0.16 * vol);
      playTone(ctx, 440, 0, 0.28, 'sawtooth', 0.12 * vol);
      break;
    case 'builtin:tick':
      playTone(ctx, 1100, 0, 0.035, 'triangle', 0.14 * vol);
      break;
    default:
      playTone(ctx, 880, 0, 0.2, 'sine', 0.18 * vol);
      break;
  }
}

export function speakTts(text: string, lang: 'fa-IR' | 'en-US' = 'fa-IR', rate = 1): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang;
    utter.rate = Math.max(0.6, Math.min(1.8, rate));
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore if speechSynthesis unavailable in headless environments
  }
}
