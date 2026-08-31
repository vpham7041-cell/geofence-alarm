export type DismissMode = "standard" | "geofence";
export type GeofenceCondition = "arrival" | "departure";

export interface Alarm {
  id: string;
  label: string;
  hour: number; // 0-23
  minute: number; // 0-59
  repeatDays: number[]; // 0=Sun .. 6=Sat, empty = one-time
  soundEnabled: boolean;
  // Custom alarm sound picked from device storage (persisted file:// / content:// URI)
  customSoundUri?: string;
  customSoundName?: string;
  enabled: boolean;
  notifIds: string[];
  // Dismiss lock: how the ringing alarm can be turned off.
  dismissMode: DismissMode;
  // Geofence dismiss target (used when dismissMode === "geofence")
  latitude?: number;
  longitude?: number;
  radius?: number; // meters
  condition?: GeofenceCondition; // arrive at / leave the zone to dismiss
  // Anti-cheat commitment lock (irreversible once saved)
  locked?: boolean;
  lockLeadMinutes?: number; // how long before alarm time the lock engages (0..720)
  createdAt: number;
}

export interface Zone {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  createdAt: number;
}

export type LogType =
  | "RING"
  | "DISMISS"
  | "SNOOZE"
  | "ENTRY"
  | "EXIT"
  | "ARMED"
  | "DISARMED"
  | "SYSTEM";

export interface LogEvent {
  id: string;
  ts: number;
  type: LogType;
  message: string;
  latitude?: number;
  longitude?: number;
}
