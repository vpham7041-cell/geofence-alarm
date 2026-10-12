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

export interface MorningLightRule {
  enabled: boolean;
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
}

export const DEFAULT_MORNING_LIGHT: MorningLightRule = {
  enabled: false,
  startHour: 6,
  startMinute: 30,
  endHour: 7,
  endMinute: 30,
};

/** Is `now` inside the morning rule's daily [start,end) window? */
export function isRuleWindowActive(r: MorningLightRule, now: Date = new Date()): boolean {
  const s = r.startHour * 60 + r.startMinute;
  const e = r.endHour * 60 + r.endMinute;
  if (e <= s) return false;
  const cur = now.getHours() * 60 + now.getMinutes();
  return cur >= s && cur < e;
}

export function ruleWindowLabel(r: MorningLightRule): string {
  return `${pad(r.startHour)}:${pad(r.startMinute)}–${pad(r.endHour)}:${pad(r.endMinute)}`;
}
