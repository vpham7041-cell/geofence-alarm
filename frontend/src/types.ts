export type DismissMode = "standard" | "geofence";
export type GeofenceCondition = "arrival" | "departure";
export type AlarmKind = "scheduled" | "containment";

export interface Alarm {
  id: string;
  label: string;
  // For "scheduled" alarms this is the trigger time.
  // For "containment" alarms this is the window START time.
  hour: number; // 0-23
  minute: number; // 0-59
  // Containment window END time (only used when kind === "containment").
  endHour?: number;
  endMinute?: number;
  // "scheduled" = classic time alarm. "containment" = stay-in-zone alarm that
  // rings whenever you leave the geofence during the [start,end] window.
  kind?: AlarmKind;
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
  // Anti-cheat commitment lock. Stays engaged until the lock timer runs out
  // OR the alarm rings and is dismissed — whichever comes first.
  locked?: boolean;
  lockLeadMinutes?: number; // chosen lock duration in minutes (60..720)
  lockUntil?: number; // absolute epoch ms when the lock auto-releases
  // Optional NFC dismissal: id of a saved NfcChip that must be tapped (in
  // addition to any geofence condition) before the alarm can be dismissed.
  nfcChipId?: string;
  createdAt: number;
}

export interface NfcChip {
  id: string;
  name: string;
  uid: string; // lowercase hex UID read from the physical tag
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
