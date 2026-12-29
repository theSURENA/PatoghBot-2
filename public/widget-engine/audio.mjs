export const SOUND_DEFS = [
  { id: 'bell', nameFa: 'زنگ شفاف', feeling: 'آرام و تمیز' },
  { id: 'chime', nameFa: 'چایم کهربایی', feeling: 'گرم و خوشایند' },
  { id: 'coin', nameFa: 'سکه امتیاز', feeling: 'کوتاه و شاد' },
  { id: 'pop', nameFa: 'پاپ کاوایی', feeling: 'دوستانه و سبک' },
  { id: 'drum', nameFa: 'کوبش طبل', feeling: 'تاکتیکال و کوبنده' },
  { id: 'click', nameFa: 'کلیک ترمینال', feeling: 'دقیق و دیجیتال' },
  { id: 'levelup', nameFa: 'ارتقای سطح', feeling: 'صعودی و هیجانی' },
  { id: 'cheer', nameFa: 'آکورد جشن', feeling: 'بزرگ و درخشان' },
  { id: 'victory', nameFa: 'پیروزی', feeling: 'حماسی' },
  { id: 'air', nameFa: 'وزش باد', feeling: 'لطیف و آرام' },
  { id: 'swoosh', nameFa: 'سوییش سریع', feeling: 'سینمایی و مدرن' },

  { id: 'gong', nameFa: 'گونگ آسیایی', feeling: 'عمیق و ژاپنی' },
  { id: 'koto', nameFa: 'کوتو (سیم ژاپنی)', feeling: 'هنری و ظریف' },
  { id: 'taiko', nameFa: 'تایکو کوبنده', feeling: 'قدرتمند و رزمی' },
  { id: 'sword', nameFa: 'ضربه شمشیر', feeling: 'تیز و سامورایی' },
  { id: 'bitcoin', nameFa: 'سکه کریپتو', feeling: 'مدرن و درخشان' },
  { id: 'insert-coin', nameFa: 'سکه آرکید', feeling: 'رترو ۸‌بیت' },
  { id: 'synth-up', nameFa: 'سینت صعودی', feeling: 'سینت‌ویو ۸۰' },
  { id: 'glitch', nameFa: 'گلیچ سایبری', feeling: 'دیجیتال و تیز' },
  { id: 'sparkle', nameFa: 'درخشش جادویی', feeling: 'ستاره‌ای و پاستل' },
  { id: 'heartbeat', nameFa: 'ضربان قلب', feeling: 'گوتیک و پرتنش' },
  { id: 'bell-high', nameFa: 'زنگ بلند', feeling: 'زلال و رسمی' },
  { id: 'whoosh-long', nameFa: 'عبور طولانی', feeling: 'پرتاب سینمایی' },
];

export const SOUND_PACKS = {
  patogh: { nameFa: 'پاتوق کلاسیک', follow: 'chime', sub: 'cheer', gift: 'victory', donation: 'coin', raid: 'whoosh-long', reward: 'pop' },
  tactical: { nameFa: 'تاکتیکال میدان', follow: 'click', sub: 'taiko', gift: 'drum', donation: 'sword', raid: 'whoosh-long', reward: 'click' },
  voxel: { nameFa: 'ووکسل و آرکید', follow: 'insert-coin', sub: 'levelup', gift: 'victory', donation: 'coin', raid: 'synth-up', reward: 'pop' },
  ink: { nameFa: 'جوهر و باد', follow: 'koto', sub: 'gong', gift: 'sword', donation: 'bell-high', raid: 'air', reward: 'koto' },
  dream: { nameFa: 'رویای ستاره', follow: 'sparkle', sub: 'chime', gift: 'bell-high', donation: 'sparkle', raid: 'air', reward: 'pop' },
  synthwave: { nameFa: 'سینت‌ویو', follow: 'synth-up', sub: 'glitch', gift: 'whoosh-long', donation: 'bitcoin', raid: 'synth-up', reward: 'glitch' },
  kawaii: { nameFa: 'کاوایی رترو', follow: 'pop', sub: 'sparkle', gift: 'cheer', donation: 'insert-coin', raid: 'levelup', reward: 'pop' },
  persian: { nameFa: 'باغ ایرانی', follow: 'chime', sub: 'bell-high', gift: 'koto', donation: 'sparkle', raid: 'gong', reward: 'chime' },
  gothic: { nameFa: 'گوتیک و آیینی', follow: 'heartbeat', sub: 'gong', gift: 'taiko', donation: 'bell-high', raid: 'whoosh-long', reward: 'heartbeat' },
  terminal: { nameFa: 'ترمینال آرکید', follow: 'click', sub: 'glitch', gift: 'insert-coin', donation: 'bitcoin', raid: 'synth-up', reward: 'click' },
};

