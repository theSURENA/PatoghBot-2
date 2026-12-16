import React from 'react';

export interface KickEmoteDef {
  id: string;
  code: string;
  labelFa: string;
  bg: string;
  border: string;
  fg: string;
  glyph: string;
  kickStyle?: boolean;
}

export const KICK_EMOTES: KickEmoteDef[] = [
  {
    id: '37226',
    code: 'KEKW',
    labelFa: 'خنده‌ی شدید',
    bg: 'rgba(245, 181, 68, 0.22)',
    border: 'rgba(245, 181, 68, 0.55)',
    fg: '#FFC966',
    glyph: '😂',
    kickStyle: true,
  },
  {
    id: '37230',
    code: 'PogU',
    labelFa: 'هیجان‌زده',
    bg: 'rgba(83, 252, 24, 0.18)',
    border: 'rgba(83, 252, 24, 0.5)',
    fg: '#53FC18',
    glyph: '😲',
    kickStyle: true,
  },
  {
    id: '37227',
    code: 'LULW',
    labelFa: 'خنده',
    bg: 'rgba(96, 165, 250, 0.2)',
    border: 'rgba(96, 165, 250, 0.5)',
    fg: '#93C5FD',
    glyph: '😆',
    kickStyle: true,
  },
  {
    id: '37229',
    code: 'OMEGALUL',
    labelFa: 'خنده‌ی انفجاری',
    bg: 'rgba(244, 63, 94, 0.2)',
    border: 'rgba(244, 63, 94, 0.5)',
    fg: '#FDA4AF',
    glyph: '🤣',
    kickStyle: true,
  },
  {
    id: '37234',
    code: 'pepeLaugh',
    labelFa: 'لبخند زیرپوستی',
    bg: 'rgba(52, 211, 153, 0.2)',
    border: 'rgba(52, 211, 153, 0.5)',
    fg: '#6EE7B7',
    glyph: '🐸',
    kickStyle: true,
  },
  {
    id: '37232',
    code: 'Sadge',
    labelFa: 'ناراحت',
    bg: 'rgba(139, 124, 246, 0.22)',
    border: 'rgba(139, 124, 246, 0.5)',
    fg: '#C4B5FD',
    glyph: '😢',
    kickStyle: true,
  },
  {
    id: '37215',
    code: 'catJAM',
    labelFa: 'ریتم موزیک',
    bg: 'rgba(251, 191, 36, 0.2)',
    border: 'rgba(251, 191, 36, 0.5)',
    fg: '#FDE68A',
    glyph: '🐱',
    kickStyle: true,
  },
  {
    id: '37221',
    code: 'EZ',
    labelFa: 'ایزی',
    bg: 'rgba(16, 185, 129, 0.2)',
    border: 'rgba(16, 185, 129, 0.5)',
    fg: '#34D399',
    glyph: '😎',
    kickStyle: true,
  },
  {
    id: '37224',
    code: 'HYPERS',
    labelFa: 'هایپ',
    bg: 'rgba(249, 115, 22, 0.2)',
    border: 'rgba(249, 115, 22, 0.5)',
    fg: '#FDBA74',
    glyph: '⚡',
    kickStyle: true,
  },
  {
    id: '37228',
    code: 'monkaS',
    labelFa: 'استرس',
    bg: 'rgba(234, 179, 8, 0.2)',
    border: 'rgba(234, 179, 8, 0.5)',
    fg: '#FACC15',
    glyph: '😰',
    kickStyle: true,
  },
  {
    id: '37222',
    code: 'GG',
    labelFa: 'خوب بازی شد',
    bg: 'rgba(83, 252, 24, 0.18)',
    border: 'rgba(83, 252, 24, 0.48)',
    fg: '#53FC18',
    glyph: '🏆',
    kickStyle: true,
  },
  {
    id: '37225',
    code: 'KickHeart',
    labelFa: 'قلب',
    bg: 'rgba(83, 252, 24, 0.18)',
    border: 'rgba(83, 252, 24, 0.52)',
    fg: '#53FC18',
    glyph: '💚',
    kickStyle: true,
  },
  {
    id: '90001',
    code: 'PatoghFire',
    labelFa: 'آتش پاتوق',
    bg: 'rgba(245, 181, 68, 0.25)',
    border: 'rgba(245, 181, 68, 0.6)',
    fg: '#FFC966',
    glyph: '🔥',
  },
  {
    id: '90002',
    code: 'PatoghChai',
    labelFa: 'چای پاتوق',
    bg: 'rgba(217, 119, 6, 0.24)',
    border: 'rgba(245, 181, 68, 0.55)',
    fg: '#FDE68A',
    glyph: '☕',
  },
  {
    id: '90003',
    code: 'PatoghGold',
    labelFa: 'تاج طلایی',
    bg: 'rgba(255, 201, 102, 0.24)',
    border: 'rgba(255, 201, 102, 0.65)',
    fg: '#FFC966',
    glyph: '👑',
  },
  {
    id: '90004',
    code: 'Kappa',
    labelFa: 'کاپا',
    bg: 'rgba(148, 163, 184, 0.22)',
    border: 'rgba(148, 163, 184, 0.5)',
    fg: '#E2E8F0',
    glyph: '😏',
  },
];

const EMOTE_BY_CODE = new Map<string, KickEmoteDef>(
  KICK_EMOTES.map((e) => [e.code.toLowerCase(), e])
);

const EMOTE_BY_ID = new Map<string, KickEmoteDef>(KICK_EMOTES.map((e) => [e.id, e]));

