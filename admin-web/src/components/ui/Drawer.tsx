import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';

export function Drawer({
  open, title, children, footer, onClose, docked,
}: { open: boolean; title: string; children: ReactNode; footer?: ReactNode; onClose: () => void; docked?: boolean }) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const dockedMaxHeight = typeof window !== 'undefined' ? Math.max(240, Math.round((window.visualViewport?.height ?? window.innerHeight) - 180)) : 540;

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    function onKey(e: KeyboardEvent) { if (e.key === 'Escape') onClose(); }
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); prev?.focus(); };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <>
      {!docked ? <div className="drawer-overlay" onClick={onClose} aria-hidden="true" /> : null}
      <aside className={`drawer ${docked ? 'docked' : ''}`} style={docked ? { maxHeight: `${dockedMaxHeight}px`, gridColumn: '3', gridRow: '1' } : undefined} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} ref={ref}>
        <div className="drawer-header">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={onClose} aria-label="Close details">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="drawer-body">{children}</div>
        {footer ? <div className="drawer-footer">{footer}</div> : null}
      </aside>
    </>
  );
}
