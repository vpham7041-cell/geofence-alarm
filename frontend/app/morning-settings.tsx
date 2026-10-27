import React from "react";
import { Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import Constants from "expo-constants";
import Slider from "@react-native-community/slider";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS, FONT_SIZE, RADIUS, SPACING } from "@/src/theme/tokens";
import SubHeader from "@/src/components/SubHeader";
import { Display, Mono } from "@/src/components/ui";
import { useAlarms } from "@/src/context/AlarmContext";

export default function MorningSettings() {
  const insets = useSafeAreaInsets();
  const { morningConfig, setMorningConfig, sensorLux, lightSensorAvailable, mockLux, setMockLux, nfcChips } = useAlarms();

  const threshold = morningConfig.thresholdLux;
  // The calibration readout is ALWAYS the real sensor — the diagnostic mock
  // further down only steers alarm logic, never this display.
  const lux = sensorLux;
  const isDark = lux !== null && lux < threshold;

  return (
    <View style={styles.container}>
      <SubHeader title="LIGHT CALIBRATION" subtitle="// WHEN DO LIGHTS COUNT AS ON" />
      <ScrollView contentContainerStyle={{ padding: SPACING.lg, paddingBottom: insets.bottom + SPACING.xl, gap: SPACING.lg }} showsVerticalScrollIndicator={false}>
        {/* threshold */}
        <View style={styles.panel}>
          <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>MINIMUM BRIGHTNESS TO COUNT AS &quot;ON&quot;</Mono>
          <View style={styles.thresholdRow}>
            <Display testID="threshold-value" size={FONT_SIZE["3xl"]} weight="bold" color={COLORS.brand}>{threshold}</Display>
            <Mono size={FONT_SIZE.lg} color={COLORS.onSurfaceSecondary} style={{ marginBottom: 6 }}>LUX</Mono>
          </View>
          <Slider
            testID="threshold-slider"
            minimumValue={2}
            maximumValue={200}
            step={1}
            value={threshold}
            onValueChange={(v) => setMorningConfig({ thresholdLux: Math.round(v) })}
            onSlidingComplete={() => Haptics.selectionAsync().catch(() => {})}
            minimumTrackTintColor={COLORS.brand}
            maximumTrackTintColor={COLORS.surfaceTertiary}
            thumbTintColor={COLORS.brand}
          />
          <View style={styles.scale}>
            <Mono size={10} color={COLORS.onSurfaceSecondary}>2 (DIM)</Mono>
            <Mono size={10} color={COLORS.onSurfaceSecondary}>200 (BRIGHT)</Mono>
          </View>
          <Mono size={10} color={COLORS.onSurfaceSecondary}>
            {"// BELOW THIS = LIGHTS OFF. A LIT ROOM IS USUALLY 50-300 LUX; A DARK ROOM IS UNDER 10."}
          </Mono>
        </View>

        {/* live reading */}
        <View style={styles.panel}>
          <View style={styles.rowBetween}>
            <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>LIVE SENSOR READING</Mono>
            <Mono size={10} color={lightSensorAvailable ? COLORS.brand : COLORS.warning} weight="bold">
              {lightSensorAvailable ? "ONLINE" : "UNAVAILABLE (ANDROID ONLY)"}
            </Mono>
          </View>
          <View style={styles.luxRow}>
            <View>
              <Mono size={10} color={COLORS.onSurfaceSecondary}>CURRENT</Mono>
              <Display testID="lux-value" size={FONT_SIZE["3xl"]} weight="bold" color={isDark ? COLORS.error : COLORS.brand}>
                {lux === null ? "--" : `${Math.round(lux)}`}
              </Display>
              <Mono size={10} color={COLORS.onSurfaceSecondary}>LUX · LIVE</Mono>
            </View>
            <View style={[styles.chip, { borderColor: isDark ? COLORS.error : COLORS.brand }]}>
              <MaterialCommunityIcons name={isDark ? "lightbulb-off" : "lightbulb-on"} size={16} color={isDark ? COLORS.error : COLORS.brand} />
              <Mono size={FONT_SIZE.sm} color={isDark ? COLORS.error : COLORS.brand} weight="bold">
                {lux === null ? "NO DATA" : isDark ? "DARK" : "LIT"}
              </Mono>
            </View>
          </View>
          {lux !== null && (
            <Pressable
              testID="set-from-current"
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); setMorningConfig({ thresholdLux: Math.max(2, Math.round(lux * 0.6)) }); }}
              style={styles.linkBtn}
            >
              <MaterialCommunityIcons name="target" size={14} color={COLORS.info} />
              <Mono size={10} color={COLORS.info} weight="bold">SET THRESHOLD FROM CURRENT LIGHT</Mono>
            </Pressable>
          )}
        </View>

        {/* background behaviour */}
        <View style={styles.panel}>
          <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>BACKGROUND MONITORING</Mono>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, marginRight: SPACING.md }}>
              <Mono size={FONT_SIZE.sm} color={COLORS.onSurface} weight="bold">WAKE SCREEN TO SAMPLE</Mono>
              <Mono size={10} color={COLORS.onSurfaceSecondary}>
                {"// WHILE CLOSED, BRIEFLY LIGHT THE SCREEN SO THE SENSOR CAN READ WHEN THE PHONE SCREEN IS OFF. USES MORE BATTERY."}
              </Mono>
            </View>
            <Switch
              testID="wake-to-sample"
              value={morningConfig.wakeToSample}
              onValueChange={(v) => { Haptics.selectionAsync().catch(() => {}); setMorningConfig({ wakeToSample: v }); }}
              trackColor={{ false: COLORS.surfaceTertiary, true: COLORS.brandTertiary }}
              thumbColor={morningConfig.wakeToSample ? COLORS.brand : COLORS.onSurfaceSecondary}
            />
          </View>
          {Constants.appOwnership === "expo" && (
            <Mono size={10} color={COLORS.warning}>
              {"⚠ BACKGROUND MONITORING RUNS ONLY ON AN INSTALLED ANDROID BUILD, NOT IN PREVIEW/EXPO GO."}
            </Mono>
          )}
        </View>

        {/* NFC chips */}
        <Pressable testID="open-nfc-chips" onPress={() => router.push("/nfc-chips")} style={[styles.panel, styles.rowBetween]}>
          <View style={[styles.rowGap, { flex: 1 }]}>
            <MaterialCommunityIcons name="nfc-variant" size={20} color={COLORS.brand} />
            <View style={{ flex: 1 }}>
              <Mono size={FONT_SIZE.sm} color={COLORS.onSurface} weight="bold">NFC CHIPS</Mono>
              <Mono size={10} color={COLORS.onSurfaceSecondary}>{`// ${nfcChips.length} SAVED · SCAN, NAME & MANAGE TAGS`}</Mono>
            </View>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={20} color={COLORS.onSurfaceSecondary} />
        </Pressable>

        {/* diagnostics */}
        <View style={styles.panel}>
          <Mono size={FONT_SIZE.sm} color={COLORS.info}>DIAGNOSTIC</Mono>
          <Mono size={10} color={COLORS.onSurfaceSecondary} style={{ marginBottom: SPACING.sm }}>
            {"// SIMULATE A READING (ONLY FIRES AN ALARM DURING ITS WINDOW)"}
          </Mono>
          {mockLux !== null && (
            <Mono size={10} color={COLORS.warning} weight="bold" style={{ marginBottom: SPACING.sm }}>
              {`⚠ SIMULATION ACTIVE FOR ALARMS (${Math.round(mockLux)} LUX) — THE LIVE READING ABOVE STAYS REAL. TAP "USE SENSOR" TO CLEAR.`}
            </Mono>
          )}
          <View style={styles.rowGap}>
            <TestBtn testID="sim-dark" label="FORCE DARK" color={COLORS.error} onPress={() => setMockLux(0)} />
            <TestBtn testID="sim-lit" label="FORCE LIT" color={COLORS.brand} onPress={() => setMockLux(400)} />
            <TestBtn testID="sim-clear" label="USE SENSOR" color={COLORS.onSurfaceSecondary} onPress={() => setMockLux(null)} />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function TestBtn({ testID, label, color, onPress }: { testID: string; label: string; color: string; onPress: () => void }) {
  return (
    <Pressable testID={testID} onPress={onPress} style={({ pressed }) => [styles.testBtn, { borderColor: color, opacity: pressed ? 0.7 : 1 }]}>
      <Mono size={10} color={color} weight="bold">{label}</Mono>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surface },
  panel: { backgroundColor: COLORS.surfaceSecondary, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md, padding: SPACING.lg, gap: SPACING.xs },
  thresholdRow: { flexDirection: "row", alignItems: "flex-end", gap: SPACING.sm, marginTop: SPACING.xs },
  scale: { flexDirection: "row", justifyContent: "space-between" },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  rowGap: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, flexWrap: "wrap" },
  luxRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginVertical: SPACING.sm },
  chip: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, borderWidth: 1, borderRadius: RADIUS.sm, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm },
  linkBtn: { flexDirection: "row", alignItems: "center", gap: SPACING.xs, marginTop: SPACING.sm },
  testBtn: { borderWidth: 1, borderRadius: RADIUS.sm, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm },
});
