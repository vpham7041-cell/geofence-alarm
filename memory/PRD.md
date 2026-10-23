# Geofence Alarm — PRD

## Product
Dark tactical/HUD Expo alarm app. Alarms fire at a scheduled time; a geofence condition gates dismissal. Local-only persistence.

## Core rules
- Unified alarm: time triggers ring, geofence (arrive/leave) gates dismissal.
- Commitment lock: once saved with lock ON, alarm is frozen (no edit/disable/delete), only EXTEND allowed. Duration slider 1–12h.
- Lock auto-releases on whichever comes first: (a) the lock timer (lockUntil) expires, or (b) the alarm rings and is dismissed.
- Live HH:MM:SS countdown ("UNLOCKS IN") shown in the editor and on each alarm card.
- Locked alarms are frozen in the editor: all fields non-interactive; only EXTEND LOCK + duration slider active.

## Data model (Alarm)
- locked?: boolean; lockLeadMinutes?: number (chosen duration mins); lockUntil?: number (epoch ms auto-release).
- AlarmContext: releaseLock(id) unlock method + 1s ticker that clears expired locks. persistAlarms updates alarmsRef synchronously.
- ring.tsx handleDismiss calls releaseLock before disabling a one-time alarm.

## Native (require published build)
- react-native-alarm-scheduler (exact/full-screen/indefinite ring) via local plugin ./plugins/withAlarmPermissions
- react-native-volume-manager (max volume)
- expo-document-picker + expo-file-system (custom sound)
- @rnmapbox/maps (tactical map)

## Navigation (June 2026)
- App opens to a HUB (app/index.tsx) with two cards: GEOFENCE ALARM and MORNING ALARM (/morning). Back via SubHeader / header-home.
- GEOFENCE ALARM card -> router.push("/ops") = the existing tabs dashboard (OPS/ZONES/LOGS/CONFIG) which holds ALL geofence + stay-in-zone alarm features. OPS header title renamed to "GEOFENCE ALARM" and has a `home` back chevron (ScreenHeader home prop -> router.replace("/")).
- The empty /geofence placeholder page was REMOVED (it orphaned the geofence features and looked "broken"). ring.tsx dismiss -> router.replace("/").

## Morning light-dismiss (foreground-only for now)
- Phone ambient light sensor (expo-sensors LightSensor, Android-only) via src/utils/lightSensor.ts (guarded; DARK_LUX=15).
- Rule persisted (K_MORNING): { enabled, startHour/Minute, endHour/Minute }. Configured in app/morning-settings.tsx (enable toggle + window steppers + live lux + FORCE DARK/LIT/USE SENSOR diagnostics).
- AlarmContext: morningLight + setMorningLight; subscribes to lux while enabled; monitor (1.5s) — during the daily window, if effective lux (mockLux ?? sensor) < DARK_LUX -> lightAlertActive + router.push("/light-ring"); when lux >= DARK_LUX -> clear (ring auto-pops). mockLux powers web/iOS testing.
- app/light-ring.tsx: full-screen "TURN THE LIGHTS ON" with vibration + looping bundled tone (assets/sounds/alarm.wav via ringtone.playDefault()); auto-closes when lights come back on / window ends; no manual dismiss.
- LIMITATION (user-agreed): foreground-only. Background/screen-off needs an Android foreground service in a native build (to be added later). iOS has no light sensor.

## Morning = light-gated alarm clock (June 2026, redesigned)
- /morning is now a LIST of morning alarms. Each MorningAlarm = { label, start/end window, repeatDays, enabled }. Stored K_MORNING_ALARMS.
- During an enabled alarm's window, the room must stay lit; if ambient lux < morningConfig.thresholdLux (K_MORNING_CFG, calibratable), the alarm rings (/light-ring?id=) until lux>=threshold or window ends. Re-arms each time it goes dark.
- /morning-alarm-editor: window FROM/TO + repeat days + label + delete. /morning-settings is now LIGHT CALIBRATION (threshold slider + live lux + SET FROM CURRENT + sim diagnostics).
- Context: morningAlarms CRUD + morningConfig + lightAlertId + mockLux. Foreground-only (background = native foreground service, later). Android-only sensor.
- FIXED crash: addMorningAlarm referenced addLog before initialization (TDZ) -> "Uncaught Error: Cannot access addLog". Removed the early reference.

