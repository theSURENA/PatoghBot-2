import React from 'react';

interface PatoghLogoProps {
  showBeta?: boolean;
  size?: 'sm' | 'md' | 'lg';
  compact?: boolean;
}

export function PatoghLogo({ showBeta = true, size = 'md', compact = false }: PatoghLogoProps) {
  const boxSize = size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-10 h-10' : 'w-9 h-9';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-xl' : 'text-lg';

  return (
    <span className="pb-fixed-logo inline-flex items-center gap-2.5 shrink-0 select-none">
      {/* Custom PatoghBot Amber Chat-Mark SVG */}
      <span
        className={`${boxSize} relative rounded-xl flex items-center justify-center shrink-0 border border-[#F3EBD6]/45 shadow-[0_8px_20px_-8px_rgba(19,138,99,0.55),inset_0_1px_0_rgba(255,255,255,0.45)]`}
        style={{
          background: 'linear-gradient(145deg, #0E6B4C 0%, #02110C 100%)',
        }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 28 28" className="w-[62%] h-[62%]" fill="none">
          {/* Geometric Persian-inspired chat bubble */}
          <path
            d="M6.5 6.5H21.5C22.88 6.5 24 7.62 24 9V17.5C24 18.88 22.88 20 21.5 20H15.8L11.2 23.6C10.55 24.1 9.6 23.64 9.6 22.82V20H6.5C5.12 20 4 18.88 4 17.5V9C4 7.62 5.12 6.5 6.5 6.5Z"
            fill="#F3EBD6"
          />
          {/* Geometric three-dot / پ signature motif inside bubble */}
          <circle cx="10.2" cy="13.2" r="1.45" fill="#F3EBD6" />
          <circle cx="14.2" cy="13.2" r="1.45" fill="#F3EBD6" />
          <circle cx="18.2" cy="13.2" r="1.45" fill="#F3EBD6" />
        </svg>
      </span>

      {!compact && (
        <span className="inline-flex items-center gap-2 whitespace-nowrap">
          <span className={`${textSize} font-extrabold text-[var(--text-primary)]`}>
            پاتوق‌بات
          </span>
          {showBeta && (
            <bdi
              dir="ltr"
              className="px-1.5 py-0.5 rounded-md text-[10px] font-bold leading-none border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-ink)] uppercase"
              style={{ letterSpacing: '0.06em' }}
            >
              BETA
            </bdi>
          )}
        </span>
      )}
    </span>
  );
}
