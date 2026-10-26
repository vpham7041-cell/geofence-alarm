import { LightMonitorConfig } from './LightMonitor.types';

// Web / Expo Go stub — no ambient light sensor, everything is a no-op.
export default {
  async startMonitoring(_config: LightMonitorConfig): Promise<void> {},
  async stopMonitoring(): Promise<void> {},
  isAvailable(): boolean {
    return false;
  },
  // Uninstall Guard is Android-only — no-ops on web.
  isUninstallGuardActive(): boolean {
    return false;
  },
  requestUninstallGuard(): boolean {
    return false;
  },
  removeUninstallGuard(): boolean {
    return false;
  },
};
