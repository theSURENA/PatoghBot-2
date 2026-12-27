import {lockedPage} from '../../access';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Layers,
  Moon,
  Search,
  Sparkles,
  Sun,
  Terminal,
  Zap,
} from 'lucide-react';
import { usePatogh } from '../../context/PatoghContext';
import { SIDEBAR_NAV_ITEMS } from '../LayoutShell';
import { Bdi } from './Bdi';

interface PaletteEntry {
  id: string;
  group: 'صفحه‌ها' | 'دستورها' | 'ویجت‌ها' | 'اکشن‌های سریع';
  label: string;
  sublabel: string;
  onSelect: () => void;
}

export function CommandPalette() {
  const {
    session,
    paletteOpen,
    setPaletteOpen,
    setPage,
    customCommands,
    builtinCommands,
    widgets,
    toggleTheme,
    theme,
    triggerTestAlert,
    setSupportChatOpen,
  } = usePatogh();

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (paletteOpen) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [paletteOpen]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const pages: PaletteEntry[] = SIDEBAR_NAV_ITEMS.filter(item=>!lockedPage(session,item.id)).map((item) => ({
      id: `page-${item.id}`,
      group: 'صفحه‌ها',
      label: item.label,
      sublabel: 'رفتن به بخش',
      onSelect: () => setPage(item.id),
    }));

    const quickActions: PaletteEntry[] = [
      {
        id: 'act-theme',
        group: 'اکشن‌های سریع',
        label: theme === 'dark' ? 'تغییر به تم روشن' : 'تغییر به تم تیره',
        sublabel: 'تغییر ظاهر رابط کاربری',
        onSelect: toggleTheme,
      },
      {
        id: 'act-alert',
        group: 'اکشن‌های سریع',
        label: 'ارسال آلرت آزمایشی روی صحنه',
        sublabel: 'تست فوری هشدار OBS',
        onSelect: () => triggerTestAlert('تست سریع از پالت دستور'),
      },
      {
        id: 'act-miniapp',
        group: 'اکشن‌های سریع',
        label: 'باز کردن مینی‌اپ تلگرام',
        sublabel: 'نسخه‌ی موبایلی سریع استریمر',
        onSelect: () => setPage('miniapp'),
      },
      {
        id: 'act-support',
        group: 'اکشن‌های سریع',
        label: 'گفتگو با دستیار پشتیبانی',
        sublabel: 'پاسخگویی درباره تنظیمات و OBS',
        onSelect: () => setSupportChatOpen(true),
      },
    ];

    const cmdEntries: PaletteEntry[] = [
      ...customCommands.slice(0, 6).map((c) => ({
        id: `cc-${c.id}`,
        group: 'دستورها' as const,
        label: c.trigger,
        sublabel: c.response,
        onSelect: () => setPage('commands'),
      })),
      ...builtinCommands.slice(0, 6).map((b) => ({
        id: `bi-${b.id}`,
        group: 'دستورها' as const,
        label: b.trigger,
        sublabel: b.description,
        onSelect: () => setPage('commands'),
      })),
    ];

    const widgetEntries: PaletteEntry[] = widgets.map((w) => ({
      id: `wg-${w.id}`,
      group: 'ویجت‌ها',
      label: w.name,
      sublabel: `${w.category} · ${w.recommendedWidth}×${w.recommendedHeight}`,
      onSelect: () => setPage('widgets'),
    }));

    const all = [...quickActions.filter(a=>a.id!=='act-alert'||!lockedPage(session,'widgets')), ...pages,
      ...(lockedPage(session,'commands')?[]:cmdEntries), ...(lockedPage(session,'widgets')?[]:widgetEntries)];
    const q = query.trim().toLowerCase();
    if (!q) return all.slice(0, 14);
    return all
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.sublabel.toLowerCase().includes(q) ||
          item.group.toLowerCase().includes(q)
      )
      .slice(0, 14);
  }, [
    session, builtinCommands,
    customCommands,
    query,
    setPage,
    setSupportChatOpen,
    theme,
    toggleTheme,
    triggerTestAlert,
    widgets,
  ]);

  if (!paletteOpen) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      setPaletteOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % Math.max(1, entries.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + Math.max(1, entries.length)) % Math.max(1, entries.length));
    } else if (e.key === 'Enter' && entries[activeIndex]) {
      e.preventDefault();
      entries[activeIndex].onSelect();
      setPaletteOpen(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0c0a12]/65 backdrop-blur-md flex items-start justify-center pt-[12vh] px-4"
      onClick={() => setPaletteOpen(false)}
    >
      <div
        className="w-full max-w-xl glass-card p-3 space-y-2.5"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        role="dialog"
        aria-label="جستجوی سریع پاتوق‌بات"
      >
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-[var(--accent-ink)] absolute right-3.5 pointer-events-none" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="جستجوی صفحه، دستور (!دلار)، ویجت OBS یا اکشن سریع..."
            className="glass-input w-full rounded-xl pr-10 pl-16 py-2.5 text-sm"
          />
          <Bdi mono className="absolute left-3 text-[10px] text-[var(--text-muted)]">
            ESC
          </Bdi>
        </div>

        <div className="max-h-80 overflow-y-auto space-y-1">
          {entries.length === 0 ? (
            <div className="py-8 text-center text-xs text-[var(--text-muted)]">
              موردی با این عبارت پیدا نشد.
            </div>
          ) : (
            entries.map((entry, idx) => {
              const Icon =
                entry.group === 'ویجت‌ها'
                  ? Layers
                  : entry.group === 'دستورها'
                  ? Terminal
                  : entry.group === 'اکشن‌های سریع'
                  ? entry.id === 'act-theme'
                    ? theme === 'dark'
                      ? Sun
                      : Moon
                    : Zap
                  : Sparkles;
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => {
                    entry.onSelect();
                    setPaletteOpen(false);
                  }}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className={`w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 text-right transition-colors ${
                    isSelected
                      ? 'bg-[var(--accent-soft)] border border-[var(--accent-border)]'
                      : 'hover:bg-[var(--bg-elevated)]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 text-[var(--accent-ink)] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                        {entry.label}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">
                        {entry.sublabel}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] text-[var(--text-muted)]">{entry.group}</span>
                    <ArrowLeft className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
