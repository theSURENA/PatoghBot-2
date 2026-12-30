import React, { useEffect, useId, useMemo } from 'react';
import { ensureFontLoaded, getFontCssFamily, getFontWeight } from '../../design-system/fonts';
import type {
  AnimationType,
  EasingType,
  GradientConfig,
  WidgetDesign,
} from '../../contract/types';
import { hexToRgba } from '../../utils/format';

export function gradientToCss(g: GradientConfig | null | undefined): string | null {
  if (!g || !g.stops || g.stops.length === 0) return null;
  const stopsStr = g.stops
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((s) => `${typeof s.opacity === 'number' && Number.isFinite(s.opacity) && s.opacity < 100 ? hexToRgba(s.color, s.opacity / 100) : s.color} ${s.position}%`)
    .join(', ');
  if (g.type === 'radial') {
    return `radial-gradient(circle, ${stopsStr})`;
  }
  return `linear-gradient(${g.angle}deg, ${stopsStr})`;
}

export function getEnterKeyframes(enter: AnimationType): {
  initialTransform: string;
  initialOpacity: number;
} {
  switch (enter) {
    case 'fade':
      return { initialTransform: 'translate3d(0,0,0) scale(1)', initialOpacity: 0 };
    case 'slide-right':
      return { initialTransform: 'translate3d(40px,0,0)', initialOpacity: 0 };
    case 'slide-left':
      return { initialTransform: 'translate3d(-40px,0,0)', initialOpacity: 0 };
    case 'slide-up':
      return { initialTransform: 'translate3d(0,32px,0)', initialOpacity: 0 };
    case 'slide-down':
      return { initialTransform: 'translate3d(0,-32px,0)', initialOpacity: 0 };
    case 'pop':
      return { initialTransform: 'scale(0.84)', initialOpacity: 0 };
    case 'bounce':
      return { initialTransform: 'translate3d(0,-24px,0) scale(0.88)', initialOpacity: 0 };
    case 'flip':
      return { initialTransform: 'perspective(600px) rotateX(65deg)', initialOpacity: 0 };
    case 'zoom':
      return { initialTransform: 'scale(0.65)', initialOpacity: 0 };
    case 'elastic':
      return { initialTransform: 'scale(0.72) translate3d(0,12px,0)', initialOpacity: 0 };
    case 'swing':
      return { initialTransform: 'rotate(-6deg) scale(0.92)', initialOpacity: 0 };
    default:
      return { initialTransform: 'translate3d(0,0,0)', initialOpacity: 1 };
  }
}

export function getEasingCss(easing: EasingType, custom?: [number, number, number, number]): string {
  switch (easing) {
    case 'spring':
      return 'cubic-bezier(0.175, 0.885, 0.32, 1.275)';
    case 'bounce':
      return 'cubic-bezier(0.34, 1.56, 0.64, 1)';
    case 'linear':
      return 'linear';
    case 'custom':
      if (custom && custom.length === 4) {
        return `cubic-bezier(${custom.join(',')})`;
      }
      return 'cubic-bezier(0.22, 1, 0.36, 1)';
    case 'ease-out':
    default:
      return 'cubic-bezier(0.22, 1, 0.36, 1)';
  }
}

export function scopeCustomCss(css: string, scopeId: string): string {
  if (!css.trim()) return '';
  // Basic safe scoping: wrap top-level rules or prepend scope selector
  const sanitized = css.replace(/<\/?style[^>]*>/gi, '');
  if (sanitized.includes('{')) {
    return sanitized
      .split('}')
      .map((block) => {
        const trimmed = block.trim();
        if (!trimmed) return '';
        if (trimmed.startsWith('@')) return `${trimmed}}`;
        const idx = trimmed.indexOf('{');
        if (idx === -1) return '';
        const selector = trimmed.slice(0, idx).trim();
        const body = trimmed.slice(idx + 1);
        const scopedSel = selector
          .split(',')
          .map((s) => `#${scopeId} ${s.trim() === ':root' || s.trim() === ':host' ? '' : s.trim()}`.trim())
          .join(', ');
        return `${scopedSel} { ${body} }`;
      })
      .join('\n');
  }
  return `#${scopeId} { ${sanitized} }`;
}

