// Minimal preview stub (original public/widget-engine/ was absent in the imported repo).
export function goal(_options, total = 0) {
  return { amount: Number(total) || 0, pct: 0 };
}

export function resetGoal(options = {}, _total = 0) {
  return { ...options };
}

export function restoreGoal(_options) {
  return null;
}
