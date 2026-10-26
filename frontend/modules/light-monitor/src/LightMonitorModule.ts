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
  // Uninstall Guard (Device Admin) — synchronous native calls. All return
  // false when the native module is missing (Expo Go) or the call fails.
  isUninstallGuardActive(): boolean {
    try {
      return Native ? !!Native.isUninstallGuardActive() : false;
    } catch {
      return false;
    }
  },
  // Launches Android's device-admin activation screen; true = screen launched
  // (or already active). The result is async — re-read isUninstallGuardActive.
  requestUninstallGuard(): boolean {
    try {
      return Native ? !!Native.requestUninstallGuard() : false;
    } catch {
      return false;
    }
  },
  // Removes our own device-admin status; true = was active and now removed.
  removeUninstallGuard(): boolean {
    try {
      return Native ? !!Native.removeUninstallGuard() : false;
    } catch {
      return false;
    }
  },
};
