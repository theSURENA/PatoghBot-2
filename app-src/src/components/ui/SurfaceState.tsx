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
        <span className="studio-loop" aria-hidden="true"><LoadingBars /></span>
      ) : <span className="surface-symbol" aria-hidden="true"><Icon size={compact ? 16 : 22}/></span>}
      <div>
        <strong>{title}</strong>
        {children && <p>{children}</p>}
      </div>
      {onAction && <button type="button" className="glass-btn" onClick={onAction}>{action}</button>}
    </div>
  );
}

export function LoadingBars(){
  return <span className="ob-loading" aria-hidden="true">{[0,1,2,3,4].map(i=>
    <i key={i} style={{animationDelay:(i*105)+'ms'}}/>)}</span>
}
