import { AlertStatus } from '../types';

export const SOS_PROGRESS_STEPS = [
  { label: 'Sent', icon: 'paper-plane' },
  { label: 'Responder acknowledged', icon: 'shield-checkmark' },
  { label: 'Resolved', icon: 'checkmark-done' },
] as const;

const STATUS_INDEX: Record<AlertStatus, number> = {
  active: 0,
  acknowledged: 1,
  resolved: 2,
};

export interface SosProgressInput {
  status: AlertStatus;
  acknowledgedBy?: string;
}

export interface SosProgressStep {
  label: string;
  icon: (typeof SOS_PROGRESS_STEPS)[number]['icon'];
  current: boolean;
  accessibilityLabel: string;
}

export interface SosProgress {
  cancelled: boolean;
  currentIndex: number;
  steps: SosProgressStep[];
  /** Set only for an acknowledged alert, so the card can name the responder. */
  acknowledgedBy: string | null;
}

/** Student cancellations are stored as resolved alerts with a marker in acknowledgedBy. */
export function isCancelledAlert(alert: SosProgressInput): boolean {
  return alert.status === 'resolved' && alert.acknowledgedBy === 'Cancelled by student';
}

export function alertProgress(alert: SosProgressInput): SosProgress {
  if (isCancelledAlert(alert)) {
    return { cancelled: true, currentIndex: -1, steps: [], acknowledgedBy: null };
  }
  const currentIndex = STATUS_INDEX[alert.status];
  return {
    cancelled: false,
    currentIndex,
    steps: SOS_PROGRESS_STEPS.map((step, index) => ({
      label: step.label,
      icon: step.icon,
      current: index === currentIndex,
      accessibilityLabel: `Step ${index + 1} of 3: ${step.label}`,
    })),
    acknowledgedBy:
      alert.status === 'acknowledged' && alert.acknowledgedBy ? alert.acknowledgedBy : null,
  };
}
