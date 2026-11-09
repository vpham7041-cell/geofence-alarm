import React from "react";
import { Tabs } from "expo-router";
import { Platform, StyleSheet, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS, FONT, SPACING } from "@/src/theme/tokens";

type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

function TabIcon({
  name,
  color,
  focused,
}: {
  name: IconName;
  color: string;
  focused: boolean;
}) {
  return (
    <View style={styles.iconWrap}>
      {focused && <View style={styles.activeBar} />}
      <MaterialCommunityIcons name={name} size={24} color={color} />
    </View>
  );
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: COLORS.brand,
        tabBarInactiveTintColor: COLORS.onSurfaceSecondary,
        tabBarStyle: {
          backgroundColor: COLORS.surfaceSecondary,
          borderTopWidth: 1,
          borderTopColor: COLORS.border,
          height: 58 + insets.bottom,
          paddingTop: SPACING.sm,
          paddingBottom: insets.bottom || SPACING.sm,
        },
        tabBarLabelStyle: {
          fontFamily: FONT.mono,
          fontSize: 10,
          letterSpacing: 1,
        },
      }}
    >
      <Tabs.Screen
        name="ops"
        options={{
          title: "OPS",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name="crosshairs-gps" color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="timers"
        options={{
          title: "TIMERS",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name="timer-outline" color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="zones"
        options={{
          title: "ZONES",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name="map-marker-radius" color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="telemetry"
        options={{
          title: "LOGS",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name="console-line" color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: "CONFIG",
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name="cog-outline" color={color} focused={focused} />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconWrap: { alignItems: "center", justifyContent: "center" },
  activeBar: {
    position: "absolute",
    top: -SPACING.sm,
    width: 24,
    height: 2,
    backgroundColor: COLORS.brand,
  },
});
