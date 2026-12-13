import React from 'react';

export interface BuiltinMediaItem {
  id: string;
  labelFa: string;
  accentDefault: string;
}

export const BUILTIN_MEDIA: BuiltinMediaItem[] = [
  { id: 'builtin:heart', labelFa: 'قلب جهنده', accentDefault: '#FF5C7A' },
  { id: 'builtin:star', labelFa: 'ستاره درخشان', accentDefault: '#FFC24B' },
  { id: 'builtin:coin', labelFa: 'سکه چرخان', accentDefault: '#FFC24B' },
  { id: 'builtin:trophy', labelFa: 'جام قهرمانی', accentDefault: '#B5F23D' },
  { id: 'builtin:flame', labelFa: 'آتش پرانرژی', accentDefault: '#FF7849' },
  { id: 'builtin:confetti', labelFa: 'انفجار کنفتی', accentDefault: '#B5F23D' },
  { id: 'builtin:wave', labelFa: 'موج صدا', accentDefault: '#4CC3FF' },
  { id: 'builtin:shield', labelFa: 'نشان تأیید', accentDefault: '#3DDC84' },
  { id: 'builtin:rocket', labelFa: 'موشک صعود', accentDefault: '#B5F23D' },
  { id: 'builtin:crown', labelFa: 'تاج پادشاهی', accentDefault: '#FFC24B' },
];

