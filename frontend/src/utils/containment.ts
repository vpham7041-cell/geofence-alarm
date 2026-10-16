import { Alarm } from "@/src/types";

const pad = (n: number) => `${n}`.padStart(2, "0");

export function isContainment(a: Alarm): boolean {
  return a.kind === "containment";
}

/** Is `date` a day this alarm is active on? Empty repeatDays = every day. */
export function isActiveDay(a: Alarm, date: Date): boolean {
  if (!a.repeatDays || a.repeatDays.length === 0) return true;
  return a.repeatDays.includes(date.getDay());
}

function startMin(a: Alarm): number {
  return a.hour * 60 + a.minute;
}
function endMin(a: Alarm): number {
  return (a.endHour ?? a.hour) * 60 + (a.endMinute ?? a.minute);
}

/** True when `now` falls inside the alarm's [start,end) window on an active day. */
export function isWindowActive(a: Alarm, now: Date = new Date()): boolean {
  if (!isContainment(a)) return false;
  const s = startMin(a);
  const e = endMin(a);
  if (e <= s) return false; // invalid / cross-midnight not supported
  if (!isActiveDay(a, now)) return false;
  const cur = now.getHours() * 60 + now.getMinutes();
  return cur >= s && cur < e;
}

/**
 * End timestamp of the current window (if active) or the next upcoming window.
 * Used as the commitment-lock expiry so the lock releases when the window ends.
 */
export function nextWindowEnd(a: Alarm, from: Date = new Date()): number {
  for (let i = 0; i < 8; i++) {
    const day = new Date(from);
    day.setDate(from.getDate() + i);
    if (!isActiveDay(a, day)) continue;
    const end = new Date(day);
    end.setHours(a.endHour ?? a.hour, a.endMinute ?? a.minute, 0, 0);
    if (end.getTime() > from.getTime()) return end.getTime();
  }
  return from.getTime() + 60 * 60 * 1000;
}

export function windowLabel(a: Alarm): string {
  return `${pad(a.hour)}:${pad(a.minute)}–${pad(a.endHour ?? a.hour)}:${pad(a.endMinute ?? a.minute)}`;
}

export interface MorningAlarm {
  id: string;
  label: string;
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
  repeatDays: number[]; // 0=Sun..6=Sat, empty = every day
  enabled: boolean;
  // Custom alarm sound picked from device storage (persisted file:// / content:// URI)
  customSoundUri?: string;
  customSoundName?: string;
  // Anti-cheat commitment lock. While engaged the alarm can't be disabled,
  // deleted, edited, or shortened. Releases automatically at lockUntil.
  locked?: boolean;
  lockLeadMinutes?: number; // chosen lock duration in minutes (60..720)
  lockUntil?: number; // absolute epoch ms when the lock auto-releases
  createdAt: number;
}

export interface MorningConfig {
  // Minimum illuminance (lux) for the room to count as "lights on".
  thresholdLux: number;
  // When the app is in the background and the screen is off, briefly light the
  // screen periodically so the ambient sensor can still take a reading.
  wakeToSample: boolean;
}

export const DEFAULT_MORNING_CONFIG: MorningConfig = { thresholdLux: 15, wakeToSample: true };

function amActiveDay(a: MorningAlarm, date: Date): boolean {
  if (!a.repeatDays || a.repeatDays.length === 0) return true;
  return a.repeatDays.includes(date.getDay());
}

/** Is `now` inside this morning alarm's [start,end) window on an active day? */
export function isMorningWindowActive(a: MorningAlarm, now: Date = new Date()): boolean {
  const s = a.startHour * 60 + a.startMinute;
  const e = a.endHour * 60 + a.endMinute;
  if (e <= s) return false;
  if (!amActiveDay(a, now)) return false;
  const cur = now.getHours() * 60 + now.getMinutes();
  return cur >= s && cur < e;
}

export function morningWindowLabel(a: MorningAlarm): string {
  return `${pad(a.startHour)}:${pad(a.startMinute)}–${pad(a.endHour)}:${pad(a.endMinute)}`;
}
