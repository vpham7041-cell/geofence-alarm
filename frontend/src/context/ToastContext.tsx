import React, { createContext, useCallback, useContext, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS, FONT, FONT_SIZE, RADIUS, SPACING } from "@/src/theme/tokens";
import { Mono } from "@/src/components/ui";

type ToastKind = "success" | "error" | "warning" | "info";
interface ToastState {
  msg: string;
  kind: ToastKind;
}

const ToastCtx = createContext<(msg: string, kind?: ToastKind, durationMs?: number) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

const KIND_COLOR: Record<ToastKind, string> = {
  success: COLORS.brand,
  error: COLORS.error,
  warning: COLORS.warning,
  info: COLORS.info,
};
const KIND_ICON: Record<ToastKind, keyof typeof MaterialCommunityIcons.glyphMap> = {
  success: "check-circle-outline",
  error: "alert-octagon-outline",
  warning: "alert-outline",
  info: "information-outline",
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<ToastState | null>(null);
  const opacity = useSharedValue(0);
  const ty = useSharedValue(-20);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback(
    (msg: string, kind: ToastKind = "info", durationMs: number = 2600) => {
      setToast({ msg, kind });
      opacity.value = withTiming(1, { duration: 180 });
      ty.value = withTiming(0, { duration: 180 });
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        opacity.value = withTiming(0, { duration: 220 });
        ty.value = withTiming(-20, { duration: 220 });
      }, durationMs);
    },
    [opacity, ty],
  );

  const aStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: ty.value }],
  }));

  return (
    <ToastCtx.Provider value={show}>
      {children}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.wrap,
          { top: insets.top + SPACING.sm },
          aStyle,
        ]}
      >
        {toast && (
          <View
            testID="app-toast"
            style={[styles.toast, { borderColor: KIND_COLOR[toast.kind] }]}
          >
            <MaterialCommunityIcons
              name={KIND_ICON[toast.kind]}
              size={18}
              color={KIND_COLOR[toast.kind]}
            />
            <Mono
              size={FONT_SIZE.sm}
              color={COLORS.onSurface}
              style={{ flex: 1, fontFamily: FONT.mono }}
            >
              {toast.msg}
            </Mono>
          </View>
        )}
      </Animated.View>
    </ToastCtx.Provider>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: SPACING.lg,
    right: SPACING.lg,
    alignItems: "center",
    zIndex: 9999,
  },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    backgroundColor: COLORS.surfaceTertiary,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.lg,
    width: "100%",
  },
});
