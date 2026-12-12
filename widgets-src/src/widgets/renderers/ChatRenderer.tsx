import React, { useEffect, useState } from 'react';
import { Mic, Shield, Star, Crown, CheckCircle2, Sparkles, Flame } from 'lucide-react';
import type { ChatEmoteSpan, ChatSettings, WidgetConfig, WidgetEventSource } from '../../contract/types';
import { SAMPLE_CHAT_MESSAGES, SAMPLE_VIEWERS } from '../../simulator/sample-data';
import { filterProfanity, hexToRgba } from '../../utils/format';
import { WidgetFrame } from '../shared/WidgetFrame';

interface ChatItem {
  id: string;
  username: string;
  displayName: string;
  color: string;
  badges: string[];
  text: string;
  emotes: ChatEmoteSpan[];
  replyTo?: { author: string; snippet: string };
  createdAt: number;
}

const BADGE_META: Record<string, { label: string; color: string }> = {
  broadcaster: { label: 'برادکستر', color: '#FF5C5C' },
  mod: { label: 'ماد', color: '#3DDC84' },
  sub: { label: 'ساب', color: '#B5F23D' },
  vip: { label: 'VIP', color: '#FF7898' },
  og: { label: 'OG', color: '#FFC24B' },
  founder: { label: 'بنیان‌گذار', color: '#4CC3FF' },
  verified: { label: 'تأیید', color: '#53FC18' },
  guest: { label: 'مهمان', color: '#B5F23D' },
  top_chatter: { label: 'تاپ چتر', color: '#FFC24B' },
};

function renderBadge(badge: string, accent: string) {
  const meta = BADGE_META[badge];
  if (!meta) return null;
  if (badge === 'guest') {
    return (
      <span
        key={badge}
        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-bold shrink-0"
        style={{ backgroundColor: accent, color: '#0B0D10' }}
      >
        <Mic className="w-2.5 h-2.5" />
        مهمان
      </span>
    );
  }
  const Icon =
    badge === 'mod' ? Shield : badge === 'founder' ? Crown : badge === 'verified' ? CheckCircle2 : badge === 'top_chatter' ? Flame : badge === 'vip' ? Sparkles : Star;
  return (
    <span
      key={badge}
      title={meta.label}
      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0"
      style={{
        backgroundColor: hexToRgba(meta.color, 0.16),
        color: meta.color,
        border: `1px solid ${hexToRgba(meta.color, 0.35)}`,
      }}
    >
      <Icon className="w-2.5 h-2.5" />
      <span>{meta.label}</span>
    </span>
  );
}

function renderMessageWithEmotes(text: string, emotes: ChatEmoteSpan[], showEmotes: boolean, emoteSize: number) {
  if (!showEmotes || !emotes || emotes.length === 0) {
    return <span>{text}</span>;
  }
  const sorted = [...emotes].sort((a, b) => a.start - b.start);
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  sorted.forEach((em, idx) => {
    if (em.start > cursor) {
      parts.push(<span key={`t_${idx}`}>{text.slice(cursor, em.start)}</span>);
    }
    parts.push(
      <img
        key={`e_${idx}_${em.id}`}
        src={em.url}
        alt={em.name}
        style={{ width: emoteSize, height: emoteSize, display: 'inline-block', verticalAlign: 'middle', marginInline: 2 }}
      />
    );
    cursor = em.end;
  });
  if (cursor < text.length) {
    parts.push(<span key="t_end">{text.slice(cursor)}</span>);
  }
  return parts;
}

