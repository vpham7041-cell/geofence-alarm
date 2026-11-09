import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  TextInput,
  Vibration,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import Svg, { Circle } from "react-native-svg";
import { COLORS, FONT, FONT_SIZE, RADIUS, SPACING } from "@/src/theme/tokens";
import ScreenHeader from "@/src/components/ScreenHeader";
import { Display, Mono, TacticalButton } from "@/src/components/ui";
import { ringtone } from "@/src/utils/ringtone";

// Timers tab — modeled on the Google Clock timer grid Vincent liked:
// preset cards in a 2-column grid, big ring countdown, tap the ring to
// start/pause, +1:00 and reset while running, X to remove a card, + to
// add your own. Styled in the app's own tactical HUD palette.

type TimerState = "idle" | "running" | "paused" | "done";

interface TimerItem {
  id: string;
  label: string;
  totalSec: number;
  state: TimerState;
  endAt: number | null;
  remainingMs: number; // used when idle/paused/done
}

const STORE_KEY = "ua.timers.v1";

const pad = (n: number) => `${n}`.padStart(2, "0");

function fmtClock(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function autoLabel(totalSec: number): string {
  if (totalSec < 60) return `${totalSec}s Timer`;
  if (totalSec % 3600 === 0) return `${totalSec / 3600}h Timer`;
  if (totalSec % 60 === 0) return `${totalSec / 60}m Timer`;
  return `${Math.floor(totalSec / 60)}m ${totalSec % 60}s Timer`;
}

function seedTimers(): TimerItem[] {
  const mk = (label: string, totalSec: number): TimerItem => ({
    id: `t${totalSec}-${label}`,
    label,
    totalSec,
    state: "idle",
    endAt: null,
    remainingMs: totalSec * 1000,
  });
  return [mk("25m Timer", 1500), mk("5s Timer", 5), mk("5m Timer", 300), mk("30m Timer", 1800)];
}

const RING_SIZE = 148;
const RING_STROKE = 6;
const RING_R = (RING_SIZE - RING_STROKE) / 2;
const RING_C = 2 * Math.PI * RING_R;

export default function TimersScreen() {
  const [timers, setTimers] = useState<TimerItem[]>(seedTimers());
  const [loaded, setLoaded] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState("");
  const [newMin, setNewMin] = useState("");
  const [newSec, setNewSec] = useState("");
  const prevDoneCount = useRef(0);

  // ---- load saved presets ----
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORE_KEY);
        if (raw) {
          const saved = JSON.parse(raw) as { id: string; label: string; totalSec: number }[];
          if (Array.isArray(saved) && saved.length > 0) {
            setTimers(
              saved.map((t) => ({
                ...t,
                state: "idle" as TimerState,
                endAt: null,
                remainingMs: t.totalSec * 1000,
              })),
            );
          }
        }
      } catch {
        /* keep seeds */
      }
      setLoaded(true);
    })();
  }, []);

  // ---- persist presets (label + duration only; run state is session-only) ----
  useEffect(() => {
    if (!loaded) return;
    AsyncStorage.setItem(
      STORE_KEY,
      JSON.stringify(timers.map(({ id, label, totalSec }) => ({ id, label, totalSec }))),
    ).catch(() => {});
  }, [timers, loaded]);

  // ---- tick + finish detection ----
  useEffect(() => {
    const iv = setInterval(() => {
      const t = Date.now();
      setNow(t);
      setTimers((prev) => {
        let changed = false;
        const next = prev.map((tm) => {
          if (tm.state === "running" && tm.endAt !== null && t >= tm.endAt) {
            changed = true;
            return { ...tm, state: "done" as TimerState, endAt: null, remainingMs: 0 };
          }
          return tm;
        });
        return changed ? next : prev;
      });
    }, 200);
    return () => clearInterval(iv);
  }, []);

  const doneCount = useMemo(() => timers.filter((t) => t.state === "done").length, [timers]);
  const runningCount = useMemo(() => timers.filter((t) => t.state === "running").length, [timers]);

  // ---- alert sound while any timer sits finished ----
  useEffect(() => {
    if (doneCount > 0 && prevDoneCount.current === 0) {
      ringtone.playDefault();
      Vibration.vibrate([0, 600, 200, 600, 200, 600]);
    }
    if (doneCount === 0 && prevDoneCount.current > 0) {
      ringtone.stop();
      Vibration.cancel();
    }
    prevDoneCount.current = doneCount;
  }, [doneCount]);

  const patch = (id: string, fn: (t: TimerItem) => TimerItem) =>
    setTimers((prev) => prev.map((t) => (t.id === id ? fn(t) : t)));

  const toggle = (t: TimerItem) => {
    if (t.state === "idle" || t.state === "paused") {
      const remaining = t.state === "idle" ? t.totalSec * 1000 : t.remainingMs;
      patch(t.id, (x) => ({ ...x, state: "running", endAt: Date.now() + remaining, remainingMs: remaining }));
    } else if (t.state === "running" && t.endAt !== null) {
      const remaining = Math.max(0, t.endAt - Date.now());
      patch(t.id, (x) => ({ ...x, state: "paused", endAt: null, remainingMs: remaining }));
    } else if (t.state === "done") {
      patch(t.id, (x) => ({ ...x, state: "idle", endAt: null, remainingMs: x.totalSec * 1000 }));
    }
  };

  const addMinute = (t: TimerItem) =>
    patch(t.id, (x) => ({
      ...x,
      totalSec: x.totalSec + 60,
      endAt: x.endAt !== null ? x.endAt + 60000 : null,
      remainingMs: x.state === "paused" ? x.remainingMs + 60000 : x.remainingMs,
    }));

  const reset = (t: TimerItem) =>
    patch(t.id, (x) => ({ ...x, state: "idle", endAt: null, remainingMs: x.totalSec * 1000 }));

  const remove = (t: TimerItem) => setTimers((prev) => prev.filter((x) => x.id !== t.id));

  const addTimer = () => {
    const total = (parseInt(newMin || "0", 10) || 0) * 60 + (parseInt(newSec || "0", 10) || 0);
    if (total <= 0) return;
    const label = newName.trim() || autoLabel(total);
    setTimers((prev) => [
      ...prev,
      {
        id: `t${Date.now()}`,
        label,
        totalSec: total,
        state: "idle",
        endAt: null,
        remainingMs: total * 1000,
      },
    ]);
    setNewName("");
    setNewMin("");
    setNewSec("");
    setShowAdd(false);
  };

  const renderTimer = ({ item }: { item: TimerItem }) => {
    const remaining =
      item.state === "running" && item.endAt !== null
        ? Math.max(0, item.endAt - now)
        : item.remainingMs;
    const frac = item.totalSec > 0 ? Math.min(1, Math.max(0, remaining / (item.totalSec * 1000))) : 0;
    const started = item.state !== "idle";
    const ringColor =
      item.state === "done" ? COLORS.error : item.state === "running" ? COLORS.brand : COLORS.info;
    const flash = item.state === "done" && Math.floor(now / 500) % 2 === 0;
    return (
      <View style={[styles.card, flash && styles.cardFlash]}>
        <View style={styles.cardHead}>
          <Display size={FONT_SIZE.lg} weight="semi" color={COLORS.onSurface} numberOfLines={1}>
            {item.label}
          </Display>
          <Pressable onPress={() => remove(item)} hitSlop={10} accessibilityLabel="Delete timer">
            <MaterialCommunityIcons name="close" size={20} color={COLORS.onSurfaceSecondary} />
          </Pressable>
        </View>

        <View style={styles.ringWrap}>
          <Svg width={RING_SIZE} height={RING_SIZE}>
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_R}
              stroke={COLORS.surfaceTertiary}
              strokeWidth={RING_STROKE}
              fill="none"
            />
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_R}
              stroke={ringColor}
              strokeWidth={RING_STROKE}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={`${RING_C}`}
              strokeDashoffset={RING_C * (1 - frac)}
              transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
            />
          </Svg>
          <Pressable style={styles.ringCenter} onPress={() => toggle(item)}>
            <Mono size={item.totalSec >= 3600 ? 20 : 26} color={COLORS.onSurface}>
              {item.state === "done" ? "00:00" : fmtClock(remaining)}
            </Mono>
            <MaterialCommunityIcons
              name={
                item.state === "running"
                  ? "pause"
                  : item.state === "done"
                    ? "check"
                    : "play"
              }
              size={30}
              color={COLORS.onSurface}
            />
          </Pressable>
        </View>

        <View style={styles.cardActions}>
          {started && item.state !== "done" ? (
            <>
              <Pressable style={styles.chip} onPress={() => addMinute(item)}>
                <Mono size={FONT_SIZE.base} color={COLORS.onSurface}>+1:00</Mono>
              </Pressable>
              <Pressable style={styles.chipRound} onPress={() => reset(item)}>
                <MaterialCommunityIcons name="restart" size={20} color={COLORS.onSurface} />
              </Pressable>
            </>
          ) : item.state === "done" ? (
            <Pressable style={styles.chip} onPress={() => reset(item)}>
              <Mono size={FONT_SIZE.base} color={COLORS.onSurface}>DISMISS</Mono>
            </Pressable>
          ) : (
            <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>
              TAP RING TO START
            </Mono>
          )}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="TIMERS"
        subtitle="v1.4 // MULTI-TIMER ARRAY"
        statusColor={doneCount > 0 ? COLORS.error : runningCount > 0 ? COLORS.brand : COLORS.onSurfaceSecondary}
        statusLabel={doneCount > 0 ? "TIME UP" : runningCount > 0 ? `${runningCount} RUNNING` : "STANDBY"}
        home
      />
      <FlatList
        data={timers}
        keyExtractor={(t) => t.id}
        renderItem={renderTimer}
        numColumns={2}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <Mono size={FONT_SIZE.base} color={COLORS.onSurfaceSecondary} style={{ textAlign: "center", marginTop: SPACING.xl }}>
            NO TIMERS — ADD ONE BELOW
          </Mono>
        }
        ListFooterComponent={
          showAdd ? (
            <View style={styles.addPanel}>
              <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>NEW TIMER</Mono>
              <TextInput
                style={styles.input}
                placeholder="Name (optional)"
                placeholderTextColor={COLORS.onSurfaceSecondary}
                value={newName}
                onChangeText={setNewName}
              />
              <View style={styles.addRow}>
                <TextInput
                  style={[styles.input, styles.numInput]}
                  placeholder="Min"
                  placeholderTextColor={COLORS.onSurfaceSecondary}
                  value={newMin}
                  onChangeText={(v) => setNewMin(v.replace(/[^0-9]/g, ""))}
                  keyboardType="number-pad"
                  maxLength={3}
                />
                <TextInput
                  style={[styles.input, styles.numInput]}
                  placeholder="Sec"
                  placeholderTextColor={COLORS.onSurfaceSecondary}
                  value={newSec}
                  onChangeText={(v) => setNewSec(v.replace(/[^0-9]/g, ""))}
                  keyboardType="number-pad"
                  maxLength={2}
                />
              </View>
              <View style={styles.addRow}>
                <TacticalButton label="ADD TIMER" onPress={addTimer} style={{ flex: 1 }} />
                <TacticalButton label="CANCEL" variant="ghost" onPress={() => setShowAdd(false)} style={{ flex: 1 }} />
              </View>
            </View>
          ) : (
            <Pressable style={styles.addBtn} onPress={() => setShowAdd(true)}>
              <MaterialCommunityIcons name="plus" size={30} color={COLORS.onSurfaceInverse} />
            </Pressable>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surface },
  list: { padding: SPACING.lg, gap: SPACING.lg, paddingBottom: SPACING["3xl"] },
  row: { gap: SPACING.lg },
  card: {
    flex: 1,
    backgroundColor: COLORS.surfaceSecondary,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
    alignItems: "center",
  },
  cardFlash: { borderColor: COLORS.error },
  cardHead: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: SPACING.sm,
  },
  ringWrap: { width: RING_SIZE, height: RING_SIZE, alignItems: "center", justifyContent: "center" },
  ringCenter: {
    position: "absolute",
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  cardActions: {
    height: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  chip: {
    backgroundColor: COLORS.surfaceTertiary,
    borderRadius: RADIUS.pill,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
  },
  chipRound: {
    backgroundColor: COLORS.surfaceTertiary,
    borderRadius: RADIUS.pill,
    padding: SPACING.sm,
  },
  addBtn: {
    alignSelf: "flex-end",
    backgroundColor: COLORS.brand,
    width: 60,
    height: 60,
    borderRadius: RADIUS.lg,
    alignItems: "center",
    justifyContent: "center",
    marginTop: SPACING.sm,
  },
  addPanel: {
    backgroundColor: COLORS.surfaceSecondary,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: SPACING.md,
    marginTop: SPACING.sm,
  },
  addRow: { flexDirection: "row", gap: SPACING.md },
  input: {
    backgroundColor: COLORS.surfaceTertiary,
    borderRadius: RADIUS.md,
    color: COLORS.onSurface,
    fontFamily: FONT.mono,
    fontSize: FONT_SIZE.lg,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  numInput: { flex: 1 },
});
