import { NativeModule, registerWebModule } from 'expo';

/** The alarm module is Android-only; these methods exist so imports stay type-safe. */
class AlarmPlayerModule extends NativeModule<{}> {
  async start(): Promise<void> {}
  stop(): void {}
  isNotificationPolicyAccessGranted(): boolean { return false; }
  vibrateEmergency(): void {}
  stopEmergencyVibration(): void {}
}

export default registerWebModule(AlarmPlayerModule, 'AlarmPlayerModule');
