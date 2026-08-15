import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Platform } from "react-native";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import { storage } from "@/src/utils/storage";
import { haversine, Coord } from "@/src/utils/geo";
import { Alarm, LogEvent, LogType, TriggerType, Zone } from "@/src/types";

const K_ALARMS = "am.alarms";
const K_ZONES = "am.zones";
const K_LOGS = "am.logs";
const NOTIF_ID = "am-persistent";

// Notifications: foreground handler (best-effort, guarded for web).
if (Platform.OS !== "web") {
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

interface AlarmContextValue {
  loading: boolean;
  alarms: Alarm[];
  zones: Zone[];
  logs: LogEvent[];
  currentPosition: Coord | null;
  mockPosition: Coord | null;
  permission: Location.PermissionStatus | "undetermined";
  canAskAgain: boolean;
  addAlarm: (
    a: Omit<Alarm, "id" | "armed" | "triggered" | "createdAt">,
  ) => Alarm;
  updateAlarm: (id: string, patch: Partial<Alarm>) => void;
  deleteAlarm: (id: string) => void;
  armAlarm: (id: string) => Promise<void>;
  disarmAlarm: (id: string) => Promise<void>;
  addZone: (z: Omit<Zone, "id" | "createdAt">) => void;
  deleteZone: (id: string) => void;
  clearLogs: () => void;
  distanceTo: (a: Alarm) => number | null;
  isSatisfied: (a: Alarm) => boolean;
  requestPermission: () => Promise<boolean>;
  setMockPosition: (c: Coord | null) => void;
  captureCurrentPosition: () => Promise<Coord | null>;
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
  const [permission, setPermission] = useState<
    Location.PermissionStatus | "undetermined"
  >("undetermined");
  const [canAskAgain, setCanAskAgain] = useState(true);

  const watcher = useRef<Location.LocationSubscription | null>(null);
  const alarmsRef = useRef<Alarm[]>([]);
  alarmsRef.current = alarms;

  // ---- persistence ----
  useEffect(() => {
    (async () => {
      const [a, z, l] = await Promise.all([
        storage.getItem<Alarm[]>(K_ALARMS, []),
        storage.getItem<Zone[]>(K_ZONES, []),
        storage.getItem<LogEvent[]>(K_LOGS, []),
      ]);
      setAlarms((a as Alarm[]) ?? []);
      setZones((z as Zone[]) ?? []);
      setLogs((l as LogEvent[]) ?? []);
      setLoading(false);
    })();
  }, []);

  const persistAlarms = useCallback((next: Alarm[]) => {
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

  // ---- permission ----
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
      let status = permission;
      if (status !== "granted") {
        const ok = await requestPermission();
        if (!ok) return null;
        status = "granted";
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const coord = {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      };
      setCurrentPosition(coord);
      return coord;
    } catch {
      return null;
    }
  }, [permission, requestPermission]);

  const setMockPosition = useCallback((c: Coord | null) => {
    setMockPositionState(c);
  }, []);

  const effectivePosition = mockPosition ?? currentPosition;

  const distanceTo = useCallback(
    (a: Alarm): number | null => {
      if (!effectivePosition) return null;
      return haversine(effectivePosition, {
        latitude: a.latitude,
        longitude: a.longitude,
      });
    },
    [effectivePosition],
  );

  const isSatisfied = useCallback(
    (a: Alarm): boolean => {
      const d = distanceTo(a);
      if (d === null) return false;
      return a.trigger === "arrival" ? d <= a.radius : d > a.radius;
    },
    [distanceTo],
  );

  // ---- location watcher: active only while an alarm is armed ----
  const anyArmed = alarms.some((a) => a.armed);

  useEffect(() => {
    let cancelled = false;

    async function startWatch() {
      if (Platform.OS === "web") {
        // Browser geolocation (preview). Best-effort single fix + poll.
        try {
          navigator.geolocation?.watchPosition(
            (p) => {
              if (cancelled) return;
              setCurrentPosition({
                latitude: p.coords.latitude,
                longitude: p.coords.longitude,
              });
            },
            () => {},
            { enableHighAccuracy: false },
          );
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
        addLog("SYSTEM", "DYNAMIC LOCATION TRACKING ONLINE");
        watcher.current = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.High,
            distanceInterval: 5,
            timeInterval: 3000,
          },
          (p) => {
            if (cancelled) return;
            setCurrentPosition({
              latitude: p.coords.latitude,
              longitude: p.coords.longitude,
            });
          },
        );
      } catch {
        /* ignore */
      }
    }

    function stopWatch() {
      if (watcher.current) {
        watcher.current.remove();
        watcher.current = null;
        addLog("SYSTEM", "LOCATION TRACKING SUSPENDED — BATTERY SAVE");
      }
    }

    if (anyArmed) startWatch();
    else stopWatch();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anyArmed]);

  // ---- evaluate trigger conditions on every position update ----
  useEffect(() => {
    if (!effectivePosition) return;
    let changed = false;
    const next = alarmsRef.current.map((a) => {
      if (!a.armed) return a;
      const d = haversine(effectivePosition, {
        latitude: a.latitude,
        longitude: a.longitude,
      });
      const satisfied = a.trigger === "arrival" ? d <= a.radius : d > a.radius;
      if (satisfied && !a.triggered) {
        changed = true;
        addLog(
          a.trigger === "arrival" ? "ENTRY" : "EXIT",
          `${a.trigger === "arrival" ? "ENTERED" : "DEPARTED"} PERIMETER :: ${a.label.toUpperCase()}`,
          effectivePosition,
        );
        fireTriggerNotification(a);
        return { ...a, triggered: true };
      }
      if (!satisfied && a.triggered) {
        changed = true;
        return { ...a, triggered: false };
      }
      return a;
    });
    if (changed) persistAlarms(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectivePosition]);

  // ---- CRUD ----
  const addAlarm: AlarmContextValue["addAlarm"] = useCallback(
    (a) => {
      const alarm: Alarm = {
        ...a,
        id: uid(),
        armed: false,
        triggered: false,
        createdAt: Date.now(),
      };
      persistAlarms([alarm, ...alarmsRef.current]);
      addLog("SYSTEM", `GEOFENCE CREATED :: ${alarm.label.toUpperCase()}`);
      return alarm;
    },
    [addLog, persistAlarms],
  );

  const updateAlarm = useCallback(
    (id: string, patch: Partial<Alarm>) => {
      persistAlarms(
        alarmsRef.current.map((a) => (a.id === id ? { ...a, ...patch } : a)),
      );
    },
    [persistAlarms],
  );

  const deleteAlarm = useCallback(
    (id: string) => {
      const a = alarmsRef.current.find((x) => x.id === id);
      persistAlarms(alarmsRef.current.filter((x) => x.id !== id));
      if (a) addLog("SYSTEM", `GEOFENCE PURGED :: ${a.label.toUpperCase()}`);
    },
    [addLog, persistAlarms],
  );

  const armAlarm = useCallback(
    async (id: string) => {
      const a = alarmsRef.current.find((x) => x.id === id);
      if (!a) return;
      const ok = await requestPermission();
      if (!ok && Platform.OS !== "web") {
        addLog("SYSTEM", "ARM FAILED — NO LOCATION AUTH");
        return;
      }
      persistAlarms(
        alarmsRef.current.map((x) =>
          x.id === id ? { ...x, armed: true, triggered: false } : x,
        ),
      );
      addLog("ARMED", `LOCKOUT ENGAGED :: ${a.label.toUpperCase()}`);
      presentPersistent(a);
    },
    [addLog, persistAlarms, requestPermission],
  );

  const disarmAlarm = useCallback(
    async (id: string) => {
      const a = alarmsRef.current.find((x) => x.id === id);
      persistAlarms(
        alarmsRef.current.map((x) =>
          x.id === id ? { ...x, armed: false, triggered: false } : x,
        ),
      );
      if (a) addLog("DISARMED", `LOCKOUT RELEASED :: ${a.label.toUpperCase()}`);
      dismissPersistent();
    },
    [addLog, persistAlarms],
  );

  const addZone: AlarmContextValue["addZone"] = useCallback(
    (z) => {
      const zone: Zone = { ...z, id: uid(), createdAt: Date.now() };
      persistZones([zone, ...zones]);
      addLog("SYSTEM", `ZONE SAVED :: ${zone.name.toUpperCase()}`);
    },
    [addLog, persistZones, zones],
  );

  const deleteZone = useCallback(
    (id: string) => {
      persistZones(zones.filter((z) => z.id !== id));
    },
    [persistZones, zones],
  );

  const clearLogs = useCallback(() => {
    setLogs([]);
    storage.setItem(K_LOGS, []);
  }, []);

  const value = useMemo<AlarmContextValue>(
    () => ({
      loading,
      alarms,
      zones,
      logs,
      currentPosition,
      mockPosition,
      permission,
      canAskAgain,
      addAlarm,
      updateAlarm,
      deleteAlarm,
      armAlarm,
      disarmAlarm,
      addZone,
      deleteZone,
      clearLogs,
      distanceTo,
      isSatisfied,
      requestPermission,
      setMockPosition,
      captureCurrentPosition,
    }),
    [
      loading,
      alarms,
      zones,
      logs,
      currentPosition,
      mockPosition,
      permission,
      canAskAgain,
      addAlarm,
      updateAlarm,
      deleteAlarm,
      armAlarm,
      disarmAlarm,
      addZone,
      deleteZone,
      clearLogs,
      distanceTo,
      isSatisfied,
      requestPermission,
      setMockPosition,
      captureCurrentPosition,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// ---- notification helpers (best-effort, guarded) ----
async function ensureNotifPerm() {
  if (Platform.OS === "web") return false;
  try {
    const s = await Notifications.getPermissionsAsync();
    if (s.granted) return true;
    const r = await Notifications.requestPermissionsAsync();
    return r.granted;
  } catch {
    return false;
  }
}

async function presentPersistent(a: Alarm) {
  if (Platform.OS === "web") return;
  try {
    const ok = await ensureNotifPerm();
    if (!ok) return;
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("lockout", {
        name: "Lockout",
        importance: Notifications.AndroidImportance.MAX,
        lockscreenVisibility:
          Notifications.AndroidNotificationVisibility.PUBLIC,
      });
    }
    await Notifications.scheduleNotificationAsync({
      identifier: NOTIF_ID,
      content: {
        title: `◉ LOCKOUT ACTIVE — ${a.label}`,
        body: `${a.trigger === "arrival" ? "ARRIVE AT" : "DEPART FROM"} TARGET TO DISARM · R=${a.radius}M`,
        sticky: true,
        autoDismiss: false,
        color: "#00FF66",
        ...(Platform.OS === "android" ? { channelId: "lockout" } : {}),
      },
      trigger: null,
    });
  } catch {
    /* ignore */
  }
}

async function fireTriggerNotification(a: Alarm) {
  if (Platform.OS === "web") return;
  try {
    const ok = await ensureNotifPerm();
    if (!ok) return;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `⚠ ALARM — ${a.label}`,
        body:
          a.trigger === "arrival"
            ? "TARGET REACHED. DISARM AUTHORIZED."
            : "PERIMETER BREACHED. DISARM AUTHORIZED.",
      },
      trigger: null,
    });
  } catch {
    /* ignore */
  }
}

async function dismissPersistent() {
  if (Platform.OS === "web") return;
  try {
    await Notifications.dismissNotificationAsync(NOTIF_ID);
    await Notifications.cancelScheduledNotificationAsync(NOTIF_ID);
  } catch {
    /* ignore */
  }
}
