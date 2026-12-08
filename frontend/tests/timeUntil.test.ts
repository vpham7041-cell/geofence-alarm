import assert from "node:assert";
import {
  formatTimeRemaining,
  nextMorningWindowStart,
  formatAlarmScheduledNotice,
  formatMorningAlarmScheduledNotice,
} from "../src/utils/timeUntil";

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed++;
  console.log(`ok ${passed} - ${name}`);
}

test("formatTimeRemaining - under a minute", () => {
  const from = new Date("2026-12-08T10:00:00Z");
  const target = new Date("2026-12-08T10:00:20Z").getTime();
  assert.strictEqual(formatTimeRemaining(target, from), "LESS THAN 1 MINUTE");
});

test("formatTimeRemaining - minutes only", () => {
  const from = new Date("2026-12-08T10:00:00Z");
  const target = new Date("2026-12-08T10:25:00Z").getTime();
  assert.strictEqual(formatTimeRemaining(target, from), "25 MINS");
});

test("formatTimeRemaining - hours and minutes", () => {
  const from = new Date("2026-12-08T10:00:00Z");
  const target = new Date("2026-12-08T17:23:00Z").getTime();
  assert.strictEqual(formatTimeRemaining(target, from), "7 HRS 23 MINS");
});

test("formatTimeRemaining - exact hours", () => {
  const from = new Date("2026-12-08T10:00:00Z");
  const target = new Date("2026-12-08T18:00:00Z").getTime();
  assert.strictEqual(formatTimeRemaining(target, from), "8 HRS");
});

test("formatTimeRemaining - days and hours", () => {
  const from = new Date("2026-12-08T10:00:00Z");
  const target = new Date("2026-12-10T12:30:00Z").getTime();
  assert.strictEqual(formatTimeRemaining(target, from), "2 DAYS 2 HRS 30 MINS");
});

test("formatAlarmScheduledNotice - today future", () => {
  const from = new Date("2026-12-08T08:00:00Z");
  const notice = formatAlarmScheduledNotice({ hour: 9, minute: 30, repeatDays: [] }, from);
  assert.strictEqual(notice, "ALARM GOES OFF IN 1 HR 30 MINS");
});

test("formatAlarmScheduledNotice - passed today, next day", () => {
  const from = new Date("2026-12-08T22:00:00");
  const notice = formatAlarmScheduledNotice({ hour: 6, minute: 0, repeatDays: [] }, from);
  assert.strictEqual(notice, "ALARM GOES OFF IN 8 HRS");
});

test("formatMorningAlarmScheduledNotice - morning window", () => {
  const from = new Date("2026-12-08T03:00:00");
  const notice = formatMorningAlarmScheduledNotice({ startHour: 7, startMinute: 15 }, from);
  assert.strictEqual(notice, "LIGHT ALARM STARTS IN 4 HRS 15 MINS");
});

console.log(`All ${passed} tests passed!`);
