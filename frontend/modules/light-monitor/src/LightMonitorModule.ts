import { requireNativeModule } from 'expo';

import { LightMonitorConfig } from './LightMonitor.types';

// In a real Android dev/production build the native module is present. Inside
// Expo Go it is NOT, and requireNativeModule throws — so fall back to a no-op.
let Native: any = null;
try {
  Native = requireNativeModule('LightMonitor');
} catch {
  Native = null;
}

export default {
  // Config is serialized to JSON so the native side reads a single string.
  startMonitoring(config: LightMonitorConfig): Promise<void> {
    return Native ? Native.startMonitoring(JSON.stringify(config)) : Promise.resolve();
  },
  stopMonitoring(): Promise<void> {
    return Native ? Native.stopMonitoring() : Promise.resolve();
  },
  isAvailable(): boolean {
    try {
      return Native ? !!Native.isAvailable() : false;
    } catch {
      return false;
    }
  },
};