## Recent changes
- Stay-in-zone (containment) alarm: new ALARM TYPE. Has a time WINDOW (start→end). Rings whenever you LEAVE the geofence during the window; auto-silences on re-entry; re-arms each breach. Rings immediately if outside when the window starts. Lockable (auto-unlocks when window ends). Repeats on chosen days. Foreground monitor in AlarmContext (2s tick); full background detection needs a native build.
  - Files: src/utils/containment.ts, AlarmContext.tsx (monitor + containmentAlertId), alarm-editor.tsx (ALARM TYPE + window pickers), ring.tsx (ZONE BREACH mode), AlarmCard.tsx (window label + STAY IN ZONE badge).
- Custom sound "just vibrates" fix (setAudioModeAsync playsInSilentMode + music stream volume; picker accepts mp4).
- Editor now fully freezes all fields for locked alarms; lock shows live HH:MM:SS countdown and auto-releases on timer expiry or alarm dismissal.
- Local Android prebuild verified; alarm permissions injected via local config plugin.
- Backend /health endpoint added.

## Sound paths
- Preview (Expo Go / web / test ring): expo-audio plays customSoundUri in-app (ring.tsx). Needs media volume up; silent-mode now bypassed.
- Native build: react-native-alarm-scheduler plays android.soundUri (set in nativeAlarm.ts). Requires a fresh deployed build.

## Update — Morning alarms: custom sound, commitment lock, background monitoring
- Morning alarm editor now supports CUSTOM SOUND (expo-document-picker via pickCustomSound; played by light-ring and native service) and a COMMITMENT LOCK (timer-based, mirrors geofence: frozen fields, red LOCKED badge, disabled toggle, live countdown, EXTEND-only; auto-releases at lockUntil via the existing lock tick in AlarmContext).
- Background/closed monitoring: new local Expo native module `frontend/modules/light-monitor` (Android only). LightMonitorService is a FOREGROUND_SERVICE (specialUse) that watches the ambient light sensor, holds a partial CPU wake lock, START_STICKY, BootReceiver restarts after reboot. When lux < threshold during an active window it plays sound (user soundUri or default alarm), vibrates, and launches full-screen LightAlarmActivity (showWhenLocked/turnScreenOn, no manual dismiss, auto-finishes when lit). Option B "wake to sample": when screen off during a window it periodically acquires a SCREEN_BRIGHT wake lock so the sensor can read (toggle on /morning-settings = wakeToSample, default on).
- AlarmContext syncs config to the native module (startMonitoring/stopMonitoring) on morningAlarms/morningConfig change; when NATIVE_LIGHT is available the JS in-app monitor is skipped (native owns ringing). Web/Expo Go use the JS monitor + diagnostic FORCE DARK/LIT.
- CAVEAT: on most phones the ambient light sensor stops reporting when the screen is OFF; wake-to-sample mitigates but background detection is best-effort. Native module ONLY works on an installed Android build, not Expo Go/web preview.
- Verified: testing agent iteration_11 — all morning frontend flows pass, geofence regression intact. Native background behavior pending real-device QA on an Android build.

## Update — Analog clock picker, always-on window lock, native max-volume
- Time picker: new tactical ClockTimePicker (react-native-svg) analog clock with AM/PM, hour/minute modes, drag-to-set. Morning editor FROM/TO now open it. Fixed clock number wrapping.
- Window lock is now AUTOMATIC for every enabled morning alarm (no opt-in toggle). While the window is active the enable/disable Switch greys out and the alarm can't be disabled/edited/deleted; frees up when the end time passes. isMorningLockActive = enabled && isMorningWindowActive. Removed the `locked` field + lock toggle UI.
- Native (LightMonitorService): on alarm start and every monitor tick while ringing, STREAM_ALARM is pinned to max (maxAlarmVolume) so the volume-down buttons can't quiet the alarm — mirrors the geofence alarm behavior. Android-build-only.
- Verified: testing agent iteration_13 — all 7 morning + geofence frontend flows pass. Native volume + background service remain device/build-only.

## NFC Dismissal (Jun 2026)
- Shared named NFC chip library (`am.nfcChips`), managed at /nfc-chips (entry from Morning Settings). Chips in use by an alarm can't be deleted.
- Morning alarms: optional nfcChipId; stacked — lights on AND chip tapped (JS flow in AlarmContext + native LightMonitorService/LightAlarmActivity reader mode).
- Geofence scheduled alarms: optional nfcChipId; DISMISS needs geofence condition (if set) AND chip tap (ring.tsx). Not available for containment alarms. Snooze still allowed.
- Web/Expo Go: NFC unsupported; diagnostic "SIMULATE CHIP TAP" shown. Real NFC requires native build.
- Editors wait for storage load before initialising (prevents overwrite on reload).
- Morning commitment lock (Jun 2026): optional `lockUntil` (1–12h chosen). While locked: can't turn off, edit or delete; can only extend. Window-active auto-lock still applies.
