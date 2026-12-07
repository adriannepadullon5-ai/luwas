import { NativeModule, registerWebModule } from 'expo';

/** The shake guard is Android-only; these methods exist so imports stay type-safe on web. */
class ShakeGuardModule extends NativeModule<{}> {
  async start(): Promise<void> {}
  stop(): void {}
  isRunning(): boolean {
    return false;
  }
}

export default registerWebModule(ShakeGuardModule, 'ShakeGuardModule');
