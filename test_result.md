#====================================================================================================
# START - Testing Protocol - DO NOT EDIT OR REMOVE THIS SECTION
#====================================================================================================

# THIS SECTION CONTAINS CRITICAL TESTING INSTRUCTIONS FOR BOTH AGENTS
# BOTH MAIN_AGENT AND TESTING_AGENT MUST PRESERVE THIS ENTIRE BLOCK

# Communication Protocol:
# If the `testing_agent` is available, main agent should delegate all testing tasks to it.
#
# You have access to a file called `test_result.md`. This file contains the complete testing state
# and history, and is the primary means of communication between main and the testing agent.
#
# Main and testing agents must follow this exact format to maintain testing data. 
# The testing data must be entered in yaml format Below is the data structure:
# 
## user_problem_statement: {problem_statement}
## backend:
##   - task: "Task name"
##     implemented: true
##     working: true  # or false or "NA"
##     file: "file_path.py"
##     stuck_count: 0
##     priority: "high"  # or "medium" or "low"
##     needs_retesting: false
##     status_history:
##         -working: true  # or false or "NA"
##         -agent: "main"  # or "testing" or "user"
##         -comment: "Detailed comment about status"
##
## frontend:
##   - task: "Task name"
##     implemented: true
##     working: true  # or false or "NA"
##     file: "file_path.js"
##     stuck_count: 0
##     priority: "high"  # or "medium" or "low"
##     needs_retesting: false
##     status_history:
##         -working: true  # or false or "NA"
##         -agent: "main"  # or "testing" or "user"
##         -comment: "Detailed comment about status"
##
## metadata:
##   created_by: "main_agent"
##   version: "1.0"
##   test_sequence: 0
##   run_ui: false
##
## test_plan:
##   current_focus:
##     - "Task name 1"
##     - "Task name 2"
##   stuck_tasks:
##     - "Task name with persistent issues"
##   test_all: false
##   test_priority: "high_first"  # or "sequential" or "stuck_first"
##
## agent_communication:
##     -agent: "main"  # or "testing" or "user"
##     -message: "Communication message between agents"

# Protocol Guidelines for Main agent
#
# 1. Update Test Result File Before Testing:
#    - Main agent must always update the `test_result.md` file before calling the testing agent
#    - Add implementation details to the status_history
#    - Set `needs_retesting` to true for tasks that need testing
#    - Update the `test_plan` section to guide testing priorities
#    - Add a message to `agent_communication` explaining what you've done
#
# 2. Incorporate User Feedback:
#    - When a user provides feedback that something is or isn't working, add this information to the relevant task's status_history
#    - Update the working status based on user feedback
#    - If a user reports an issue with a task that was marked as working, increment the stuck_count
#    - Whenever user reports issue in the app, if we have testing agent and task_result.md file so find the appropriate task for that and append in status_history of that task to contain the user concern and problem as well 
#
# 3. Track Stuck Tasks:
#    - Monitor which tasks have high stuck_count values or where you are fixing same issue again and again, analyze that when you read task_result.md
#    - For persistent issues, use websearch tool to find solutions
#    - Pay special attention to tasks in the stuck_tasks list
#    - When you fix an issue with a stuck task, don't reset the stuck_count until the testing agent confirms it's working
#
# 4. Provide Context to Testing Agent:
#    - When calling the testing agent, provide clear instructions about:
#      - Which tasks need testing (reference the test_plan)
#      - Any authentication details or configuration needed
#      - Specific test scenarios to focus on
#      - Any known issues or edge cases to verify
#
# 5. Call the testing agent with specific instructions referring to test_result.md
#
# IMPORTANT: Main agent must ALWAYS update test_result.md BEFORE calling the testing agent, as it relies on this file to understand what to test next.

#====================================================================================================
# END - Testing Protocol - DO NOT EDIT OR REMOVE THIS SECTION
#====================================================================================================