const NAME_TO_ID = {
  'فالو کوتاه': 'click', 'فالو گرم': 'chime', 'فالو روشن': 'sparkle', 'فالو نرم': 'air',
  'ساب کلاسیک': 'bell', 'ساب طلایی': 'cheer', 'ساب آرام': 'koto', 'ساب جشن': 'victory',
  'حمایت سکه': 'coin', 'حمایت زنگ': 'bell-high', 'حمایت اوج': 'synth-up', 'حمایت ویژه': 'gong',
  'امتیاز ریز': 'pop', 'امتیاز بپر': 'insert-coin', 'امتیاز شفاف': 'bitcoin', 'امتیاز گرم': 'chime',
  'مرحله تازه': 'levelup', 'مرحله صعود': 'synth-up', 'مرحله زنگ': 'bell', 'مرحله نور': 'sparkle',
  'جشن یلدا': 'koto', 'جشن نوروز': 'chime', 'جشن پایان': 'taiko', 'جشن کلید': 'sword',
  'زنگ': 'bell',
};

function tone(ctx, freq, start, dur, type = 'sine', peak = 0.16, endFreq = null) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  const t0 = ctx.currentTime + start;
  osc.frequency.setValueAtTime(Math.max(40, freq), t0);
  if (endFreq !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t0 + dur);
  }
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.015, dur * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(ctx, start, dur, freq = 1200, peak = 0.12, q = 1.4) {
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(freq, ctx.currentTime + start);
  filter.Q.value = q;
  const gain = ctx.createGain();
  const t0 = ctx.currentTime + start;
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(peak, t0 + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}

const groups=['قطره','بلور','زنگ','جرقه','ستاره','جشن'], variations=['آرام','بالا','پژواک','پرش'];
const cues='pop coin chime insert-coin koto bell-high gong bitcoin bell levelup heartbeat click air synth-up glitch swoosh sparkle cheer whoosh-long victory soft-tap drum taiko sword'.split(' ');
export function resolveSoundId(name) {
  const [group,variant]=String(name).split(' ');
  const a=groups.indexOf(group), b=variations.indexOf(variant);
  return a>=0&&b>=0?cues[a*4+b]:NAME_TO_ID[name]||name;
}

export function playSound(soundId = 'chime', volume = 0.5) {
  if (typeof window === 'undefined' || !soundId || soundId === 'خاموش' || soundId === 'none') return;
  const gain = Number(volume);
  const v = Math.max(0, Math.min(1, Number.isFinite(gain) ? gain : 0.5)) * 0.28;
  if (v <= 0.001) return;
  const id = resolveSoundId(soundId);
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    let maxDur = 0.6;
    switch (id) {
      case 'gong':
        tone(ctx, 110, 0, 1.15, 'sine', v * 0.9, 98);
        tone(ctx, 164, 0, 0.9, 'triangle', v * 0.45, 152);
        noiseBurst(ctx, 0, 0.25, 420, v * 0.22, 0.8);
        maxDur = 1.25;
        break;
      case 'koto':
        [330, 392, 494, 659].forEach((f, i) => tone(ctx, f, i * 0.065, 0.42, 'triangle', v * 0.65, f * 0.99));
        maxDur = 0.72;
        break;
      case 'taiko':
        tone(ctx, 130, 0, 0.36, 'sine', v * 1.0, 52);
        noiseBurst(ctx, 0, 0.09, 280, v * 0.35, 1.0);
        maxDur = 0.45;
        break;
      case 'sword':
        noiseBurst(ctx, 0, 0.22, 3200, v * 0.55, 2.2);
        tone(ctx, 1480, 0.02, 0.22, 'sawtooth', v * 0.16, 420);
        maxDur = 0.32;
        break;
      case 'bitcoin':
        tone(ctx, 988, 0, 0.12, 'square', v * 0.28);
        tone(ctx, 1319, 0.08, 0.28, 'sine', v * 0.65);
        tone(ctx, 1976, 0.1, 0.25, 'triangle', v * 0.35);
        maxDur = 0.45;
        break;
      case 'insert-coin':
        tone(ctx, 988, 0, 0.075, 'square', v * 0.36);
        tone(ctx, 1319, 0.075, 0.26, 'square', v * 0.32);
        maxDur = 0.4;
        break;
      case 'synth-up':
        tone(ctx, 220, 0, 0.45, 'sawtooth', v * 0.22, 880);
        tone(ctx, 330, 0.04, 0.42, 'triangle', v * 0.35, 1320);
        maxDur = 0.55;
        break;
      case 'glitch':
        tone(ctx, 180, 0, 0.05, 'square', v * 0.34, 920);
        tone(ctx, 760, 0.055, 0.045, 'sawtooth', v * 0.28, 120);
        noiseBurst(ctx, 0.09, 0.09, 2400, v * 0.4, 3.0);
        tone(ctx, 520, 0.15, 0.08, 'square', v * 0.26, 260);
        maxDur = 0.32;
        break;
      case 'sparkle':
        [1046, 1319, 1568, 2093, 2637].forEach((f, i) => tone(ctx, f, i * 0.045, 0.28, 'sine', v * 0.38));
        maxDur = 0.55;
        break;
      case 'heartbeat':
        tone(ctx, 88, 0, 0.16, 'sine', v * 0.95, 48);
        tone(ctx, 76, 0.22, 0.19, 'sine', v * 0.78, 42);
        maxDur = 0.5;
        break;
      case 'bell-high':
        tone(ctx, 1175, 0, 0.55, 'sine', v * 0.6);
        tone(ctx, 2350, 0, 0.3, 'triangle', v * 0.2);
        maxDur = 0.65;
        break;
      case 'whoosh-long':
        noiseBurst(ctx, 0, 0.6, 650, v * 0.42, 0.9);
        tone(ctx, 160, 0, 0.55, 'sine', v * 0.22, 540);
        maxDur = 0.7;
        break;
      case 'coin':
        tone(ctx, 880, 0, 0.1, 'sine', v * 0.55);
        tone(ctx, 1320, 0.08, 0.22, 'sine', v * 0.48);
        break;
      case 'pop':
        tone(ctx, 320, 0, 0.09, 'sine', v * 0.7, 740);
        break;
      case 'soft-tap':
        tone(ctx, 420, 0, 0.11, 'triangle', v * 0.4, 230);
        break;
      case 'drum':
        tone(ctx, 145, 0, 0.2, 'sine', v * 0.85, 55);
        break;
      case 'click':
        tone(ctx, 1400, 0, 0.035, 'square', v * 0.26, 600);
        break;
      case 'levelup':
        [523, 659, 784, 1046].forEach((f, i) => tone(ctx, f, i * 0.07, 0.22, 'triangle', v * 0.48));
        break;
      case 'cheer':
        [523, 659, 784].forEach((f) => tone(ctx, f, 0, 0.42, 'triangle', v * 0.35));
        break;
      case 'victory':
        [523, 659, 784, 1046].forEach((f, i) => tone(ctx, f, i * 0.09, i === 3 ? 0.48 : 0.16, 'sawtooth', v * 0.22));
        break;
      case 'air':
        noiseBurst(ctx, 0, 0.42, 1600, v * 0.24, 0.7);
        break;
      case 'swoosh':
        noiseBurst(ctx, 0, 0.28, 1200, v * 0.36, 1.3);
        break;
      case 'bell':
        tone(ctx, 784, 0, 0.45, 'sine', v * 0.55);
        break;
      default:
        tone(ctx, 528, 0, 0.22, 'sine', v * 0.5);
        tone(ctx, 792, 0.08, 0.32, 'triangle', v * 0.32);
    }
    setTimeout(() => ctx.close().catch(() => {}), Math.ceil(maxDur * 1000) + 120);
  } catch {
  }
}

export function chime(sound = 'chime', volume = 0.5) {
  playSound(sound, volume);
}