export function resolveKickEmote(codeOrId: string, nameHint?: string): KickEmoteDef | null {
  return (
    EMOTE_BY_CODE.get(codeOrId.toLowerCase()) ||
    EMOTE_BY_ID.get(codeOrId) ||
    (nameHint ? EMOTE_BY_CODE.get(nameHint.toLowerCase()) ?? null : null)
  );
}

// Real Kick emote images live on Kick's own CDN (no auth). The id in a
// [emote:<id>:<name>] token is digits-only, so chat text can never steer
// the URL. Batch 28: previously emotes rendered as fake emoji+text chips
// and unknown channel emotes as a green box -- Kick's own emotes never
// actually loaded. Now every token renders the real image.
export function kickEmoteUrl(id: string): string {
  return `/api/emote/${id}`; // server proxy to files.kick.com/emotes/<id>/fullsize
}

export function EmoteImage({
  id,
  name,
  compact = false,
}: {
  id: string;
  name: string;
  compact?: boolean;
}) {
  if (name === 'KickHeart') name = 'قلب';
  const [failed, setFailed] = React.useState(false);
  if (failed || !/^\d{1,20}$/.test(id)) {
    return (
      <span className="font-bold" dir="ltr" title={name}>
        {name}
      </span>
    );
  }
  return (
    <img
      src={kickEmoteUrl(id)}
      alt={name}
      title={name}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`inline-block align-middle mx-0.5 select-none ${
        compact ? 'w-5 h-5' : 'w-6 h-6'
      } object-contain`}
      dir="ltr"
    />
  );
}

export function EmoteChip({ emote, compact = false }: { emote: KickEmoteDef; compact?: boolean }) {
  // Real Kick emotes -> real CDN image. Invented Patogh codes have no Kick
  // image, so they keep their glyph chip.
  if (emote.kickStyle) {
    return <EmoteImage id={emote.id} name={emote.code} compact={compact} />;
  }
  return (
    <span
      title={`${emote.code} · ${emote.labelFa}`}
      className={`inline-flex items-center gap-1 align-middle rounded-lg border font-bold select-none mx-0.5 ${
        compact ? 'px-1.5 py-0.2 text-[10px]' : 'px-1.5 py-0.5 text-[11px]'
      }`}
      style={{
        backgroundColor: emote.bg,
        borderColor: emote.border,
        color: emote.fg,
      }}
      dir="ltr"
    >
      <span className="text-[1.05em] leading-none">{emote.glyph}</span>
      <span className="font-extrabold">{emote.code}</span>
    </span>
  );
}

export function ChatMessageText({
  text,
  compact = false,
}: {
  text: string;
  compact?: boolean;
}) {
  // Supports both `[emote:37226:KEKW]` Kick format and bare emote codes like `KEKW`, `PogU`, `PatoghFire`
  const tokenRegex = /(https?:\/\/[^\s<>]+|kick\.com\/[\w-]+|\[emote:\d+:[^\]]+\]|\b(?:KEKW|PogU|LULW|OMEGALUL|pepeLaugh|Sadge|catJAM|EZ|HYPERS|monkaS|GG|KickHeart|PatoghFire|PatoghChai|PatoghGold|Kappa)\b)/g;
  const parts = text.split(tokenRegex);

  return (
    <>
      {parts.map((part, idx) => {
        if (!part) return null;
        if (/^(https?:\/\/|kick\.com\/)/i.test(part)) {
          try {
            const url = new URL(part.startsWith('kick.com/') ? 'https://'+part : part);
            return <a key={idx} href={url.href} target="_blank" rel="noopener noreferrer" dir="ltr"
              className="inline-flex max-w-full items-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 font-bold text-[var(--accent-ink)] break-all">↗ {url.hostname==='kick.com' ? 'کانال '+url.pathname.slice(1) : url.hostname}</a>;
          } catch {return part}
        }
        if (part.startsWith('[emote:') && part.endsWith(']')) {
          const inner = part.slice(7, -1);
          const [id, name = 'Emote'] = inner.split(':');
          const found = resolveKickEmote(id, name);
          if (found && found.kickStyle) {
            return <EmoteImage key={idx} id={id} name={name} compact={compact} />;
          }
          if (found) {
            return <EmoteChip key={idx} emote={found} compact={compact} />;
          }
          // Channel/global emote not in the quick list: still Kick's own
          // image, straight from the token id.
          return <EmoteImage key={idx} id={id} name={name} compact={compact} />;
        }
        const direct = resolveKickEmote(part);
        if (direct) {
          return <EmoteChip key={idx} emote={direct} compact={compact} />;
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </>
  );
}

export function EmotePickerPanel({
  onSelect,
  compact = false,
}: {
  onSelect: (token: string) => void;
  compact?: boolean;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)] px-1">
        <span>ایموت‌های سریع چت</span>
        <span>کلیک برای درج</span>
      </div>
      <div className={`grid gap-1.5 ${compact ? 'grid-cols-4' : 'grid-cols-4 sm:grid-cols-6'}`}>
        {KICK_EMOTES.map((em) => (
          <button
            key={em.code}
            type="button"
            onClick={() => onSelect(em.code)}
            title={em.labelFa}
            className="rounded-xl px-2 py-1.5 border text-center hover:scale-[1.03] transition-transform flex flex-col items-center justify-center gap-0.5"
            style={{
              backgroundColor: em.bg,
              borderColor: em.border,
              color: em.fg,
            }}
          >
            {em.kickStyle ? (
              <img
                src={kickEmoteUrl(em.id)}
                alt={em.labelFa}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="w-7 h-7 object-contain"
              />
            ) : (
              <span className="text-base leading-none">{em.glyph}</span>
            )}
            <span className="text-[9px] font-extrabold truncate max-w-full" dir="ltr">
              {em.code === 'KickHeart' ? em.labelFa : em.code}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
