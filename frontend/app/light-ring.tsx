import React, { useEffect, useRef } from "react";
import { StyleSheet, Vibration, View, Pressable } from "react-native";
import { router } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming, cancelAnimation } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS, FONT_SIZE, RADIUS, SPACING } from "@/src/theme/tokens";
import { Display, Mono } from "@/src/components/ui";
import { useAlarms } from "@/src/context/AlarmContext";
import { ringtone } from "@/src/utils/ringtone";
import { DARK_LUX } from "@/src/utils/lightSensor";

const pad = (n: number) => `${n}`.padStart(2, "0");

export default function LightRing() {
  const insets = useSafeAreaInsets();
  const { morningLight, lightLux, lightAlertActive, setMockLux, lightSensorAvailable } = useAlarms();

  const flash = useSharedValue(0);
  const armedRef = useRef(false);

  useEffect(() => {
    ringtone.forceMaxVolume();
    ringtone.playDefault();
    Vibration.vibrate([0, 600, 400, 600], true);
    flash.value = withRepeat(withTiming(1, { duration: 550 }), -1, true);
    return () => {
      cancelAnimation(flash);
      Vibration.cancel();
      ringtone.restoreVolumeUI();
      ringtone.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-close when the monitor clears the alert (lights back on or window ended).
  useEffect(() => {
    if (lightAlertActive) {
      armedRef.current = true;
      return;
    }
    if (armedRef.current) {
      Vibration.cancel();
      ringtone.stop();
      router.dismissAll?.();
      router.replace("/");
    }
  }, [lightAlertActive]);

  const borderStyle = useAnimatedStyle(() => ({ opacity: 0.4 + flash.value * 0.6 }));

  return (
    <View style={styles.container}>
      <Animated.View pointerEvents="none" style={[styles.flashBorder, borderStyle]} />

      <View style={[styles.center, { paddingTop: insets.top }]}>
        <View style={styles.badge}>
          <MaterialCommunityIcons name="lightbulb-off" size={16} color={COLORS.error} />
          <Mono size={FONT_SIZE.sm} color={COLORS.error} weight="bold">LIGHTS OFF</Mono>
        </View>

        <MaterialCommunityIcons name="white-balance-sunny" size={72} color={COLORS.error} style={{ marginTop: SPACING.xl }} />
        <Display size={FONT_SIZE["3xl"]} weight="bold" color={COLORS.onSurface} style={{ marginTop: SPACING.lg, textAlign: "center", letterSpacing: 1 }}>
          TURN THE LIGHTS ON
        </Display>
        <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary} style={{ marginTop: SPACING.sm, textAlign: "center" }}>
          MORNING WINDOW {pad(morningLight.startHour)}:{pad(morningLight.startMinute)}–{pad(morningLight.endHour)}:{pad(morningLight.endMinute)}
        </Mono>

        <View style={styles.luxPanel}>
          <View>
            <Mono size={10} color={COLORS.onSurfaceSecondary}>AMBIENT LIGHT</Mono>
            <Display size={FONT_SIZE.xl} weight="bold" color={COLORS.error}>
              {lightLux === null ? "--" : `${Math.round(lightLux)}`} LUX
            </Display>
          </View>
          <Mono size={10} color={COLORS.onSurfaceSecondary}>NEED ≥ {DARK_LUX}</Mono>
        </View>

        <Mono size={FONT_SIZE.sm} color={COLORS.error} style={{ marginTop: SPACING.xl, textAlign: "center" }}>
          ALARM STOPS AUTOMATICALLY WHEN THE LIGHTS ARE BACK ON
        </Mono>
      </View>

      <View style={[styles.footer, { paddingBottom: insets.bottom + SPACING.lg }]}>
        {!lightSensorAvailable && (
          <Pressable testID="light-sim-on" onPress={() => setMockLux(400)} style={styles.diag}>
            <MaterialCommunityIcons name="flask-outline" size={16} color={COLORS.info} />
            <Mono size={FONT_SIZE.sm} color={COLORS.info}>DIAGNOSTIC · SIMULATE LIGHTS ON</Mono>
          </Pressable>
        )}
        <View style={styles.diag}>
          <MaterialCommunityIcons name="lock" size={16} color={COLORS.error} />
          <Mono size={FONT_SIZE.sm} color={COLORS.error}>NO MANUAL DISMISS — LIGHT THE ROOM</Mono>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surface },
  flashBorder: { ...StyleSheet.absoluteFillObject, borderWidth: 4, borderColor: COLORS.error },
  center: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: SPACING.xl },
  badge: {
    flexDirection: "row", alignItems: "center", gap: SPACING.sm,
    borderWidth: 1, borderColor: COLORS.error, borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm,
  },
  luxPanel: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    alignSelf: "stretch", marginTop: SPACING.xl,
    backgroundColor: COLORS.surfaceSecondary, borderWidth: 1, borderColor: COLORS.border,
    borderRadius: RADIUS.md, padding: SPACING.lg,
  },
  footer: { paddingHorizontal: SPACING.lg, gap: SPACING.md },
  diag: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: SPACING.sm, paddingVertical: SPACING.sm },
});
