import React, { useEffect, useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  cancelAnimation,
} from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { COLORS, FONT_SIZE, RADIUS, SPACING } from "@/src/theme/tokens";
import { useAlarms } from "@/src/context/AlarmContext";
import { useToast } from "@/src/context/ToastContext";
import { Display, Mono, TacticalButton } from "@/src/components/ui";
import { formatCoord, formatDistance } from "@/src/utils/geo";

export default function Lockout() {
  const insets = useSafeAreaInsets();
  const { alarmId } = useLocalSearchParams<{ alarmId?: string }>();
  const {
    alarms,
    distanceTo,
    isSatisfied,
    disarmAlarm,
    setMockPosition,
    mockPosition,
    currentPosition,
  } = useAlarms();
  const toast = useToast();

  const alarm = useMemo(() => alarms.find((a) => a.id === alarmId), [alarms, alarmId]);
  const distance = alarm ? distanceTo(alarm) : null;
  const satisfied = alarm ? isSatisfied(alarm) : false;

  const pulse = useSharedValue(0);

  useEffect(() => {
    if (!satisfied) {
      pulse.value = withRepeat(withTiming(1, { duration: 700 }), -1, true);
    } else {
      cancelAnimation(pulse);
      pulse.value = withTiming(0, { duration: 200 });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    return () => cancelAnimation(pulse);
  }, [satisfied, pulse]);

  // If the alarm is disarmed elsewhere / removed, exit.
  useEffect(() => {
    if (alarmId && !alarm) router.back();
  }, [alarm, alarmId]);

  const borderStyle = useAnimatedStyle(() => ({
    opacity: satisfied ? 1 : 0.35 + pulse.value * 0.65,
  }));

  if (!alarm) {
    return (
      <View style={styles.container}>
        <View style={styles.center}>
          <Mono color={COLORS.onSurfaceSecondary}>NO ACTIVE LOCKOUT</Mono>
        </View>
      </View>
    );
  }

  const accent = satisfied ? COLORS.brand : COLORS.warning;

  const handleDisarm = async () => {
    await disarmAlarm(alarm.id);
    setMockPosition(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    toast("LOCKOUT RELEASED — ALARM DISARMED", "success");
    router.dismissAll?.();
    router.replace("/(tabs)");
  };

  const handleSimulate = () => {
    if (alarm.trigger === "arrival") {
      setMockPosition({ latitude: alarm.latitude, longitude: alarm.longitude });
      toast("DIAGNOSTIC: SIMULATED ARRIVAL AT TARGET", "info");
    } else {
      // move far outside the perimeter
      setMockPosition({
        latitude: alarm.latitude + (alarm.radius + 500) / 111000,
        longitude: alarm.longitude,
      });
      toast("DIAGNOSTIC: SIMULATED DEPARTURE", "info");
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  };

  const handleMinimize = () => {
    router.back();
  };

  return (
    <View style={styles.container}>
      {/* flashing warning border */}
      <Animated.View
        pointerEvents="none"
        style={[styles.warnBorder, { borderColor: accent }, borderStyle]}
      />

      <View style={[styles.top, { paddingTop: insets.top + SPACING.lg }]}>
        <View style={styles.badge}>
          <MaterialCommunityIcons
            name={satisfied ? "lock-open-variant" : "lock"}
            size={16}
            color={accent}
          />
          <Mono size={FONT_SIZE.sm} color={accent} weight="bold">
            {satisfied ? "LOCKOUT RELEASED" : "COMMITMENT LOCKOUT ACTIVE"}
          </Mono>
        </View>
        <Pressable testID="lockout-minimize" onPress={handleMinimize} hitSlop={12}>
          <MaterialCommunityIcons name="window-minimize" size={22} color={COLORS.onSurfaceSecondary} />
        </Pressable>
      </View>

      <View style={styles.center}>
        <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>
          {alarm.trigger === "arrival" ? "DISTANCE TO TARGET" : "DISTANCE FROM TARGET"}
        </Mono>
        <Display
          testID="lockout-distance"
          size={FONT_SIZE["4xl"]}
          weight="bold"
          color={accent}
          style={{ letterSpacing: 1 }}
        >
          {formatDistance(distance)}
        </Display>

        <View style={styles.targetPanel}>
          <View style={styles.targetRow}>
            <MaterialCommunityIcons name="target" size={18} color={COLORS.brand} />
            <Display size={FONT_SIZE.xl} weight="semi" numberOfLines={1} style={{ flex: 1 }}>
              {alarm.label}
            </Display>
          </View>
          <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>
            {formatCoord({ latitude: alarm.latitude, longitude: alarm.longitude })}
          </Mono>
          <View style={styles.metaRow}>
            <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>
              R={alarm.radius}M
            </Mono>
            <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>
              {alarm.trigger === "arrival" ? "ARRIVE TO DISARM" : "DEPART TO DISARM"}
            </Mono>
            <Mono size={FONT_SIZE.sm} color={mockPosition ? COLORS.warning : currentPosition ? COLORS.brand : COLORS.error}>
              {mockPosition ? "SIM" : currentPosition ? "GPS" : "NO FIX"}
            </Mono>
          </View>
        </View>

        <Mono
          size={FONT_SIZE.sm}
          color={satisfied ? COLORS.brand : COLORS.warning}
          style={{ textAlign: "center", marginTop: SPACING.lg, paddingHorizontal: SPACING.xl }}
        >
          {satisfied
            ? "// GEOFENCE CONDITION MET — DISARM AUTHORIZED"
            : "// DISARM LOCKED UNTIL PERIMETER CONDITION IS MET"}
        </Mono>
      </View>

      <View style={[styles.footer, { paddingBottom: insets.bottom + SPACING.lg }]}>
        <Pressable
          testID="lockout-simulate"
          onPress={handleSimulate}
          style={styles.diag}
        >
          <MaterialCommunityIcons name="flask-outline" size={16} color={COLORS.info} />
          <Mono size={FONT_SIZE.sm} color={COLORS.info}>
            DIAGNOSTIC · SIMULATE {alarm.trigger === "arrival" ? "ARRIVAL" : "DEPARTURE"}
          </Mono>
        </Pressable>
        <TacticalButton
          testID="lockout-disarm"
          label={satisfied ? "DISARM ALARM" : "DISARM LOCKED"}
          variant={satisfied ? "primary" : "ghost"}
          disabled={!satisfied}
          onPress={handleDisarm}
          icon={
            <MaterialCommunityIcons
              name={satisfied ? "lock-open-variant" : "lock"}
              size={18}
              color={satisfied ? COLORS.onSurfaceInverse : COLORS.brand}
            />
          }
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surface },
  warnBorder: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 3,
  },
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACING.lg,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: SPACING.lg,
  },
  targetPanel: {
    marginTop: SPACING.xl,
    alignSelf: "stretch",
    marginHorizontal: SPACING.lg,
    backgroundColor: COLORS.surfaceSecondary,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  targetRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: COLORS.divider,
    paddingTop: SPACING.sm,
    marginTop: SPACING.xs,
  },
  footer: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    gap: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  diag: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.sm,
    paddingVertical: SPACING.sm,
  },
});
