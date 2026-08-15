import React from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS, FONT_SIZE, SPACING } from "@/src/theme/tokens";
import { Display, Mono, StatusDot } from "@/src/components/ui";

interface Props {
  title: string;
  subtitle?: string;
  statusColor?: string;
  statusLabel?: string;
  right?: React.ReactNode;
}

export default function ScreenHeader({
  title,
  subtitle,
  statusColor = COLORS.brand,
  statusLabel,
  right,
}: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.wrap, { paddingTop: insets.top + SPACING.md }]}>
      <View style={styles.row}>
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
