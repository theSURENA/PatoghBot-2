export interface FontOption {
  id: string;
  label: string;
  cssFamily: string;
  category: 'persian' | 'latin';
  googleQuery?: string;
}

export const FONT_OPTIONS: FontOption[] = [
  // Persian fonts first
  { id: 'Vazirmatn', label: 'وزیرمتن (Vazirmatn)', cssFamily: '"Vazirmatn", Tahoma, sans-serif', category: 'persian' },
  { id: 'IRANSans', label: 'ایران‌سنس (IRANSans)', cssFamily: '"IRANSans", "Vazirmatn", sans-serif', category: 'persian' },
  { id: 'YekanBakh', label: 'یکان‌بخ (YekanBakh)', cssFamily: '"YekanBakh", "Vazirmatn", sans-serif', category: 'persian' },
  { id: 'Shabnam', label: 'شبنم (Shabnam)', cssFamily: '"Shabnam", "Vazirmatn", sans-serif', category: 'persian', googleQuery: 'Vazirmatn:wght@400;700;800' },
  { id: 'Sahel', label: 'ساحل (Sahel)', cssFamily: '"Sahel", "Vazirmatn", sans-serif', category: 'persian' },
  { id: 'Gandom', label: 'گندم (Gandom)', cssFamily: '"Gandom", "Vazirmatn", sans-serif', category: 'persian' },
  { id: 'Lalezar', label: 'لاله‌زار (نمایشی)', cssFamily: '"Lalezar", "Vazirmatn", cursive', category: 'persian', googleQuery: 'Lalezar' },
  { id: 'Farhad', label: 'فرهاد (نمایشی)', cssFamily: '"Farhad", "Lalezar", "Vazirmatn", sans-serif', category: 'persian' },

  // Latin fonts (Section 5.3)
  { id: 'Roboto', label: 'Roboto', cssFamily: '"Roboto", "Vazirmatn", sans-serif', category: 'latin', googleQuery: 'Roboto:wght@400;500;700;900' },
  { id: 'Open Sans', label: 'Open Sans', cssFamily: '"Open Sans", "Vazirmatn", sans-serif', category: 'latin', googleQuery: 'Open+Sans:wght@400;600;700;800' },
  { id: 'Lato', label: 'Lato', cssFamily: '"Lato", "Vazirmatn", sans-serif', category: 'latin', googleQuery: 'Lato:wght@400;700;900' },
  { id: 'Montserrat', label: 'Montserrat', cssFamily: '"Montserrat", "Vazirmatn", sans-serif', category: 'latin', googleQuery: 'Montserrat:wght@400;600;700;800' },
  { id: 'Oswald', label: 'Oswald', cssFamily: '"Oswald", "Vazirmatn", sans-serif', category: 'latin', googleQuery: 'Oswald:wght@400;600;700' },
  { id: 'Raleway', label: 'Raleway', cssFamily: '"Raleway", "Vazirmatn", sans-serif', category: 'latin', googleQuery: 'Raleway:wght@400;600;700;800' },
  { id: 'Poppins', label: 'Poppins', cssFamily: '"Poppins", "Vazirmatn", sans-serif', category: 'latin', googleQuery: 'Poppins:wght@400;600;700;800' },
  { id: 'Inter', label: 'Inter', cssFamily: '"Inter", "Vazirmatn", sans-serif', category: 'latin', googleQuery: 'Inter:wght@400;600;700;800' },
  { id: 'Nunito', label: 'Nunito', cssFamily: '"Nunito", "Vazirmatn", sans-serif', category: 'latin', googleQuery: 'Nunito:wght@400;600;700;800' },
  { id: 'Bebas Neue', label: 'Bebas Neue', cssFamily: '"Bebas Neue", "Vazirmatn", sans-serif', category: 'latin', googleQuery: 'Bebas+Neue' },
  { id: 'Anton', label: 'Anton', cssFamily: '"Anton", "Vazirmatn", sans-serif', category: 'latin', googleQuery: 'Anton' },
  { id: 'Rubik', label: 'Rubik', cssFamily: '"Rubik", "Vazirmatn", sans-serif', category: 'latin', googleQuery: 'Rubik:wght@400;600;700;800' },
  { id: 'Work Sans', label: 'Work Sans', cssFamily: '"Work Sans", "Vazirmatn", sans-serif', category: 'latin', googleQuery: 'Work+Sans:wght@400;600;700;800' },
  { id: 'DM Sans', label: 'DM Sans', cssFamily: '"DM Sans", "Vazirmatn", sans-serif', category: 'latin', googleQuery: 'DM+Sans:wght@400;500;700' },
  { id: 'Barlow', label: 'Barlow', cssFamily: '"Barlow", "Vazirmatn", sans-serif', category: 'latin', googleQuery: 'Barlow:wght@400;600;700;800' },
  { id: 'Manrope', label: 'Manrope', cssFamily: '"Manrope", "Vazirmatn", sans-serif', category: 'latin', googleQuery: 'Manrope:wght@400;600;700;800' },
  { id: 'Cabin', label: 'Cabin', cssFamily: '"Cabin", "Vazirmatn", sans-serif', category: 'latin', googleQuery: 'Cabin:wght@400;600;700' },
  { id: 'Heebo', label: 'Heebo', cssFamily: '"Heebo", "Vazirmatn", sans-serif', category: 'latin', googleQuery: 'Heebo:wght@400;600;700;800' },
  { id: 'Kanit', label: 'Kanit', cssFamily: '"Kanit", "Vazirmatn", sans-serif', category: 'latin', googleQuery: 'Kanit:wght@400;600;700' },
  { id: 'Karla', label: 'Karla', cssFamily: '"Karla", "Vazirmatn", sans-serif', category: 'latin', googleQuery: 'Karla:wght@400;600;700;800' },
  { id: 'Fira Sans', label: 'Fira Sans', cssFamily: '"Fira Sans", "Vazirmatn", sans-serif', category: 'latin', googleQuery: 'Fira+Sans:wght@400;600;700;800' },
  { id: 'Playfair Display', label: 'Playfair Display', cssFamily: '"Playfair Display", "Vazirmatn", serif', category: 'latin', googleQuery: 'Playfair+Display:wght@400;600;700;800' },
  { id: 'Merriweather', label: 'Merriweather', cssFamily: '"Merriweather", "Vazirmatn", serif', category: 'latin', googleQuery: 'Merriweather:wght@400;700;900' },
];

const loadedFonts = new Set<string>(['Vazirmatn']);

export function ensureFontLoaded(fontId: string): void {
  if (typeof document === 'undefined') return;
  if (loadedFonts.has(fontId)) return;
  const opt = FONT_OPTIONS.find((f) => f.id === fontId);
  if (!opt?.googleQuery) {
    loadedFonts.add(fontId);
    return;
  }
  loadedFonts.add(fontId);
  const linkId = `pb-font-${fontId.replace(/\s+/g, '-').toLowerCase()}`;
  if (document.getElementById(linkId)) return;
  const link = document.createElement('link');
  link.id = linkId;
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${opt.googleQuery}&display=swap`;
  document.head.appendChild(link);
}

export function getFontCssFamily(fontId: string): string {
  return FONT_OPTIONS.find((f) => f.id === fontId)?.cssFamily ?? '"Vazirmatn", Tahoma, sans-serif';
}
