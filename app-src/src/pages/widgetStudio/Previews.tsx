// پیش‌نمایش‌های زنده کوچک (mini-render) برای تم‌ها و اسکین‌ها بدون وابستگی خارجی
import React from 'react';
import { AlertTriangle, Check, Heart } from 'lucide-react';
import { contrastRatio, ensureFont } from './registry';

function miniPatternBg(pattern: string, color: string) {
  switch (pattern) {
    case 'dots':
    case 'halftone':
      return `radial-gradient(${color}33 1.2px, transparent 1.2px) 0 0 / 9px 9px`;
    case 'grid':
    case 'bricks':
      return `linear-gradient(${color}22 1px, transparent 1px) 0 0 / 12px 12px, linear-gradient(90deg, ${color}22 1px, transparent 1px) 0 0 / 12px 12px`;
    case 'checker':
      return `repeating-conic-gradient(${color}22 0% 25%, transparent 0% 50%) 0 0 / 10px 10px`;
    case 'scanlines':
      return `repeating-linear-gradient(0deg, ${color}24 0 1px, transparent 1px 4px)`;
    case 'stripes':
    case 'hazard':
      return `repeating-linear-gradient(-45deg, ${color}24 0 3px, transparent 3px 9px)`;
    case 'tile':
      return `linear-gradient(45deg, ${color}26 15%, transparent 15%, transparent 85%, ${color}26 85%) 0 0 / 14px 14px`;
    case 'stars':
      return `radial-gradient(circle at 20% 25%, ${color}aa 1.2px, transparent 1.8px), radial-gradient(circle at 75% 30%, #fff 1px, transparent 1.6px), radial-gradient(circle at 55% 70%, ${color}99 1px, transparent 1.6px)`;
    default:
      return 'none';
  }
}

export function ThemePreview({
  item,
  active,
  onSelect,
  onDelete,
}: {
  item: any;
  active: boolean;
  onSelect: () => void;
  onDelete?: () => void;
}) {
  const bg = item.preview?.bg || item.bgColor || '#14101C';
  const surface = item.preview?.surface || bg;
  const accent = item.preview?.accent || item.accent || '#138A63';
  const text = item.preview?.text || item.textColor || '#FFFFFF';
  const secondary = item.preview?.secondary || item.dark?.secondary || accent;
  const pattern = item.decor?.pattern || 'none';
  const frame = item.decor?.frame || 'none';
  const font = item.design?.font || 'Vazirmatn';
  const ratio = contrastRatio(bg, text);
  const lowContrast = ratio < 4.5;

  return (
    <button
      type="button"
      className={'ws-mini-card' + (active ? ' is-active' : '')}
      onClick={() => {
        ensureFont(font);
        onSelect();
      }}
      aria-pressed={active}
      title={item.descriptionFa || item.nameFa}
    >
      <div
        className="ws-mini-stage"
        style={{
          background: bg,
          color: text,
          borderColor: frame === 'none' ? `${accent}55` : accent,
          borderRadius: frame === 'pixel' ? 0 : frame === 'arch' ? '14px 14px 6px 6px' : 10,
          borderWidth: frame === 'double' || frame === 'pixel' ? 2 : 1,
          borderStyle: frame === 'double' ? 'double' : 'solid',
        }}
      >
        <span
          className="ws-mini-pat"
          aria-hidden="true"
          style={{ background: miniPatternBg(pattern, secondary) }}
        />
        <span
          className="ws-mini-rail"
          aria-hidden="true"
          style={{ background: `linear-gradient(180deg, ${accent}, ${secondary})` }}
        />
        <div className="ws-mini-body" style={{ background: `${surface}cc` }}>
          <div className="ws-mini-title-row">
            <span className="ws-mini-dot" style={{ background: accent }} />
            <span className="ws-mini-title" style={{ color: text }}>
              {item.nameFa || item.name}
            </span>
          </div>
          <div className="ws-mini-bar">
            <i style={{ width: '68%', background: `linear-gradient(90deg, ${accent}, ${secondary})` }} />
          </div>
        </div>
        {active && (
          <span className="ws-mini-badge" aria-label="تم فعال">
            <Check size={12} />
          </span>
        )}
        {lowContrast && (
          <span className="ws-mini-warn" title={`کنتراست پایین: ${ratio}:1`}>
            <AlertTriangle size={12} />
          </span>
        )}
      </div>
      <div className="ws-mini-meta">
        <strong>{item.nameFa || item.name}</strong>
        {onDelete ? (
          <span
            role="button"
            tabIndex={0}
            className="ws-mini-del"
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.stopPropagation();
                onDelete();
              }
            }}
          >
            حذف
          </span>
        ) : (
          <small>{item.isCustom ? 'شخصی' : item.family}</small>
        )}
      </div>
    </button>
  );
}

export function SkinPreview({
  skin,
  active,
  favorite,
  onSelect,
  onToggleFavorite,
}: {
  skin: any;
  active: boolean;
  favorite: boolean;
  onSelect: () => void;
  onToggleFavorite: () => void;
}) {
  const bg = skin.bgColor || '#14101C';
  const text = skin.textColor || '#FFFFFF';
  const accent = skin.accent || '#138A63';
  const secondary = skin.secondary || accent;
  const pattern = skin.decor?.pattern || 'none';
  const frame = skin.decor?.frame || 'none';
  const ratio = contrastRatio(bg, text);

  return (
    <div className={'ws-skin-item' + (active ? ' is-active' : '')}>
      <button
        type="button"
        className="ws-mini-card"
        onClick={onSelect}
        aria-pressed={active}
        title={skin.nameFa}
      >
        <div
          className="ws-mini-stage ws-mini-stage--skin"
          style={{
            background: bg,
            color: text,
            borderColor: accent,
            borderRadius: frame === 'pixel' ? 0 : frame === 'arch' ? '12px 12px 4px 4px' : 9,
            borderStyle: frame === 'double' ? 'double' : 'solid',
            borderWidth: frame === 'double' || frame === 'pixel' ? 2 : 1,
          }}
        >
          <span
            className="ws-mini-pat"
            aria-hidden="true"
            style={{ background: miniPatternBg(pattern, secondary) }}
          />
          <span className="ws-mini-rail" aria-hidden="true" style={{ background: accent }} />
          <div className="ws-mini-body">
            <span className="ws-mini-title" style={{ color: text }}>
              نمونه
            </span>
            <div className="ws-mini-bar">
              <i style={{ width: '62%', background: accent }} />
            </div>
          </div>
          {active && (
            <span className="ws-mini-badge">
              <Check size={11} />
            </span>
          )}
          {ratio < 4.5 && (
            <span className="ws-mini-warn" title={`کنتراست: ${ratio}:1`}>
              <AlertTriangle size={11} />
            </span>
          )}
        </div>
        <div className="ws-mini-meta">
          <strong>{skin.nameFa}</strong>
        </div>
      </button>
      <button
        type="button"
        className={'ws-fav-btn' + (favorite ? ' is-fav' : '')}
        aria-label={favorite ? 'حذف از علاقه‌مندی‌ها' : 'افزودن به علاقه‌مندی‌ها'}
        aria-pressed={favorite}
        onClick={onToggleFavorite}
      >
        <Heart size={13} fill={favorite ? 'currentColor' : 'none'} />
      </button>
    </div>
  );
}
