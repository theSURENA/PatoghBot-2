export function goal(o, total) {
  let amount = Math.max(0, (o.source === 'دستی' ? 0 : total) + o.count - o.baseline),
    target = o.target;
  if (o.reached === 'رشد پنجاه‌درصدی') while (amount >= target) target = Math.ceil(1.5 * target);
  if (o.reached === 'دور تازه') amount %= target;
  return { amount, target, pct: Math.floor((amount * 100) / target) };
}
export function resetGoal(o, total, now = Date.now()) {
  return {
    priorBaseline: o.baseline,
    priorCount: o.count,
    resetAt: now,
    baseline: o.source === 'دستی' ? 0 : total,
    count: 0,
  };
}
export function restoreGoal(o, now = Date.now()) {
  if (!o.resetAt || now - o.resetAt > 30 * 86400000) return null;
  return { count: o.priorCount, baseline: o.priorBaseline, priorCount: 0, priorBaseline: 0, resetAt: 0 };
}
export function thresholds(o) {
  return [
    ...new Set(
      o.milestones
        .split(/[,، ]+/)
        .map((s) => Number(s.replace(/[۰-۹٠-٩]/g, (v) => String(v.charCodeAt(0) & 15))))
        .filter((n) => Number.isInteger(n) && n > 0 && n <= 100),
    ),
  ]
    .slice(0, 5)
    .sort((a, b) => a - b);
}
