import React from "react";
import { Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS, FONT_SIZE, RADIUS, SPACING } from "@/src/theme/tokens";
import SubHeader from "@/src/components/SubHeader";
import { Display, Mono } from "@/src/components/ui";
import { useAlarms } from "@/src/context/AlarmContext";
import { DARK_LUX } from "@/src/utils/lightSensor";

const pad = (n: number) => `${n}`.padStart(2, "0");

export default function MorningSettings() {
  const insets = useSafeAreaInsets();
  const {
    morningLight,
    setMorningLight,
    lightLux,
    lightSensorAvailable,
    lightAlertActive,
    mockLux,
    setMockLux,
  } = useAlarms();

  const { enabled } = morningLight;
  const lux = lightLux;
  const isDark = lux !== null && lux < DARK_LUX;

  return (
    <View style={styles.container}>
      <SubHeader title="MORNING SETTINGS" subtitle="// LIGHT DISMISS CONFIG" />
      <ScrollView
        contentContainerStyle={{ padding: SPACING.lg, paddingBottom: insets.bottom + SPACING.xl, gap: SPACING.lg }}
        showsVerticalScrollIndicator={false}
      >
        {/* enable */}
        <View style={styles.panel}>
          <View style={styles.rowBetween}>
            <View style={styles.rowGap}>
              <MaterialCommunityIcons name="lightbulb-on-outline" size={20} color={enabled ? COLORS.brand : COLORS.onSurfaceSecondary} />
              <Mono color={COLORS.onSurface} weight="bold">LIGHT DISMISS</Mono>
            </View>
            <Switch
              testID="light-enable"
              value={enabled}
              onValueChange={(v) => { setMorningLight({ enabled: v }); Haptics.selectionAsync().catch(() => {}); }}
              trackColor={{ false: COLORS.surfaceTertiary, true: COLORS.brandTertiary }}
              thumbColor={enabled ? COLORS.brand : COLORS.onSurfaceSecondary}
            />
          </View>
          <Mono size={10} color={COLORS.onSurfaceSecondary} style={{ marginTop: SPACING.sm }}>
            {"// DURING THE WINDOW THE LIGHTS MUST STAY ON. IF THE ROOM GOES DARK THE ALARM SOUNDS UNTIL THE LIGHTS ARE BACK ON."}
          </Mono>
        </View>

        {enabled && (
          <>
            {/* window */}
            <View style={styles.panel}>
              <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>LIGHTS-ON WINDOW</Mono>
              <View style={styles.windowRow}>
                <TimeStepper
                  testPrefix="start"
                  hour={morningLight.startHour}
                  minute={morningLight.startMinute}
                  onHour={(h) => setMorningLight({ startHour: h })}
                  onMinute={(m) => setMorningLight({ startMinute: m })}
                />
                <Mono size={FONT_SIZE.xl} color={COLORS.onSurfaceSecondary}>→</Mono>
                <TimeStepper
                  testPrefix="end"
                  hour={morningLight.endHour}
                  minute={morningLight.endMinute}
                  onHour={(h) => setMorningLight({ endHour: h })}
                  onMinute={(m) => setMorningLight({ endMinute: m })}
                />
              </View>
              {morningLight.endHour * 60 + morningLight.endMinute <= morningLight.startHour * 60 + morningLight.startMinute && (
                <Mono size={10} color={COLORS.error}>// END MUST BE AFTER START</Mono>
              )}
            </View>

            {/* live sensor */}
            <View style={styles.panel}>
              <View style={styles.rowBetween}>
                <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>AMBIENT LIGHT SENSOR</Mono>
                <Mono size={10} color={lightSensorAvailable ? COLORS.brand : COLORS.warning} weight="bold">
                  {lightSensorAvailable ? "ONLINE" : "UNAVAILABLE (ANDROID ONLY)"}
                </Mono>
              </View>
              <View style={styles.luxRow}>
                <View>
                  <Mono size={10} color={COLORS.onSurfaceSecondary}>CURRENT READING</Mono>
                  <Display testID="lux-value" size={FONT_SIZE["3xl"]} weight="bold" color={isDark ? COLORS.error : COLORS.brand}>
                    {lux === null ? "--" : `${Math.round(lux)}`}
                  </Display>
                  <Mono size={10} color={COLORS.onSurfaceSecondary}>LUX{mockLux !== null ? " (SIM)" : ""}</Mono>
                </View>
                <View style={[styles.stateChip, { borderColor: isDark ? COLORS.error : COLORS.brand }]}>
                  <MaterialCommunityIcons name={isDark ? "lightbulb-off" : "lightbulb-on"} size={16} color={isDark ? COLORS.error : COLORS.brand} />
                  <Mono size={FONT_SIZE.sm} color={isDark ? COLORS.error : COLORS.brand} weight="bold">
                    {lux === null ? "NO DATA" : isDark ? "DARK" : "LIT"}
                  </Mono>
                </View>
              </View>
              <Mono size={10} color={COLORS.onSurfaceSecondary}>
                {`// THRESHOLD: BELOW ${DARK_LUX} LUX = LIGHTS OFF`}
              </Mono>
            </View>

            {/* test harness (works everywhere, incl. web/iOS where sensor is absent) */}
            <View style={styles.panel}>
              <Mono size={FONT_SIZE.sm} color={COLORS.info}>DIAGNOSTIC</Mono>
              <Mono size={10} color={COLORS.onSurfaceSecondary} style={{ marginBottom: SPACING.sm }}>
                {"// SIMULATE A SENSOR READING TO TEST THE RULE (ONLY FIRES DURING THE WINDOW)"}
              </Mono>
              <View style={styles.rowGap}>
                <TestBtn testID="sim-dark" label="FORCE DARK" color={COLORS.error} onPress={() => setMockLux(0)} />
                <TestBtn testID="sim-lit" label="FORCE LIT" color={COLORS.brand} onPress={() => setMockLux(400)} />
                <TestBtn testID="sim-clear" label="USE SENSOR" color={COLORS.onSurfaceSecondary} onPress={() => setMockLux(null)} />
              </View>
              {lightAlertActive && (
                <Mono size={10} color={COLORS.error} style={{ marginTop: SPACING.sm }}>⚠ ALARM ACTIVE — ROOM IS DARK DURING THE WINDOW</Mono>
              )}
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

function TimeStepper({
  testPrefix,
  hour,
  minute,
  onHour,
  onMinute,
}: {
  testPrefix: string;
  hour: number;
  minute: number;
  onHour: (h: number) => void;
  onMinute: (m: number) => void;
}) {
  const bump = (fn: () => void) => {
    Haptics.selectionAsync().catch(() => {});
    fn();
  };
  return (
    <View style={styles.stepper}>
      <Col testID={`${testPrefix}-hour`} value={pad(hour)} onUp={() => bump(() => onHour((hour + 1) % 24))} onDown={() => bump(() => onHour((hour + 23) % 24))} />
      <Display size={FONT_SIZE.xl} weight="bold" color={COLORS.onSurfaceSecondary}>:</Display>
      <Col testID={`${testPrefix}-min`} value={pad(minute)} onUp={() => bump(() => onMinute((minute + 1) % 60))} onDown={() => bump(() => onMinute((minute + 59) % 60))} />
    </View>
  );
}

function Col({ testID, value, onUp, onDown }: { testID: string; value: string; onUp: () => void; onDown: () => void }) {
  return (
    <View style={{ alignItems: "center" }}>
      <Pressable testID={`${testID}-up`} onPress={onUp} hitSlop={8} style={styles.chev}>
        <MaterialCommunityIcons name="chevron-up" size={22} color={COLORS.brand} />
      </Pressable>
      <Display testID={`${testID}-value`} size={FONT_SIZE["2xl"]} weight="bold" color={COLORS.onSurface}>{value}</Display>
      <Pressable testID={`${testID}-down`} onPress={onDown} hitSlop={8} style={styles.chev}>
        <MaterialCommunityIcons name="chevron-down" size={22} color={COLORS.brand} />
      </Pressable>
    </View>
  );
}

function TestBtn({ testID, label, color, onPress }: { testID: string; label: string; color: string; onPress: () => void }) {
  return (
    <Pressable
      testID={testID}
      onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); onPress(); }}
      style={({ pressed }) => [styles.testBtn, { borderColor: color, opacity: pressed ? 0.7 : 1 }]}
    >
      <Mono size={10} color={color} weight="bold">{label}</Mono>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surface },
  panel: {
    backgroundColor: COLORS.surfaceSecondary,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
    gap: SPACING.xs,
  },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  rowGap: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, flexWrap: "wrap" },
  windowRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACING.sm, marginTop: SPACING.sm },
  stepper: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  chev: { paddingVertical: 2 },
  luxRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginVertical: SPACING.sm },
  stateChip: {
    flexDirection: "row", alignItems: "center", gap: SPACING.sm,
    borderWidth: 1, borderRadius: RADIUS.sm, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm,
  },
  testBtn: { borderWidth: 1, borderRadius: RADIUS.sm, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm },
});
