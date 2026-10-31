import { Alarm } from "../types";
import { isActiveDay, isWindowActive, nextWindowEnd } from "./containment";

// ---------------------------------------------------------------------------
// Location demand — the battery-redesign scheduling brain (v1.2.0).
//
// Vincent's rule: the ONLY thing that runs constantly is a lightweight watch
// on the clock / next alarm time. GPS is powered ONLY while one of these
// holds:
//   1. A zone-lock (containment) window is open — and it stops the moment
//      the window closes.
//   2. A geofence-dismiss alarm is inside its 5-minute warm-up before it
//      rings, so a fresh fix is ready the instant it fires (the ring screen
//      owns tracking from the ring until dismissal, then it stops too).
//
// This module is pure (no React Native imports) so the timing rules can be
// unit-tested off-device. `nextChangeAt` tells the caller exactly when the
// answer flips, so it can sleep on a single timer instead of polling.
// ---------------------------------------------------------------------------

/** How long before a geofence alarm rings that GPS warm-up starts. */
export const GEO_WARMUP_LEAD_MS = 5 * 60 * 1000;

/**
 * After a geofence alarm's ring time, the warm-up hands tracking to the ring
 * screen; the demand engine keeps its own watch alive up to this long past
 * the ring so the hand-off can't strand a ringing alarm without a live fix
 * (dismissal / ring-screen unmount stops it immediately, as before).
 */
export const GEO_RING_HOLD_MS = 30 * 60 * 1000;

export interface LocationDemand {
  /** True while GPS should be running. */
  tracking: boolean;
  /** Human-readable reasons (for the in-app log) — empty when not tracking. */
  reasons: string[];
  /** Epoch ms of the next moment `tracking` may flip, or null if none. */
  nextChangeAt: number | null;
}

const pad = (n: number) => `${n}`.padStart(2, "0");

/**
 * Next time a scheduled (clock) alarm will ring, strictly after `from`.
 * One-time alarms (empty repeatDays) fire today if still ahead, else
 * tomorrow — the same rule the notification scheduler uses. Repeating
 * alarms fire on the next chosen weekday. Returns null for containment
 * alarms (they are window-driven, not clock-driven).
 */
export function nextFireTime(a: Alarm, from: Date): number | null {
  if (a.kind === "containment") return null;
  const at = (day: Date) => {
    const d = new Date(day);
    d.setHours(a.hour, a.minute, 0, 0);
    return d.getTime();
  };
  if (!a.repeatDays || a.repeatDays.length === 0) {
    const today = at(from);
    if (today > from.getTime()) return today;
    const tomorrow = new Date(from);
    tomorrow.setDate(from.getDate() + 1);
    return at(tomorrow);
  }
  for (let i = 0; i < 8; i++) {
    const day = new Date(from);
    day.setDate(from.getDate() + i);
    if (!a.repeatDays.includes(day.getDay())) continue;
    const t = at(day);
    if (t > from.getTime()) return t;
  }
  return null;
}

/** Next zone-lock window START (epoch ms) strictly after `from`, or null. */
export function nextWindowStart(a: Alarm, from: Date): number | null {
  if (a.kind !== "containment") return null;
  for (let i = 0; i < 8; i++) {
    const day = new Date(from);
    day.setDate(from.getDate() + i);
    if (!isActiveDay(a, day)) continue;
    const s = new Date(day);
    s.setHours(a.hour, a.minute, 0, 0);
    if (s.getTime() > from.getTime()) return s.getTime();
  }
  return null;
}

/**
 * Should GPS be running at `now`, and when does that answer next change?
 * Disabled alarms never demand location. Alarms without a geofence role
 * (standard dismiss, morning light alarms) never demand location either.
 */
export function getLocationDemand(
  alarms: Alarm[],
  now: Date = new Date(),
): LocationDemand {
  const reasons: string[] = [];
  let nextChangeAt: number | null = null;
  const consider = (t: number | null) => {
    if (t === null || t <= now.getTime()) return;
    if (nextChangeAt === null || t < nextChangeAt) nextChangeAt = t;
  };

  for (const a of alarms) {
    if (!a.enabled) continue;

    if (a.kind === "containment") {
      // Zone lock: track only while the window is open; sleep until the
      // next window opens otherwise.
      if (isWindowActive(a, now)) {
        reasons.push(
          `ZONE LOCK WINDOW OPEN :: ${pad(a.hour)}:${pad(a.minute)}-${pad(a.endHour ?? a.hour)}:${pad(a.endMinute ?? a.minute)}`,
        );
        consider(nextWindowEnd(a, now));
      } else {
        consider(nextWindowStart(a, now));
      }
      continue;
    }

    if (a.dismissMode === "geofence") {
      // Geofence alarm: GPS wakes 5 minutes before the ring so a fix is
      // ready when it fires; at the ring the ring screen takes over, and
      // dismissal shuts tracking off.
      const fire = nextFireTime(a, now);
      if (fire === null) continue;
      const warmStart = fire - GEO_WARMUP_LEAD_MS;
      if (now.getTime() >= warmStart) {
        reasons.push(`GEOFENCE ALARM IN <5 MIN :: ${pad(a.hour)}:${pad(a.minute)}`);
        consider(fire);
      } else {
        consider(warmStart);
      }
    }
  }

  return { tracking: reasons.length > 0, reasons, nextChangeAt };
}
