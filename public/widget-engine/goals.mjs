// Restored minimal ES module stub (original file truncated during GitHub import)
export function goal(o = {}, total = 0) {
  const target = Math.max(1, Number(o.target) || 1);
  const base = Number(o.baseline) || 0;
  const amount = Math.max(0, Number(total || 0) - base);
  const pct = Math.min(100, Math.round((amount / target) * 100));
  return { amount, pct, target };
}

export function resetGoal(o = {}, total = 0) {
  return {
    priorBaseline: Number(o.baseline) || 0,
    priorCount: Number(total) || 0,
    baseline: Number(total) || 0,
    resetAt: Date.now(),
  };
}

export function restoreGoal(o = {}) {
  const resetAt = Number(o.resetAt) || 0;
  if (!resetAt || Date.now() - resetAt > 30 * 24 * 3600 * 1000) return null;
  return {
    baseline: Number(o.priorBaseline) || 0,
    resetAt: 0,
  };
}
