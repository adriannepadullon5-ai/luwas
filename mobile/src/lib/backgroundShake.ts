import { Platform } from 'react-native';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as IntentLauncher from 'expo-intent-launcher';
import { startShakeGuard, stopShakeGuard, isShakeGuardRunning } from './shakeGuard';

export type BackgroundShakeStatus = 'running' | 'needs_permission' | 'stopped';

export interface BackgroundShakeCheck {
  status: BackgroundShakeStatus;
  notificationGranted: boolean;
  backgroundLocationGranted: boolean;
  running: boolean;
}

export function isBackgroundShakeSupported(): boolean {
  return Platform.OS === 'android';
}

export async function getBackgroundShakeCheck(): Promise<BackgroundShakeCheck> {
  if (!isBackgroundShakeSupported()) {
    return {
      status: 'stopped',
      notificationGranted: false,
      backgroundLocationGranted: false,
      running: false,
    };
  }
  const notif = await Notifications.getPermissionsAsync();
  const fg = await Location.getForegroundPermissionsAsync();
  const bg = await Location.getBackgroundPermissionsAsync();
  const notificationGranted = notif.granted;
  const backgroundLocationGranted = fg.granted && bg.granted;
  const running = isShakeGuardRunning();

  let status: BackgroundShakeStatus = 'stopped';
  if (!notificationGranted || !backgroundLocationGranted) status = 'needs_permission';
  else if (running) status = 'running';
  else status = 'stopped';

  return { status, notificationGranted, backgroundLocationGranted, running };
}

export async function requestBackgroundShakePermissions(): Promise<BackgroundShakeCheck> {
  if (!isBackgroundShakeSupported()) return getBackgroundShakeCheck();

  const notif = await Notifications.getPermissionsAsync();
  if (!notif.granted) {
    await Notifications.requestPermissionsAsync();
  }

  const fg = await Location.getForegroundPermissionsAsync();
  if (!fg.granted) {
    await Location.requestForegroundPermissionsAsync();
  }
  const bg = await Location.getBackgroundPermissionsAsync();
  if (!bg.granted) {
    // Background location must be requested after foreground on Android.
    await Location.requestBackgroundPermissionsAsync();
  }

  return getBackgroundShakeCheck();
}

export async function openBatteryOptimizationSettings(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await IntentLauncher.startActivityAsync(
      IntentLauncher.ActivityAction.IGNORE_BATTERY_OPTIMIZATION_SETTINGS,
    );
  } catch {
    // Some devices don't expose this exact screen; fall back is manual.
  }
}

export async function enableBackgroundShake(): Promise<BackgroundShakeCheck> {
  const check = await requestBackgroundShakePermissions();
  if (check.notificationGranted && check.backgroundLocationGranted) {
    await startShakeGuard();
  }
  return getBackgroundShakeCheck();
}

export async function disableBackgroundShake(): Promise<void> {
  stopShakeGuard();
}
