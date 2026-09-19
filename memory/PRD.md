# Geofence Alarm — PRD

## Product
Dark tactical/HUD Expo alarm app. Alarms fire at a scheduled time; a geofence condition gates dismissal. Local-only persistence.

## Core rules
- Unified alarm: time triggers ring, geofence (arrive/leave) gates dismissal.
- Commitment lock (irreversible): once saved with lock ON, alarm cannot be unlocked, disabled, deleted, shortened, or edited — only the lock lead time can be EXTENDED (1–12h slider).
- Locked alarms are frozen in the editor: time, days, label, sound, and geofence controls are non-interactive; only "EXTEND LOCK" is allowed.

## Native (require published build)
- react-native-alarm-scheduler (exact/full-screen/indefinite ring) via local plugin ./plugins/withAlarmPermissions
- react-native-volume-manager (max volume)
- expo-document-picker + expo-file-system (custom sound)
- @rnmapbox/maps (tactical map)

## Recent changes
- Editor now fully freezes all fields for locked alarms (pointerEvents none + dim + red locked banner). Only EXTEND LOCK slider/button active.
- Local Android prebuild verified; alarm permissions injected via local config plugin.
- Backend /health endpoint added.
