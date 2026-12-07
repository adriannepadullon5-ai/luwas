import { NativeModule, requireNativeModule } from 'expo';

/** Android-only native module that keeps the silent-SOS shake guard alive in the background. */
declare class ShakeGuardModule extends NativeModule<{}> {
  /** Start the foreground shake-guard service. */
  start(): Promise<void>;
  /** Stop the foreground shake-guard service. */
  stop(): void;
  /** Whether the background shake guard is currently running. */
  isRunning(): boolean;
}

export default requireNativeModule<ShakeGuardModule>('ShakeGuard');
