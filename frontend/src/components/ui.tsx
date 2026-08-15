import React from "react";
import {
  Text,
  TextProps,
  Pressable,
  View,
  StyleSheet,
  ViewStyle,
  StyleProp,
  ActivityIndicator,
} from "react-native";
import * as Haptics from "expo-haptics";
import { COLORS, FONT, FONT_SIZE, RADIUS, SPACING } from "@/src/theme/tokens";

// ---- Typography ----
interface TxtProps extends TextProps {
  size?: number;
  color?: string;
  weight?: "reg" | "med" | "semi" | "bold";
}

export function Display({
  size = FONT_SIZE.lg,
  color = COLORS.onSurface,
  weight = "bold",
  style,
  ...rest
}: TxtProps) {
  const family =
    weight === "bold"
      ? FONT.display
      : weight === "semi"
        ? FONT.displaySemi
        : weight === "med"
          ? FONT.displayMed
          : FONT.displayReg;
  return (
    <Text
      {...rest}
      style={[{ fontFamily: family, fontSize: size, color }, style]}
    />
  );
}

export function Mono({
  size = FONT_SIZE.base,
  color = COLORS.onSurfaceSecondary,
  weight = "reg",
  style,
  ...rest
}: TxtProps) {
  const family = weight === "bold" ? FONT.monoBold : FONT.mono;
  return (
    <Text
      {...rest}
      style={[{ fontFamily: family, fontSize: size, color }, style]}
    />
  );
}

// ---- Status dot ----
export function StatusDot({ color = COLORS.brand, size = 8 }: { color?: string; size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        shadowColor: color,
        shadowOpacity: 0.9,
        shadowRadius: 4,
      }}
    />
  );
}

// ---- Panel (hard-edged card) ----
export function Panel({
  children,
  style,
  active = false,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  active?: boolean;
}) {
  return (
    <View
      style={[
        styles.panel,
        { borderColor: active ? COLORS.borderStrong : COLORS.border },
        style,
      ]}
    >
      {children}
    </View>
  );
}

// ---- Tactical button ----
export function TacticalButton({
  label,
  onPress,
  variant = "primary",
  disabled = false,
  loading = false,
  icon,
  style,
  testID,
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "ghost" | "danger" | "warning";
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const bg =
    variant === "primary"
      ? COLORS.brand
      : variant === "danger"
        ? COLORS.error
        : variant === "warning"
          ? COLORS.warning
          : "transparent";
  const fg =
    variant === "ghost"
      ? COLORS.brand
      : variant === "danger"
        ? "#FFFFFF"
        : COLORS.onSurfaceInverse;
  const border = variant === "ghost" ? COLORS.border : bg;
  return (
    <Pressable
      testID={testID}
      disabled={disabled || loading}
      onPress={() => {
        if (disabled || loading) return;
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        onPress();
      }}
      style={({ pressed }) => [
        styles.btn,
        {
          backgroundColor: bg,
          borderColor: border,
          opacity: disabled ? 0.35 : pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} size="small" />
      ) : (
        <View style={styles.btnInner}>
          {icon}
          <Text
            style={{
              fontFamily: FONT.displaySemi,
              fontSize: FONT_SIZE.lg,
              letterSpacing: 1.5,
              color: fg,
            }}
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: COLORS.surfaceSecondary,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
  },
  btn: {
    height: 52,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: SPACING.lg,
  },
  btnInner: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
});
