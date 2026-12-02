import { NativeModule, requireNativeModule } from 'expo';

declare class AlarmPlayerModule extends NativeModule<{}> {
  /** Loop the bundled alarm on Android's alarm stream. */
  start(raiseAlarmVolume: boolean): Promise<void>;
  /** Stop, release, abandon focus, and restore the alarm volume. */
  stop(): void;
}

export default requireNativeModule<AlarmPlayerModule>('AlarmPlayer');
