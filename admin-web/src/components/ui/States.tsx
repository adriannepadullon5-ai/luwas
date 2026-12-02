import { AlertTriangle, Inbox, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export function EmptyState({ icon: Icon = Inbox, title, detail }: { icon?: LucideIcon; title: string; detail?: string }) {
  return (
    <div className="empty-state" role="status">
      <Icon aria-hidden="true" size={32} strokeWidth={1.5} />
      <p><strong style={{ color: 'var(--text)' }}>{title}</strong></p>
      {detail ? <p>{detail}</p> : null}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="error-state" role="alert">
      <AlertTriangle aria-hidden="true" size={32} strokeWidth={1.5} />
      <p className="error-title">Something went wrong</p>
      <p>{message}</p>
      {onRetry ? <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>Retry</button> : null}
    </div>
  );
}

export function Skeleton({ height = 16, width = '100%' }: { height?: number; width?: number | string }) {
  return <div className="skeleton" style={{ height, width }} aria-hidden="true" />;
}

export function SkeletonRows({ rows = 4 }: { rows?: number }) {
  return (
    <div className="stack-sm" aria-hidden="true">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} height={52} />
      ))}
    </div>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`card ${className}`.trim()}>{children}</div>;
}
