import { Platform } from "react-native";

// expo-sensors LightSensor is Android-only. Guard the import so web / iOS
// (and Expo Go on unsupported platforms) degrade gracefully to "unavailable".
let LightSensor: any = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  LightSensor = require("expo-sensors").LightSensor;
} catch {
  LightSensor = null;
}

export const LIGHT_SENSOR_SUPPORTED = Platform.OS === "android" && !!LightSensor;

/** Lux below this is treated as "lights off / dark room". */
export const DARK_LUX = 15;

export async function isLightSensorAvailable(): Promise<boolean> {
  if (!LIGHT_SENSOR_SUPPORTED) return false;
  try {
    return await LightSensor.isAvailableAsync();
  } catch {
    return false;
  }
}

/**
 * Subscribe to illuminance (lux) updates. Returns an unsubscribe fn.
 * No-op on unsupported platforms.
 */
export function subscribeLux(onLux: (lux: number) => void, intervalMs = 1000): () => void {
  if (!LIGHT_SENSOR_SUPPORTED) return () => {};
  try {
    LightSensor.setUpdateInterval(intervalMs);
    const sub = LightSensor.addListener((data: { illuminance: number }) => {
      onLux(data?.illuminance ?? 0);
    });
    return () => {
      try {
        sub?.remove();
      } catch {
        /* ignore */
      }
    };
  } catch {
    return () => {};
  }
}
