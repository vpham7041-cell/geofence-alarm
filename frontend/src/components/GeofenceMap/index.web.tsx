import React from "react";
import { ImageBackground } from "expo-image";
import {
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
  Pressable,
} from "react-native";
import { COLORS, FONT_SIZE, SPACING } from "@/src/theme/tokens";
import { IMAGES } from "@/src/theme/tokens";
import { Mono } from "@/src/components/ui";
import { formatCoord } from "@/src/utils/geo";

interface Props {
  latitude: number;
  longitude: number;
  radius: number;
  interactive?: boolean;
  userLocation?: { latitude: number; longitude: number } | null;
  onChangeCoordinate?: (c: { latitude: number; longitude: number }) => void;
  style?: StyleProp<ViewStyle>;
}

// Web preview fallback — react-native-maps has no web renderer.
// Renders a tactical radar backdrop with a boundary ring + coordinate readout.
export default function GeofenceMap({
  latitude,
  longitude,
  radius,
  interactive = false,
  onChangeCoordinate,
  style,
}: Props) {
  return (
    <View style={[styles.wrap, style]} testID="geofence-map">
      <ImageBackground
        source={{ uri: IMAGES.radarTexture }}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
      >
        <View style={styles.tint} />
        <View style={styles.center} pointerEvents="none">
          <View style={styles.ringOuter} />
          <View style={styles.ringMid} />
          <View style={styles.dot} />
        </View>
        <View style={styles.readout} pointerEvents="none">
          <Mono size={FONT_SIZE.sm} color={COLORS.brand}>
            ◉ TARGET {formatCoord({ latitude, longitude })}
          </Mono>
          <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>
            RADIUS {radius}M · MAP RENDER: NATIVE BUILD ONLY
          </Mono>
        </View>
        {interactive && (
          <Pressable
            testID="web-map-nudge"
            onPress={() =>
              onChangeCoordinate?.({
                latitude: latitude + 0.0009,
                longitude: longitude + 0.0009,
              })
            }
            style={styles.nudge}
          >
            <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceInverse} weight="bold">
              NUDGE +
            </Mono>
          </Pressable>
        )}
      </ImageBackground>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: "hidden", backgroundColor: COLORS.surface },
  tint: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(5,15,10,0.55)" },
  center: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  ringOuter: {
    position: "absolute",
    width: 180,
    height: 180,
    borderRadius: 90,
    borderWidth: 1,
    borderColor: "rgba(0,255,102,0.35)",
  },
  ringMid: {
    position: "absolute",
    width: 110,
    height: 110,
    borderRadius: 55,
    borderWidth: 2,
    borderColor: COLORS.brand,
    backgroundColor: "rgba(0,255,102,0.10)",
  },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.brand },
  readout: { position: "absolute", left: SPACING.md, bottom: SPACING.md, gap: 2 },
  nudge: {
    position: "absolute",
    right: SPACING.md,
    bottom: SPACING.md,
    backgroundColor: COLORS.brand,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: 4,
  },
});
