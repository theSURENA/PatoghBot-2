// Minimal preview stub (original public/widget-engine/ was absent in the imported repo).
const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function digits(value, target = 'fa') {
  const s = String(value ?? '');
  if (target === 'en') {
    return s.replace(/[۰-۹]/g, (ch) => String(FA_DIGITS.indexOf(ch)));
  }
  return s.replace(/\d/g, (ch) => FA_DIGITS[Number(ch)]);
}

export function formatDateTime(ts = Date.now()) {
  try {
    return new Date(ts).toLocaleString('fa-IR');
  } catch {
    return String(ts);
  }
}
