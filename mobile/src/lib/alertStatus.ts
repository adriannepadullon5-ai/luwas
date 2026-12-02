import { AlertStatus } from '../types';

export type AlertStatusTone = 'red' | 'amber' | 'green';
export type AlertStatusShape = 'ring' | 'square' | 'check';

export interface AlertStatusMeta {
  label: string;
  tone: AlertStatusTone;
  icon: 'radio-button-on' | 'shield-half' | 'checkmark-circle';
  /** Map-pin form. Keeps status readable when colour is removed. */
  shape: AlertStatusShape;
}

/**
 * Status is always shown as text plus an icon/shape. Colour is only a secondary cue, so it
 * still reads in grayscale, in bright sunlight, and with colour-vision deficiencies.
 */
export const ALERT_STATUS_META: Record<AlertStatus, AlertStatusMeta> = {
  active: {
    label: 'Active',
    tone: 'red',
    icon: 'radio-button-on',
    shape: 'ring',
  },
  acknowledged: {
    label: 'Acknowledged',
    tone: 'amber',
    icon: 'shield-half',
    shape: 'square',
  },
  resolved: {
    label: 'Resolved',
    tone: 'green',
    icon: 'checkmark-circle',
    shape: 'check',
  },
};

export function alertStatusMeta(status: AlertStatus): AlertStatusMeta {
  return ALERT_STATUS_META[status];
}
