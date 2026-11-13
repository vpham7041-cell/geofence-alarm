import React from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ImageBackground } from "expo-image";
import { COLORS, FONT_SIZE, IMAGES, RADIUS, SPACING } from "@/src/theme/tokens";
import ScreenHeader from "@/src/components/ScreenHeader";
import { Display, Mono } from "@/src/components/ui";

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

export default function Hub() {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.container}>
      <ScreenHeader
        title="ALARM-MANAGER"
        subtitle="// SELECT MODULE"
        statusColor={COLORS.brand}
        statusLabel="ONLINE"
      />
      <ScrollView
        contentContainerStyle={{ padding: SPACING.lg, paddingBottom: insets.bottom + SPACING.xl, gap: SPACING.lg }}
        showsVerticalScrollIndicator={false}
      >
        <ModuleCard
          testID="hub-stopwatch"
          icon="timer-outline"
          title="STOPWATCH"
          subtitle="PRECISION TIMING & LAP TRACKING"
          texture={IMAGES.topoTexture}
          onPress={() => router.push("/stopwatch")}
        />
        <ModuleCard
          testID="hub-geofence"
          icon="map-marker-radius"
          title="GEOFENCE ALARM"
          subtitle="LOCATION-GATED ALARMS & STAY-IN-ZONE"
          texture={IMAGES.mapBackdrop}
          onPress={() => router.push("/ops")}
      />
          <ModuleCard
          testID="hub-morning"
          icon="weather-sunset-up"
          title="MORNING ALARM"
          subtitle="WAKE-UP ROUTINES & LIGHT DISMISS"
          texture={IMAGES.radarTexture}
          onPress={() => router.push("/morning")}
        />
      </ScrollView>
    </View>
  );
}

function ModuleCard({
  testID,
  icon,
  title,
  subtitle,
  texture,
  onPress,
}: {
  testID: string;
  icon: IconName;
  title: string;
  subtitle: string;
  texture: string;
  onPress: () => void;
}) {
  return (
    <Pressable testID={testID} onPress={onPress} style={({ pressed }) => [{ opacity: pressed ? 0.9 : 1 }]}>
      <ImageBackground source={{ uri: texture }} style={styles.card} contentFit="cover" imageStyle={{ borderRadius: RADIUS.md }}>
        <View style={styles.tint} />
        <View style={styles.cardTop}>
          <View style={styles.iconBox}>
            <MaterialCommunityIcons name={icon} size={30} color={COLORS.brand} />
          </View>
          <MaterialCommunityIcons name="chevron-right" size={26} color={COLORS.onSurfaceSecondary} />
        </View>
        <View style={{ gap: 4 }}>
          <Display size={FONT_SIZE["2xl"]} weight="bold" color={COLORS.onSurface} style={{ letterSpacing: 1.5 }}>
            {title}
          </Display>
          <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>
            {subtitle}
          </Mono>
        </View>
      </ImageBackground>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surface },
  card: {
    minHeight: 170,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    justifyContent: "space-between",
    overflow: "hidden",
  },
  tint: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(13,17,23,0.8)", borderRadius: RADIUS.md },
  cardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  iconBox: {
    width: 56,
    height: 56,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.brand,
    backgroundColor: "rgba(0,255,102,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
});
