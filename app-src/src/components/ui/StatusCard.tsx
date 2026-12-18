import { CheckCircle2, AlertTriangle, XCircle } from 'lucide-react';

interface StatusCardProps {
  title: string;
  subtitle: string;
  state: 'connected' | 'pending' | 'offline';
  stateLabel: string;
  onAction?: () => void;
  actionLabel?: string;
}

export function StatusCard({
  title,
  subtitle,
  state,
  stateLabel,
  onAction,
  actionLabel,
}: StatusCardProps) {
  const Icon =
    state === 'connected' ? CheckCircle2 : state === 'pending' ? AlertTriangle : XCircle;
  const toneClass =
    state === 'connected'
      ? 'text-[var(--success)] dark:text-[var(--success)]'
      : state === 'pending'
      ? 'text-[var(--accent-ink)]'
      : 'text-[var(--danger)] dark:text-[var(--danger)]';

  return (
    <div className="glass-card p-4 flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <Icon className={`w-4 h-4 shrink-0 ${toneClass}`} aria-hidden="true" />
          <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
            {title}
          </span>
        </div>
        <p className="text-xs text-[var(--text-muted)] mt-1 truncate">{subtitle}</p>
        <p className={`text-xs font-medium mt-1.5 ${toneClass}`}>{stateLabel}</p>
      </div>
      {onAction && actionLabel && (
        <button
          type="button"
          onClick={onAction}
          className="glass-btn px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
