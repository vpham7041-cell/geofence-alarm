import { Platform } from "react-native";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { Alarm } from "@/src/types";

// react-native-alarm-scheduler ships native code (AlarmManager.setAlarmClock +
// a foreground ringing service + full-screen lock-screen activity). It is NOT
// present in Expo Go or on web, so we load it only in a real dev/production
// build and no-op everywhere else. When available it becomes the real alarm
// engine (exact timing while the app is killed, rings indefinitely, forces the
// alarm volume, takes over the lock screen). In preview the app falls back to
// expo-notifications inside AlarmContext.
const IS_EXPO_GO =
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
const SKIP =
  Platform.OS === "web" || (Platform.OS === "android" && IS_EXPO_GO);

let ExpoAlarm: any;
if (!SKIP) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    ExpoAlarm = require("react-native-alarm-scheduler").default;
  } catch {
    ExpoAlarm = undefined;
  }
}

const pad = (n: number) => `${n}`.padStart(2, "0");

// our repeatDays: 0=Sun..6=Sat  ->  ISO: 1=Mon..7=Sun
function isoWeekdays(days: number[]): number[] {
  return days.map((d) => (d === 0 ? 7 : d));
}

function androidOptions(a: Alarm) {
  const geo = a.dismissMode === "geofence";
  return {
    alertTitle: a.label || "ALARM",
    alertBody: `${pad(a.hour)}:${pad(a.minute)}`,
    vibrate: true,
    enforceVolume: true, // pin alarm stream & re-raise if lowered (defeats volume-down)
    restoreVolume: true,
    volume: a.soundEnabled === false ? 0 : 1,
    fullScreen: true, // take over the lock screen
    fullScreenTarget: "native" as const,
    maxRingDurationSeconds: 0, // ring indefinitely
    launchUri: "frontend://ring?alarmId={alarmId}",
    // Geofence alarms cannot be stopped from the ring surface — only our
    // completeNativeAlarmAsync (fired after the zone condition is satisfied).
    ...(geo ? { alertActionMode: "openAppOnly" as const } : {}),
    ...(a.customSoundUri ? { soundUri: a.customSoundUri } : {}),
  };
}

export const nativeAlarm = {
  get available() {
    return !!ExpoAlarm;
  },

  async ensurePermission(): Promise<boolean> {
    if (!ExpoAlarm) return false;
    try {
      const p = await ExpoAlarm.getPermissionsAsync();
      if (p.canScheduleExactAlarms) return true;
      const r = await ExpoAlarm.requestPermissionsAsync();
      return !!r.canScheduleExactAlarms;
    } catch {
      return false;
    }
  },

  async schedule(a: Alarm): Promise<boolean> {
    if (!ExpoAlarm) return false;
    try {
      await this.ensurePermission();
      await ExpoAlarm.scheduleAlarmAsync({
        id: a.id,
        hour: a.hour,
        minute: a.minute,
        title: a.label || "ALARM",
        ...(a.repeatDays.length ? { weekdays: isoWeekdays(a.repeatDays) } : {}),
        android: androidOptions(a),
      });
      return true;
    } catch {
      return false;
    }
  },

  async scheduleSnooze(a: Alarm, minutes: number): Promise<boolean> {
    if (!ExpoAlarm) return false;
    try {
      const when = new Date(Date.now() + minutes * 60 * 1000);
      await ExpoAlarm.resetNativeAlarmCompletionAsync?.(a.id);
      await ExpoAlarm.scheduleAlarmAsync({
        id: a.id,
        hour: when.getHours(),
        minute: when.getMinutes(),
        timestamp: when.getTime(),
        title: a.label || "ALARM",
        android: androidOptions(a),
      });
      return true;
    } catch {
      return false;
    }
  },

  async cancel(id: string): Promise<void> {
    if (!ExpoAlarm) return;
    try {
      await ExpoAlarm.completeNativeAlarmAsync(id);
    } catch {
      /* ignore */
    }
    try {
      await ExpoAlarm.cancelAlarmAsync(id);
    } catch {
      /* ignore */
    }
  },

  // Silences the ringing foreground service. Mandatory to stop an openAppOnly
  // (geofence-locked) alarm.
  async complete(id: string): Promise<void> {
    if (!ExpoAlarm) return;
    try {
      await ExpoAlarm.completeNativeAlarmAsync(id);
    } catch {
      /* ignore */
    }
  },

  // Native handoff written to disk before any JS runs — the reliable source for
  // routing to the ring screen on cold launch / foreground.
  async pendingAlarmId(): Promise<string | null> {
    if (!ExpoAlarm) return null;
    try {
      const handoff = await ExpoAlarm.getPendingNativeAlarmHandoffAsync();
      const ctx = handoff
        ? null
        : await ExpoAlarm.getCurrentAlarmContextAsync();
      return handoff?.alarmId ?? ctx?.id ?? null;
    } catch {
      return null;
    }
  },

  async clearHandoff(): Promise<void> {
    if (!ExpoAlarm) return;
    try {
      await ExpoAlarm.clearPendingNativeAlarmHandoffAsync();
    } catch {
      /* ignore */
    }
  },
};
