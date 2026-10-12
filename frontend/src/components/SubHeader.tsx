import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS, FONT_SIZE, SPACING } from "@/src/theme/tokens";
import { Display, Mono } from "@/src/components/ui";

interface Props {
  title: string;
  subtitle?: string;
  accent?: string;
}

/** Tactical page header with a back chevron. */
export default function SubHeader({ title, subtitle, accent = COLORS.brand }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.wrap, { paddingTop: insets.top + SPACING.md }]}>
      <View style={styles.row}>
        <Pressable
          testID="sub-back"
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))}
          style={({ pressed }) => [styles.back, { opacity: pressed ? 0.6 : 1 }]}
          hitSlop={10}
        >
          <MaterialCommunityIcons name="chevron-left" size={26} color={accent} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Display size={FONT_SIZE["2xl"]} weight="bold" color={COLORS.onSurface} style={{ letterSpacing: 2 }}>
            {title}
          </Display>
          {!!subtitle && (
            <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>
              {subtitle}
            </Mono>
          )}
        </View>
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
  row: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  back: {
    width: 36,
    height: 36,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
  },
});
