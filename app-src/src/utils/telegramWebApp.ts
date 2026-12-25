export interface TelegramThemeParams {
  bg_color?: string;
  secondary_bg_color?: string;
  text_color?: string;
  hint_color?: string;
  link_color?: string;
  button_color?: string;
  button_text_color?: string;
  header_bg_color?: string;
  accent_text_color?: string;
}

export interface TelegramWebAppUser {
  id?: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
}

export interface TelegramWebAppInstance {
  initData?: string;
  initDataUnsafe?: {
    user?: TelegramWebAppUser;
    start_param?: string;
  };
  colorScheme?: 'light' | 'dark';
  platform?: string;
  themeParams?: TelegramThemeParams;
  viewportHeight?: number;
  viewportStableHeight?: number;
  isExpanded?: boolean;
  ready?: () => void;
  expand?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  BackButton?: {
    show: () => void;
    hide: () => void;
    onClick: (cb: () => void) => void;
    offClick: (cb: () => void) => void;
  };
  HapticFeedback?: {
    impactOccurred?: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
    notificationOccurred?: (type: 'error' | 'success' | 'warning') => void;
    selectionChanged?: () => void;
  };
  onEvent?: (eventType: string, cb: () => void) => void;
  offEvent?: (eventType: string, cb: () => void) => void;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebAppInstance;
    };
  }
}

export function getTelegramWebApp(): TelegramWebAppInstance | null {
  if (typeof window === 'undefined') return null;
  return window.Telegram?.WebApp ?? null;
}

function parseHexLuminance(hex?: string): number | null {
  if (!hex || typeof hex !== 'string') return null;
  const clean = hex.trim().replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const linearize = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

function contrastRatio(lumA: number, lumB: number): number {
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

export interface SafeTelegramPalette {
  isInsideTelegram: boolean;
  colorScheme: 'dark' | 'light';
  canvasBg: string;
  glassSurface: string;
  glassElevated: string;
  textPrimary: string;
  textSecondary: string;
  accentHex: string;
  tgUserLabel: string | null;
  initData: string;
}

/**
 * Resolves Telegram themeParams into high-contrast, legible PatoghBot dark-amber colors.
 * Follows Telegram's theme when available while enforcing WCAG AA contrast (>= 4.5:1)
 * so text never becomes unreadable on light or low-contrast client themes.
 */
export function resolveSafeTelegramPalette(
  followTelegramTheme: boolean
): SafeTelegramPalette {
  const tg = getTelegramWebApp();
  const params = tg?.themeParams ?? {};
  const initData = tg?.initData?.trim() ?? '';
  const user = tg?.initDataUnsafe?.user;
  const tgUserLabel = user
    ? user.username
      ? `@${user.username}`
      : [user.first_name, user.last_name].filter(Boolean).join(' ')
    : null;

  const baseDark: SafeTelegramPalette = {
    isInsideTelegram: Boolean(tg && (initData || tg.platform || tg.colorScheme || user)),
    colorScheme: 'dark',
    canvasBg: '#0c0a12',
    glassSurface: 'rgba(24, 20, 34, 0.76)',
    glassElevated: 'rgba(34, 29, 48, 0.82)',
    textPrimary: '#f4f1ea',
    textSecondary: '#c2bab0',
    accentHex: '#2A5C42',
    tgUserLabel,
    initData,
  };

  if (!tg || !followTelegramTheme) {
    return baseDark;
  }

  const bgLum = parseHexLuminance(params.bg_color);
  // Only adopt Telegram bg_color if it is genuinely dark (luminance <= 0.14);
  // otherwise keep plum-black so dark amber glass remains sharp and legible.
  const canvasBg = bgLum !== null && bgLum <= 0.14 ? params.bg_color! : baseDark.canvasBg;
  const finalBgLum = parseHexLuminance(canvasBg) ?? 0.01;

  const textLum = parseHexLuminance(params.text_color);
  const textPrimary =
    textLum !== null && contrastRatio(textLum, finalBgLum) >= 7
      ? params.text_color!
      : baseDark.textPrimary;

  // Harmonize secondary background tint if dark enough
  const secLum = parseHexLuminance(params.secondary_bg_color);
  const glassSurface =
    secLum !== null && secLum <= 0.18
      ? `${params.secondary_bg_color}cc`
      : baseDark.glassSurface;

  return {
    ...baseDark,
    isInsideTelegram: true,
    canvasBg,
    glassSurface,
    textPrimary,
    // Preserve warm amber identity for PatoghBot while respecting Telegram dark surfaces
    accentHex: baseDark.accentHex,
  };
}

export function triggerTelegramHaptic(
  kind: 'tap' | 'success' | 'error' = 'tap'
): void {
  try {
    const haptic = getTelegramWebApp()?.HapticFeedback;
    if (!haptic) return;
    if (kind === 'tap') {
      haptic.impactOccurred?.('light');
    } else if (kind === 'success') {
      haptic.notificationOccurred?.('success');
    } else {
      haptic.notificationOccurred?.('error');
    }
  } catch {
    // No-op outside Telegram
  }
}
