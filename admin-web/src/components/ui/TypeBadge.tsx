import { Flame, HeartPulse, HelpCircle, ShieldAlert, Accessibility } from 'lucide-react';
import type { SosAlert } from '../../types';

const CONFIG: Record<string, { label: string; Icon: typeof HelpCircle }> = {
  medical: { label: 'Medical', Icon: HeartPulse },
  fire: { label: 'Fire', Icon: Flame },
  mobility: { label: 'Mobility', Icon: Accessibility },
  unsafe: { label: 'Unsafe', Icon: ShieldAlert },
  other: { label: 'Other', Icon: HelpCircle },
};

export function TypeBadge({ type }: { type: SosAlert['emergencyType'] }) {
  const { label, Icon } = CONFIG[type ?? 'other'] ?? CONFIG.other;
  return (
    <span className="badge badge-neutral">
      <Icon aria-hidden="true" size={14} strokeWidth={2.2} />
      {label}
    </span>
  );
}
