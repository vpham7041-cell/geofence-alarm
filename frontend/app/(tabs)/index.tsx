import React, { useMemo } from "react";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ImageBackground } from "expo-image";
import { COLORS, FONT_SIZE, IMAGES, RADIUS, SPACING } from "@/src/theme/tokens";
import { useAlarms } from "@/src/context/AlarmContext";
import { useToast } from "@/src/context/ToastContext";
import AlarmCard from "@/src/components/AlarmCard";
import ScreenHeader from "@/src/components/ScreenHeader";
import { Display, Mono, TacticalButton } from "@/src/components/ui";

export default function OpsDashboard() {
  const insets = useSafeAreaInsets();
  const {
    loading,
    alarms,
    armAlarm,
    disarmAlarm,
    distanceTo,
    currentPosition,
  } = useAlarms();
  const toast = useToast();

  const armedCount = useMemo(() => alarms.filter((a) => a.armed).length, [alarms]);
  const tracking = armedCount > 0;

  const handleToggle = async (id: string, next: boolean) => {
    if (next) {
      await armAlarm(id);
      router.push({ pathname: "/lockout", params: { alarmId: id } });
    } else {
      await disarmAlarm(id);
      toast("LOCKOUT RELEASED", "warning");
    }
  };

  const handlePress = (id: string, armed: boolean) => {
    if (armed) {
      router.push({ pathname: "/lockout", params: { alarmId: id } });
    } else {
      router.push({ pathname: "/editor", params: { alarmId: id } });
    }
  };

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="ALARM-MANAGER"
        subtitle="v2.3 // GEOFENCE MODULE"
        statusColor={tracking ? COLORS.brand : COLORS.onSurfaceSecondary}
        statusLabel={tracking ? "TRACKING" : "STANDBY"}
      />

      {loading ? (
        <View style={styles.center}>
          <Mono color={COLORS.brand}>INITIALIZING TELEMETRY...</Mono>
        </View>
      ) : alarms.length === 0 ? (
        <EmptyState />
      ) : (
        <>
          <View style={styles.summary} testID="ops-summary">
            <SummaryCell label="ACTIVE ZONES" value={`${armedCount}`} accent={armedCount > 0} />
            <SummaryCell label="TOTAL GEOFENCES" value={`${alarms.length}`} />
            <SummaryCell
              label="GPS FIX"
              value={currentPosition ? "LOCKED" : "----"}
              accent={!!currentPosition}
            />
          </View>
          <FlatList
            data={alarms}
            keyExtractor={(a) => a.id}
            contentContainerStyle={{
              padding: SPACING.lg,
              paddingBottom: insets.bottom + 120,
              gap: SPACING.md,
            }}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }) => (
              <AlarmCard
                alarm={item}
                distance={distanceTo(item)}
                onToggle={(v) => handleToggle(item.id, v)}
                onPress={() => handlePress(item.id, item.armed)}
                onLongPress={() =>
                  router.push({ pathname: "/editor", params: { alarmId: item.id } })
                }
              />
            )}
          />
        </>
      )}

      <Pressable
        testID="fab-new-alarm"
        onPress={() => router.push("/editor")}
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

function SummaryCell({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <View style={styles.summaryCell}>
      <Mono size={10} color={COLORS.onSurfaceSecondary}>
        {label}
      </Mono>
      <Display
        size={FONT_SIZE.xl}
        weight="bold"
        color={accent ? COLORS.brand : COLORS.onSurface}
      >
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
      <MaterialCommunityIcons name="crosshairs-question" size={56} color={COLORS.brand} />
      <Display size={FONT_SIZE.xl} weight="semi" style={{ marginTop: SPACING.lg }}>
        NO ACTIVE ZONES
      </Display>
      <Mono
        size={FONT_SIZE.sm}
        color={COLORS.onSurfaceSecondary}
        style={{ textAlign: "center", marginTop: SPACING.sm }}
      >
        INITIALIZE A GEOFENCE TO BEGIN{"\n"}PERIMETER MONITORING
      </Mono>
      <TacticalButton
        testID="empty-new-alarm"
        label="INITIALIZE GEOFENCE"
        onPress={() => router.push("/editor")}
        style={{ marginTop: SPACING.xl, alignSelf: "stretch", marginHorizontal: SPACING.xl }}
      />
    </ImageBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surface },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  summary: {
    flexDirection: "row",
    gap: SPACING.sm,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.lg,
  },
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
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: SPACING.xl,
    overflow: "hidden",
  },
  emptyTint: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(13,17,23,0.82)",
  },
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
