import { AlertCircle, CheckCircle2, Clock } from 'lucide-react';
import type { AlertStatus } from '../../types';

const CONFIG: Record<AlertStatus, { label: string; className: string; Icon: typeof AlertCircle }> = {
  active: { label: 'Active', className: 'badge badge-active', Icon: AlertCircle },
  acknowledged: { label: 'Acknowledged', className: 'badge badge-acknowledged', Icon: Clock },
  resolved: { label: 'Resolved', className: 'badge badge-resolved', Icon: CheckCircle2 },
};

export function StatusBadge({ status }: { status: AlertStatus }) {
  const { label, className, Icon } = CONFIG[status];
  return (
    <span className={className}>
      <Icon aria-hidden="true" size={14} strokeWidth={2.2} />
      {label}
    </span>
  );
}
