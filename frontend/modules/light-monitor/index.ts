// Reexport the native module. On web it resolves to LightMonitorModule.web.ts,
// on Android to LightMonitorModule.ts (requireNativeModule).
export { default } from './src/LightMonitorModule';
export * from './src/LightMonitor.types';
