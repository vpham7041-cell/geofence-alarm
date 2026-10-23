import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { COLORS, FONT_SIZE, RADIUS, SPACING } from "@/src/theme/tokens";
import { Mono } from "@/src/components/ui";
import { NfcChip } from "@/src/types";

/** Lets an alarm pick a saved NFC chip (or none) as a dismissal requirement. */
export default function NfcDismissPicker({
  chips,
  value,
  onChange,
}: {
  chips: NfcChip[];
  value?: string;
  onChange: (chipId?: string) => void;
}) {
  const pick = (id?: string) => { Haptics.selectionAsync().catch(() => {}); onChange(id); };
  return (
    <View style={{ gap: SPACING.sm }}>
      {chips.length === 0 ? (
        <Pressable testID="nfc-go-settings" onPress={() => router.push("/nfc-chips")} style={styles.emptyRow}>
          <MaterialCommunityIcons name="nfc-variant" size={18} color={COLORS.brand} />
          <Mono size={FONT_SIZE.sm} color={COLORS.onSurface} style={{ flex: 1 }}>NO SAVED CHIPS — TAP TO ADD ONE</Mono>
          <MaterialCommunityIcons name="chevron-right" size={18} color={COLORS.onSurfaceSecondary} />
        </Pressable>
      ) : (
        <View style={styles.pills}>
          <Pressable testID="nfc-pick-off" onPress={() => pick(undefined)} style={[styles.pill, !value && styles.pillOn]}>
            <Mono size={FONT_SIZE.sm} weight="bold" color={!value ? COLORS.onSurfaceInverse : COLORS.onSurfaceSecondary}>OFF</Mono>
          </Pressable>
          {chips.map((c) => (
            <Pressable key={c.id} testID={`nfc-pick-${c.id}`} onPress={() => pick(c.id)} style={[styles.pill, value === c.id && styles.pillOn]}>
              <MaterialCommunityIcons name="integrated-circuit-chip" size={13} color={value === c.id ? COLORS.onSurfaceInverse : COLORS.brand} />
              <Mono size={FONT_SIZE.sm} weight="bold" color={value === c.id ? COLORS.onSurfaceInverse : COLORS.onSurface}>{c.name.toUpperCase()}</Mono>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  emptyRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, paddingHorizontal: SPACING.lg, paddingVertical: SPACING.md, backgroundColor: COLORS.surfaceSecondary },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  pill: { flexDirection: "row", alignItems: "center", gap: SPACING.xs, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm },
  pillOn: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
});
