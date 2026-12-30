// Kick's native reward background_color is a six-digit RGB hex, not
// a Patogh-only skin or a color token. Preserve an unknown/missing value.
export const KICK_REWARD_DEFAULT_COLOR = '#00E701';

export function normalizeKickRewardColor(value: unknown): string | null {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim())
    ? value.trim().toUpperCase()
    : null;
}

// Use the higher WCAG contrast of black/white on the exact reward swatch.
// This is our accessible preview; Kick may render its card differently.
export function kickRewardPreviewForeground(value: string): '#000000' | '#FFFFFF' {
  const color = normalizeKickRewardColor(value);
  if (!color) return '#FFFFFF';
  const rgb = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255);
  const linear = rgb.map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const luminance = linear[0] * .2126 + linear[1] * .7152 + linear[2] * .0722;
  return (luminance + .05) / .05 >= 1.05 / (luminance + .05) ? '#000000' : '#FFFFFF';
}
