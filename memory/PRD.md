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

## Recent changes
- Custom sound "just vibrates" fix: ringtone.play() now calls setAudioModeAsync({ playsInSilentMode:true, shouldPlayInBackground:true }) so expo-audio plays even when the phone ringer is on silent/vibrate; forceMaxVolume() now also raises the MUSIC stream (expo-audio output), not just the alarm stream. Document picker now accepts ["audio/*","video/mp4"].
- Editor now fully freezes all fields for locked alarms; lock shows live HH:MM:SS countdown and auto-releases on timer expiry or alarm dismissal.
- Local Android prebuild verified; alarm permissions injected via local config plugin.
- Backend /health endpoint added.

## Sound paths
- Preview (Expo Go / web / test ring): expo-audio plays customSoundUri in-app (ring.tsx). Needs media volume up; silent-mode now bypassed.
- Native build: react-native-alarm-scheduler plays android.soundUri (set in nativeAlarm.ts). Requires a fresh deployed build.
