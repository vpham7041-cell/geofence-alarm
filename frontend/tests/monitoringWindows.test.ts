// Unit tests for the battery-redesign location-demand rules
// (src/utils/monitoringWindows.ts). Pure logic — run off-device with:
//   node_modules/.bin/tsc -p tsconfig.test.json && node /tmp/ua-monitoring-tests/tests/monitoringWindows.test.js
import assert from "node:assert";
import { Alarm } from "../src/types";
import {
  GEO_WARMUP_LEAD_MS,
  getLocationDemand,
  nextFireTime,
  nextWindowStart,
} from "../src/utils/monitoringWindows";

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`ok ${passed} - ${name}`);
}

function alarm(p: Partial<Alarm>): Alarm {
  return {
    id: "t1",
    label: "TEST",
    hour: 10,
    minute: 30,
    repeatDays: [],
    soundEnabled: true,
    enabled: true,
    notifIds: [],
    dismissMode: "standard",
    createdAt: 0,
    ...p,
  };
}

const geoAlarm = (p: Partial<Alarm> = {}) =>
  alarm({ dismissMode: "geofence", condition: "departure", latitude: 43.15, longitude: -93.2, radius: 200, ...p });
const zoneLock = (p: Partial<Alarm> = {}) =>
  alarm({ kind: "containment", hour: 10, minute: 0, endHour: 11, endMinute: 0, latitude: 43.15, longitude: -93.2, radius: 200, ...p });

// Local-time dates. 2026-10-30 is a Friday, 10-31 Saturday, 11-02 Monday.
const oct = (day: number, h: number, m: number) => new Date(2026, 9, day, h, m, 0, 0);
const nov = (day: number, h: number, m: number) => new Date(2026, 10, day, h, m, 0, 0);

check("warm-up lead is exactly 5 minutes", () => {
  assert.equal(GEO_WARMUP_LEAD_MS, 5 * 60 * 1000);
});

check("geofence alarm: no tracking 6 min before, change at T-5", () => {
  const d = getLocationDemand([geoAlarm()], oct(30, 10, 24));
  assert.equal(d.tracking, false);
  assert.equal(d.nextChangeAt, oct(30, 10, 25).getTime());
});

check("geofence alarm: tracking inside the 5-minute warm-up", () => {
  for (const m of [25, 26, 29]) {
    const d = getLocationDemand([geoAlarm()], oct(30, 10, m));
    assert.equal(d.tracking, true, `minute ${m}`);
    assert.ok(d.reasons[0].includes("GEOFENCE"));
    assert.equal(d.nextChangeAt, oct(30, 10, 30).getTime()); // hands off at the ring
  }
});

check("geofence alarm: after the ring time, next warm-up is tomorrow", () => {
  const d = getLocationDemand([geoAlarm()], oct(30, 10, 31));
  assert.equal(d.tracking, false);
  assert.equal(d.nextChangeAt, oct(31, 10, 25).getTime());
});

check("repeating geofence alarm skips the weekend", () => {
  const a = geoAlarm({ repeatDays: [1, 2, 3, 4, 5] });
  assert.equal(nextFireTime(a, oct(31, 10, 26)), nov(2, 10, 30).getTime()); // Sat -> Mon
  const d = getLocationDemand([a], oct(31, 10, 26));
  assert.equal(d.tracking, false);
  assert.equal(d.nextChangeAt, nov(2, 10, 25).getTime());
  // ...but on Friday inside warm-up it tracks.
  assert.equal(getLocationDemand([a], oct(30, 10, 27)).tracking, true);
});

check("zone lock: tracking only inside the window", () => {
  const z = zoneLock();
  let d = getLocationDemand([z], oct(30, 9, 59));
  assert.equal(d.tracking, false);
  assert.equal(d.nextChangeAt, oct(30, 10, 0).getTime());

  d = getLocationDemand([z], oct(30, 10, 0));
  assert.equal(d.tracking, true);
  assert.ok(d.reasons[0].includes("ZONE LOCK"));
  assert.equal(d.nextChangeAt, oct(30, 11, 0).getTime()); // stops at window end

  d = getLocationDemand([z], oct(30, 10, 59));
  assert.equal(d.tracking, true);

  d = getLocationDemand([z], oct(30, 11, 0));
  assert.equal(d.tracking, false);
  assert.equal(d.nextChangeAt, oct(31, 10, 0).getTime()); // next day's window
});

check("zone lock on Fridays only: sleeps through the weekend", () => {
  const z = zoneLock({ repeatDays: [5] });
  assert.equal(nextWindowStart(z, oct(31, 10, 30)), nov(6, 10, 0).getTime());
  const d = getLocationDemand([z], oct(31, 10, 30));
  assert.equal(d.tracking, false);
  assert.equal(d.nextChangeAt, nov(6, 10, 0).getTime());
  assert.equal(getLocationDemand([z], oct(30, 10, 30)).tracking, true);
});

check("disabled and standard-dismiss alarms never demand GPS", () => {
  const d = getLocationDemand(
    [geoAlarm({ enabled: false }), alarm({}), zoneLock({ enabled: false })],
    oct(30, 10, 26),
  );
  assert.equal(d.tracking, false);
  assert.equal(d.nextChangeAt, null);
});

check("multiple alarms: earliest change wins, any demand tracks", () => {
  const alarms = [zoneLock(), geoAlarm({ hour: 12, minute: 0 })];
  let d = getLocationDemand(alarms, oct(30, 9, 0));
  assert.equal(d.tracking, false);
  assert.equal(d.nextChangeAt, oct(30, 10, 0).getTime()); // zone window opens first
  d = getLocationDemand(alarms, oct(30, 10, 30));
  assert.equal(d.tracking, true); // zone window open
  d = getLocationDemand(alarms, oct(30, 11, 56));
  assert.equal(d.tracking, true); // geo warm-up for the 12:00 alarm
  assert.equal(d.nextChangeAt, oct(30, 12, 0).getTime());
});

console.log(`\n${passed} monitoring-window tests passed`);
