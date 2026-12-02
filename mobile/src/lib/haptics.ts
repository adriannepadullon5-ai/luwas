import { Platform, Vibration } from 'react-native';
import * as Haptics from 'expo-haptics';
import { EMERGENCY_VIBRATION_PATTERN } from './emergencyAlerts';

function webVibrate(pattern: number | number[]): void {
  if (Platform.OS !== 'web') return;
  const nav = globalThis.navigator as Navigator & { vibrate?: (p: number | number[]) => boolean };
  try {
    nav?.vibrate?.(pattern);
  } catch {
    // Vibration is best-effort on the web.
  }
}

export function tapFeedback(): void {
  webVibrate(12);
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
}

export function successFeedback(): void {
  webVibrate([0, 30, 40, 30]);
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
}

export function warningFeedback(): void {
  webVibrate([0, 60, 40, 60]);
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
}

export function silentSosFeedback(): void {
  webVibrate([0, 80, 60, 80]);
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
}

export function sosCountdownTick(): void {
  webVibrate(18);
  Haptics.selectionAsync().catch(() => undefined);
}

export function sosSentFeedback(): void {
  webVibrate([0, 240, 100, 240, 100, 480]);
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
}

/** Long repeating pattern: 1000 ms on, 200 ms off, until acknowledged. */
export function startEmergencyVibration(): void {
  if (Platform.OS === 'web') {
    webVibrate([1_000, 200]);
    return;
  }
  Vibration.vibrate([...EMERGENCY_VIBRATION_PATTERN], true);
}

export function testVibration(): void {
  webVibrate([0, 180, 120, 180]);
  Vibration.vibrate([0, 180, 120, 180]);
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => undefined);
}

export function stopVibration(): void {
  Vibration.cancel();
  webVibrate(0);
}
