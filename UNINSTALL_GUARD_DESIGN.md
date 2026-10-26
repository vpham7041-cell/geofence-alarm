# Ultimate Alarm — Uninstall Guard (design, 2026-10-25, Vincent)

Purpose (Vincent's words, clarified): deleting the app is his easy cheat
to kill an alarm. The guard takes that cheat away. It is NOT an escape
hatch.

## How it works (plain version)
- A new setting in the app: **Uninstall Guard** (on/off).
- Turning it ON asks Android's one-time "device admin" OK screen.
  While ON, Android refuses a normal uninstall — the app must be
  deactivated first.
- The app refuses to turn the guard OFF while:
  - any alarm is ringing, OR
  - any geofence alarm is locked / in its window, OR
  - a morning / light alarm time slot is running, OR
  - a guard time-lock (below) is still running.

## Guard time-lock (Vincent, 2026-10-25)
- When he turns the guard on, he can also **lock the guard itself for a
  chosen time: from 2 hours up to 1 week**.
  Picks: 2h · 6h · 12h · 1 day · 3 days · 1 week.
- Same pattern his alarms already use (re-use it, don't reinvent):
  store `guardLockUntil` = absolute end time (epoch ms).
  - The off switch is dead until that time — no shorten, no cancel.
  - He may EXTEND while locked (new end = later of old end / pick),
    exactly like alarm locks use Math.max on lockUntil.
  - A countdown shows the time left (re-use LockCountdown).
  - When the time runs out, the lock releases by itself; the guard
    stays ON, but the off switch now works again (in a calm moment,
    when no alarm is running).
- Saved end time survives closing the app and rebooting the phone
  (stored on the phone, and device-admin status survives reboot too).

## Honest limits (already told to Vincent)
- Android's own Settings → Security → Device admin page can still
  deactivate it by hand; no normal app can block that page. The guard
  kills the *simple* delete, not a determined settings dig.
- Making uninstall absolutely impossible needs device-owner (managed
  phone) setup — a much bigger, reset-style setup. Not in this build.

## Where it goes in code (for the build)
- Native: extend the light-monitor local module — a DeviceAdminReceiver
  + device-admin policies XML in the module manifest/res, and module
  functions: isAdminActive(), requestAdminActivation(),
  removeAdmin() (the app itself may remove its own admin status).
- App side: guard state + guardLockUntil in the app settings/context
  (AsyncStorage via the existing storage utils); the guard off-action
  checks ringing / locked alarms / morning window / guardLockUntil,
  reusing the existing isLockActive-style helpers; a periodic sweep
  auto-releases an expired guardLockUntil like AlarmContext does for
  alarms (~line 659).
- UI: Settings tab — guard on/off, lock-time picks, countdown when
  locked, plain wording.

## Implementation notes (built 2026-10-25, local only — APK build is separate)

What was actually built, following the design above:

- **Native (modules/light-monitor)**
  - `UninstallGuardReceiver.kt` — minimal DeviceAdminReceiver. Overrides
    `onDisableRequested` to show "An alarm lock is active — the guard can
    only be turned off inside Ultimate Alarm." on Android's own deactivate
    screen. No policies are enforced by the receiver itself.
  - `android/src/main/res/xml/device_admin_policies.xml` — minimal
    `<device-admin>` with a single `<force-lock />` policy declared.
  - Module `AndroidManifest.xml` — receiver declared with
    `android.permission.BIND_DEVICE_ADMIN`, `exported=false`, the
    `android.app.device_admin` meta-data, and the DEVICE_ADMIN_ENABLED
    intent-filter.
  - `LightMonitorModule.kt` — three sync functions, all try/catch → false:
    `isUninstallGuardActive()` (DevicePolicyManager.isAdminActive for our
    receiver), `requestUninstallGuard()` (launches ACTION_ADD_DEVICE_ADMIN
    with an explanation, from the current activity when there is one, else
    the react context with FLAG_ACTIVITY_NEW_TASK; returns true immediately
    if already active), `removeUninstallGuard()` (removeActiveAdmin;
    true only if it was active and was removed).
- **JS surface** — the three guard calls are on the default export in
  `src/LightMonitorModule.ts`, no-op `false` versions in
  `LightMonitorModule.web.ts`, and friendly named exports in
  `modules/light-monitor/index.ts`
  (`isUninstallGuardActive` / `requestUninstallGuard` /
  `removeUninstallGuard`) that return false when the native method is
  missing (Expo Go / older builds). `AlarmContext` imports those wrappers.
- **App state (`src/context/AlarmContext.tsx`)** —
  `uninstallGuardActive` (refreshed from native on mount, on AppState
  foreground, and on a 2 s interval), `guardLockUntil` (persisted in
  AsyncStorage under `am.guardLockUntil`, same extend-only / sweep-release
  pattern as the alarm locks — the sweep runs in that same 2 s tick),
  `turnOnUninstallGuard(lockHours?)`, `lockUninstallGuard(hours)`
  (Math.max extend-only), `turnOffUninstallGuard()` which logs and returns
  false when blocked by: guard time-lock running → geofence alarm locked
  → containment window active or a monitor ringing (`containmentAlertId` /
  `lightAlertId`) → morning alarm `isMorningLockActive`. Otherwise it
  removes the admin and clears the lock.
  - One deliberate choice (also commented in code): when he taps
    "Turn on + lock for …", the time-lock is set **immediately** with the
    pick, not after he taps ACTIVATE on the system screen — activation is
    one tap away, and a lock that started later would leave a gap.
  - When the time-lock expires, the guard stays ON; only the off switch
    works again. Turning the guard off also clears any lock.
- **UI (`app/(tabs)/settings.tsx`)** — "UNINSTALL GUARD" group in the
  existing screen style: status (OFF / ON / ON — LOCKED with a live
  `LockCountdown`), the plain-words explanation, Turn On button, the six
  lock picks (2H · 6H · 12H · 1 DAY · 3 DAYS · 1 WEEK) shown as
  "turn on + lock" while off and "extend lock" while on, and a Turn Off
  button that disables itself with the reason shown when a lock or alarm
  blocks it.

Deviations from the design doc: none in behavior. (Names differ slightly
from the sketch in "Where it goes in code" — `isUninstallGuardActive /
requestUninstallGuard / removeUninstallGuard` instead of
`isAdminActive / requestAdminActivation / removeAdmin` — same three
operations.)

### How Vincent tests it
1. Install the new build, open Settings → UNINSTALL GUARD → **TURN ON
   GUARD** → on Android's system screen tap **Activate**.
2. Status should read **ON**. Long-press the app icon (or Settings →
   Apps → Ultimate Alarm) and try **Uninstall** — Android refuses /
   tells you the device admin must be deactivated first.
3. Back in Settings, tap the **2H** lock pick → status reads
   **ON — LOCKED** with a countdown. **TURN OFF GUARD** is greyed out
   with "LOCKED — the guard can't be turned off until the timer runs
   out."
4. Arm any normal alarm lock (or wait for a morning/light window) with
   no guard lock running — TURN OFF GUARD is likewise blocked while the
   alarm lock/window is active.
5. Sanity check the release path: with no lock and no alarm active,
   **TURN OFF GUARD** works, and the app then uninstalls normally.
