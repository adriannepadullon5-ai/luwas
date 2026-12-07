import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import {
  AndroidAudioContentType,
  AndroidAudioUsage,
  AndroidImportance,
  AndroidNotificationVisibility,
  type NotificationChannelInput,
} from 'expo-notifications';
import { emergencyChannelConfig } from './emergencyAlerts';
import { isMissingPushSetup, type PushRegistrationResult } from './pushStatus';
import { Linking, Platform } from 'react-native';

export const EMERGENCY_CHANNEL_ID = 'luwas-emergency-v2';
const LEGACY_EMERGENCY_CHANNEL_ID = 'emergency';

/** MAX, ALARM stream, long vibration, public lock screen; requests DND bypass. */
export function emergencyNotificationChannel(sirenEnabled: boolean): NotificationChannelInput {
  const config = emergencyChannelConfig(sirenEnabled);
  return {
    name: 'Emergency alerts',
    description: 'Campus emergencies that need immediate attention.',
    importance: AndroidImportance.MAX,
    sound: config.sound,
    enableVibrate: true,
    vibrationPattern: [...config.vibrationPattern],
    lightColor: '#C62828',
    enableLights: true,
    lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
    bypassDnd: config.bypassDnd,
    audioAttributes: {
      usage: AndroidAudioUsage.ALARM,
      contentType: AndroidAudioContentType.SONIFICATION,
      flags: { enforceAudibility: true, requestHardwareAudioVideoSynchronization: false },
    },
  };
}

let handlerConfigured = false;

/**
 * Local notifications must still be visible when Luwas is in the foreground.
 * expo-notifications has no native module on web, so never configure it there.
 */
export function configureNotificationHandler(): void {
  if (handlerConfigured || Platform.OS === 'web') return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  handlerConfigured = true;
  // Ensure the emergency channel exists early (Android keeps channel settings forever).
  if (Platform.OS === 'android') {
    void (async () => {
      try {
        await Notifications.deleteNotificationChannelAsync(LEGACY_EMERGENCY_CHANNEL_ID);
      } catch {
        // ignore
      }
      try {
        await Notifications.setNotificationChannelAsync(
          EMERGENCY_CHANNEL_ID,
          emergencyNotificationChannel(true),
        );
      } catch {
        // ignore
      }
    })();
  }
}

/** Remote push needs a real device and a development/standalone build. */
export function isPushSupported(): boolean {
  return Platform.OS !== 'web' && Device.isDevice === true;
}

function easProjectId(): string | null {
  const config = Constants as typeof Constants & {
    easConfig?: { projectId?: string };
  };
  return (
    Constants.expoConfig?.extra?.eas?.projectId ??
    config.easConfig?.projectId ??
    null
  );
}

function pushConfiguredInBuild(): boolean | null {
  const extra = Constants.expoConfig?.extra as { pushConfigured?: boolean } | undefined;
  return typeof extra?.pushConfigured === 'boolean' ? extra.pushConfigured : null;
}

/**
 * Ask for permission and return the Expo push token or the real failure, so Profile
 * can show why registration did not happen.
 */
export async function registerForPush(sirenEnabled = true): Promise<PushRegistrationResult> {
  configureNotificationHandler();
  if (!isPushSupported()) return { token: null, setupMissing: true };
  if (pushConfiguredInBuild() === false) return { token: null, setupMissing: true };

  try {
    if (Platform.OS === 'android') {
      // Android keeps channel settings forever once created, so migrate to a new
      // channel ID when we need stronger vibration/DND behavior.
      await Notifications.deleteNotificationChannelAsync(LEGACY_EMERGENCY_CHANNEL_ID).catch(() => undefined);
      await Notifications.setNotificationChannelAsync(
        EMERGENCY_CHANNEL_ID,
        emergencyNotificationChannel(sirenEnabled),
      );
    }

    let permission = await Notifications.getPermissionsAsync();
    if (permission.status !== 'granted') {
      permission = await Notifications.requestPermissionsAsync();
    }
    if (permission.status !== 'granted') {
      return { token: null, permissionDenied: true };
    }

    const projectId = easProjectId();
    if (!projectId) return { token: null, setupMissing: true };

    const token = await Notifications.getExpoPushTokenAsync({ projectId });
    return token.data ? { token: token.data } : { token: null, setupMissing: true };
  } catch (error) {
    return { token: null, error, setupMissing: isMissingPushSetup(error) };
  }
}

/** Used by settings rows to decide whether to show a system-settings shortcut. */
export async function isPushPermissionDenied(): Promise<boolean> {
  if (!isPushSupported()) return false;
  try {
    const permission = await Notifications.getPermissionsAsync();
    return permission.status === 'denied';
  } catch {
    return false;
  }
}

export async function openPushSystemSettings(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await Linking.openSettings();
  } catch {
    // Some simulators and web views cannot open system settings.
  }
}
