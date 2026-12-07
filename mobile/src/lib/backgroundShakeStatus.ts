export type BackgroundShakeStatus = 'running' | 'needs_permission' | 'stopped';

export interface BackgroundShakeCheck {
  status: BackgroundShakeStatus;
  notificationGranted: boolean;
  backgroundLocationGranted: boolean;
  running: boolean;
}

export function mapBackgroundShakeStatus(input: {
  supported: boolean;
  notificationGranted: boolean;
  backgroundLocationGranted: boolean;
  running: boolean;
}): BackgroundShakeStatus {
  if (!input.supported) return 'stopped';
  if (!input.notificationGranted || !input.backgroundLocationGranted) return 'needs_permission';
  if (input.running) return 'running';
  return 'stopped';
}
