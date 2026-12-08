import React, { useMemo } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ImageBackground } from "expo-image";
import { COLORS, FONT_SIZE, IMAGES, RADIUS, SPACING } from "@/src/theme/tokens";
import { useAlarms } from "@/src/context/AlarmContext";
import { useToast } from "@/src/context/ToastContext";
import { formatAlarmScheduledNotice } from "@/src/utils/timeUntil";
import AlarmCard from "@/src/components/AlarmCard";
import ScreenHeader from "@/src/components/ScreenHeader";
import { Display, Mono, TacticalButton } from "@/src/components/ui";

const pad = (n: number) => `${n}`.padStart(2, "0");

export default function OpsDashboard() {
  const insets = useSafeAreaInsets();
  const { loading, alarms, toggleAlarm } = useAlarms();
  const toast = useToast();

  const enabledCount = useMemo(() => alarms.filter((a) => a.enabled).length, [alarms]);
  const lockCount = useMemo(
    () => alarms.filter((a) => a.enabled && a.dismissMode === "geofence").length,
    [alarms],
  );

  const nextAlarm = useMemo(() => {
    const active = alarms.filter((a) => a.enabled);
    if (active.length === 0) return "--:--";
    const now = new Date();
    const mins = active.map((a) => {
      let m = a.hour * 60 + a.minute - (now.getHours() * 60 + now.getMinutes());
      if (m <= 0) m += 24 * 60;
      return { m, a };
    });
    mins.sort((x, y) => x.m - y.m);
    const t = mins[0].a;
    return `${pad(t.hour)}:${pad(t.minute)}`;
  }, [alarms]);

  const handleToggle = async (id: string, next: boolean) => {
    const a = alarms.find((x) => x.id === id);
    if (a?.locked) {
      toast("ALARM LOCKED — CANNOT DISABLE", "error");
      return;
    }
    await toggleAlarm(id, next);
    if (next && a) {
      toast(formatAlarmScheduledNotice(a), "success", 5000);
    } else {
      toast("ALARM DISABLED", "warning");
    }
  };

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="GEOFENCE ALARM"
        subtitle="v2.3 // GEOFENCE DISMISS LOCK"
        statusColor={enabledCount > 0 ? COLORS.brand : COLORS.onSurfaceSecondary}
        statusLabel={enabledCount > 0 ? "ARMED" : "STANDBY"}
        home
      />

      {
      loading ? (
        <View style={styles.center}>
          <Mono color={COLORS.brand}>INITIALIZING TELEMETRY...</Mono>
        </View>
      ) : alarms.length === 0 ? (
        <EmptyState />
      ) : (
        <>
          <View style={styles.summary} testID="ops-summary">
            <SummaryCell label="NEXT ALARM" value={nextAlarm} accent={enabledCount > 0} />
            <SummaryCell label="ENABLED" value={`${enabledCount}`} />
            <SummaryCell label="GEO-LOCKED" value={`${lockCount}`} accent={lockCount > 0} />
          </View>
          <FlatList
            data={alarms}
            keyExtractor={(a) => a.id}
            contentContainerStyle={{ padding: SPACING.lg, paddingBottom: insets.bottom + 120, gap: SPACING.md }}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => (
              <AlarmCard
                alarm={item}
                onToggle={(v) => handleToggle(item.id, v)}
                onPress={() => router.push({ pathname: "/alarm-editor", params: { alarmId: item.id } })}
                onPreview={() => router.push({ pathname: "/ring", params: { alarmId: item.id, preview: "1" } })}
              />
            )}
          />
        </>
      )}

      <Pressable
        testID="fab-new-alarm"
        onPress={() => router.push("/alarm-editor")}
        style={({ pressed }) => [
          styles.fab,
          { bottom: insets.bottom + SPACING.lg, opacity: pressed ? 0.85 : 1 },
        ]}
      >
        <MaterialCommunityIcons name="plus" size={28} color={COLORS.onSurfaceInverse} />
      </Pressable>
    </View>
  );
}

function SummaryCell({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <View style={styles.summaryCell}>
      <Mono size={10} color={COLORS.onSurfaceSecondary}>{label}</Mono>
      <Display size={FONT_SIZE.xl} weight="bold" color={accent ? COLORS.brand : COLORS.onSurface}>
        {value}
      </Display>
    </View>
  );
}

function EmptyState() {
  return (
    <ImageBackground
      source={{ uri: IMAGES.radarTexture }}
      style={styles.empty}
      contentFit="cover"
      testID="ops-empty"
    >
      <View style={styles.emptyTint} />
      <MaterialCommunityIcons name="alarm-plus" size={56} color={COLORS.brand} />
      <Display size={FONT_SIZE.xl} weight="semi" style={{ marginTop: SPACING.lg }}>
        NO ALARMS SET
      </Display>
      <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary} style={{ textAlign: "center", marginTop: SPACING.sm }}>
        SET A TIME ALARM.{"\n"}LOCK DISMISS BEHIND A GEOFENCE.
      </Mono>
      <TacticalButton
        testID="empty-new-alarm"
        label="SET ALARM"
        onPress={() => router.push("/alarm-editor")}
        style={{ marginTop: SPACING.xl, alignSelf: "stretch", marginHorizontal: SPACING.xl }}
      />
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surface },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  summary: { flexDirection: "row", gap: SPACING.sm, paddingHorizontal: SPACING.lg, paddingTop: SPACING.lg },
  summaryCell: {
    flex: 1,
    backgroundColor: COLORS.surfaceSecondary,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.md,
    gap: 2,
  },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", padding: SPACING.xl, overflow: "hidden" },
  emptyTint: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(13,17,23,0.82)" },
  fab: {
    position: "absolute",
    right: SPACING.lg,
    width: 56,
    height: 56,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.brand,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: COLORS.brand,
    shadowOpacity: 0.5,
    shadowRadius: 8,
    elevation: 6,
  },
});
