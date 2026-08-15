import React, { useMemo, useState } from "react";
import { FlatList, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS, FONT_SIZE, RADIUS, SPACING } from "@/src/theme/tokens";
import { useAlarms } from "@/src/context/AlarmContext";
import { useToast } from "@/src/context/ToastContext";
import ScreenHeader from "@/src/components/ScreenHeader";
import { Mono } from "@/src/components/ui";
import { LogType } from "@/src/types";

const FILTERS: (LogType | "ALL")[] = ["ALL", "RING", "DISMISS", "SNOOZE", "ARMED", "DISARMED", "SYSTEM"];

const TYPE_COLOR: Record<LogType, string> = {
  RING: COLORS.error,
  DISMISS: COLORS.brand,
  SNOOZE: COLORS.warning,
  ENTRY: COLORS.brand,
  EXIT: COLORS.warning,
  ARMED: COLORS.brand,
  DISARMED: COLORS.onSurfaceSecondary,
  SYSTEM: COLORS.info,
};

function ts(n: number) {
  const d = new Date(n);
  const p = (x: number) => `${x}`.padStart(2, "0");
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export default function Telemetry() {
  const insets = useSafeAreaInsets();
  const { logs, clearLogs } = useAlarms();
  const toast = useToast();
  const [filter, setFilter] = useState<(LogType | "ALL")>("ALL");

  const filtered = useMemo(
    () => (filter === "ALL" ? logs : logs.filter((l) => l.type === filter)),
    [logs, filter],
  );

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="TELEMETRY LOG"
        subtitle={`${logs.length} EVENT${logs.length === 1 ? "" : "S"} RECORDED`}
        right={
          <Pressable
            testID="clear-logs"
            onPress={() => {
              clearLogs();
              toast("LOG BUFFER CLEARED", "warning");
            }}
            style={styles.clearBtn}
          >
            <MaterialCommunityIcons name="delete-sweep-outline" size={18} color={COLORS.error} />
            <Mono size={FONT_SIZE.sm} color={COLORS.error}>CLEAR</Mono>
          </Pressable>
        }
      />

      {/* filter chip row (horizontal scroller — chrome, not content) */}
      <View style={styles.chipBar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {FILTERS.map((f) => {
            const active = filter === f;
            return (
              <Pressable
                key={f}
                testID={`filter-${f}`}
                onPress={() => setFilter(f)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? COLORS.brandTertiary : "transparent",
                    borderColor: active ? COLORS.brand : COLORS.border,
                  },
                ]}
              >
                <Mono
                  size={FONT_SIZE.sm}
                  weight={active ? "bold" : "reg"}
                  color={active ? COLORS.brand : COLORS.onSurfaceSecondary}
                >
                  {f}
                </Mono>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {filtered.length === 0 ? (
        <View style={styles.center}>
          <Mono color={COLORS.onSurfaceSecondary}>{"> WAITING FOR EVENTS..."}</Mono>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(l) => l.id}
          contentContainerStyle={{ paddingBottom: insets.bottom + SPACING.xl }}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <View testID={`log-row-${item.id}`} style={styles.row}>
              <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary} style={styles.time}>
                {ts(item.ts)}
              </Mono>
              <View style={[styles.tag, { borderColor: TYPE_COLOR[item.type] }]}>
                <Mono size={10} color={TYPE_COLOR[item.type]} weight="bold">
                  {item.type}
                </Mono>
              </View>
              <View style={{ flex: 1 }}>
                <Mono size={FONT_SIZE.sm} color={COLORS.onSurface}>
                  {item.message}
                </Mono>
                {item.latitude !== undefined && (
                  <Mono size={10} color={COLORS.onSurfaceSecondary}>
                    {item.latitude.toFixed(5)}, {item.longitude?.toFixed(5)}
                  </Mono>
                )}
              </View>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surface },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  clearBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.xs,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  chipBar: {
    height: 56,
    justifyContent: "center",
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  chipRow: { gap: SPACING.sm, paddingHorizontal: SPACING.lg, alignItems: "center" },
  chip: {
    flexShrink: 0,
    height: 36,
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.md,
  },
  row: {
    flexDirection: "row",
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.divider,
    alignItems: "flex-start",
  },
  time: { width: 64, paddingTop: 1 },
  tag: {
    borderWidth: 1,
    borderRadius: 3,
    paddingHorizontal: SPACING.xs,
    paddingVertical: 1,
    minWidth: 62,
    alignItems: "center",
  },
});
