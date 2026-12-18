// Original palettes. All patterns are local CSS or geometric primitives.
const rows = [
  ['مینیمال', '0B0B0C', '4C8DFF', 'DFE4EB', 2, 180, 'line'],
  ['نئون', '0A0614', 'A020F0', '22E0D0', 12, 200, 'scan'],
  ['مسابقه', '080A0E', '2BE07A', 'FF3B3B', 0, 150, 'cut'],
  ['گره‌چینی', '101C3D', '1FA6A0', 'C9A227', 8, 450, 'tile'],
  ['یلدا', '14060B', 'F2B84B', '9E1B32', 16, 420, 'seeds'],
  ['نوروز', '133020', 'F2A7C3', '3E7D3A', 26, 500, 'bloom'],
  ['فوتبال', '071D2A', '66EDAD', '419DED', 4, 180, 'pitch'],
  ['پاستل', '43283F', 'FFB7D5', 'B7E4FF', 24, 360, 'bloom'],
  ['انیمه', '211525', 'FF586E', 'F9DC6A', 12, 210, 'ink'],
  ['لوفای', '312719', 'E8DCC8', '8B6F47', 18, 560, 'grain'],
  ['موسیقی', '19093F', '36EFE5', 'A443FC', 12, 220, 'beat'],
  ['طبیعت', '1C301A', 'E3CB92', '4A6B3A', 32, 520, 'bloom'],
  ['گوتیک', '090608', 'E54F5E', 'F5E5C3', 2, 630, 'cut'],
  ['آسمان شب', '0B1330', 'E6BC74', 'BFC4F6', 12, 650, 'stars'],
  ['رترو', '220946', 'FF6BC7', '4CDDFD', 0, 200, 'scan'],
  ['مشکی و طلایی', '111111', 'EBC773', '8E7038', 6, 480, 'tile'],
  ['خیابانی', '090909', 'DAFF02', 'FFFFFF', 0, 150, 'ink'],
  ['هالووین', '22152D', 'FF8936', 'AC65E5', 22, 340, 'seeds'],
  ['کریسمس', '0C302A', 'FFECD9', 'EB354C', 16, 420, 'stars'],
  ['ولنتاین', '420E27', 'FF9EBA', 'EF477C', 30, 320, 'bloom'],
];
export const families = rows.map(([name, bg, accent, secondary, radius, enter, pattern], i) => ({
  // T8 is retired. Never renumber saved themes.
  slug: 'T' + (i < 6 ? i + 2 : i + 3),
  name,
  wave: i < 3 ? 1 : i < 7 ? 2 : i < 12 ? 3 : 4,
  radius,
  enter,
  pattern,
  dark: { bg: '#' + bg, accent: '#' + accent, secondary: '#' + secondary, text: '#FAFAFA' },
  light: { bg: '#FFFFFF', accent: '#' + bg, secondary: '#' + secondary, text: '#' + bg },
}));
