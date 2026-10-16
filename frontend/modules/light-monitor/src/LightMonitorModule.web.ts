import { LightMonitorConfig } from './LightMonitor.types';

// Web / Expo Go stub — no ambient light sensor, everything is a no-op.
export default {
  async startMonitoring(_config: LightMonitorConfig): Promise<void> {},
  async stopMonitoring(): Promise<void> {},
  isAvailable(): boolean {
    return false;
  },
};
