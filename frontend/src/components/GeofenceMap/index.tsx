import React from "react";
import { StyleProp, StyleSheet, View, ViewStyle, Pressable } from "react-native";
import { ImageBackground } from "expo-image";
import Constants, { ExecutionEnvironment } from "expo-constants";
import circle from "@turf/circle";
import { COLORS, FONT_SIZE, IMAGES, SPACING } from "@/src/theme/tokens";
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

const IS_EXPO_GO =
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
const TOKEN = process.env.EXPO_PUBLIC_MAPBOX_ACCESS_TOKEN;

// @rnmapbox/maps is a native module — it is NOT present in Expo Go. Load it only
// in a real dev/production build, otherwise fall back to the radar placeholder so
// the screen never crashes.
let Mapbox: any;
if (!IS_EXPO_GO && TOKEN) {
  try {
    Mapbox = require("@rnmapbox/maps");
    Mapbox.default?.setAccessToken?.(TOKEN);
  } catch {
    Mapbox = undefined;
  }
}

function zoomForRadius(radius: number): number {
  const z = 15 - Math.log2(Math.max(radius, 50) / 120);
  return Math.max(9, Math.min(16, z));
}

export default function GeofenceMap({
  latitude,
  longitude,
  radius,
  interactive = false,
  onChangeCoordinate,
  style,
}: Props) {
  if (!Mapbox) {
    return (
      <Fallback latitude={latitude} longitude={longitude} radius={radius} interactive={interactive} onChangeCoordinate={onChangeCoordinate} style={style} />
    );
  }

  const M = Mapbox.default ?? Mapbox;
  const { MapView, Camera, PointAnnotation, ShapeSource, FillLayer, LineLayer } = Mapbox;
  const center: [number, number] = [longitude, latitude];
  const ring = circle(center, Math.max(radius, 25) / 1000, { steps: 64, units: "kilometers" });

  const handlePress = (e: any) => {
    const c = e?.geometry?.coordinates;
    if (interactive && Array.isArray(c)) {
      onChangeCoordinate?.({ latitude: c[1], longitude: c[0] });
    }
  };

  return (
    <View style={[styles.wrap, style]} testID="geofence-map">
      <MapView
        style={StyleSheet.absoluteFill}
        styleURL={M.StyleURL.Dark}
        onPress={handlePress}
        logoEnabled={false}
        attributionEnabled={false}
        scaleBarEnabled={false}
        compassEnabled={false}
      >
        <Camera centerCoordinate={center} zoomLevel={zoomForRadius(radius)} animationDuration={300} />
        <ShapeSource id="geofence-src" shape={ring as any}>
          <FillLayer id="geofence-fill" style={{ fillColor: "rgba(0,255,102,0.12)" }} />
          <LineLayer id="geofence-line" style={{ lineColor: COLORS.brand, lineWidth: 2 }} />
        </ShapeSource>
        <PointAnnotation
          id="geofence-marker"
          coordinate={center}
          draggable={interactive}
          onDragEnd={(e: any) => {
            const c = e?.geometry?.coordinates;
            if (Array.isArray(c)) onChangeCoordinate?.({ latitude: c[1], longitude: c[0] });
          }}
        >
          <View style={styles.crosshair}><View style={styles.crossDot} /></View>
        </PointAnnotation>
      </MapView>
      <View pointerEvents="none" style={styles.reticle}>
        <View style={styles.reticleH} />
        <View style={styles.reticleV} />
      </View>
    </View>
  );
}

function Fallback({ latitude, longitude, radius, interactive, onChangeCoordinate, style }: Props) {
  return (
    <View style={[styles.wrap, style]} testID="geofence-map">
      <ImageBackground source={{ uri: IMAGES.radarTexture }} style={StyleSheet.absoluteFill} contentFit="cover">
        <View style={styles.tint} />
        <View style={styles.center} pointerEvents="none">
          <View style={styles.ringOuter} />
          <View style={styles.ringMid} />
          <View style={styles.dot} />
        </View>
        <View style={styles.readout} pointerEvents="none">
          <Mono size={FONT_SIZE.sm} color={COLORS.brand}>◉ TARGET {formatCoord({ latitude, longitude })}</Mono>
          <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>RADIUS {radius}M · MAPBOX RENDERS IN NATIVE BUILD</Mono>
        </View>
        {interactive && (
          <Pressable
            testID="web-map-nudge"
            onPress={() => onChangeCoordinate?.({ latitude: latitude + 0.0009, longitude: longitude + 0.0009 })}
            style={styles.nudge}
          >
            <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceInverse} weight="bold">NUDGE +</Mono>
          </Pressable>
        )}
      </ImageBackground>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: "hidden", backgroundColor: COLORS.surface },
  crosshair: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: COLORS.brand, alignItems: "center", justifyContent: "center" },
  crossDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.brand },
  reticle: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  reticleH: { position: "absolute", width: "100%", height: 1, backgroundColor: "rgba(0,255,102,0.12)" },
  reticleV: { position: "absolute", height: "100%", width: 1, backgroundColor: "rgba(0,255,102,0.12)" },
  tint: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(5,15,10,0.55)" },
  center: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  ringOuter: { position: "absolute", width: 180, height: 180, borderRadius: 90, borderWidth: 1, borderColor: "rgba(0,255,102,0.35)" },
  ringMid: { position: "absolute", width: 110, height: 110, borderRadius: 55, borderWidth: 2, borderColor: COLORS.brand, backgroundColor: "rgba(0,255,102,0.10)" },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: COLORS.brand },
  readout: { position: "absolute", left: SPACING.md, bottom: SPACING.md, gap: 2 },
  nudge: { position: "absolute", right: SPACING.md, bottom: SPACING.md, backgroundColor: COLORS.brand, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, borderRadius: 4 },
});
