// Existing owner-authored content stays intact in storage and in the editor.
// Do not publish unsupported access claims, even in older FAQ or model replies.
function hasAccessClaim(value) {
  const normalized = String(value).normalize('NFKC').replace(/[‌‍ـ]/g, ' ').replace(/ي/g, 'ی').replace(/\s+/g, ' ');
  return /v[\s.‌-]*p[\s.‌-]*n|وی[\s‌]*پی[\s‌]*ان|فیلتر[\s‌]*شکن|(?:بدون|بی نیاز از)(?: نیاز به)? (?:تغییر (?:آی[‌ ]?پی|IP)|پروکسی|فیلتر|رفع تحریم|محدودیت شبکه)|دور زدن (?:فیلتر|تحریم)|دسترسی آزاد از ایران/i.test(normalized);
}

function publicCopy(value) {
  return String(value || '')
    .replace(/\/start@PatoghKickBot/gi, 'شروع از طریق پیوند ربات')
    .replace(/@?PatoghKickBot/gi, 'ربات پاتوق‌بات')
    .replace(/kick(?:bot|s)?|(?<![آ-ی])کـ*[یي]ـ*ک(?![آ-ی])/gi, 'سرویس پخش');
}

module.exports = { hasAccessClaim, publicCopy };
