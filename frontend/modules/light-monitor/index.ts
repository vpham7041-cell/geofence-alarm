// Reexport the native module. On web it resolves to LightMonitorModule.web.ts,
// on Android to LightMonitorModule.ts (requireNativeModule).
import LightMonitorModule from './src/LightMonitorModule';

export { default } from './src/LightMonitorModule';
export * from './src/LightMonitor.types';

// ---- Uninstall Guard (Device Admin) ----
// Friendly wrappers around the native guard calls. Each safely no-ops
// (returns false) when the underlying native method is missing — Expo Go,
// web, or an older native build — so app code can call them unconditionally.

export function isUninstallGuardActive(): boolean {
  try {
    const fn = (LightMonitorModule as any)?.isUninstallGuardActive;
    return typeof fn === 'function' ? !!fn.call(LightMonitorModule) : false;
  } catch {
    return false;
  }
}

export function requestUninstallGuard(): boolean {
  try {
    const fn = (LightMonitorModule as any)?.requestUninstallGuard;
    return typeof fn === 'function' ? !!fn.call(LightMonitorModule) : false;
  } catch {
    return false;
  }
}

export function removeUninstallGuard(): boolean {
  try {
    const fn = (LightMonitorModule as any)?.removeUninstallGuard;
    return typeof fn === 'function' ? !!fn.call(LightMonitorModule) : false;
  } catch {
    return false;
  }
}