#====================================================================================================
# Testing Data - Main Agent and testing sub agent both should log testing data below this section
#====================================================================================================
## Native alarm reliability integration (fork) — 2026-06 (June)
Added 3 native plugins (Android-only target):
- react-native-alarm-scheduler: real AlarmManager alarm, full-screen lock-screen ring, rings indefinitely (maxRingDurationSeconds:0), enforceVolume, openAppOnly for geofence lockout, completeNativeAlarmAsync to stop.
- expo-document-picker + expo-file-system: pick ANY audio file, copied to documentDirectory, stored as customSoundUri (fed to native alarm android.soundUri).
- react-native-volume-manager + expo-audio: force alarm volume 100% & intercept volume buttons on ring screen; in-app custom-sound playback fallback for preview.
All native modules are guarded (no-op on web/Expo Go) — preview path falls back to expo-notifications and behaves unchanged.
New files: src/utils/nativeAlarm.ts, src/utils/customSound.ts, src/utils/ringtone.ts.
Edited: types.ts (customSoundUri/Name), AlarmContext.tsx (native schedule/cancel/snooze + handoff reconcile), ring.tsx (volume/audio/complete), alarm-editor.tsx (custom sound picker UI), app.json (plugin config, removed duplicate mapbox plugin).

NOTE: Native behavior (lock-screen alarm, volume lock, SAF sound) CANNOT be validated in Expo Go/web preview — requires a fresh Android build via Publish.

### test_plan (frontend regression only — native paths not testable in preview)
- Dashboard loads; SET ALARM opens editor
- Create a standard alarm; appears on dashboard; toggle works
- Preview/test ring shows ring screen; DISMISS returns to dashboard
- Geofence dismiss mode: ring stays LOCKED, simulate arrival unlocks, dismiss works
- Immutable COMMITMENT LOCK still blocks disable/delete/edit; EXTEND LOCK works
- CUSTOM SOUND section renders; PICK button tappable (no crash; native picker unavailable in preview is OK)

### agent_communication
- agent: main
  message: "Added native alarm plugins with full guards. Preview path unchanged (uses expo-notifications fallback). Please run FRONTEND-ONLY regression per test_plan above. Do NOT expect native picker/volume/lock-screen to work in preview — only verify no JS regressions and that the custom-sound PICK button doesn't crash."

## Stay-in-Zone (Containment) alarm — 2026-06 (June)
New alarm TYPE: "STAY-IN-ZONE" (kind="containment"). Rings whenever the user LEAVES the geofence during a time WINDOW [start,end]; silences automatically on re-entry; re-arms every breach within the window. Lockable like other alarms; lock auto-releases when the window ends (lockUntil = window end).
Files: src/utils/containment.ts (new: isWindowActive/nextWindowEnd/windowLabel), AlarmContext.tsx (containment monitor effect + containmentAlertId; scheduleAlarm skips containment), alarm-editor.tsx (ALARM TYPE selector, WINDOW START/END pickers, CONTAINMENT ZONE, containment lock copy), ring.tsx (containment mode: ZONE BREACH UI, auto-pop on return via containmentAlertId, SIMULATE RETURN diag, no snooze/manual dismiss), AlarmCard.tsx (window label + STAY IN ZONE badge).
Monitor logic (foreground; full background needs native build): every 2s, if an enabled containment alarm's window is active -> start location watch; if effectivePosition is OUTSIDE radius -> set containmentAlertId + router.push /ring?containment=1 (log EXIT); when back INSIDE -> clear alert (log ENTRY) and the ring screen auto-pops. Uses mockPosition when set.

