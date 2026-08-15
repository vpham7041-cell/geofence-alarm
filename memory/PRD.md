# ALARM-MANAGER — Geofence Module (PRD)

## Original Problem Statement
Geofence Alarm Clock (PRD v2.3). Hyper-reliable, battery-efficient geofence alarm
system with strict persistent notifications, commitment lockouts, and dynamic
location tracking. High-tech tactical HUD aesthetic.

## User Choices (v1)
- Dark tactical styled map
- Commitment lockout: alarm cannot be dismissed until user physically arrives/leaves the zone
- Local-only storage (no accounts, no backend sync)
- Theme: Green night-vision tactical HUD, monospace telemetry

## Architecture
- **Frontend**: Expo Router (SDK 54), React Native. Bottom tabs: OPS / ZONES / LOGS / CONFIG.
- **State**: `src/context/AlarmContext.tsx` — alarms, zones, logs persisted via `@/src/utils/storage`.
- **Location**: `expo-location` watchPosition starts ONLY while an alarm is armed (battery-efficient, dynamic). Haversine distance in `src/utils/geo`.
- **Notifications**: `expo-notifications` persistent (sticky) lockout notification + trigger alert (best-effort; true un-dismissible behavior needs native build).
- **Map**: `react-native-maps` (dark tactical style) on native; radar-backdrop fallback on web (`GeofenceMap/index.web.tsx`).
- **Fonts**: Rajdhani (display) + JetBrains Mono (telemetry) via `expo-font`.
- **Backend**: FastAPI + Mongo template unchanged (not used in v1 — local-only).

## User Persona
Commuters / accountability seekers who want to be woken or held to a commitment when
they reach (or leave) a location — e.g. wake up before a train stop, must-arrive-at-gym.

## Core Requirements (static)
1. Geofence radius adjustment (50–2000m) with visual boundary. ✅
2. Commitment lockout — arrive/depart to disarm; DISARM disabled until condition met. ✅
3. Persistent operational footprint / notification while armed. ✅ (native build for true persistence)
4. Named/saved operational zones. ✅
5. Diagnostic telemetry log of ENTRY/EXIT/LOCKOUT/SYSTEM events. ✅

## Implemented (2026-06)
- Operations Dashboard: alarm cards (status/distance/radius/coords), arm toggle, summary strip, FAB, empty state.
- Geofence Editor: map + interactive target, radius slider, arrival/departure segmented, USE CURRENT GPS, saved-zone chips, create/edit/delete.
- Active Lockout: full-screen, flashing warning border (reanimated), live distance, DISARM locked until geofence condition met, DIAGNOSTIC simulate arrival/departure, minimize.
- Zones: list + bottom-sheet add (name + GPS fix), delete.
- Telemetry: terminal-style log with horizontal filter chips, clear.
- Settings: location permission flow (canAskAgain → Open Settings), footprint info, data counts, 2-tap PURGE ALL DATA.
- Frontend E2E tested: 21/22 pass (1 expected GPS-guard warning).

## Known Native-Only Behaviors (require published build, not Expo Go/preview)
- True background geofencing & un-dismissible persistent notification.
- Native Google map rendering (web uses radar fallback).

## Backlog
- P1: True background geofence task (TaskManager + startGeofencingAsync) on native build.
- P1: Custom alarm ringtone / vibration pattern per alarm.
- P2: Snooze-with-penalty / math-puzzle secondary lockout mode.
- P2: Map-picker search (geocoding) for target coordinate.
- P2: Multi-zone routes (chain alarms).

## Next Tasks
- Wire real background geofencing on native build; verify persistent notification is un-dismissible.
- Add per-alarm sound selection.