export const BuiltinMediaArtwork: React.FC<{
  source: string;
  customUrl?: string | null;
  accentColor?: string;
  size?: number;
}> = ({ source, customUrl, accentColor = '#B5F23D', size = 56 }) => {
  if (source === 'none') return null;
  if (source === 'custom' && customUrl) {
    const isVideo = /\.(mp4|webm|mov)(\?|$)/i.test(customUrl);
    if (isVideo) {
      return (
        <video
          src={customUrl}
          autoPlay
          loop
          muted
          playsInline
          style={{ width: size, height: size, objectFit: 'cover', borderRadius: 12 }}
        />
      );
    }
    return (
      <img
        src={customUrl}
        alt="رسانه هشدار"
        referrerPolicy="no-referrer"
        style={{ width: size, height: size, objectFit: 'contain', borderRadius: 12 }}
      />
    );
  }

  const common = {
    width: size,
    height: size,
    viewBox: '0 0 64 64',
    fill: 'none',
    'aria-hidden': true as const,
  };

  switch (source) {
    case 'builtin:heart':
      return (
        <svg {...common} className="animate-[pb-idle-pulse_1.3s_ease-in-out_infinite]">
          <path
            d="M32 54C32 54 10 40.4 10 23.6C10 16.6 15.4 11 22.2 11C26.4 11 30.1 13.2 32 16.5C33.9 13.2 37.6 11 41.8 11C48.6 11 54 16.6 54 23.6C54 40.4 32 54 32 54Z"
            fill="#FF5C7A"
            stroke="#FFF2F4"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <circle cx="22" cy="21" r="3" fill="#FFFFFF" fillOpacity="0.55" />
        </svg>
      );
    case 'builtin:star':
      return (
        <svg {...common} className="animate-[pb-idle-float_2.2s_ease-in-out_infinite]">
          <path
            d="M32 8L38.9 22.1L54.4 24.4L43.2 35.3L45.8 50.8L32 43.5L18.2 50.8L20.8 35.3L9.6 24.4L25.1 22.1L32 8Z"
            fill="#FFC24B"
            stroke="#FFF4D1"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'builtin:coin':
      return (
        <svg {...common} className="animate-[pb-idle-pulse_1.6s_ease-in-out_infinite]">
          <circle cx="32" cy="32" r="22" fill="#FFC24B" stroke="#8C5D0A" strokeWidth="3" />
          <circle cx="32" cy="32" r="15" stroke="#FFF3C4" strokeWidth="2" strokeDasharray="4 3" />
          <path d="M32 21V43M27 26C27 23.8 29.2 22 32 22C34.8 22 37 23.8 37 26C37 28.5 34.5 29.5 32 30.5C29.5 31.5 27 32.5 27 35.5C27 38 29.2 40 32 40C34.8 40 37 38 37 35.5" stroke="#5A3A04" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );
    case 'builtin:trophy':
      return (
        <svg {...common}>
          <path d="M20 14H44V26C44 32.6 38.6 38 32 38C25.4 38 20 32.6 20 26V14Z" fill={accentColor} stroke="#14181D" strokeWidth="2.4" />
          <path d="M20 18H13C13 24 16 28 20 28M44 18H51C51 24 48 28 44 28" stroke={accentColor} strokeWidth="3" strokeLinecap="round" />
          <path d="M32 38V48M22 50H42" stroke={accentColor} strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );
    case 'builtin:flame':
      return (
        <svg {...common} className="animate-[pb-idle-pulse_1.1s_ease-in-out_infinite]">
          <path
            d="M34 8C34 8 48 19 48 34C48 43.4 40.8 52 32 52C23.2 52 16 43.4 16 34C16 25 22 18 25 16C25 21 28 23 29 23C29 17 31 12 34 8Z"
            fill="#FF7849"
            stroke="#FFD6B0"
            strokeWidth="2"
          />
          <path
            d="M32 28C32 28 38 33 38 39C38 43 35.3 46 32 46C28.7 46 26 43 26 39C26 35 29 31 32 28Z"
            fill="#FFC24B"
          />
        </svg>
      );
    case 'builtin:confetti':
      return (
        <svg {...common}>
          <polygon points="14,50 26,18 46,38" fill={accentColor} stroke="#F2F5F7" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="44" cy="16" r="3.5" fill="#FFC24B" />
          <circle cx="52" cy="28" r="3" fill="#4CC3FF" />
          <rect x="28" y="10" width="6" height="6" rx="1" transform="rotate(24 31 13)" fill="#FF5C7A" />
          <path d="M36 22L42 18M42 30L50 29" stroke="#F2F5F7" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'builtin:wave':
      return (
        <svg {...common}>
          <rect x="12" y="26" width="5" height="12" rx="2.5" fill={accentColor} />
          <rect x="21" y="18" width="5" height="28" rx="2.5" fill="#4CC3FF" />
          <rect x="30" y="12" width="5" height="40" rx="2.5" fill={accentColor} />
          <rect x="39" y="20" width="5" height="24" rx="2.5" fill="#4CC3FF" />
          <rect x="48" y="27" width="5" height="10" rx="2.5" fill={accentColor} />
        </svg>
      );
    case 'builtin:shield':
      return (
        <svg {...common}>
          <path d="M32 10L50 17V31C50 42 42.3 50.6 32 54C21.7 50.6 14 42 14 31V17L32 10Z" fill="#3DDC84" fillOpacity="0.22" stroke="#3DDC84" strokeWidth="2.8" />
          <path d="M24 32L29.5 37.5L41 25.5" stroke="#3DDC84" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'builtin:rocket':
      return (
        <svg {...common} className="animate-[pb-idle-float_1.8s_ease-in-out_infinite]">
          <path d="M32 10C40 16 44 26 44 37L32 45L20 37C20 26 24 16 32 10Z" fill={accentColor} stroke="#F2F5F7" strokeWidth="2" />
          <circle cx="32" cy="26" r="4.5" fill="#0B0D10" stroke="#F2F5F7" strokeWidth="1.8" />
          <path d="M20 35L13 42L20 43M44 35L51 42L44 43" stroke="#FFC24B" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M29 46L32 55L35 46" fill="#FF7849" />
        </svg>
      );
    case 'builtin:crown':
    default:
      return (
        <svg {...common}>
          <path
            d="M12 44L16 20L26 30L32 16L38 30L48 20L52 44H12Z"
            fill="#FFC24B"
            stroke="#FFF4D1"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <rect x="13" y="46" width="38" height="5" rx="2.5" fill={accentColor} />
        </svg>
      );
  }
};

export interface BuiltinEmote {
  id: string;
  name: string;
  labelFa: string;
  channelOnly: boolean;
  svgDataUri: string;
}

function makeEmoteUri(svgInner: string): string {
  const full = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">${svgInner}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(full)}`;
}

export const BUILTIN_EMOTES: BuiltinEmote[] = [
  {
    id: 'em_lime_gg',
    name: 'patoghGG',
    labelFa: 'جی‌جی پاتوق',
    channelOnly: true,
    svgDataUri: makeEmoteUri('<rect x="4" y="8" width="40" height="32" rx="10" fill="#B5F23D"/><text x="24" y="30" text-anchor="middle" font-family="sans-serif" font-weight="900" font-size="18" fill="#0B0D10">GG</text>'),
  },
  {
    id: 'em_heart',
    name: 'patoghLove',
    labelFa: 'قلب',
    channelOnly: true,
    svgDataUri: makeEmoteUri('<path d="M24 41C24 41 7 30 7 18C7 12.5 11.4 8 16.8 8C20 8 22.8 9.6 24 12.2C25.2 9.6 28 8 31.2 8C36.6 8 41 12.5 41 18C41 30 24 41 24 41Z" fill="#FF5C7A"/>'),
  },
  {
    id: 'em_fire',
    name: 'patoghFire',
    labelFa: 'آتش',
    channelOnly: true,
    svgDataUri: makeEmoteUri('<path d="M26 5C26 5 37 14 37 26C37 33.7 31.2 41 24 41C16.8 41 11 33.7 11 26C11 19 16 13 18 11C18 15 20 17 21 17C21 12 23 8 26 5Z" fill="#FF7849"/><path d="M24 21C24 21 29 25 29 30C29 33.3 26.8 36 24 36C21.2 36 19 33.3 19 30C19 26.5 21.5 23 24 21Z" fill="#FFC24B"/>'),
  },
  {
    id: 'em_laugh',
    name: 'patoghKEK',
    labelFa: 'خنده',
    channelOnly: false,
    svgDataUri: makeEmoteUri('<circle cx="24" cy="24" r="19" fill="#FFC24B"/><path d="M14 19L19 16M34 19L29 16" stroke="#1C1A15" stroke-width="3" stroke-linecap="round"/><path d="M14 27H34C33 34 29 38 24 38C19 38 15 34 14 27Z" fill="#1C1A15"/><path d="M18 33C20 31 28 31 30 33C28 36 20 36 18 33Z" fill="#FF5C7A"/>'),
  },
  {
    id: 'em_wow',
    name: 'patoghPog',
    labelFa: 'تعجب',
    channelOnly: true,
    svgDataUri: makeEmoteUri('<circle cx="24" cy="24" r="19" fill="#4CC3FF"/><circle cx="17" cy="19" r="3" fill="#0B0D10"/><circle cx="31" cy="19" r="3" fill="#0B0D10"/><ellipse cx="24" cy="31" rx="5" ry="7" fill="#0B0D10"/>'),
  },
  {
    id: 'em_clap',
    name: 'patoghClap',
    labelFa: 'دست',
    channelOnly: false,
    svgDataUri: makeEmoteUri('<circle cx="24" cy="24" r="19" fill="#3DDC84"/><path d="M16 28L23 16L27 20L21 31M25 32L32 19L35 22L28 35" stroke="#0B0D10" stroke-width="3" stroke-linecap="round"/>'),
  },
  {
    id: 'em_crown',
    name: 'patoghKing',
    labelFa: 'تاج',
    channelOnly: true,
    svgDataUri: makeEmoteUri('<path d="M8 35L11 14L19 23L24 11L29 23L37 14L40 35H8Z" fill="#FFC24B"/><rect x="8" y="37" width="32" height="4" rx="2" fill="#B5F23D"/>'),
  },
  {
    id: 'em_diamond',
    name: 'patoghGem',
    labelFa: 'الماس',
    channelOnly: false,
    svgDataUri: makeEmoteUri('<polygon points="14,11 34,11 42,21 24,40 6,21" fill="#4CC3FF"/><polygon points="14,11 34,11 24,21" fill="#A6E3FF"/><polygon points="24,21 42,21 24,40" fill="#2396D8"/>'),
  },
  {
    id: 'em_rocket',
    name: 'patoghHype',
    labelFa: 'موشک',
    channelOnly: true,
    svgDataUri: makeEmoteUri('<path d="M24 6C31 12 34 21 34 30L24 36L14 30C14 21 17 12 24 6Z" fill="#B5F23D"/><circle cx="24" cy="20" r="3.5" fill="#0B0D10"/><path d="M21 37L24 44L27 37" fill="#FF7849"/>'),
  },
  {
    id: 'em_star',
    name: 'patoghStar',
    labelFa: 'ستاره',
    channelOnly: false,
    svgDataUri: makeEmoteUri('<path d="M24 6L29.5 17.5L42 19.3L33 28L35.1 40.5L24 34.6L12.9 40.5L15 28L6 19.3L18.5 17.5L24 6Z" fill="#FFC24B"/>'),
  },
  {
    id: 'em_tea',
    name: 'patoghChai',
    labelFa: 'چای',
    channelOnly: true,
    svgDataUri: makeEmoteUri('<path d="M12 18H32V31C32 36 28 39 22 39C16 39 12 36 12 31V18Z" fill="#D86F45"/><path d="M32 21H36C38 21 39 23 39 25C39 27 38 29 36 29H32" stroke="#F2F5F7" stroke-width="2.5" fill="none"/><path d="M18 12C18 9 21 9 21 6M25 12C25 9 28 9 28 6" stroke="#B5F23D" stroke-width="2.2" stroke-linecap="round"/>'),
  },
  {
    id: 'em_cat',
    name: 'patoghCat',
    labelFa: 'گربه',
    channelOnly: true,
    svgDataUri: makeEmoteUri('<path d="M10 19L12 8L20 14H28L36 8L38 19C40 22 41 25 41 29C41 36 34 41 24 41C14 41 7 36 7 29C7 25 8 22 10 19Z" fill="#F2F5F7"/><circle cx="18" cy="26" r="2.5" fill="#0B0D10"/><circle cx="30" cy="26" r="2.5" fill="#0B0D10"/><path d="M22 31L24 33L26 31" stroke="#FF5C7A" stroke-width="2.4" stroke-linecap="round" fill="none"/>'),
  },
];

export const EmoteChip: React.FC<{ url: string; name: string; size?: number }> = ({ url, name, size = 24 }) => (
  <img
    src={url}
    alt={name}
    title={name}
    style={{ width: size, height: size, display: 'inline-block', verticalAlign: 'middle' }}
  />
);
