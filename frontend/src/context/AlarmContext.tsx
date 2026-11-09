import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Platform, AppState } from "react-native";
import * as Location from "expo-location";
import Constants, { ExecutionEnvironment } from "expo-constants";
import type * as NotificationsModule from "expo-notifications";
import { router } from "expo-router";
import { storage } from "@/src/utils/storage";
import { nativeAlarm } from "@/src/utils/nativeAlarm";
import { haversine, Coord } from "@/src/utils/geo";
import { isWindowActive, isMorningWindowActive, isMorningLockActive, MorningAlarm, MorningConfig, DEFAULT_MORNING_CONFIG } from "@/src/utils/containment";
import { getLocationDemand, nextFireTime, GEO_WARMUP_LEAD_MS, GEO_RING_HOLD_MS } from "@/src/utils/monitoringWindows";
import { subscribeLux, isLightSensorAvailable } from "@/src/utils/lightSensor";
import LightMonitor, {
  isUninstallGuardActive as nativeGuardIsActive,
  requestUninstallGuard as nativeGuardRequest,
  removeUninstallGuard as nativeGuardRemove,
} from "@/modules/light-monitor";
import { Alarm, LogEvent, LogType, Zone, NfcChip } from "@/src/types";

const K_ALARMS = "am.alarms";
const K_ZONES = "am.zones";
const K_LOGS = "am.logs";
const K_PERSIST = "am.persistentStatus";
const K_MORNING_ALARMS = "am.morningAlarms";
const K_MORNING_CFG = "am.morningConfig";
const K_NFC = "am.nfcChips";
const K_GUARD_LOCK = "am.guardLockUntil";

// expo-notifications is intentionally NOT statically imported. On Android inside
// Expo Go (SDK 53+) the module logs a prominent "push notifications removed from
// Expo Go — use a development build" error at import time. We load it via
// require() only where it is supported; on web and Android-Expo-Go it stays
// undefined and every notification call becomes a safe no-op. OS alarm
// scheduling activates automatically once the app runs as a published/native build.
const IS_EXPO_GO =
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
const SKIP_NOTIF =
  Platform.OS === "web" || (Platform.OS === "android" && IS_EXPO_GO);
const Notifications: typeof NotificationsModule | undefined = SKIP_NOTIF
  ? undefined
  : // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require("expo-notifications") as typeof NotificationsModule);

if (Notifications) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

