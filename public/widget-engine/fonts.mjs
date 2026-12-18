// کاتالوگ فونت‌های ویجت با بارگذاری تنبل از Google Fonts و fallback همیشه فارسی

export const FONT_GROUPS = [
  { id: 'persian', nameFa: 'فارسی' },
  { id: 'pixel', nameFa: 'پیکسلی و ووکسل' },
  { id: 'display', nameFa: 'نمایشی و تیتر' },
  { id: 'scifi', nameFa: 'فنی و سایبری' },
  { id: 'retro', nameFa: 'رترو و کاوایی' },
  { id: 'editorial', nameFa: 'کلاسیک و خوانا' },
];

export const FONTS = [
  // فارسی
  { id: 'inherit', nameFa: 'پیش‌فرض (دست‌خط / وزیرمتن)', family: 'Dastkhat', group: 'persian', display: false, google: null },
  { id: 'Vazirmatn', nameFa: 'وزیرمتن', family: 'Vazirmatn', group: 'persian', display: false, google: 'Vazirmatn:wght@400;500;600;700;800;900' },
  { id: 'Lalezar', nameFa: 'لاله‌زار (نمایشی فارسی)', family: 'Lalezar', group: 'persian', display: true, google: 'Lalezar' },
  { id: 'Baloo Bhaijaan 2', nameFa: 'بالو (گرد و کاوایی فارسی/عربی)', family: 'Baloo Bhaijaan 2', group: 'persian', display: true, google: 'Baloo+Bhaijaan+2:wght@500;700;800' },
  { id: 'Rubik', nameFa: 'روبیک', family: 'Rubik', group: 'persian', display: false, google: 'Rubik:wght@400;600;700;800;900' },

  // پیکسلی و ووکسل
  { id: 'Press Start 2P', nameFa: 'Press Start 2P (آرکید)', family: 'Press Start 2P', group: 'pixel', display: true, google: 'Press+Start+2P' },
  { id: 'Silkscreen', nameFa: 'Silkscreen (ووکسل)', family: 'Silkscreen', group: 'pixel', display: true, google: 'Silkscreen:wght@400;700' },
  { id: 'VT323', nameFa: 'VT323 (ترمینال)', family: 'VT323', group: 'pixel', display: true, google: 'VT323' },

  // نمایشی و تیتر
  { id: 'Bebas Neue', nameFa: 'Bebas Neue (تاکتیکال)', family: 'Bebas Neue', group: 'display', display: true, google: 'Bebas+Neue' },
  { id: 'Bungee', nameFa: 'Bungee (نئوبروتال)', family: 'Bungee', group: 'display', display: true, google: 'Bungee' },
  { id: 'Anton', nameFa: 'Anton (ضخیم)', family: 'Anton', group: 'display', display: true, google: 'Anton' },
  { id: 'Oswald', nameFa: 'Oswald (ورزشی/سایبری)', family: 'Oswald', group: 'display', display: true, google: 'Oswald:wght@500;600;700' },
  { id: 'Rubik Glitch', nameFa: 'Rubik Glitch (گلیچ)', family: 'Rubik Glitch', group: 'display', display: true, google: 'Rubik+Glitch' },

  // فنی و سایبری
  { id: 'Orbitron', nameFa: 'Orbitron (سینت‌ویو)', family: 'Orbitron', group: 'scifi', display: true, google: 'Orbitron:wght@500;700;900' },
  { id: 'Audiowide', nameFa: 'Audiowide (نئون)', family: 'Audiowide', group: 'scifi', display: true, google: 'Audiowide' },
  { id: 'Chakra Petch', nameFa: 'Chakra Petch (تکنو)', family: 'Chakra Petch', group: 'scifi', display: true, google: 'Chakra+Petch:wght@500;600;700' },
  { id: 'Space Mono', nameFa: 'Space Mono (مونوسپیس)', family: 'Space Mono', group: 'scifi', display: false, google: 'Space+Mono:wght@400;700' },

  // رترو و کاوایی
  { id: 'Fredoka', nameFa: 'Fredoka (کاوایی)', family: 'Fredoka', group: 'retro', display: true, google: 'Fredoka:wght@500;600;700' },
  { id: 'Righteous', nameFa: 'Righteous (رترو ۹۰)', family: 'Righteous', group: 'retro', display: true, google: 'Righteous' },

  // کلاسیک و خوانا
  { id: 'Playfair Display', nameFa: 'Playfair Display (جوهر/گوتیک)', family: 'Playfair Display', group: 'editorial', display: true, google: 'Playfair+Display:wght@500;700;900' },
  { id: 'Inter', nameFa: 'Inter (مدرن تمیز)', family: 'Inter', group: 'editorial', display: false, google: 'Inter:wght@400;600;700;800' },
];

const loaded = new Set();

export function getFontDef(id = 'inherit') {
  return FONTS.find((f) => f.id === id) || FONTS[0];
}

export function cssFontStack(id = 'inherit') {
  const def = getFontDef(id);
  if (!id || id === 'inherit') {
    return "'Dastkhat', 'Vazirmatn', system-ui, -apple-system, sans-serif";
  }
  if (def.group === 'persian') {
    return `'${def.family}', 'Dastkhat', 'Vazirmatn', system-ui, sans-serif`;
  }
  return `'${def.family}', 'Vazirmatn', 'Dastkhat', system-ui, sans-serif`;
}

/** بارگذاری تنبل فونت از Google Fonts (تنها استثنای شبکه مجاز) */
export function ensureFont(id, targetDoc) {
  const doc = targetDoc || (typeof document !== 'undefined' ? document : null);
  if (!doc) return;
  const def = getFontDef(id);
  if (!def.google) return;
  const key = `${doc === document ? 'main' : 'iframe'}:${def.id}`;
  if (loaded.has(key)) return;
  loaded.add(key);
  const linkId = 'patogh-gfont-' + def.id.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  if (doc.getElementById(linkId)) return;
  const link = doc.createElement('link');
  link.id = linkId;
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${def.google}&display=swap`;
  link.crossOrigin = 'anonymous';
  doc.head.appendChild(link);
}
