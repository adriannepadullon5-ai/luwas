import { NativeModule, requireNativeModule } from 'expo';

declare class AlarmPlayerModule extends NativeModule<{}> {
  /** Loop the bundled alarm on Android's alarm stream. */
  start(raiseAlarmVolume: boolean): Promise<void>;
  /** Stop, release, abandon focus, and restore the alarm volume. */
  stop(): void;
  /** True when the user granted notification policy (DND) access to this app. */
  isNotificationPolicyAccessGranted(): boolean;
  /** Strong emergency vibration (USAGE_ALARM), repeating until stopped or 30s timeout. */
  vibrateEmergency(): void;
  /** Stop emergency vibration started by vibrateEmergency(). */
  stopEmergencyVibration(): void;
}

export default requireNativeModule<AlarmPlayerModule>('AlarmPlayer');
