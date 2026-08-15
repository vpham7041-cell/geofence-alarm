import React, { useState } from "react";
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS, FONT_SIZE, RADIUS, SPACING } from "@/src/theme/tokens";
import { useAlarms } from "@/src/context/AlarmContext";
import { useToast } from "@/src/context/ToastContext";
import ScreenHeader from "@/src/components/ScreenHeader";
import { Display, Mono, StatusDot } from "@/src/components/ui";

export default function Settings() {
  const insets = useSafeAreaInsets();
  const {
    alarms,
    zones,
    logs,
    permission,
    canAskAgain,
    requestPermission,
    deleteAlarm,
    deleteZone,
    clearLogs,
    persistentStatus,
    setPersistentStatus,
  } = useAlarms();
  const toast = useToast();
  const [confirmPurge, setConfirmPurge] = useState(false);

  const granted = permission === "granted";
  const permColor = granted ? COLORS.brand : permission === "denied" ? COLORS.error : COLORS.warning;
  const permLabel = granted ? "AUTHORIZED" : permission === "denied" ? "DENIED" : "PENDING";

  const handlePerm = async () => {
    if (permission === "denied" && !canAskAgain) {
      Linking.openSettings();
      return;
    }
    const ok = await requestPermission();
    toast(ok ? "LOCATION AUTHORIZED" : "LOCATION DENIED", ok ? "success" : "error");
  };

  const purge = async () => {
    if (!confirmPurge) {
      setConfirmPurge(true);
      setTimeout(() => setConfirmPurge(false), 3000);
      return;
    }
    for (const a of alarms) await deleteAlarm(a.id);
    for (const z of zones) deleteZone(z.id);
    clearLogs();
    setConfirmPurge(false);
    toast("ALL DATA PURGED", "warning");
  };

  return (
    <View style={styles.container}>
      <ScreenHeader title="CONFIGURATION" subtitle="SYSTEM PARAMETERS" statusLabel="CONFIG" />
      <ScrollView
        contentContainerStyle={{ padding: SPACING.lg, paddingBottom: insets.bottom + SPACING.xl, gap: SPACING.xl }}
        showsVerticalScrollIndicator={false}
      >
        {/* permission */}
        <Group title="LOCATION AUTHORIZATION">
          <View style={styles.rowBetween}>
            <View style={styles.rowGap}>
              <StatusDot color={permColor} />
              <Mono color={permColor} weight="bold">{permLabel}</Mono>
            </View>
            <Pressable testID="settings-permission-btn" onPress={handlePerm} style={styles.smallBtn}>
              <Mono size={FONT_SIZE.sm} color={COLORS.brand}>
                {permission === "denied" && !canAskAgain ? "OPEN SETTINGS" : granted ? "RE-CHECK" : "GRANT ACCESS"}
              </Mono>
            </Pressable>
          </View>
          <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary} style={{ marginTop: SPACING.sm }}>
            Location is tracked ONLY while a geofence alarm is armed — decoupled from the app loop to maximize battery efficiency.
          </Mono>
        </Group>

        {/* system */}
        <Group title="OPERATIONAL FOOTPRINT">
          <ToggleRow
            icon="bell-ring-outline"
            label="PERSISTENT NOTIFICATION"
            hint="Keeps an un-dismissible status card so alarms fire even when the app is closed"
            value={persistentStatus}
            onValueChange={setPersistentStatus}
          />
          <InfoRow icon="battery-charging-medium" label="DYNAMIC TRACKING" value="ON-DEMAND" />
          <InfoRow icon="lock-outline" label="COMMITMENT LOCKOUT" value="ARRIVE / DEPART" />
        </Group>

        {/* data */}
        <Group title="DATA STORE">
          <InfoRow icon="alarm" label="ALARMS" value={`${alarms.length}`} />
          <InfoRow icon="map-marker-radius" label="SAVED ZONES" value={`${zones.length}`} />
          <InfoRow icon="console-line" label="LOG EVENTS" value={`${logs.length}`} />
          <Pressable
            testID="settings-purge"
            onPress={purge}
            style={[styles.purge, confirmPurge && { borderColor: COLORS.error, backgroundColor: "rgba(255,59,59,0.12)" }]}
          >
            <MaterialCommunityIcons name="alert-octagon-outline" size={18} color={COLORS.error} />
            <Mono color={COLORS.error} weight="bold">
              {confirmPurge ? "TAP AGAIN TO CONFIRM PURGE" : "PURGE ALL DATA"}
            </Mono>
          </Pressable>
        </Group>

        {/* about */}
        <Group title="ABOUT">
          <InfoRow icon="information-outline" label="BUILD" value="ALARM-MANAGER v2.3" />
          <InfoRow icon="shield-lock-outline" label="STORAGE" value="LOCAL / ON-DEVICE" />
          <Mono size={FONT_SIZE.sm} color={COLORS.warning} style={{ marginTop: SPACING.sm }}>
            {"⚠ Background geofencing & un-dismissible notifications require a native build — not available in Expo Go / preview."}
          </Mono>
        </Group>
      </ScrollView>
    </View>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: SPACING.sm }}>
      <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary} weight="bold" style={{ letterSpacing: 1.5 }}>
        {title}
      </Mono>
      <View style={styles.group}>{children}</View>
    </View>
  );
}

function ToggleRow({
  icon,
  label,
  hint,
  value,
  onValueChange,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  label: string;
  hint: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
}) {
  return (
    <View style={{ gap: SPACING.xs }}>
      <View style={styles.infoRow}>
        <MaterialCommunityIcons name={icon} size={18} color={COLORS.brand} />
        <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary} style={{ flex: 1 }}>
          {label}
        </Mono>
        <Switch
          testID="settings-persistent-toggle"
          value={value}
          onValueChange={onValueChange}
          trackColor={{ false: COLORS.surfaceTertiary, true: COLORS.brandTertiary }}
          thumbColor={value ? COLORS.brand : COLORS.onSurfaceSecondary}
        />
      </View>
      <Mono size={10} color={COLORS.onSurfaceSecondary}>{hint}</Mono>
    </View>
  );
}

function InfoRow({
  icon,
  label,
  value,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.infoRow}>
      <MaterialCommunityIcons name={icon} size={18} color={COLORS.brand} />
      <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary} style={{ flex: 1 }}>
        {label}
      </Mono>
      <Display size={FONT_SIZE.base} weight="semi" color={COLORS.onSurface}>
        {value}
      </Display>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surface },
  group: {
    backgroundColor: COLORS.surfaceSecondary,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  rowGap: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  smallBtn: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
  infoRow: { flexDirection: "row", alignItems: "center", gap: SPACING.md },
  purge: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingVertical: SPACING.md,
    marginTop: SPACING.sm,
  },
});
