import React from 'react';
import { Inbox } from 'lucide-react';

export function GlassCard({
  children,
  className = '',
  padding = 'p-5',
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
      className={`amber-cta min-h-[42px] px-5 py-2.5 rounded-full font-bold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-45 disabled:pointer-events-none ${className}`.trim()}
      {...rest}
    >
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
      className={`glass-btn min-h-[42px] px-4 py-2 rounded-full font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-45 disabled:pointer-events-none ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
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
    <div className="py-10 px-4 text-center flex flex-col items-center justify-center gap-3">
      <div className="w-12 h-12 rounded-2xl glass-panel flex items-center justify-center text-[var(--accent-ink)]">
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

export function SkeletonBlock({ rows = 3 }: { rows?: number }) {
  return (
    <div className="glass-card p-5 space-y-3" aria-busy="true" aria-label="در حال بارگذاری">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-10 rounded-xl bg-[var(--bg-elevated)] animate-pulse"
          style={{ opacity: 0.7 - i * 0.12 }}
        />
      ))}
    </div>
  );
}
