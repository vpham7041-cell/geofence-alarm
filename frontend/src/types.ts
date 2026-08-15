export type TriggerType = "arrival" | "departure";

export interface Alarm {
  id: string;
  label: string;
  latitude: number;
  longitude: number;
  radius: number; // meters
  trigger: TriggerType;
  armed: boolean;
  triggered: boolean; // condition currently satisfied / ringing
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
  | "ENTRY"
  | "EXIT"
  | "LOCKOUT"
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