export interface WidgetFrameProps {
  design: WidgetDesign;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  isEntering?: boolean;
  isExiting?: boolean;
  bare?: boolean;
}

export const WidgetFrame: React.FC<WidgetFrameProps> = ({
  design,
  children,
  className = '',
  style,
  isEntering = false,
  isExiting = false,
  bare = false,
}) => {
  const reactId = useId().replace(/:/g, '');
  const scopeId = `pb_w_${reactId}`;

  useEffect(() => {
    ensureFontLoaded(design.typography.fontFamily,design.typography.fontWeight);
  }, [design.typography.fontFamily,design.typography.fontWeight]);

  const scopedCss = useMemo(() => scopeCustomCss(design.customCss, scopeId), [design.customCss, scopeId]);

  const bgOpacity = design.colors.backgroundOpacity ?? 0.92;
  const grad = gradientToCss(design.gradient);
  const bgValue = grad ?? hexToRgba(design.colors.background, bgOpacity);

  const radius = design.shape.pill ? 999 : design.shape.radius;
  const borderColor = design.skin === 'patogh-lime'
    ? hexToRgba(design.colors.border, 0.55)
    : design.skin === 'glass'
      ? hexToRgba(design.colors.border, 0.22)
      : design.colors.border;

  const boxShadow = design.shape.boxShadow?.enabled
    ? `${design.shape.boxShadow.x}px ${design.shape.boxShadow.y}px ${design.shape.boxShadow.blur}px ${design.shape.boxShadow.spread}px ${hexToRgba(design.shape.boxShadow.color, 0.48)}`
    : undefined;

  const textShadow = design.typography.shadow
    ? `${design.typography.shadow.x}px ${design.typography.shadow.y}px ${design.typography.shadow.blur}px ${design.typography.shadow.color}`
    : undefined;

  const textStroke = design.typography.outline && design.typography.outline.width > 0
    ? `${design.typography.outline.width}px ${design.typography.outline.color}`
    : undefined;

  const widthStyle: React.CSSProperties =
    design.shape.widthMode === 'px' && design.shape.widthValue
      ? { width: `${design.shape.widthValue}px` }
      : design.shape.widthMode === 'percent' && design.shape.widthValue
        ? { width: `${design.shape.widthValue}%` }
        : {};

  const idleAnim =
    design.animation.idle === 'float'
      ? 'pb-idle-float 3.4s ease-in-out infinite'
      : design.animation.idle === 'pulse'
        ? 'pb-idle-pulse 2.6s ease-in-out infinite'
        : undefined;

  const enterPreset = getEnterKeyframes(design.animation.enter);
  const easing = getEasingCss(design.animation.easing, design.animation.customBezier);
  const transitionMs = isExiting ? design.animation.exitMs : design.animation.enterMs;

  const motionStyle: React.CSSProperties = isEntering
    ? { opacity: enterPreset.initialOpacity, transform: enterPreset.initialTransform }
    : isExiting
      ? { opacity: 0, transform: 'scale(0.94)', transition: `transform ${transitionMs}ms ${easing}, opacity ${transitionMs}ms ${easing}` }
      : { opacity: design.shape.opacity, transform: 'translate3d(0,0,0) scale(1)', transition: `transform ${transitionMs}ms ${easing}, opacity ${transitionMs}ms ${easing}` };

  // Skin-specific surface decorations
  const isGlass = design.skin === 'glass' || design.skin === 'glass-panel';
  const isTicket = design.skin === 'ticket' || design.skin === 'ticket-rush';
  const isMech = design.skin === 'mech';
  const isNeonRail = design.skin === 'neon-rail';
  const isPulseGrid = design.skin === 'pulse-grid';
  const isHolo = design.skin === 'holo' || design.skin === 'rainbow';

  const frameStyle = (bare
    ? {
        fontFamily: getFontCssFamily(design.typography.fontFamily),
        fontSynthesis:'none',
        '--pb-font-weight': getFontWeight(design.typography.fontFamily,design.typography.fontWeight),
        color: design.colors.text,
        ...motionStyle,
        ...style,
      }
    : {
        position: 'relative',
        overflow: 'hidden',
        background: bgValue,
        color: design.colors.text,
        borderRadius: `${radius}px`,
        borderStyle: isTicket ? 'dashed' : 'solid',
        borderWidth: `${design.shape.borderWidth}px`,
        borderColor,
        padding: `${design.shape.padding}px`,
        boxShadow,
        backdropFilter: isGlass ? 'blur(14px) saturate(1.3)' : undefined,
        WebkitBackdropFilter: isGlass ? 'blur(14px) saturate(1.3)' : undefined,
        fontFamily: getFontCssFamily(design.typography.fontFamily),
        fontSynthesis:'none',
        '--pb-font-weight': getFontWeight(design.typography.fontFamily,design.typography.fontWeight),
        fontSize: `${design.typography.fontSize}px`,
        fontWeight: getFontWeight(design.typography.fontFamily,design.typography.fontWeight),
        letterSpacing: `${design.typography.letterSpacing}px`,
        lineHeight: design.typography.lineHeight,
        textAlign: design.typography.align,
        textTransform: design.typography.textTransform,
        textShadow,
        WebkitTextStroke: textStroke,
        clipPath: isMech
          ? 'polygon(12px 0, 100% 0, 100% calc(100% - 12px), calc(100% - 12px) 100%, 0 100%, 0 12px)'
          : undefined,
        animation: idleAnim,
        ...widthStyle,
        ...motionStyle,
        ...style,
      }
  ) as React.CSSProperties;

  return (
    <div id={scopeId} className={`pb-widget-frame ${design.customClass ?? ''} ${className}`} style={frameStyle}>
      {scopedCss && <style>{scopedCss}</style>}

      {!bare && isNeonRail && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            insetBlock: 0,
            insetInlineStart: 0,
            width: 4,
            backgroundColor: design.colors.accent,
          }}
        />
      )}

      {!bare && isPulseGrid && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            backgroundImage: `radial-gradient(${hexToRgba(design.colors.accent, 0.16)} 1px, transparent 1px)`,
            backgroundSize: '14px 14px',
          }}
        />
      )}

      {!bare && isHolo && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            borderRadius: `${radius}px`,
            padding: 1.5,
            background: 'linear-gradient(120deg, rgba(181,242,61,0.5), rgba(76,195,255,0.55), rgba(255,194,75,0.45), rgba(181,242,61,0.5))',
            WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            WebkitMaskComposite: 'xor',
            maskComposite: 'exclude',
          }}
        />
      )}

      {!bare && isMech && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            insetInline: 0,
            bottom: 0,
            height: 4,
            pointerEvents: 'none',
            backgroundImage: `repeating-linear-gradient(-45deg, ${design.colors.accent}, ${design.colors.accent} 6px, transparent 6px, transparent 12px)`,
            opacity: 0.75,
          }}
        />
      )}

      {!bare && design.skin === 'boss-aegis' && (
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', opacity: 0.3 }}
        >
          <path d="M2 16 L2 2 L16 2" stroke={design.colors.accent} strokeWidth="2.5" fill="none" />
          <path d="M84 2 L98 2 L98 16" stroke={design.colors.accent} strokeWidth="2.5" fill="none" />
          <path d="M2 84 L2 98 L16 98" stroke={design.colors.accent} strokeWidth="2.5" fill="none" />
          <path d="M84 98 L98 98 L98 84" stroke={design.colors.accent} strokeWidth="2.5" fill="none" />
        </svg>
      )}

      {!bare && design.animation.idle === 'shimmer' && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            insetBlock: 0,
            width: '35%',
            pointerEvents: 'none',
            background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.16), transparent)',
            animation: 'pb-idle-shimmer 3.2s ease-in-out infinite',
          }}
        />
      )}

      <div
        style={{
          position: 'relative',
          zIndex: 1,
          ...(design.typography.textBackground?.enabled
            ? {
                display: 'inline-block',
                backgroundColor: hexToRgba(
                  design.typography.textBackground.color,
                  design.typography.textBackground.opacity
                ),
                borderRadius: `${design.typography.textBackground.radius}px`,
                padding: '4px 10px',
              }
            : {}),
        }}
      >
        {children}
      </div>
    </div>
  );
};
