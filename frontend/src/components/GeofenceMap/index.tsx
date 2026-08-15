import React, { useEffect, useRef } from "react";
import { StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import MapView, { Circle, Marker, PROVIDER_GOOGLE, Region } from "react-native-maps";
import { COLORS } from "@/src/theme/tokens";
import { deltaForRadius } from "@/src/utils/geo";
import { DARK_TACTICAL_MAP_STYLE } from "@/src/utils/mapStyle";

interface Props {
  latitude: number;
  longitude: number;
  radius: number;
  interactive?: boolean;
  userLocation?: { latitude: number; longitude: number } | null;
  onChangeCoordinate?: (c: { latitude: number; longitude: number }) => void;
  style?: StyleProp<ViewStyle>;
}

export default function GeofenceMap({
  latitude,
  longitude,
  radius,
  interactive = false,
  userLocation,
  onChangeCoordinate,
  style,
}: Props) {
  const ref = useRef<MapView | null>(null);
  const delta = deltaForRadius(radius);

  useEffect(() => {
    ref.current?.animateToRegion(
      {
        latitude,
        longitude,
        latitudeDelta: delta,
        longitudeDelta: delta,
      } as Region,
      350,
    );
  }, [latitude, longitude, delta]);

  return (
    <View style={[styles.wrap, style]} testID="geofence-map">
      <MapView
        ref={ref}
        provider={PROVIDER_GOOGLE}
        style={StyleSheet.absoluteFill}
        customMapStyle={DARK_TACTICAL_MAP_STYLE}
        initialRegion={{
          latitude,
          longitude,
          latitudeDelta: delta,
          longitudeDelta: delta,
        }}
        onPress={(e) =>
          interactive && onChangeCoordinate?.(e.nativeEvent.coordinate)
        }
        showsCompass={false}
        showsUserLocation={!!userLocation}
        toolbarEnabled={false}
      >
        <Circle
          center={{ latitude, longitude }}
          radius={radius}
          strokeColor={COLORS.brand}
          strokeWidth={2}
          fillColor="rgba(0,255,102,0.12)"
        />
        <Marker
          coordinate={{ latitude, longitude }}
          draggable={interactive}
          onDragEnd={(e) => onChangeCoordinate?.(e.nativeEvent.coordinate)}
          anchor={{ x: 0.5, y: 0.5 }}
        >
          <View style={styles.crosshair}>
            <View style={styles.crossDot} />
          </View>
        </Marker>
      </MapView>
      {/* center reticle overlay */}
      <View pointerEvents="none" style={styles.reticle}>
        <View style={styles.reticleH} />
        <View style={styles.reticleV} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: "hidden",
    backgroundColor: COLORS.surface,
  },
  crosshair: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: COLORS.brand,
    alignItems: "center",
    justifyContent: "center",
  },
  crossDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.brand,
  },
  reticle: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
  reticleH: {
    position: "absolute",
    width: "100%",
    height: 1,
    backgroundColor: "rgba(0,255,102,0.12)",
  },
  reticleV: {
    position: "absolute",
    height: "100%",
    width: 1,
    backgroundColor: "rgba(0,255,102,0.12)",
  },
});
