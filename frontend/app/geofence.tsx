import React from "react";
import { StyleSheet, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { COLORS, FONT_SIZE, SPACING } from "@/src/theme/tokens";
import SubHeader from "@/src/components/SubHeader";
import { Display, Mono } from "@/src/components/ui";

export default function GeofenceSection() {
  return (
    <View style={styles.container}>
      <SubHeader title="GEOFENCE ALARM" subtitle="// LOCATION MODULE" />
      <View style={styles.body}>
        <MaterialCommunityIcons name="map-marker-radius" size={56} color={COLORS.brand} />
        <Display size={FONT_SIZE.xl} weight="semi" style={{ marginTop: SPACING.lg }}>
          GEOFENCE MODULE
        </Display>
        <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary} style={{ textAlign: "center", marginTop: SPACING.sm }}>
          NO FEATURES WIRED YET.{"\n"}TELL ME WHAT TO BUILD HERE.
        </Mono>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surface },
  body: { flex: 1, alignItems: "center", justifyContent: "center", padding: SPACING.xl },
});
