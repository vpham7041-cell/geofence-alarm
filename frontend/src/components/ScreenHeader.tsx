import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS, FONT_SIZE, SPACING } from "@/src/theme/tokens";
import { Display, Mono, StatusDot } from "@/src/components/ui";

interface Props {
  title: string;
  subtitle?: string;
  statusColor?: string;
  statusLabel?: string;
  right?: React.ReactNode;
  home?: boolean;
}

export default function ScreenHeader({
  title,
  subtitle,
  statusColor = COLORS.brand,
  statusLabel,
  right,
  home,
}: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.wrap, { paddingTop: insets.top + SPACING.md }]}>
      <View style={styles.row}>
        {home && (
          <Pressable
            testID="header-home"
            onPress={() => router.replace("/")}
            hitSlop={10}
            style={({ pressed }) => [styles.home, { opacity: pressed ? 0.6 : 1 }]}
          >
            <MaterialCommunityIcons name="chevron-left" size={24} color={COLORS.brand} />
          </Pressable>
        )}
        <View style={{ flex: 1 }}>
          <Display size={FONT_SIZE["2xl"]} weight="bold" style={styles.title}>
            {title}
          </Display>
          {!!subtitle && (
            <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>
              {subtitle}
            </Mono>
          )}
        </View>
        {right}
        {!right && statusLabel && (
          <View style={styles.status}>
            <StatusDot color={statusColor} />
            <Mono size={FONT_SIZE.sm} color={statusColor} weight="bold">
              {statusLabel}
            </Mono>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  row: { flexDirection: "row", alignItems: "center", gap: SPACING.md },
  title: { letterSpacing: 2 },
  home: {
    width: 36,
    height: 36,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
  },
  status: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 4,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
  },
});
