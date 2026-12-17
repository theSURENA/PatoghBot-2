import type { ReactNode } from 'react';
import { AlertCircle, Inbox } from 'lucide-react';

type Props = {
  kind?: 'empty' | 'loading' | 'error';
  title: string;
  children?: ReactNode;
  compact?: boolean;
  onAction?: () => void;
  action?: string;
};

export function SurfaceState({ kind = 'empty', title, children, compact, onAction, action = 'تلاش دوباره' }: Props) {
  const Icon = kind === 'error' ? AlertCircle : Inbox;
  return (
    <div className={`surface-state${compact ? ' is-compact' : ''}`} data-kind={kind} aria-busy={kind==='loading'}
      role={kind === 'error' ? 'alert' : 'status'}>
      {kind === 'loading' ? (
        <svg className="studio-loop" viewBox="0 0 88 46" aria-hidden="true" fill="none" strokeWidth="5" strokeLinecap="round">
          <path pathLength="100" d="M44 23C60 1 76 1 81 17S65 53 44 23 2 13 7 29 28 45 44 23Z" />
          <path pathLength="100" d="M44 23C60 1 76 1 81 17S65 53 44 23 2 13 7 29 28 45 44 23Z" />
        </svg>
      ) : <span className="surface-symbol" aria-hidden="true"><Icon size={compact ? 16 : 22}/></span>}
      <div>
        <strong>{title}</strong>
        {children && <p>{children}</p>}
      </div>
      {onAction && <button type="button" className="glass-btn" onClick={onAction}>{action}</button>}
    </div>
  );
}
