import React, { useCallback, useRef, useState } from "react";
import {
  FlatList,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import BottomSheet, { BottomSheetView } from "@gorhom/bottom-sheet";
import { ImageBackground } from "expo-image";
import { COLORS, FONT, FONT_SIZE, IMAGES, RADIUS, SPACING } from "@/src/theme/tokens";
import { useAlarms } from "@/src/context/AlarmContext";
import { useToast } from "@/src/context/ToastContext";
import ScreenHeader from "@/src/components/ScreenHeader";
import { Display, Mono, TacticalButton } from "@/src/components/ui";
import { formatCoord, Coord } from "@/src/utils/geo";

export default function Zones() {
  const insets = useSafeAreaInsets();
  const { zones, addZone, deleteZone, captureCurrentPosition } = useAlarms();
  const toast = useToast();
  const sheetRef = useRef<BottomSheet>(null);
  const [name, setName] = useState("");
  const [coord, setCoord] = useState<Coord | null>(null);
  const [locating, setLocating] = useState(false);

  const openSheet = useCallback(async () => {
    setName("");
    setCoord(null);
    sheetRef.current?.expand();
    setLocating(true);
    const c = await captureCurrentPosition();
    setLocating(false);
    if (c) setCoord(c);
  }, [captureCurrentPosition]);

  const refreshGps = async () => {
    setLocating(true);
    const c = await captureCurrentPosition();
    setLocating(false);
    if (c) {
      setCoord(c);
      toast("GPS FIX ACQUIRED", "success");
    } else toast("GPS FIX UNAVAILABLE", "error");
  };

  const save = () => {
    if (!coord) {
      toast("ACQUIRE A GPS FIX FIRST", "warning");
      return;
    }
    addZone({
      name: name.trim() || "UNNAMED ZONE",
      latitude: coord.latitude,
      longitude: coord.longitude,
    });
    toast("ZONE SAVED", "success");
    sheetRef.current?.close();
  };

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="OPERATIONAL ZONES"
        subtitle={`${zones.length} SAVED LOCATION${zones.length === 1 ? "" : "S"}`}
        statusLabel="LIBRARY"
      />

      {zones.length === 0 ? (
        <ImageBackground
          source={{ uri: IMAGES.topoTexture }}
          style={styles.empty}
          contentFit="cover"
          testID="zones-empty"
        >
          <View style={styles.emptyTint} />
          <MaterialCommunityIcons name="map-marker-off-outline" size={52} color={COLORS.brand} />
          <Display size={FONT_SIZE.xl} weight="semi" style={{ marginTop: SPACING.md }}>
            NO SAVED ZONES
          </Display>
          <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary} style={{ textAlign: "center", marginTop: SPACING.sm }}>
            SAVE NAMED COORDINATES FOR{"\n"}FAST GEOFENCE DEPLOYMENT
          </Mono>
        </ImageBackground>
      ) : (
        <FlatList
          data={zones}
          keyExtractor={(z) => z.id}
          contentContainerStyle={{ padding: SPACING.lg, paddingBottom: insets.bottom + 120, gap: SPACING.md }}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <View testID={`zone-row-${item.id}`} style={styles.zoneCard}>
              <View style={styles.zoneIcon}>
                <MaterialCommunityIcons name="map-marker-radius" size={22} color={COLORS.brand} />
              </View>
              <View style={{ flex: 1 }}>
                <Display size={FONT_SIZE.lg} weight="semi" numberOfLines={1}>
                  {item.name}
                </Display>
                <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>
                  {formatCoord(item)}
                </Mono>
              </View>
              <Pressable
                testID={`zone-delete-${item.id}`}
                onPress={() => {
                  deleteZone(item.id);
                  toast("ZONE DELETED", "warning");
                }}
                hitSlop={10}
              >
                <MaterialCommunityIcons name="trash-can-outline" size={20} color={COLORS.error} />
              </Pressable>
            </View>
          )}
        />
      )}

      <Pressable
        testID="fab-new-zone"
        onPress={openSheet}
        style={({ pressed }) => [styles.fab, { bottom: insets.bottom + SPACING.lg, opacity: pressed ? 0.85 : 1 }]}
      >
        <MaterialCommunityIcons name="map-marker-plus" size={26} color={COLORS.onSurfaceInverse} />
      </Pressable>

      <BottomSheet
        ref={sheetRef}
        index={-1}
        snapPoints={["48%"]}
        enablePanDownToClose
        backgroundStyle={styles.sheetBg}
        handleIndicatorStyle={{ backgroundColor: COLORS.border }}
        keyboardBehavior="interactive"
        android_keyboardInputMode="adjustResize"
      >
        <BottomSheetView style={[styles.sheet, { paddingBottom: insets.bottom + SPACING.lg }]}>
          <Display size={FONT_SIZE.xl} weight="bold" style={{ letterSpacing: 1.5 }}>
            SAVE OPERATIONAL ZONE
          </Display>

          <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary} weight="bold" style={{ marginTop: SPACING.md }}>
            ZONE NAME
          </Mono>
          <TextInput
            testID="zone-name-input"
            value={name}
            onChangeText={setName}
            placeholder="e.g. HOME BASE"
            placeholderTextColor={COLORS.onSurfaceSecondary}
            style={styles.input}
            maxLength={40}
          />

          <View style={styles.coordBox}>
            <View style={{ flex: 1 }}>
              <Mono size={10} color={COLORS.onSurfaceSecondary}>COORDINATE</Mono>
              <Mono size={FONT_SIZE.base} color={coord ? COLORS.brand : COLORS.onSurfaceSecondary}>
                {locating ? "ACQUIRING FIX..." : formatCoord(coord)}
              </Mono>
            </View>
            <Pressable testID="zone-refresh-gps" onPress={refreshGps} style={styles.gpsBtn}>
              <MaterialCommunityIcons name="crosshairs-gps" size={18} color={COLORS.brand} />
            </Pressable>
          </View>

          <TacticalButton
            testID="zone-save"
            label="SAVE ZONE"
            onPress={save}
            style={{ marginTop: SPACING.lg }}
          />
        </BottomSheetView>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surface },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", padding: SPACING.xl, overflow: "hidden" },
  emptyTint: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(13,17,23,0.85)" },
  zoneCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    backgroundColor: COLORS.surfaceSecondary,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  zoneIcon: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.brandTertiary,
    alignItems: "center",
    justifyContent: "center",
  },
  fab: {
    position: "absolute",
    right: SPACING.lg,
    width: 56,
    height: 56,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.brand,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: COLORS.brand,
    shadowOpacity: 0.5,
    shadowRadius: 8,
    elevation: 6,
  },
  sheetBg: { backgroundColor: COLORS.surfaceSecondary, borderWidth: 1, borderColor: COLORS.border },
  sheet: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.sm },
  input: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.md,
    height: 48,
    marginTop: SPACING.sm,
    color: COLORS.onSurface,
    fontFamily: FONT.mono,
    fontSize: FONT_SIZE.base,
  },
  coordBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    padding: SPACING.md,
    marginTop: SPACING.md,
  },
  gpsBtn: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
  },
});
