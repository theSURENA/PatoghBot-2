// Fixed-window limiter, kept in memory. Keys by client IP unless a bounded key is provided.
function rateLimit({ windowMs, max, key }) {
  let hits = new Map();
  setInterval(() => { hits = new Map(); }, windowMs).unref();
  const keyOf = key || ((req) => req.ip);

  return (req, res, next) => {
    const k = keyOf(req);
    const n = (hits.get(k) || 0) + 1;
    hits.set(k, n);
    if (n > max) return res.status(429).json({ error: 'rate_limited', message: 'درخواست‌ها زیاد است، کمی صبر کنید' });
    next();
  };
}

module.exports = { rateLimit };