const uid = () =>
  `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const pad = (n: number) => `${n}`.padStart(2, "0");

// Native background light-monitor (Android dev/production build only). When
// available, the foreground service owns the ringing so it works with the app
// backgrounded or closed; the in-app JS monitor becomes the preview-only path.
let NATIVE_LIGHT = false;
try {
  NATIVE_LIGHT = !!LightMonitor?.isAvailable?.();
} catch {
  NATIVE_LIGHT = false;
}

function nextOccurrence(hour: number, minute: number): Date {
  const now = new Date();
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
  return d;
}

interface AlarmContextValue {
  loading: boolean;
  alarms: Alarm[];
  zones: Zone[];
  logs: LogEvent[];
  currentPosition: Coord | null;
  mockPosition: Coord | null;
  containmentAlertId: string | null;
  // Morning light alarms (a list of windowed, light-gated alarms)
  morningAlarms: MorningAlarm[];
  addMorningAlarm: (a: Omit<MorningAlarm, "id" | "createdAt">) => Promise<void>;
  updateMorningAlarm: (id: string, patch: Partial<MorningAlarm>) => Promise<void>;
  deleteMorningAlarm: (id: string) => Promise<void>;
  toggleMorningAlarm: (id: string, enabled: boolean) => Promise<void>;
  // Saved NFC chips — one shared list used by both morning and geofence alarms.
  nfcChips: NfcChip[];
  addNfcChip: (name: string, uid: string) => Promise<NfcChip>;
  renameNfcChip: (id: string, name: string) => Promise<void>;
  deleteNfcChip: (id: string) => Promise<void>;
  // JS (preview/foreground) morning flow: true once the required chip was tapped
  // for the currently-ringing light alarm.
  lightNfcOk: boolean;
  confirmLightNfc: () => void;
  morningConfig: MorningConfig;
  setMorningConfig: (patch: Partial<MorningConfig>) => void;
  lightLux: number | null;
  /** Raw ambient-light sensor reading (never the diagnostic mock). Powers the calibration readout. */
  sensorLux: number | null;
  lightSensorAvailable: boolean;
  lightAlertId: string | null;
  mockLux: number | null;
  setMockLux: (lux: number | null) => void;
  permission: Location.PermissionStatus | "undetermined";
  canAskAgain: boolean;
  addAlarm: (
    a: Omit<Alarm, "id" | "enabled" | "notifIds" | "createdAt">,
  ) => Promise<Alarm>;
  updateAlarm: (id: string, patch: Partial<Alarm>) => Promise<void>;
  deleteAlarm: (id: string) => Promise<void>;
  releaseLock: (id: string) => void;
  toggleAlarm: (id: string, enabled: boolean) => Promise<void>;
  snoozeAlarm: (id: string, minutes?: number) => Promise<void>;
  addZone: (z: Omit<Zone, "id" | "createdAt">) => void;
  deleteZone: (id: string) => void;
  addLog: (type: LogType, message: string, coord?: Coord) => void;
  clearLogs: () => void;
  distanceTo: (a: Alarm) => number | null;
  isDismissSatisfied: (a: Alarm) => boolean;
  requestPermission: () => Promise<boolean>;
  captureCurrentPosition: () => Promise<Coord | null>;
  setMockPosition: (c: Coord | null) => void;
  startLocationWatch: () => Promise<void>;
  stopLocationWatch: () => void;
  persistentStatus: boolean;
  setPersistentStatus: (on: boolean) => void;
  // Uninstall Guard (Android Device Admin): while active, Android refuses a
  // normal uninstall. The app refuses to turn it off while an alarm is
  // ringing, any commitment lock / morning window is active, or a guard
  // time-lock is running.
  uninstallGuardActive: boolean;
  guardLockUntil: number | undefined;
  // Launches the system device-admin screen. If lockHours is given, the guard
  // time-lock is set immediately with that pick (activation is one tap away).
  turnOnUninstallGuard: (lockHours?: number) => Promise<boolean>;
  // Sets / extends the guard time-lock (extend-only, like alarm lockUntil).
  lockUninstallGuard: (hours: number) => void;
  // Removes the admin. Resolves false when a lock/alarm blocks it.
  turnOffUninstallGuard: () => Promise<boolean>;
}

const Ctx = createContext<AlarmContextValue | null>(null);
export const useAlarms = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAlarms must be used within AlarmProvider");
  return v;
};

export function AlarmProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [alarms, setAlarms] = useState<Alarm[]>([]);
  const [zones, setZones] = useState<Zone[]>([]);
  const [logs, setLogs] = useState<LogEvent[]>([]);
  const [currentPosition, setCurrentPosition] = useState<Coord | null>(null);
  const [mockPosition, setMockPositionState] = useState<Coord | null>(null);
  const [containmentAlertId, setContainmentAlertId] = useState<string | null>(null);
  const [morningAlarms, setMorningAlarms] = useState<MorningAlarm[]>([]);
  const [nfcChips, setNfcChips] = useState<NfcChip[]>([]);
  const [morningConfig, setMorningConfigState] = useState<MorningConfig>(DEFAULT_MORNING_CONFIG);
  const [lightLux, setLightLux] = useState<number | null>(null);
  const [sensorLux, setSensorLux] = useState<number | null>(null);
  const [lightSensorAvailable, setLightSensorAvailable] = useState(false);
  const [lightAlertId, setLightAlertId] = useState<string | null>(null);
  const [mockLux, setMockLuxState] = useState<number | null>(null);
  const [permission, setPermission] = useState<
    Location.PermissionStatus | "undetermined"
  >("undetermined");
  const [canAskAgain, setCanAskAgain] = useState(true);
  const [persistentStatus, setPersistentStatusState] = useState(true);
  const [uninstallGuardActive, setUninstallGuardActive] = useState(false);
  const [guardLockUntil, setGuardLockUntilState] = useState<number | undefined>(undefined);

  const alarmsRef = useRef<Alarm[]>([]);
  const guardLockUntilRef = useRef<number | undefined>(undefined);
  alarmsRef.current = alarms;
  const zonesRef = useRef<Zone[]>([]);
  zonesRef.current = zones;
  const watcher = useRef<Location.LocationSubscription | null>(null);
  const webWatchId = useRef<number | null>(null);
  const effectivePositionRef = useRef<Coord | null>(null);
  const containmentAlertRef = useRef<string | null>(null);
  // Location demand engine (battery redesign): true while the engine itself
  // owns the GPS watch, plus the warm-up hand-off hold deadline (see engine).
  const engineWatchRef = useRef<boolean>(false);
  const warmHoldUntilRef = useRef<number>(0);
  const morningLightRef = useRef<MorningAlarm[]>([]);
  morningLightRef.current = morningAlarms;
  const morningConfigRef = useRef<MorningConfig>(DEFAULT_MORNING_CONFIG);
  morningConfigRef.current = morningConfig;
  const luxRef = useRef<number | null>(null);
  const mockLuxRef = useRef<number | null>(null);
  mockLuxRef.current = mockLux;
  const lightAlertRef = useRef<string | null>(null);
  const lightNfcOkRef = useRef(false);
  const [lightNfcOk, setLightNfcOk] = useState(false);
  const confirmLightNfc = useCallback(() => {
    lightNfcOkRef.current = true;
    setLightNfcOk(true);
  }, []);

  useEffect(() => {
    (async () => {
      const [a, z, l, p, ma, mc] = await Promise.all([
        storage.getItem<Alarm[]>(K_ALARMS, []),
        storage.getItem<Zone[]>(K_ZONES, []),
        storage.getItem<LogEvent[]>(K_LOGS, []),
        storage.getItem<boolean>(K_PERSIST, true),
        storage.getItem<MorningAlarm[]>(K_MORNING_ALARMS, []),
        storage.getItem<MorningConfig>(K_MORNING_CFG, DEFAULT_MORNING_CONFIG),
      ]);
      setAlarms((a as Alarm[]) ?? []);
      setZones((z as Zone[]) ?? []);
      setLogs((l as LogEvent[]) ?? []);
      setPersistentStatusState(p === null ? true : (p as boolean));
      setMorningAlarms((ma as MorningAlarm[]) ?? []);
      setMorningConfigState({ ...DEFAULT_MORNING_CONFIG, ...((mc as MorningConfig) ?? {}) });
      const nc = await storage.getItem<NfcChip[]>(K_NFC, []);
      setNfcChips((nc as NfcChip[]) ?? []);
      const gl = await storage.getItem<number>(K_GUARD_LOCK, 0);
      if (gl && (gl as number) > 0) {
        guardLockUntilRef.current = gl as number;
        setGuardLockUntilState(gl as number);
      }
      setLoading(false);
    })();
    isLightSensorAvailable().then(setLightSensorAvailable);
  }, []);

  const persistMorning = useCallback((next: MorningAlarm[]) => {
    morningLightRef.current = next;
    setMorningAlarms(next);
    storage.setItem(K_MORNING_ALARMS, next);
  }, []);

  const addNfcChip = useCallback<AlarmContextValue["addNfcChip"]>(
    async (name, chipUid) => {
      const chip: NfcChip = { id: uid(), name: name.trim() || "CHIP", uid: chipUid, createdAt: Date.now() };
      setNfcChips((prev) => {
        const next = [...prev, chip];
        storage.setItem(K_NFC, next);
        return next;
      });
      addLog("SYSTEM", `NFC CHIP SAVED — ${chip.name.toUpperCase()}`);
      return chip;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const renameNfcChip = useCallback<AlarmContextValue["renameNfcChip"]>(
    async (id, name) => {
      setNfcChips((prev) => {
        const next = prev.map((c) => (c.id === id ? { ...c, name: name.trim() || c.name } : c));
        storage.setItem(K_NFC, next);
        return next;
      });
    },
    [],
  );

  const deleteNfcChip = useCallback<AlarmContextValue["deleteNfcChip"]>(
    async (id) => {
      setNfcChips((prev) => {
        const next = prev.filter((c) => c.id !== id);
        storage.setItem(K_NFC, next);
        return next;
      });
    },
    [],
  );

  const addMorningAlarm = useCallback<AlarmContextValue["addMorningAlarm"]>(
    async (a) => {
      const item: MorningAlarm = { ...a, id: uid(), createdAt: Date.now() };
      persistMorning([...morningLightRef.current, item]);
    },
    [persistMorning],
  );

  const updateMorningAlarm = useCallback<AlarmContextValue["updateMorningAlarm"]>(
    async (id, patch) => {
      persistMorning(
        morningLightRef.current.map((m) => {
          if (m.id !== id) return m;
          // Frozen while locked — the only change allowed is extending the lock.
          if (isMorningLockActive(m)) {
            if (patch.lockUntil && patch.lockUntil > (m.lockUntil ?? 0)) return { ...m, lockUntil: patch.lockUntil };
            return m;
          }
          return { ...m, ...patch };
        }),
      );
    },
    [persistMorning],
  );

  const deleteMorningAlarm = useCallback<AlarmContextValue["deleteMorningAlarm"]>(
    async (id) => {
      const m = morningLightRef.current.find((x) => x.id === id);
      if (m && isMorningLockActive(m)) return; // can't delete while window active
      persistMorning(morningLightRef.current.filter((x) => x.id !== id));
      if (lightAlertRef.current === id) {
        lightAlertRef.current = null;
        setLightAlertId(null);
      }
    },
    [persistMorning],
  );

  const toggleMorningAlarm = useCallback<AlarmContextValue["toggleMorningAlarm"]>(
    async (id, enabled) => {
      const m = morningLightRef.current.find((x) => x.id === id);
      if (m && !enabled && isMorningLockActive(m)) return; // can't disable while window active
      persistMorning(morningLightRef.current.map((x) => (x.id === id ? { ...x, enabled } : x)));
    },
    [persistMorning],
  );

  const setMorningConfig = useCallback((patch: Partial<MorningConfig>) => {
    setMorningConfigState((prev) => {
      const next = { ...prev, ...patch };
      morningConfigRef.current = next;
      storage.setItem(K_MORNING_CFG, next);
      return next;
    });
  }, []);

  const setMockLux = useCallback((lux: number | null) => {
    mockLuxRef.current = lux;
    setMockLuxState(lux);
  }, []);

  const persistAlarms = useCallback((next: Alarm[]) => {
    alarmsRef.current = next;
    setAlarms(next);
    storage.setItem(K_ALARMS, next);
  }, []);
  const persistZones = useCallback((next: Zone[]) => {
    setZones(next);
    storage.setItem(K_ZONES, next);
  }, []);

  const addLog = useCallback((type: LogType, message: string, coord?: Coord) => {
    setLogs((prev) => {
      const entry: LogEvent = {
        id: uid(),
        ts: Date.now(),
        type,
        message,
        latitude: coord?.latitude,
        longitude: coord?.longitude,
      };
      const next = [entry, ...prev].slice(0, 300);
      storage.setItem(K_LOGS, next);
      return next;
    });
  }, []);

  // ---- permission / position ----
  const requestPermission = useCallback(async () => {
    try {
      const res = await Location.requestForegroundPermissionsAsync();
      setPermission(res.status);
      setCanAskAgain(res.canAskAgain);
      if (res.status === "granted") {
        addLog("SYSTEM", "LOCATION SERVICES AUTHORIZED");
        return true;
      }
      addLog("SYSTEM", "LOCATION PERMISSION DENIED");
      return false;
    } catch {
      return false;
    }
  }, [addLog]);

  const captureCurrentPosition = useCallback(async () => {
    try {
      if (permission !== "granted") {
        const ok = await requestPermission();
        if (!ok) return null;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const coord = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
      setCurrentPosition(coord);
      return coord;
    } catch {
      return null;
    }
  }, [permission, requestPermission]);

  const setMockPosition = useCallback((c: Coord | null) => setMockPositionState(c), []);

  // ---- dynamic location watch (used only while a geofence-dismiss alarm rings) ----
  const startLocationWatch = useCallback(async () => {
    if (watcher.current || webWatchId.current !== null) return;
    if (Platform.OS === "web") {
      try {
        webWatchId.current = navigator.geolocation?.watchPosition(
          (p) =>
            setCurrentPosition({
              latitude: p.coords.latitude,
              longitude: p.coords.longitude,
            }),
          () => {},
          { enableHighAccuracy: false },
        ) as unknown as number;
      } catch {
        /* ignore */
      }
      return;
    }
    try {
      const perm = await Location.getForegroundPermissionsAsync();
      if (perm.status !== "granted") {
        const ok = await requestPermission();
        if (!ok) return;
      }
      addLog("SYSTEM", "DISMISS-ZONE TRACKING ONLINE");
      watcher.current = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, distanceInterval: 5, timeInterval: 3000 },
        (p) =>
          setCurrentPosition({
            latitude: p.coords.latitude,
            longitude: p.coords.longitude,
          }),
      );
    } catch {
      /* ignore */
    }
  }, [addLog, requestPermission]);

  const stopLocationWatch = useCallback(() => {
    // Whoever stops the watch, the demand engine no longer owns it.
    engineWatchRef.current = false;
    if (watcher.current) {
      watcher.current.remove();
      watcher.current = null;
      addLog("SYSTEM", "LOCATION TRACKING SUSPENDED — BATTERY SAVE");
    }
    if (webWatchId.current !== null) {
      try {
        navigator.geolocation?.clearWatch(webWatchId.current);
      } catch {
        /* ignore */
      }
      webWatchId.current = null;
    }
    setMockPositionState(null);
  }, [addLog]);

  const effectivePosition = mockPosition ?? currentPosition;
  effectivePositionRef.current = effectivePosition;
  const startLocationWatchRef = useRef<typeof startLocationWatch | null>(null);
  const stopLocationWatchRef = useRef<typeof stopLocationWatch | null>(null);
  startLocationWatchRef.current = startLocationWatch;
  stopLocationWatchRef.current = stopLocationWatch;

  const distanceTo = useCallback(
    (a: Alarm): number | null => {
      if (!effectivePosition || a.latitude === undefined || a.longitude === undefined)
        return null;
      return haversine(effectivePosition, {
        latitude: a.latitude,
        longitude: a.longitude,
      });
    },
    [effectivePosition],
  );

  const isDismissSatisfied = useCallback(
    (a: Alarm): boolean => {
      if (a.dismissMode !== "geofence") return true;
      const d = distanceTo(a);
      if (d === null || a.radius === undefined) return false;
      return a.condition === "departure" ? d > a.radius : d <= a.radius;
    },
    [distanceTo],
  );

  // ---- alarm CRUD (time-scheduled) ----
  const addAlarm: AlarmContextValue["addAlarm"] = useCallback(
    async (data) => {
      const base: Alarm = {
        ...data,
        id: uid(),
        enabled: true,
        notifIds: [],
        createdAt: Date.now(),
      };
      const ids = await scheduleAlarm(base);
      const alarm = { ...base, notifIds: ids };
      persistAlarms([alarm, ...alarmsRef.current]);
      addLog("ARMED", `ALARM SET :: ${pad(alarm.hour)}:${pad(alarm.minute)} ${alarm.label ? alarm.label.toUpperCase() : ""}`.trim());
      return alarm;
    },
    [addLog, persistAlarms],
  );

  const updateAlarm: AlarmContextValue["updateAlarm"] = useCallback(
    async (id, patch) => {
      const cur = alarmsRef.current.find((a) => a.id === id);
      if (!cur) return;
      // Immutable once locked: force locked on, never allow decreasing lead time.
      const safePatch = { ...patch };
      if (cur.locked) {
        safePatch.locked = true;
        safePatch.enabled = true;
        const nextLead = Math.max(cur.lockLeadMinutes ?? 0, patch.lockLeadMinutes ?? 0);
        safePatch.lockLeadMinutes = nextLead;
        // Lock timer can only be pushed further out, never shortened.
        safePatch.lockUntil = Math.max(cur.lockUntil ?? 0, patch.lockUntil ?? 0);
      }
      const merged: Alarm = { ...cur, ...safePatch };
      await cancelAlarmSchedule(cur);
      const ids = merged.enabled ? await scheduleAlarm(merged) : [];
      persistAlarms(
        alarmsRef.current.map((a) => (a.id === id ? { ...merged, notifIds: ids } : a)),
      );
    },
    [persistAlarms],
  );

  const toggleAlarm: AlarmContextValue["toggleAlarm"] = useCallback(
    async (id, enabled) => {
      const a = alarmsRef.current.find((x) => x.id === id);
      if (a?.locked) {
        addLog("SYSTEM", `LOCK ACTIVE — CANNOT DISABLE :: ${pad(a.hour)}:${pad(a.minute)}`);
        return;
      }
      await updateAlarm(id, { enabled });
      if (a)
        addLog(
          enabled ? "ARMED" : "DISARMED",
          `ALARM ${enabled ? "ENABLED" : "DISABLED"} :: ${pad(a.hour)}:${pad(a.minute)}`,
        );
    },
    [addLog, updateAlarm],
  );

  const deleteAlarm: AlarmContextValue["deleteAlarm"] = useCallback(
    async (id) => {
      const a = alarmsRef.current.find((x) => x.id === id);
      if (a?.locked) {
        addLog("SYSTEM", `LOCK ACTIVE — CANNOT DELETE :: ${pad(a.hour)}:${pad(a.minute)}`);
        return;
      }
      if (a) await cancelAlarmSchedule(a);
      persistAlarms(alarmsRef.current.filter((x) => x.id !== id));
      if (a) addLog("SYSTEM", `ALARM DELETED :: ${pad(a.hour)}:${pad(a.minute)}`);
    },
    [addLog, persistAlarms],
  );

  // Release the commitment lock (called when the timer expires or the alarm is
  // dismissed). Bypasses the updateAlarm lock guard on purpose.
  const releaseLock = useCallback(
    (id: string) => {
      let changed = false;
      const next = alarmsRef.current.map((a) => {
        if (a.id === id && a.locked) {
          changed = true;
          return { ...a, locked: false, lockUntil: undefined };
        }
        return a;
      });
      if (changed) {
        persistAlarms(next);
        addLog("DISARMED", "COMMITMENT LOCK RELEASED — ALARM UNLOCKED");
      }
    },
    [addLog, persistAlarms],
  );

  const snoozeAlarm: AlarmContextValue["snoozeAlarm"] = useCallback(    async (id, minutes = 9) => {
      const a = alarmsRef.current.find((x) => x.id === id);
      if (!a) return;
      const sid = await scheduleSnooze(a, minutes);
      if (sid) {
        persistAlarms(
          alarmsRef.current.map((x) =>
            x.id === id ? { ...x, notifIds: [...(x.notifIds || []), sid] } : x,
          ),
        );
      }
      addLog("SNOOZE", `SNOOZE +${minutes}M :: ${pad(a.hour)}:${pad(a.minute)}`);
    },
    [addLog, persistAlarms],
  );

  // notification -> ring screen; auto-disable fired one-time alarms
  useEffect(() => {
    if (!Notifications) return;
    const N = Notifications;
    const handle = (data: any) => {
      if (!data || data.kind !== "alarm" || !data.alarmId) return;
      const id = String(data.alarmId);
      const a = alarmsRef.current.find((x) => x.id === id);
      if (a) addLog("RING", `ALARM RINGING :: ${pad(a.hour)}:${pad(a.minute)} ${a.label ? a.label.toUpperCase() : ""}`.trim());
      router.push({ pathname: "/ring", params: { alarmId: id } });
      if (a && a.repeatDays.length === 0) {
        persistAlarms(
          alarmsRef.current.map((x) =>
            x.id === id ? { ...x, enabled: false, notifIds: [] } : x,
          ),
        );
      }
    };
    const recv = N.addNotificationReceivedListener((n) =>
      handle(n.request.content.data),
    );
    const resp = N.addNotificationResponseReceivedListener((r) =>
      handle(r.notification.request.content.data),
    );
    return () => {
      recv.remove();
      resp.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Native alarm handoff — when a full-screen native alarm fires and the user
  // opens the app, route to the ring screen. Reconciled on mount and on every
  // foreground because the alarm often fires while JS isn't running.
  useEffect(() => {
    if (!nativeAlarm.available) return;
    const route = async () => {
      const id = await nativeAlarm.pendingAlarmId();
      if (!id) return;
      const base = id.split("#")[0];
      const a = alarmsRef.current.find((x) => x.id === base);
      if (a)
        addLog(
          "RING",
          `ALARM RINGING :: ${pad(a.hour)}:${pad(a.minute)} ${a.label ? a.label.toUpperCase() : ""}`.trim(),
        );
      router.push({ pathname: "/ring", params: { alarmId: base } });
      await nativeAlarm.clearHandoff();
    };
    route();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") route();
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- zones ----
  const addZone: AlarmContextValue["addZone"] = useCallback(
    (z) => {
      const zone: Zone = { ...z, id: uid(), createdAt: Date.now() };
      persistZones([zone, ...zonesRef.current]);
      addLog("SYSTEM", `ZONE SAVED :: ${zone.name.toUpperCase()}`);
    },
    [addLog, persistZones],
  );
  const deleteZone = useCallback(
    (id: string) => persistZones(zonesRef.current.filter((z) => z.id !== id)),
    [persistZones],
  );

  const clearLogs = useCallback(() => {
    setLogs([]);
    storage.setItem(K_LOGS, []);
  }, []);

  const setPersistentStatus = useCallback((on: boolean) => {
    setPersistentStatusState(on);
    storage.setItem(K_PERSIST, on);
  }, []);

  // ---- Uninstall Guard (Android Device Admin) ----
  // Admin status lives in Android, not in our storage, so it is refreshed from
  // the native side: on mount, whenever the app returns to the foreground (the
  // user flips it on the system consent screen, outside the app), and on the
  // 2s tick below. The guard time-lock (guardLockUntil) follows the exact
  // pattern the alarm commitment locks use: an absolute epoch-ms deadline,
  // extend-only, auto-released by a periodic sweep.
  const refreshGuardActive = useCallback(() => {
    let active = false;
    try {
      active = !!nativeGuardIsActive();
    } catch {
      active = false;
    }
    setUninstallGuardActive(active);
    return active;
  }, []);

  const persistGuardLock = useCallback((until: number | undefined) => {
    guardLockUntilRef.current = until;
    setGuardLockUntilState(until);
    if (until) storage.setItem(K_GUARD_LOCK, until);
    else storage.removeItem(K_GUARD_LOCK);
  }, []);

  const lockUninstallGuard = useCallback<AlarmContextValue["lockUninstallGuard"]>(
    (hours) => {
      if (!hours || hours <= 0) return;
      // Extend-only: the deadline can move later, never earlier.
      const until = Math.max(guardLockUntilRef.current ?? 0, Date.now() + hours * 3600000);
      persistGuardLock(until);
      addLog("SYSTEM", `UNINSTALL GUARD LOCKED :: +${hours}H — OFF SWITCH DEAD UNTIL TIMER ENDS`);
    },
    [addLog, persistGuardLock],
  );

  const turnOnUninstallGuard = useCallback<AlarmContextValue["turnOnUninstallGuard"]>(
    async (lockHours) => {
      let launched = false;
      try {
        launched = !!nativeGuardRequest();
      } catch {
        launched = false;
      }
      // The time-lock is set immediately with the pick, before the user taps
      // ACTIVATE on the system screen: activation is one tap away, and a lock
      // that only started after he wandered back into the app would leave a
      // gap where the guard could still be dropped. The native-active flag
      // catches up via the refresh tick when he returns.
      if (lockHours) lockUninstallGuard(lockHours);
      if (launched) addLog("SYSTEM", "UNINSTALL GUARD ACTIVATION REQUESTED");
      else addLog("SYSTEM", "UNINSTALL GUARD UNAVAILABLE IN THIS BUILD");
      refreshGuardActive();
      return launched;
    },
    [addLog, lockUninstallGuard, refreshGuardActive],
  );

  const turnOffUninstallGuard = useCallback<AlarmContextValue["turnOffUninstallGuard"]>(
    async () => {
      const now = Date.now();
      // 1) Guard time-lock still running — off switch is dead, period.
      if ((guardLockUntilRef.current ?? 0) > now) {
        addLog("SYSTEM", "UNINSTALL GUARD LOCKED — CANNOT TURN OFF UNTIL TIMER ENDS");
        return false;
      }
      // 2) Any geofence alarm committed (locked until its deadline).
      if (alarmsRef.current.some((a) => a.locked && (a.lockUntil ?? 0) > now)) {
        addLog("SYSTEM", "ALARM LOCK ACTIVE — UNINSTALL GUARD CANNOT BE TURNED OFF");
        return false;
      }
      // 3) Any geofence alarm inside its containment window, or one of the
      //    monitors actively ringing right now.
      if (
        alarmsRef.current.some((a) => a.enabled && isWindowActive(a, new Date())) ||
        containmentAlertRef.current ||
        lightAlertRef.current
      ) {
        addLog("SYSTEM", "ALARM RINGING / WINDOW ACTIVE — UNINSTALL GUARD CANNOT BE TURNED OFF");
        return false;
      }
      // 4) Any morning / light alarm in its time slot or timer-locked.
      if (morningLightRef.current.some((m) => isMorningLockActive(m))) {
        addLog("SYSTEM", "MORNING ALARM ACTIVE — UNINSTALL GUARD CANNOT BE TURNED OFF");
        return false;
      }
      // Nothing blocks it. If the admin isn't actually on, just clear any
      // stale lock and report success — there is nothing to remove.
      if (!refreshGuardActive()) {
        persistGuardLock(undefined);
        addLog("DISARMED", "UNINSTALL GUARD OFF");
        return true;
      }
      let removed = false;
      try {
        removed = !!nativeGuardRemove();
      } catch {
        removed = false;
      }
      if (removed) {
        persistGuardLock(undefined);
        addLog("DISARMED", "UNINSTALL GUARD OFF — APP CAN BE UNINSTALLED");
      } else {
        addLog("SYSTEM", "UNINSTALL GUARD — COULD NOT REMOVE ADMIN");
      }
      refreshGuardActive();
      return removed;
    },
    [addLog, persistGuardLock, refreshGuardActive],
  );

  // Guard upkeep: keep the native admin flag fresh and auto-release an
  // expired guard time-lock. When the lock expires the guard itself stays
  // ON — only the off switch starts working again.
  useEffect(() => {
    refreshGuardActive();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") refreshGuardActive();
    });
    const iv = setInterval(() => {
      refreshGuardActive();
      const until = guardLockUntilRef.current;
      if (until && Date.now() >= until) {
        persistGuardLock(undefined);
        addLog("DISARMED", "UNINSTALL GUARD LOCK EXPIRED — OFF SWITCH UNLOCKED");
      }
    }, 2000);
    return () => {
      sub.remove();
      clearInterval(iv);
    };
  }, [refreshGuardActive, persistGuardLock, addLog]);

  // Auto-release expired commitment locks. Runs every second but only writes
  // when a lock actually crosses its deadline.
  useEffect(() => {
    if (loading) return;
    const tick = () => {
      const now = Date.now();
      let changed = false;
      const next = alarmsRef.current.map((a) => {
        if (a.locked && a.lockUntil && now >= a.lockUntil) {
          changed = true;
          return { ...a, locked: false, lockUntil: undefined };
        }
        return a;
      });
      if (changed) {
        persistAlarms(next);
        addLog("DISARMED", "COMMITMENT LOCK TIMER EXPIRED — ALARM UNLOCKED");
      }
    };
    tick();
    const iv = setInterval(tick, 1000);
    return () => clearInterval(iv);
  }, [loading, persistAlarms, addLog]);

  // ---- location demand engine + containment ("stay-in-zone") monitor ----
  // Battery redesign (v1.2.0): GPS runs ONLY while getLocationDemand says so —
  // inside a zone-lock window, or in the 5 minutes before a geofence alarm
  // rings. The only constant background work here is ONE timer aimed at the
  // next moment demand flips (window open/close, warm-up start); while
  // tracking is on, a 2s tick re-checks zone-lock breaches against the live
  // fix. The moment demand ends, the watch is torn down and location checks
  // stop completely. While a containment window is active the monitor rings
  // whenever the user is OUTSIDE the zone, silences automatically on
  // re-entry, and re-arms on the next breach.
  useEffect(() => {
    if (loading) return;
    const inside = (a: Alarm, pos: Coord): boolean => {
      if (a.latitude === undefined || a.longitude === undefined || a.radius === undefined)
        return true;
      return haversine(pos, { latitude: a.latitude, longitude: a.longitude }) <= a.radius;
    };
    const clearAlert = () => {
      if (containmentAlertRef.current) {
        containmentAlertRef.current = null;
        setContainmentAlertId(null);
      }
    };
    // Zone-lock breach check — only ever called while tracking is on.
    const checkContainment = () => {
      const now = new Date();
      const active = alarmsRef.current.filter(
        (a) => a.enabled && a.kind === "containment" && isWindowActive(a, now),
      );
      if (active.length === 0) {
        clearAlert();
        return;
      }
      const pos = effectivePositionRef.current;
      if (!pos) return; // wait for a fix before deciding
      let breaching: Alarm | null = null;
      for (const a of active) {
        if (!inside(a, pos)) {
          breaching = a;
          break;
        }
      }
      if (breaching && containmentAlertRef.current !== breaching.id) {
        containmentAlertRef.current = breaching.id;
        setContainmentAlertId(breaching.id);
        addLog(
          "EXIT",
          `LEFT ZONE :: ${breaching.label ? breaching.label.toUpperCase() : "STAY-IN-ZONE"}`,
        );
        router.push({
          pathname: "/ring",
          params: { alarmId: breaching.id, containment: "1" },
        });
      } else if (!breaching && containmentAlertRef.current) {
        addLog("ENTRY", "BACK INSIDE ZONE — ALARM SILENCED");
        clearAlert();
      }
    };

    let wakeTimer: ReturnType<typeof setTimeout> | null = null;
    let breachIv: ReturnType<typeof setInterval> | null = null;
    const evaluate = () => {
      const nowMs = Date.now();
      const demand = getLocationDemand(alarmsRef.current, new Date(nowMs));
      if (demand.tracking) {
        if (!engineWatchRef.current) {
          engineWatchRef.current = true;
          startLocationWatchRef.current?.();
        }
        // Remember the hand-off hold for any geofence alarm INSIDE its
        // warm-up right now, so the ring screen inherits a live watch at
        // the ring (see the demand-over branch below).
        for (const a of alarmsRef.current) {
          if (!a.enabled || a.kind === "containment" || a.dismissMode !== "geofence")
            continue;
          const fire = nextFireTime(a, new Date(nowMs));
          if (
            fire !== null &&
            fire - GEO_WARMUP_LEAD_MS <= nowMs &&
            nowMs < fire
          ) {
            warmHoldUntilRef.current = Math.max(
              warmHoldUntilRef.current,
              fire + GEO_RING_HOLD_MS,
            );
          }
        }
        checkContainment();
        if (!breachIv) breachIv = setInterval(checkContainment, 2000);
      } else {
        if (breachIv) {
          clearInterval(breachIv);
          breachIv = null;
        }
        clearAlert();
        if (!engineWatchRef.current) warmHoldUntilRef.current = 0; // stale hold hygiene
        if (engineWatchRef.current && nowMs >= warmHoldUntilRef.current) {
          // Demand is over and no ring hand-off is pending: GPS off, fully.
          // (Dismissal also stops the watch via the ring screen itself.)
          engineWatchRef.current = false;
          stopLocationWatchRef.current?.();
        }
      }
      // Sleep until the next moment demand can flip — the clock watch.
      let nextAt = demand.nextChangeAt;
      if (engineWatchRef.current && warmHoldUntilRef.current > nowMs) {
        nextAt =
          nextAt === null
            ? warmHoldUntilRef.current
            : Math.min(nextAt, warmHoldUntilRef.current);
      }
      if (wakeTimer) clearTimeout(wakeTimer);
      wakeTimer = null;
      if (nextAt !== null) {
        const delay = Math.min(Math.max(nextAt - nowMs, 250), 2147483647);
        wakeTimer = setTimeout(evaluate, delay);
      }
    };
    evaluate();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") evaluate();
    });
    return () => {
      sub.remove();
      if (wakeTimer) clearTimeout(wakeTimer);
      if (breachIv) clearInterval(breachIv);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, alarms, addLog]);

  // ---- morning light alarms ----
  // Ambient light sensor: ALWAYS subscribed while the app is in the
  // foreground, so the calibration screen's live readout is genuinely live
  // (previously it only subscribed while a morning alarm was enabled, which
  // left the calibration screen showing nothing but the diagnostic mock).
  // The sensor is cheap; background sampling is the native service's job.
  useEffect(() => {
    const unsub = subscribeLux((lx) => {
      luxRef.current = lx;
      setLightLux(lx);
      setSensorLux(lx);
    }, 500);
    return unsub;
  }, []);

  // Monitor: for each enabled morning alarm whose window is active, if the room
  // is darker than the calibrated threshold, ring until the lights come back on.
  // Skipped on native builds — the foreground service owns the ringing there.
  useEffect(() => {
    if (loading || NATIVE_LIGHT) return;
    const tick = () => {
      const now = new Date();
      const threshold = morningConfigRef.current.thresholdLux;
      const active = morningLightRef.current.filter(
        (m) => m.enabled && isMorningWindowActive(m, now),
      );
      const lux = mockLuxRef.current ?? luxRef.current;
      // currently-ringing alarm still in a dark window?
      if (lightAlertRef.current) {
        const cur = active.find((m) => m.id === lightAlertRef.current);
        // Stacked dismissal: lights back on AND (if assigned) the NFC chip tapped.
        const nfcOk = !cur?.nfcChipId || lightNfcOkRef.current;
        if (!cur || ((lux === null || lux >= threshold) && nfcOk)) {
          lightAlertRef.current = null;
          setLightAlertId(null);
          lightNfcOkRef.current = false;
          setLightNfcOk(false);
          const reason = !cur ? "WINDOW ENDED" : `LIGHTS ON${cur.nfcChipId ? " + CHIP TAPPED" : ""}`;
          addLog("ENTRY", `${reason} — MORNING ALARM SILENCED`);
        }
        return;
      }
      if (lux === null || lux === undefined) return; // no reading yet
      if (lux < threshold) {
        const target = active[0];
        if (target) {
          lightAlertRef.current = target.id;
          setLightAlertId(target.id);
          lightNfcOkRef.current = false;
          setLightNfcOk(false);
          addLog("EXIT", `LIGHTS OFF (${Math.round(lux)} LUX) — ${target.label ? target.label.toUpperCase() : "MORNING ALARM"}`);
          router.push({ pathname: "/light-ring", params: { id: target.id } });
        }
      }
    };
    tick();
    const iv = setInterval(tick, 1500);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, addLog]);

  // Sync the native background light-monitor whenever the morning alarms or the
  // calibration change. The foreground service keeps watching even when the app
  // is backgrounded or swiped closed (Android native build only).
  useEffect(() => {
    if (loading || !NATIVE_LIGHT) return;
    const enabled = morningAlarms.filter((m) => m.enabled);
    if (enabled.length === 0) {
      LightMonitor.stopMonitoring().catch(() => {});
      return;
    }
    LightMonitor.startMonitoring({
      thresholdLux: morningConfig.thresholdLux,
      wakeToSample: morningConfig.wakeToSample,
      alarms: enabled.map((m) => ({
        id: m.id,
        label: m.label,
        startHour: m.startHour,
        startMinute: m.startMinute,
        endHour: m.endHour,
        endMinute: m.endMinute,
        repeatDays: m.repeatDays,
        soundUri: m.customSoundUri,
        nfcUid: m.nfcChipId ? nfcChips.find((c) => c.id === m.nfcChipId)?.uid : undefined,
      })),
    }).catch(() => {});
  }, [loading, morningAlarms, morningConfig, nfcChips]);

  // Always-on operational notification — shown even when NO alarm is enabled,
  // so the app keeps a persistent footprint and alarms trigger reliably.
  useEffect(() => {
    if (loading) return;
    if (persistentStatus) presentStatus(alarms.filter((a) => a.enabled).length);
    else dismissStatus();
  }, [alarms, persistentStatus, loading]);

  const value = useMemo<AlarmContextValue>(
    () => ({
      loading,
      alarms,
      zones,
      logs,
      currentPosition,
      mockPosition,
      containmentAlertId,
      morningAlarms,
      addMorningAlarm,
      updateMorningAlarm,
      deleteMorningAlarm,
      toggleMorningAlarm,
      nfcChips,
      addNfcChip,
      renameNfcChip,
      deleteNfcChip,
      lightNfcOk,
      confirmLightNfc,
      morningConfig,
      setMorningConfig,
      lightLux: mockLux ?? lightLux,
      sensorLux,
      lightSensorAvailable,
      lightAlertId,
      mockLux,
      setMockLux,
      permission,
      canAskAgain,
      addAlarm,
      updateAlarm,
      deleteAlarm,
      releaseLock,
      toggleAlarm,
      snoozeAlarm,
      addZone,
      deleteZone,
      addLog,
      clearLogs,
      distanceTo,
      isDismissSatisfied,
      requestPermission,
      captureCurrentPosition,
      setMockPosition,
      startLocationWatch,
      stopLocationWatch,
      persistentStatus,
      setPersistentStatus,
      uninstallGuardActive,
      guardLockUntil,
      turnOnUninstallGuard,
      lockUninstallGuard,
      turnOffUninstallGuard,
    }),
    [
      loading,
      alarms,
      zones,
      logs,
      currentPosition,
      mockPosition,
      containmentAlertId,
      morningAlarms,
      addMorningAlarm,
      updateMorningAlarm,
      deleteMorningAlarm,
      toggleMorningAlarm,
      nfcChips,
      addNfcChip,
      renameNfcChip,
      deleteNfcChip,
      lightNfcOk,
      confirmLightNfc,
      morningConfig,
      setMorningConfig,
      lightLux,
      sensorLux,
      mockLux,
      lightSensorAvailable,
      lightAlertId,
      setMockLux,
      permission,
      canAskAgain,
      addAlarm,
      updateAlarm,
      deleteAlarm,
      releaseLock,
      toggleAlarm,
      snoozeAlarm,
      addZone,
      deleteZone,
      addLog,
      clearLogs,
      distanceTo,
      isDismissSatisfied,
      requestPermission,
      captureCurrentPosition,
      setMockPosition,
      startLocationWatch,
      stopLocationWatch,
      persistentStatus,
      setPersistentStatus,
      uninstallGuardActive,
      guardLockUntil,
      turnOnUninstallGuard,
      lockUninstallGuard,
      turnOffUninstallGuard,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// ---- notification scheduling (fires even when app closed on native builds) ----
async function ensureNotifPerm() {
  if (!Notifications) return false;
  const N = Notifications;
  try {
    const s = await N.getPermissionsAsync();
    if (s.granted) return true;
    const r = await N.requestPermissionsAsync();
    return r.granted;
  } catch {
    return false;
  }
}

async function alarmChannel() {
  if (!Notifications || Platform.OS !== "android") return;
  const N = Notifications;
  try {
    await N.setNotificationChannelAsync("alarm", {
      name: "Alarms",
      importance: N.AndroidImportance.MAX,
      sound: "default",
      enableVibrate: true,
      vibrationPattern: [0, 500, 300, 500],
      lockscreenVisibility: N.AndroidNotificationVisibility.PUBLIC,
      bypassDnd: true,
    });
  } catch {
    /* ignore */
  }
}

function alarmContent(
  N: typeof NotificationsModule,
  a: Alarm,
): NotificationsModule.NotificationContentInput {
  const lock =
    a.dismissMode === "geofence"
      ? a.condition === "departure"
        ? " · LEAVE ZONE TO DISMISS"
        : " · ARRIVE AT ZONE TO DISMISS"
      : "";
  return {
    title: `⏰ ${a.label ? a.label : "ALARM"}`,
    body: `${pad(a.hour)}:${pad(a.minute)}${lock}`,
    sound: a.soundEnabled ? "default" : undefined,
    priority: N.AndroidNotificationPriority.MAX,
    data: { kind: "alarm", alarmId: a.id },
  };
}

async function scheduleAlarm(a: Alarm): Promise<string[]> {
  // Containment (stay-in-zone) alarms are location-driven, not time-driven, so
  // they are never pre-scheduled as a clock alarm.
  if (a.kind === "containment") return [];
  if (nativeAlarm.available) {
    const ok = await nativeAlarm.schedule(a);
    return ok ? [a.id] : [];
  }
  if (!Notifications) return [];
  const N = Notifications;
  try {
    const ok = await ensureNotifPerm();
    if (!ok) return [];
    await alarmChannel();
    const content = alarmContent(N, a);
    const ids: string[] = [];
    if (a.repeatDays.length === 0) {
      const id = await N.scheduleNotificationAsync({
        content,
        trigger: {
          type: N.SchedulableTriggerInputTypes.DATE,
          date: nextOccurrence(a.hour, a.minute),
          channelId: "alarm",
        } as any,
      });
      ids.push(id);
    } else {
      for (const d of a.repeatDays) {
        const id = await N.scheduleNotificationAsync({
          content,
          trigger: {
            type: N.SchedulableTriggerInputTypes.WEEKLY,
            weekday: (d % 7) + 1,
            hour: a.hour,
            minute: a.minute,
            channelId: "alarm",
          } as any,
        });
        ids.push(id);
      }
    }
    return ids;
  } catch {
    return [];
  }
}

async function scheduleSnooze(a: Alarm, minutes: number): Promise<string | null> {
  if (nativeAlarm.available) {
    const ok = await nativeAlarm.scheduleSnooze(a, minutes);
    return ok ? a.id : null;
  }
  if (!Notifications) return null;
  const N = Notifications;
  try {
    const ok = await ensureNotifPerm();
    if (!ok) return null;
    await alarmChannel();
    return await N.scheduleNotificationAsync({
      content: alarmContent(N, a),
      trigger: {
        type: N.SchedulableTriggerInputTypes.DATE,
        date: new Date(Date.now() + minutes * 60 * 1000),
        channelId: "alarm",
      } as any,
    });
  } catch {
    return null;
  }
}

async function cancelIds(ids: string[]) {
  if (!Notifications) return;
  const N = Notifications;
  for (const id of ids) {
    try {
      await N.cancelScheduledNotificationAsync(id);
    } catch {
      /* ignore */
    }
  }
}

// Cancel whichever engine scheduled the alarm (native scheduler on a real
// build, expo-notifications in preview).
async function cancelAlarmSchedule(a: Alarm) {
  if (nativeAlarm.available) {
    await nativeAlarm.cancel(a.id);
    return;
  }
  await cancelIds(a.notifIds || []);
}

// ---- persistent operational (status) notification ----
async function statusChannel() {
  if (!Notifications || Platform.OS !== "android") return;
  const N = Notifications;
  try {
    await N.setNotificationChannelAsync("status-v2", {
      name: "Operational Status",
      importance: N.AndroidImportance.LOW,
      sound: null,
      lockscreenVisibility: N.AndroidNotificationVisibility.PUBLIC,
      showBadge: false,
    });
  } catch {
    /* ignore */
  }
}
let lastStatusBody: string | null = null;

async function presentStatus(enabledCount: number) {
  if (!Notifications) return;
  const N = Notifications;
  const body =
    enabledCount > 0
    ? `${enabledCount} alarm(s) armed · monitoring active`
      : "Standing by — ready to trigger alarms";
  if (body === lastStatusBody) return;
  try {
    const ok = await ensureNotifPerm();
    if (!ok) return;
    await statusChannel();
    await N.scheduleNotificationAsync({
      identifier: "am-status",
      content: {
        title: "ALARM-MANAGER · OPERATIONAL",
        body,
        sticky: true,
        autoDismiss: false,
        color: "#00FF66",
        ...(Platform.OS === "android" ? { channelId: "status-v2" } : {}),
      } as any,
      trigger: null,
    });
    lastStatusBody = body;
  } catch {
    /* ignore */
  }
}

async function dismissStatus() {
  lastStatusBody = null;
  if (!Notifications) return;
  try {
    await Notifications.dismissNotificationAsync("am-status");
    await Notifications.cancelScheduledNotificationAsync("am-status");
  } catch {
    /* ignore */
  }
}