export const ChatRenderer: React.FC<{
  config: WidgetConfig<'chat'>;
  eventSource?: WidgetEventSource;
  isPreview?: boolean;
}> = ({ config, eventSource, isPreview = false }) => {
  const settings = config.settings as ChatSettings;

  const [messages, setMessages] = useState<ChatItem[]>(() => {
    if (!isPreview) return [];
    const now = Date.now();
    return SAMPLE_CHAT_MESSAGES.slice(0, 4)
      .filter((m) => !(settings.hideCommands && m.isCommand))
      .map((m, i) => {
        const viewer = SAMPLE_VIEWERS[i % SAMPLE_VIEWERS.length];
        return {
          id: `seed_chat_${i}`,
          username: viewer.username,
          displayName: viewer.displayName,
          color: viewer.color,
          badges: viewer.badges,
          text: m.text,
          emotes: m.emotes,
          replyTo: m.replyTo,
          createdAt: now - (4 - i) * 3000,
        };
      });
  });

  useEffect(() => {
    if (!eventSource) return;
    return eventSource.subscribe((ev) => {
      if (ev.type === 'control_signal' && ev.data.action === 'clear_scene') {
        setMessages([]);
        return;
      }
      if (ev.type !== 'chat_message') return;
      const rawText = String(ev.data.text ?? '');
      if (settings.hideCommands && (rawText.startsWith('!') || rawText.startsWith('/'))) return;
      if (
        settings.hideKnownBots &&
        settings.knownBots.some((b) => b.toLowerCase() === ev.actor.username.toLowerCase())
      ) {
        return;
      }

      const filtered = filterProfanity(rawText, settings.bannedWords, settings.bannedWordsMode);
      if (filtered.hidden) return;

      const item: ChatItem = {
        id: ev.id,
        username: ev.actor.username,
        displayName: ev.actor.displayName,
        color: ev.actor.color ?? config.design.colors.accent,
        badges: ev.actor.badges ?? [],
        text: filtered.text,
        emotes: (ev.data.emotes as ChatEmoteSpan[]) ?? [],
        replyTo: ev.data.replyTo as ChatItem['replyTo'],
        createdAt: Date.now(),
      };

      setMessages((prev) => {
        const list = settings.growthDirection === 'down' ? [item, ...prev] : [...prev, item];
        return list.slice(-settings.maxMessages);
      });
    });
  }, [eventSource, settings.hideCommands, settings.hideKnownBots, settings.knownBots, settings.bannedWords, settings.bannedWordsMode, settings.growthDirection, settings.maxMessages, config.design.colors.accent]);

  // Message expiry ticker
  useEffect(() => {
    if (isPreview || settings.messageLifetimeSec <= 0) return;
    const timer = window.setInterval(() => {
      const cutoff = Date.now() - settings.messageLifetimeSec * 1000;
      setMessages((prev) => prev.filter((m) => m.createdAt >= cutoff));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isPreview, settings.messageLifetimeSec]);

  const visibleMessages = messages
    .filter((m) => {
      if (settings.hideCommands && (m.text.startsWith('!') || m.text.startsWith('/'))) return false;
      const f = filterProfanity(m.text, settings.bannedWords, settings.bannedWordsMode);
      return !f.hidden;
    })
    .slice(-settings.maxMessages);

  const isContainerBox = settings.backgroundScope === 'container';
  const isPerMessageBox = settings.backgroundScope === 'per-message';

  return (
    <WidgetFrame
      design={config.design}
      bare={!isContainerBox}
      style={{
        width: config.design.shape.widthMode === 'auto' ? 380 : undefined,
        maxWidth: 480,
      }}
    >
      <div
        className="flex flex-col"
        style={{
          gap: `${settings.messageGap}px`,
          textAlign: settings.align,
        }}
      >
        {visibleMessages.length === 0 ? (
          isPreview ? (
            <div className="text-xs px-3 py-2 rounded-lg" style={{ color: config.design.colors.muted, backgroundColor: hexToRgba(config.design.colors.background, 0.7) }}>
              چت آماده دریافت پیام نمونه است
            </div>
          ) : null
        ) : (
          visibleMessages.map((msg) => {
            const prof = filterProfanity(msg.text, settings.bannedWords, settings.bannedWordsMode);
            const activeBadges = settings.showBadges
              ? msg.badges.filter((b) => settings.allowedBadges.includes(b))
              : [];
            const nameColor =
              settings.nameColorMode === 'user' ? msg.color : config.design.colors.accent;

            return (
              <div
                key={msg.id}
                className="transition-all duration-200"
                style={{
                  backgroundColor: isPerMessageBox
                    ? hexToRgba(config.design.colors.background, config.design.colors.backgroundOpacity ?? 0.88)
                    : 'transparent',
                  border: isPerMessageBox
                    ? `${config.design.shape.borderWidth}px solid ${hexToRgba(config.design.colors.border, 0.45)}`
                    : undefined,
                  borderRadius: isPerMessageBox ? `${Math.min(18, config.design.shape.radius)}px` : undefined,
                  padding: isPerMessageBox ? '8px 12px' : '2px 4px',
                  fontSize: `${Math.max(13, Math.min(24, config.design.typography.fontSize * 0.78))}px`,
                  lineHeight: config.design.typography.lineHeight,
                }}
              >
                {settings.showReplies && msg.replyTo && (
                  <div
                    className="text-[0.76em] mb-1 truncate"
                    style={{ color: config.design.colors.muted }}
                  >
                    در پاسخ به <span className="bidi-isolate">{msg.replyTo.author}</span>: {msg.replyTo.snippet}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-1.5 break-words" style={{ overflowWrap: 'anywhere' }}>
                  {activeBadges.map((b) => renderBadge(b, config.design.colors.accent))}
                  <span className="font-bold bidi-isolate" style={{ color: nameColor }}>
                    {msg.displayName}:
                  </span>
                  <span style={{ color: config.design.colors.text }}>
                    {renderMessageWithEmotes(prof.text, msg.emotes, settings.showEmotes, settings.emoteSize)}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </WidgetFrame>
  );
};
