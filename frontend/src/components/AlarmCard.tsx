import React from "react";
import { Pressable, StyleSheet, Switch, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { COLORS, FONT_SIZE, RADIUS, SPACING } from "@/src/theme/tokens";
import { Alarm } from "@/src/types";
import { Display, Mono, StatusDot } from "@/src/components/ui";
import { formatCoord, formatDistance } from "@/src/utils/geo";

interface Props {
  alarm: Alarm;
  distance: number | null;
  onToggle: (armed: boolean) => void;
  onPress: () => void;
  onLongPress: () => void;
}

export default function AlarmCard({
  alarm,
  distance,
  onToggle,
  onPress,
  onLongPress,
}: Props) {
  const statusColor = alarm.triggered
    ? COLORS.error
    : alarm.armed
      ? COLORS.brand
      : COLORS.onSurfaceSecondary;
  const statusLabel = alarm.triggered
    ? "TRIGGERED"
    : alarm.armed
      ? "ACTIVE"
      : "STANDBY";

  return (
    <Pressable
      testID={`alarm-card-${alarm.id}`}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [
        styles.card,
        { borderColor: alarm.armed ? COLORS.borderStrong : COLORS.border },
        pressed && { opacity: 0.85 },
      ]}
    >
      <View style={styles.headerRow}>
        <View style={styles.titleWrap}>
          <MaterialCommunityIcons
            name={alarm.trigger === "arrival" ? "location-enter" : "location-exit"}
            size={18}
            color={COLORS.brand}
          />
          <Display size={FONT_SIZE.xl} weight="semi" numberOfLines={1} style={{ flex: 1 }}>
            {alarm.label}
          </Display>
        </View>
        <Switch
          testID={`alarm-toggle-${alarm.id}`}
          value={alarm.armed}
          onValueChange={onToggle}
          trackColor={{ false: COLORS.surfaceTertiary, true: COLORS.brandTertiary }}
          thumbColor={alarm.armed ? COLORS.brand : COLORS.onSurfaceSecondary}
        />
      </View>

      <View style={styles.statusRow}>
        <StatusDot color={statusColor} />
        <Mono size={FONT_SIZE.sm} color={statusColor} weight="bold">
          {statusLabel}
        </Mono>
        <View style={styles.sep} />
        <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>
          {alarm.trigger === "arrival" ? "ON ARRIVAL" : "ON DEPARTURE"}
        </Mono>
      </View>

      <View style={styles.dataGrid}>
        <View style={styles.dataCell}>
          <Mono size={10} color={COLORS.onSurfaceSecondary}>DISTANCE</Mono>
          <Mono size={FONT_SIZE.lg} color={COLORS.onSurface} weight="bold">
            {formatDistance(distance)}
          </Mono>
        </View>
        <View style={styles.dataCell}>
          <Mono size={10} color={COLORS.onSurfaceSecondary}>RADIUS</Mono>
          <Mono size={FONT_SIZE.lg} color={COLORS.onSurface} weight="bold">
            {alarm.radius}M
          </Mono>
        </View>
      </View>

      <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary} style={styles.coord}>
        {formatCoord({ latitude: alarm.latitude, longitude: alarm.longitude })}
      </Mono>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surfaceSecondary,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  headerRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  titleWrap: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, flex: 1 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  sep: { width: 1, height: 12, backgroundColor: COLORS.divider },
  dataGrid: {
    flexDirection: "row",
    gap: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
    paddingTop: SPACING.md,
  },
  dataCell: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.sm,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    gap: 2,
  },
  coord: { letterSpacing: 0.5 },
});
