const { httpError } = require('./errors');
const { containsBanned, normalize } = require('./persian');

const DEFAULT_FILTERS = Object.freeze({
  links: false,
  caps: false,
  repeated: false,
  duplicates: false,
  max_message_length: 0,
  allowed_domains: [],
});

function parseFilters(value, base = DEFAULT_FILTERS) {
  if (value === undefined || value === null) return { ...base, allowed_domains: [...base.allowed_domains] };
  if (typeof value !== 'object' || Array.isArray(value)) throw httpError(400, 'تنظیمات مادریشن معتبر نیست');
  const filters = { ...base, ...value };
  for (const key of ['links', 'caps', 'repeated', 'duplicates']) {
    if (typeof filters[key] !== 'boolean') throw httpError(400, 'وضعیت یکی از فیلترهای مادریشن معتبر نیست');
  }
  const maxLength = filters.max_message_length;
  if (!Number.isInteger(maxLength) || maxLength < 0 || maxLength > 500) throw httpError(400, 'حد طول پیام باید بین صفر تا ۵۰۰ نویسه باشد');
  if (!Array.isArray(filters.allowed_domains) || filters.allowed_domains.length > 50) throw httpError(400, 'فهرست دامنه‌های مجاز معتبر نیست');
  const allowedDomains = [...new Set(filters.allowed_domains.map((item) => {
    const domain = String(item || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#]/)[0];
    if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)) {
      throw httpError(400, 'یکی از دامنه‌های مجاز معتبر نیست');
    }
    return domain;
  }))];
  return { links: filters.links, caps: filters.caps, repeated: filters.repeated, duplicates: filters.duplicates, max_message_length: maxLength, allowed_domains: allowedDomains };
}

function disallowedLink(text, domains) {
  const links = String(text).match(/(?:https?:\/\/|www\.)[^\s<>()]+/gi) || [];
  return links.some((link) => {
    let host = '';
    try { host = new URL(link.startsWith('www.') ? `https://${link}` : link).hostname.toLowerCase(); } catch { return true; }
    return !domains.some((domain) => host === domain || host.endsWith(`.${domain}`));
  });
}

function moderationReasons(text, bannedWords, filters = DEFAULT_FILTERS) {
  const value = String(text ?? '');
  const reasons = [];
  if (containsBanned(value, bannedWords)) reasons.push('واژه‌ی ممنوع');
  if (filters.links && disallowedLink(value, filters.allowed_domains || [])) reasons.push('پیوند خارج از فهرست مجاز');
  if (filters.caps) {
    const letters = value.match(/[A-Za-z]/g) || [];
    const uppercase = value.match(/[A-Z]/g) || [];
    if (letters.length >= 8 && uppercase.length / letters.length >= 0.75) reasons.push('حروف بزرگ پی‌درپی');
  }
  if (filters.repeated) {
    const words = normalize(value).split(/\s+/).filter(Boolean);
    const repeatedWord = words.some((word, index) => word.length > 1 && word === words[index + 1] && word === words[index + 2]);
    if (/(.)\1{4,}/u.test(value) || repeatedWord) reasons.push('تکرار نویسه یا واژه');
  }
  if (filters.max_message_length > 0 && Array.from(value).length > filters.max_message_length) reasons.push('پیام بیش‌ازحد بلند');
  return reasons;
}

module.exports = { DEFAULT_FILTERS, parseFilters, moderationReasons };
