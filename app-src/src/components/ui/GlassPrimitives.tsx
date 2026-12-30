import React from 'react';
import {LoadingBars} from './SurfaceState';
import { motion } from 'motion/react';
import { Inbox } from 'lucide-react';
import { formatFaNumber } from '../../utils/formatters';

export function GlassCard({
  children,
  className = '',
  padding = 'p-4 sm:p-5',
}: {
  children: React.ReactNode;
  className?: string;
  padding?: string;
}) {
  return <section className={`glass-card ${padding} ${className}`.trim()}>{children}</section>;
}

export function AmberButton({
  children,
  className = '',
  type = 'button',
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={`amber-cta min-h-[38px] px-4 py-2 rounded-full font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-45 disabled:pointer-events-none ${className}`.trim()}
      {...rest}
    >
      {rest['aria-busy'] === true && <LoadingBars/>}
      {children}
    </button>
  );
}

export function GlassButton({
  children,
  className = '',
  type = 'button',
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={`glass-btn min-h-[38px] px-3.5 py-2 rounded-full font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-45 disabled:pointer-events-none ${className}`.trim()}
      {...rest}
    >
      {rest['aria-busy'] === true && <LoadingBars/>}
      {children}
    </button>
  );
}

export interface SegmentedTabItem<T extends string> {
  id: T;
  label: string;
  count?: number;
  disabled?: boolean;
  icon?: React.ComponentType<{ className?: string }>;
}

export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
  layoutId,
  ariaLabel = 'تب‌ها',
  className = '',
}: {
  items: ReadonlyArray<SegmentedTabItem<T>>;
  value: T;
  onChange: (id: NoInfer<T>) => void;
  layoutId: string;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <div role="tablist" aria-label={ariaLabel} className={`studio-tabs ${className}`.trim()}>
      {items.map((item) => {
        const Icon = item.icon;
        const active = value === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="tab" disabled={item.disabled} data-locked={!!item.disabled}
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onKeyDown={e => {
              const buttons = Array.from(e.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
              const i = buttons.indexOf(e.currentTarget);
              const step = getComputedStyle(e.currentTarget).direction === 'rtl' ? -1 : 1;
              const next = e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1 :
                e.key === 'ArrowRight' ? i + step : e.key === 'ArrowLeft' ? i - step : null;
              if (next === null) return;
              e.preventDefault();
              const target = buttons[(next + buttons.length) % buttons.length];
              target.focus();
              target.click();
            }}
            onClick={() => onChange(item.id)}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                className="studio-tab-pill"
                aria-hidden="true"
              />
            )}
            {Icon && <Icon className="w-3.5 h-3.5 relative z-10 shrink-0" />}
            <span className="relative z-10">{item.label}</span>
            {typeof item.count === 'number' && (
              <span className="studio-tab-count relative z-10">{formatFaNumber(item.count)}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function StatusBadge({
  tone = 'muted',
  children,
  className = '',
}: {
  tone?: 'accent' | 'success' | 'danger' | 'muted';
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span data-tone={tone} className={`studio-badge ${className}`.trim()}>
      {children}
    </span>
  );
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="py-8 px-4 text-center flex flex-col items-center justify-center gap-3">
      <div className="w-11 h-11 rounded-2xl glass-panel flex items-center justify-center text-[var(--accent-ink)]">
        <Icon className="w-5 h-5" />
      </div>
      <div className="space-y-1 max-w-sm">
        <h4 className="text-sm font-bold text-[var(--text-primary)]">{title}</h4>
        <p className="text-xs text-[var(--text-secondary)] leading-6">{description}</p>
      </div>
      {actionLabel && onAction && (
        <AmberButton onClick={onAction} className="mt-1">
          {actionLabel}
        </AmberButton>
      )}
    </div>
  );
}
