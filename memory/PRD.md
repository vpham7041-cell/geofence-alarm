# ALARM-MANAGER — Geofence Alarm Clock (PRD)

## Original Problem Statement
Geofence Alarm Clock (PRD v2.3). Hyper-reliable, battery-efficient alarm system with
persistent notifications, commitment lockouts, and dynamic location tracking. Tactical HUD.

## CORE MODEL (clarified)
- **Trigger = TIME.** Each alarm rings at a set hour:minute with repeat days (like a normal alarm clock).
- **Dismiss = GEOFENCE (optional lock).** A ringing alarm can only be dismissed once the user
  physically **arrives at** or **leaves** a chosen zone. Alarms can also use plain "tap to dismiss".
- Alarms are scheduled as OS notifications → fire even when the app is closed (native build).
- Location tracking activates ONLY while a geofence-locked alarm is ringing (battery-efficient, dynamic).

## User Choices
- Dark tactical map, green night-vision HUD, monospace telemetry
- Dismiss lock: arrive/leave the zone to turn the alarm off
- Local-only storage, no accounts

## Architecture
- Expo Router (SDK 54). Tabs: OPS / ZONES / LOGS / CONFIG. Modal routes: `/alarm-editor`, `/ring`.
- `src/context/AlarmContext.tsx` — unified `Alarm` model, persisted via `@/src/utils/storage`;
  schedules time notifications (DATE for one-time, WEEKLY per repeat day); notification listener
  routes to `/ring`; `startLocationWatch`/`stopLocationWatch` for geofence dismiss checks;
  `distanceTo` / `isDismissSatisfied` (haversine).
- `expo-notifications` (alarm channel, MAX importance, sound). `react-native-maps` (dark style) on
  native with web radar fallback. `expo-location`. Fonts: Rajdhani + JetBrains Mono.
- FastAPI + Mongo template present but unused (local-only).

## Implemented (2026-06)
- Dashboard: alarm cards (time, label, repeat chips, dismiss badge, enable toggle, preview),
  summary (next alarm / enabled / geo-locked), FAB, empty state.
- Alarm Editor: time steppers, ONCE/WEEKDAYS/EVERY-DAY presets, repeat-day chips, label, sound,
  DISMISS METHOD (tap vs geofence lock); geofence config = map + radius slider + USE CURRENT +
  saved-zone chips + arrive/leave condition. Create/edit/delete.
- Ring screen: fires at time (or preview). Standard → immediate dismiss + snooze. Geofence →
  DISMISS locked with live distance until arrive/leave satisfied; DIAGNOSTIC simulate; snooze always.
- Zones: saved named locations (bottom-sheet add w/ GPS), reused as dismiss zones.
- Telemetry: terminal log (RING/DISMISS/SNOOZE/ARMED/DISARMED/SYSTEM) + horizontal filters + clear.
- Settings: permission flow, data counts, 2-tap purge.
- Frontend E2E tested twice: 100% pass (iteration_2.json).

## Native-only (require published build)
- Alarms firing while app fully closed; true background/persistent notification behavior.
- Native Google map (web shows radar fallback).

## Backlog
- P1: Bundled/custom alarm ringtones via expo-audio for in-app ringing loop.
- P1: Background geofence exit/enter re-check while ringing in the background (TaskManager).
- P2: Math-puzzle / QR secondary dismiss modes.
- P2: Address search (geocoding) for dismiss zone.
- P2: Escalating volume / gradual wake.

## Next Tasks
- Add expo-audio looping ringtone on the ring screen.
- Verify closed-app firing + geofence dismiss on a native build.

## Deployment fixes (2026-06) — Android build + backend health
- Android EAS build failed in PREBUILD: react-native-alarm-scheduler@0.3.0 config plugin bug (passed modResults.manifest instead of modResults to @expo/config-plugins addPermission). Fixed via patch-package -> patches/react-native-alarm-scheduler+0.3.0.patch, applied by new "postinstall": "patch-package" script (EAS reapplies on install).
- Deduped duplicate expo-file-system (added resolutions "expo-file-system":"19.0.24").
- Added app-level unprefixed GET /health -> 200 in backend/server.py (container health probe was 404ing).
- ACTION REQUIRED BY USER: Redeploy (Publish) to ship these code changes, then regenerate the Android build. Preview cannot validate the native build.

## Deployment fix v2 (2026-06) — local config plugin (definitive)
The shared failing logs were build 108 (pre-fix). Root cause = react-native-alarm-scheduler@0.3.0 app.plugin.js crashing prebuild (passed modResults.manifest to addPermission). 
Definitive fix (no dependency on patch-package running in EAS): created frontend/plugins/withAlarmPermissions.js (local Expo config plugin adding SCHEDULE_EXACT_ALARM, USE_EXACT_ALARM, POST_NOTIFICATIONS, SET_ALARM correctly) and replaced the "react-native-alarm-scheduler" plugin entry in app.json with "./plugins/withAlarmPermissions". Native alarm Activity/Service/Receiver still come from the library's own AndroidManifest via autolinking.
VERIFIED locally: `expo prebuild --platform android` exits 0 with all 4 permissions in the generated manifest, using ONLY the local plugin. USER MUST redeploy (Publish) to ship; the failing logs are from the old code version.
