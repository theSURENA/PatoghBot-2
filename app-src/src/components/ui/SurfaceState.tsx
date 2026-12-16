import type { ReactNode } from 'react';
import { AlertCircle, Inbox, LoaderCircle } from 'lucide-react';

type Props = {
  kind?: 'empty' | 'loading' | 'error';
  title: string;
  children?: ReactNode;
  compact?: boolean;
  onAction?: () => void;
  action?: string;
};

export function SurfaceState({ kind = 'empty', title, children, compact, onAction, action = 'تلاش دوباره' }: Props) {
  const Icon = { empty: Inbox, loading: LoaderCircle, error: AlertCircle }[kind];
  return (
    <div className={`surface-state${compact ? ' is-compact' : ''}`} data-kind={kind} aria-busy={kind==='loading'}
      role={kind === 'error' ? 'alert' : 'status'}>
      <span className="surface-symbol" aria-hidden="true"><Icon size={compact ? 16 : 22}/></span>
      <div>
        <strong>{title}</strong>
        {children && <p>{children}</p>}
      </div>
      {onAction && <button type="button" className="glass-btn" onClick={onAction}>{action}</button>}
    </div>
  );
}
