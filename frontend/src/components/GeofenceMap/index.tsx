import React, { useEffect, useMemo, useRef, useState } from "react";
import { StyleProp, StyleSheet, View, ViewStyle, Pressable } from "react-native";
import { ImageBackground } from "expo-image";
import { WebView } from "react-native-webview";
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
// in a real dev/production build, otherwise fall back to the WebView street map
// so the screen never crashes and always shows real streets.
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
      <StreetMap latitude={latitude} longitude={longitude} radius={radius} interactive={interactive} onChangeCoordinate={onChangeCoordinate} style={style} />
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
        zoomEnabled
        scrollEnabled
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

// Street map fallback (Leaflet + OpenStreetMap/CARTO dark tiles in a WebView).
// Needs no API key, unlike Mapbox — this is what renders when no Mapbox token
// is baked into the build. Tap the map or drag the pin to move the zone.
function streetMapHtml(latitude: number, longitude: number, radius: number, interactive: boolean): string {
  const zoom = zoomForRadius(radius);
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css" />
<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js"></script>
<style>
  html, body, #map { height: 100%; margin: 0; padding: 0; background: #0D1117; }
  .leaflet-container { background: #0D1117; font-family: monospace; }
  .leaflet-control-attribution { background: rgba(13,17,23,0.75) !important; color: #5B6470 !important; font-size: 8px !important; padding: 0 4px; }
  .leaflet-control-attribution a { color: #5B6470 !important; }
  .pin { width: 26px; height: 26px; border: 2px solid #00FF66; border-radius: 50%; background: rgba(0,255,102,0.10); display: flex; align-items: center; justify-content: center; }
  .pin-dot { width: 8px; height: 8px; border-radius: 50%; background: #00FF66; }
</style>
</head>
<body>
<div id="map"></div>
<script>
  var INTERACTIVE = ${interactive ? "true" : "false"};
  var currentRadius = ${radius};
  function zoomForRadius(r) {
    var z = 15 - Math.log2(Math.max(r, 50) / 120);
    return Math.max(9, Math.min(16, z));
  }
  var map = L.map('map', {
    zoomControl: false,
    dragging: INTERACTIVE,
    scrollWheelZoom: INTERACTIVE,
    doubleClickZoom: INTERACTIVE,
    boxZoom: false,
    keyboard: false,
    tap: true
  }).setView([${latitude}, ${longitude}], ${zoom});
  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    maxZoom: 19,
    subdomains: 'abcd',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
  }).addTo(map);
  var zone = L.circle([${latitude}, ${longitude}], {
    radius: ${radius},
    color: '#00FF66',
    weight: 2,
    fillColor: '#00FF66',
    fillOpacity: 0.12
  }).addTo(map);
  var pinIcon = L.divIcon({ className: '', html: '<div class="pin"><div class="pin-dot"></div></div>', iconSize: [26, 26], iconAnchor: [13, 13] });
  var marker = L.marker([${latitude}, ${longitude}], { icon: pinIcon, draggable: INTERACTIVE, keyboard: false }).addTo(map);
  function send(lat, lng) {
    if (window.ReactNativeWebView) {
      window.ReactNativeWebView.postMessage(JSON.stringify({ latitude: lat, longitude: lng }));
    }
  }
  function moveZone(lat, lng) {
    zone.setLatLng([lat, lng]);
    marker.setLatLng([lat, lng]);
  }
  if (INTERACTIVE) {
    map.on('click', function (e) { moveZone(e.latlng.lat, e.latlng.lng); send(e.latlng.lat, e.latlng.lng); });
    marker.on('dragend', function () { var p = marker.getLatLng(); zone.setLatLng(p); send(p.lat, p.lng); });
  }
  window.__setView = function (lat, lng, r) {
    moveZone(lat, lng);
    if (r !== currentRadius) {
      currentRadius = r;
      zone.setRadius(r);
      map.setView([lat, lng], zoomForRadius(r));
    }
  };
</script>
</body>
</html>`;
}

function StreetMap({ latitude, longitude, radius, interactive = false, onChangeCoordinate, style }: Props) {
  const webRef = useRef<WebView>(null);
  const [failed, setFailed] = useState(false);
  const firstRender = useRef(true);

  const html = useMemo(
    () => streetMapHtml(latitude, longitude, radius, interactive),
    // HTML is built once with the initial position; later prop changes are
    // pushed into the page via __setView so the map never reloads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    webRef.current?.injectJavaScript(
      `window.__setView && window.__setView(${latitude}, ${longitude}, ${radius}); true;`
    );
  }, [latitude, longitude, radius]);

  if (failed) {
    return (
      <RadarFallback latitude={latitude} longitude={longitude} radius={radius} interactive={interactive} onChangeCoordinate={onChangeCoordinate} style={style} />
    );
  }

  return (
    <View style={[styles.wrap, style]} testID="geofence-map">
      <WebView
        ref={webRef}
        source={{ html }}
        originWhitelist={["*"]}
        javaScriptEnabled
        scrollEnabled={false}
        onMessage={(e) => {
          try {
            const d = JSON.parse(e.nativeEvent.data);
            if (typeof d.latitude === "number" && typeof d.longitude === "number") {
              onChangeCoordinate?.({ latitude: d.latitude, longitude: d.longitude });
            }
          } catch {}
        }}
        onError={() => setFailed(true)}
        onHttpError={() => setFailed(true)}
        style={styles.web}
      />
      <View style={styles.readout} pointerEvents="none">
        <Mono size={FONT_SIZE.sm} color={COLORS.brand}>◉ TARGET {formatCoord({ latitude, longitude })}</Mono>
        <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>RADIUS {radius}M · STREET MAP{interactive ? " — TAP OR DRAG PIN" : ""}</Mono>
      </View>
    </View>
  );
}

function RadarFallback({ latitude, longitude, radius, interactive, onChangeCoordinate, style }: Props) {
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
  web: { flex: 1, backgroundColor: COLORS.surface },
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