### test_plan (containment — frontend; use geolocation mocking / setMockPosition)
- Editor: toggle ALARM TYPE to STAY-IN-ZONE shows WINDOW START + WINDOW END + CONTAINMENT ZONE; hides DISMISS METHOD/CONDITION; saving with end<=start shows "WINDOW END MUST BE AFTER START".
- Dashboard: containment alarm shows window label (e.g. 13:00–14:00) and STAY IN ZONE badge.
- Lock: locking a containment alarm shows "LOCKS NOW AND STAYS LOCKED UNTIL THE WINDOW ENDS"; once saved it cannot be disabled/deleted/edited; UNLOCKS IN countdown shows and copy says "WHEN THE STAY-IN-ZONE WINDOW ENDS".
- Preview a containment alarm: ring shows "GET BACK INTO THE ZONE", "STAY INSIDE UNTIL HH:MM", distance panel, END PREVIEW button (no snooze).
- REGRESSION: scheduled alarms, geofence-dismiss alarms, commitment lock countdown/auto-release, custom sound PICK button still work.

## Opening HUB + Morning light-dismiss — 2026-06 (June)
NEW: App now opens to a HUB (app/index.tsx) with two cards — GEOFENCE ALARM (/geofence, placeholder) and MORNING ALARM (/morning). Existing dashboard moved to (tabs)/ops.tsx (no longer the landing; still works). ring.tsx dismiss now returns to "/".
NEW Morning light-dismiss: uses the phone ambient light sensor (expo-sensors LightSensor, Android-only). Rule in Morning Settings (/morning-settings): enable toggle + lights-on WINDOW (start/end) + live lux readout + FORCE DARK/LIT/USE-SENSOR diagnostics. During the daily window, if the room is DARK (<15 lux) the alarm (app/light-ring.tsx, "TURN THE LIGHTS ON", bundled looping tone + vibration) fires until lux rises; auto-silences on lights-on or window end. Foreground-only for now (background needs native foreground service — agreed later). mockLux drives web/iOS testing.

### test_plan (hub + morning light — frontend)
- Hub: app opens to ALARM-MANAGER hub with GEOFENCE ALARM + MORNING ALARM cards; tapping each opens its page; SubHeader back (sub-back) returns.
- /geofence is an empty placeholder (no crash). /morning shows a LIGHT DISMISS status card (ARMED/OFF) + MORNING SETTINGS button.
- Morning Settings (/morning-settings): light-enable toggle reveals window steppers (start-hour-up/down, start-min-up/down, end-*), a live lux panel (lux-value) with sensor status (UNAVAILABLE on web), and DIAGNOSTIC buttons (sim-dark, sim-lit, sim-clear).
- Light alarm loop: with light-dismiss enabled and the window covering NOW, tapping FORCE DARK (sim-dark) navigates to /light-ring ("TURN THE LIGHTS ON"); tapping SIMULATE LIGHTS ON (light-sim-on) OR FORCE LIT auto-closes it back to the hub. Outside the window FORCE DARK must NOT ring.
- REGRESSION: existing alarms still reachable at /ops (not linked from hub but routable); scheduled/containment/geofence flows and commitment lock unaffected; no console errors.

### agent_communication
- agent: main
  message: "REDESIGNED Morning into a real alarm clock + fixed a crash. ROOT CAUSE of the user's 'Uncaught Error': addMorningAlarm referenced addLog before it was initialized (TDZ) in AlarmContext — fixed by removing that early reference. NEW morning model: a LIST of morning alarms (MorningAlarm: label + window start/end + repeatDays + enabled), stored at K_MORNING_ALARMS; light threshold calibration (MorningConfig.thresholdLux) at K_MORNING_CFG. Monitor rings /light-ring?id= for any enabled morning alarm whose window is active when lux < threshold; auto-silences when lux>=threshold or window ends. Pages: /morning (list + FAB add + LIGHT CALIBRATION link), /morning-alarm-editor (window+days+label+delete), /morning-settings (threshold slider + live lux + SET FROM CURRENT + diagnostics). Please regression-test frontend-only. Light sensor is Android-only -> 'UNAVAILABLE' on web is expected; use sim-dark/sim-lit/light-sim-on and set the alarm window to cover current time. GEOFENCE section (hub-geofence -> /ops) must still work."
