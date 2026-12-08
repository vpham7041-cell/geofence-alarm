import { Alarm } from "../types";
import { MorningAlarm } from "./containment";
import { nextFireTime, nextWindowStart } from "./monitoringWindows";

/** Formats a millisecond difference into a human-readable countdown string. */
export function formatTimeRemaining(targetMs: number, from: Date = new Date()): string {
  const diffMs = Math.max(0, targetMs - from.getTime());
  const totalMinutes = Math.round(diffMs / 60000);
  if (totalMinutes < 1) return "LESS THAN 1 MINUTE";
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const mins = totalMinutes % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days} ${days === 1 ? "DAY" : "DAYS"}`);
  if (hours > 0) parts.push(`${hours} ${hours === 1 ? "HR" : "HRS"}`);
  if (mins > 0 || parts.length === 0) parts.push(`${mins} ${mins === 1 ? "MIN" : "MINS"}`);
  return parts.join(" ");
}

/** Returns the next time a morning light alarm window starts (strictly after `from`). */
export function nextMorningWindowStart(
  alarm: { startHour: number; startMinute: number; repeatDays?: number[] },
  from: Date = new Date(),
): number {
  for (let i = 0; i < 8; i++) {
    const day = new Date(from);
    day.setDate(from.getDate() + i);
    if (alarm.repeatDays && alarm.repeatDays.length > 0 && !alarm.repeatDays.includes(day.getDay())) {
      continue;
    }
    const s = new Date(day);
    s.setHours(alarm.startHour, alarm.startMinute, 0, 0);
    if (s.getTime() > from.getTime()) return s.getTime();
  }
  return from.getTime() + 24 * 60 * 60 * 1000;
}

/**
 * Returns formatted message showing when an alarm goes off / starts.
 */
export function formatAlarmScheduledNotice(
  alarm: {
    hour: number;
    minute: number;
    repeatDays?: number[];
    kind?: "scheduled" | "containment";
    endHour?: number;
    endMinute?: number;
  },
  from: Date = new Date(),
): string {
  if (alarm.kind === "containment") {
    const nextStart = nextWindowStart(alarm as Alarm, from);
    if (nextStart) {
      return `WINDOW STARTS IN ${formatTimeRemaining(nextStart, from)}`;
    }
    return "STAY-IN-ZONE ALARM SET";
  }

  const fireTime = nextFireTime(alarm as Alarm, from);
  if (fireTime) {
    return `ALARM GOES OFF IN ${formatTimeRemaining(fireTime, from)}`;
  }
  return "ALARM SET";
}

export function formatMorningAlarmScheduledNotice(
  alarm: {
    startHour: number;
    startMinute: number;
    repeatDays?: number[];
  },
  from: Date = new Date(),
): string {
  const nextStart = nextMorningWindowStart(alarm, from);
  return `LIGHT ALARM STARTS IN ${formatTimeRemaining(nextStart, from)}`;
}
