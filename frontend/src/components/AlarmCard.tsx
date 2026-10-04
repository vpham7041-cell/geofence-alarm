import React from "react";
import { Pressable, StyleSheet, Switch, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { COLORS, FONT_SIZE, RADIUS, SPACING } from "@/src/theme/tokens";
import { Alarm } from "@/src/types";
import { Display, Mono } from "@/src/components/ui";
import LockCountdown from "@/src/components/LockCountdown";
import { isContainment, windowLabel } from "@/src/utils/containment";

const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
const pad = (n: number) => `${n}`.padStart(2, "0");

interface Props {
  alarm: Alarm;
  onToggle: (enabled: boolean) => void;
  onPress: () => void;
  onPreview: () => void;
}

export default function AlarmCard({ alarm, onToggle, onPress, onPreview }: Props) {
  const repeatLabel =
    alarm.repeatDays.length === 0
      ? "ONCE"
      : alarm.repeatDays.length === 7
        ? "EVERY DAY"
        : alarm.repeatDays.length === 5 &&
            [1, 2, 3, 4, 5].every((d) => alarm.repeatDays.includes(d))
          ? "WEEKDAYS"
          : "CUSTOM";

  const contain = isContainment(alarm);
  const geo = alarm.dismissMode === "geofence";
  const dismissLabel = contain
    ? "STAY IN ZONE"
    : geo
      ? alarm.condition === "departure"
        ? "LEAVE ZONE TO DISMISS"
        : "ARRIVE TO DISMISS"
      : "TAP TO DISMISS";
  const badgeAccent = contain || geo ? COLORS.warning : COLORS.onSurfaceSecondary;
  const badgeIcon = contain ? "map-marker-radius" : geo ? "lock-alert" : "gesture-tap";

  return (
    <Pressable
      testID={`alarm-card-${alarm.id}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        { borderColor: alarm.enabled ? COLORS.borderStrong : COLORS.border },
        pressed && { opacity: 0.85 },
      ]}
    >
      <View style={styles.top}>
        <View style={{ flex: 1 }}>
          <Display
            size={contain ? FONT_SIZE["2xl"] : FONT_SIZE["4xl"]}
            weight="bold"
            color={alarm.enabled ? COLORS.brand : COLORS.onSurfaceSecondary}
          >
            {contain ? windowLabel(alarm) : `${pad(alarm.hour)}:${pad(alarm.minute)}`}
          </Display>
          <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>
            {(alarm.label ? alarm.label.toUpperCase() : "ALARM") + " · " + repeatLabel}
          </Mono>
        </View>
        <View style={styles.controls}>
          <Switch
            testID={`alarm-toggle-${alarm.id}`}
            value={alarm.enabled}
            onValueChange={onToggle}
            disabled={!!alarm.locked}
            trackColor={{ false: COLORS.surfaceTertiary, true: COLORS.brandTertiary }}
            thumbColor={alarm.enabled ? COLORS.brand : COLORS.onSurfaceSecondary}
          />
          <Pressable
            testID={`alarm-preview-${alarm.id}`}
            onPress={onPreview}
            hitSlop={8}
            style={styles.previewBtn}
          >
            <MaterialCommunityIcons name="play" size={13} color={COLORS.brand} />
            <Mono size={10} color={COLORS.brand}>PREVIEW</Mono>
          </Pressable>
        </View>
      </View>

      <View style={styles.bottom}>
        <View style={styles.days}>
          {DAY_LETTERS.map((d, i) => {
            const active = alarm.repeatDays.includes(i);
            return (
              <View
                key={i}
                style={[
                  styles.day,
                  active && { backgroundColor: COLORS.brandTertiary, borderColor: COLORS.brand },
                ]}
              >
                <Mono size={10} color={active ? COLORS.brand : COLORS.onSurfaceSecondary} weight={active ? "bold" : "reg"}>
                  {d}
                </Mono>
              </View>
            );
          })}
        </View>

        <View style={[styles.dismissBadge, (contain || geo) && { borderColor: COLORS.warning }]}>
          <MaterialCommunityIcons
            name={badgeIcon}
            size={13}
            color={badgeAccent}
          />
          <Mono size={10} color={badgeAccent} weight={contain || geo ? "bold" : "reg"}>
            {dismissLabel}
          </Mono>
        </View>
        {alarm.locked && (
          <View style={[styles.dismissBadge, { borderColor: COLORS.error }]}>
            <MaterialCommunityIcons name="lock" size={13} color={COLORS.error} />
            {alarm.lockUntil ? (
              <LockCountdown until={alarm.lockUntil} size={10} color={COLORS.error} />
            ) : (
              <Mono size={10} color={COLORS.error} weight="bold">LOCKED</Mono>
            )}
          </View>
        )}
      </View>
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
  top: { flexDirection: "row", alignItems: "flex-start", gap: SPACING.md },
  controls: { alignItems: "flex-end", gap: SPACING.sm },
  previewBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.xs,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
  },
  bottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
    paddingTop: SPACING.md,
  },
  days: { flexDirection: "row", gap: SPACING.xs },
  day: {
    width: 26,
    height: 26,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
  },
  dismissBadge: {
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.xs,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
  },
});
