import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS, FONT_SIZE, RADIUS, SPACING } from "@/src/theme/tokens";
import SubHeader from "@/src/components/SubHeader";
import { Display, Mono } from "@/src/components/ui";
import { useAlarms } from "@/src/context/AlarmContext";
import { ruleWindowLabel } from "@/src/utils/containment";

export default function MorningSection() {
  const insets = useSafeAreaInsets();
  const { morningLight } = useAlarms();
  const armed = morningLight.enabled;

  return (
    <View style={styles.container}>
      <SubHeader title="MORNING ALARM" subtitle="// WAKE-UP MODULE" />
      <View style={[styles.body, { paddingBottom: insets.bottom + SPACING.xl }]}>
        {/* Light-dismiss status card */}
        <Pressable
          testID="light-dismiss-card"
          onPress={() => router.push("/morning-settings")}
          style={({ pressed }) => [styles.card, { opacity: pressed ? 0.9 : 1, borderColor: armed ? COLORS.brand : COLORS.border }]}
        >
          <View style={styles.cardTop}>
            <View style={styles.rowGap}>
              <MaterialCommunityIcons name={armed ? "lightbulb-on" : "lightbulb-off-outline"} size={22} color={armed ? COLORS.brand : COLORS.onSurfaceSecondary} />
              <Mono color={COLORS.onSurface} weight="bold">LIGHT DISMISS</Mono>
            </View>
            <View style={[styles.statusChip, { borderColor: armed ? COLORS.brand : COLORS.onSurfaceSecondary }]}>
              <Mono size={10} color={armed ? COLORS.brand : COLORS.onSurfaceSecondary} weight="bold">
                {armed ? "ARMED" : "OFF"}
              </Mono>
            </View>
          </View>
          <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary} style={{ marginTop: SPACING.sm }}>
            {armed
              ? `LIGHTS MUST STAY ON ${ruleWindowLabel(morningLight)} · TAP TO EDIT`
              : "LIGHTS MUST BE ON DURING A WINDOW OR THE ALARM SOUNDS · TAP TO SET UP"}
          </Mono>
        </Pressable>

        <Pressable
          testID="open-morning-settings"
          onPress={() => router.push("/morning-settings")}
          style={({ pressed }) => [styles.settingsBtn, { opacity: pressed ? 0.8 : 1 }]}
        >
          <MaterialCommunityIcons name="cog-outline" size={18} color={COLORS.brand} />
          <Mono size={FONT_SIZE.sm} color={COLORS.brand} weight="bold">MORNING SETTINGS</Mono>
        </Pressable>

        <Mono size={10} color={COLORS.onSurfaceSecondary} style={{ textAlign: "center", marginTop: SPACING.lg }}>
          {"// MORE WAKE-UP FEATURES COMING — TELL ME WHAT TO BUILD"}
        </Mono>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surface },
  body: { flex: 1, padding: SPACING.lg, gap: SPACING.lg },
  card: {
    backgroundColor: COLORS.surfaceSecondary,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
  },
  cardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  rowGap: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  statusChip: { borderWidth: 1, borderRadius: RADIUS.sm, paddingHorizontal: SPACING.md, paddingVertical: 4 },
  settingsBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
  },
});
