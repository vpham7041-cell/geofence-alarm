import React, { useEffect, useState } from "react";
import { Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS, FONT_SIZE, RADIUS, SPACING } from "@/src/theme/tokens";
import { useAlarms } from "@/src/context/AlarmContext";
import { useToast } from "@/src/context/ToastContext";
import ScreenHeader from "@/src/components/ScreenHeader";
import LockCountdown from "@/src/components/LockCountdown";
import { isMorningLockActive } from "@/src/utils/containment";
import { Display, Mono, StatusDot } from "@/src/components/ui";

// Guard time-lock picks (hours). Extend-only, like the alarm commitment locks.
const GUARD_LOCK_PICKS = [
  { label: "2H", hours: 2 },
  { label: "6H", hours: 6 },
  { label: "12H", hours: 12 },
  { label: "1 DAY", hours: 24 },
  { label: "3 DAYS", hours: 72 },
  { label: "1 WEEK", hours: 168 },
];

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
    morningAlarms,
    lightAlertId,
    containmentAlertId,
    uninstallGuardActive,
    guardLockUntil,
    turnOnUninstallGuard,
    lockUninstallGuard,
    turnOffUninstallGuard,
  } = useAlarms();
  const toast = useToast();
  const [confirmPurge, setConfirmPurge] = useState(false);
  // 1s ticker so the guard's blocked state tracks lock deadlines live.
  const [nowTs, setNowTs] = useState(Date.now());
  useEffect(() => {
    const iv = setInterval(() => setNowTs(Date.now()), 1000);
    return () => clearInterval(iv);
  }, []);

  // ---- uninstall guard status ----
  const guardLocked = !!guardLockUntil && guardLockUntil > nowTs;
  const guardRinging = !!lightAlertId || !!containmentAlertId;
  const guardAlarmLocked =
    alarms.some((a) => a.locked && (a.lockUntil ?? 0) > nowTs) ||
    morningAlarms.some((m) => isMorningLockActive(m));
  const guardOffBlocked = guardLocked || guardRinging || guardAlarmLocked;
  const guardOffReason = guardLocked
    ? "LOCKED — the guard can't be turned off until the timer runs out."
    : guardRinging
      ? "AN ALARM IS RINGING — dismiss it first."
      : guardAlarmLocked
        ? "AN ALARM LOCK IS RUNNING — it has to finish or be dismissed first."
        : null;
  const guardColor = uninstallGuardActive ? COLORS.brand : COLORS.onSurfaceSecondary;
  const guardLabel = !uninstallGuardActive ? "OFF" : guardLocked ? "ON — LOCKED" : "ON";

  const handleGuardOn = async (lockHours?: number) => {
    const ok = await turnOnUninstallGuard(lockHours);
    toast(
      ok ? "GUARD — TAP ACTIVATE ON THE SYSTEM SCREEN" : "GUARD UNAVAILABLE IN THIS BUILD",
      ok ? "success" : "error",
    );
  };

  const handleGuardOff = async () => {
    const ok = await turnOffUninstallGuard();
    toast(ok ? "UNINSTALL GUARD OFF" : "GUARD CANNOT BE TURNED OFF NOW", ok ? "success" : "error");
  };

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

        {/* uninstall guard */}
        <Group title="UNINSTALL GUARD">
          <View style={styles.rowBetween}>
            <View style={styles.rowGap}>
              <StatusDot color={guardColor} />
              <Mono color={guardColor} weight="bold">{guardLabel}</Mono>
            </View>
            {uninstallGuardActive && guardLocked && guardLockUntil ? (
              <LockCountdown until={guardLockUntil} size={FONT_SIZE.sm} />
            ) : null}
          </View>
          <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>
            While ON, this app can't be uninstalled. While an alarm or lock is running, the guard can't be turned off.
          </Mono>
          {!uninstallGuardActive ? (
            <>
              <Pressable testID="settings-guard-on" onPress={() => handleGuardOn()} style={styles.guardBtn}>
                <MaterialCommunityIcons name="shield-lock-outline" size={18} color={COLORS.brand} />
                <Mono color={COLORS.brand} weight="bold">TURN ON GUARD</Mono>
              </Pressable>
              <Mono size={10} color={COLORS.onSurfaceSecondary}>
                TURN ON + LOCK FOR — while locked, the guard can't be turned off at all:
              </Mono>
              <View style={styles.pickRow}>
                {GUARD_LOCK_PICKS.map((p) => (
                  <Pressable
                    key={p.hours}
                    testID={`settings-guard-on-lock-${p.hours}`}
                    onPress={() => handleGuardOn(p.hours)}
                    style={styles.pickBtn}
                  >
                    <Mono size={FONT_SIZE.sm} color={COLORS.brand}>{p.label}</Mono>
                  </Pressable>
                ))}
              </View>
            </>
          ) : (
            <>
              <Mono size={10} color={COLORS.onSurfaceSecondary}>
                {guardLocked ? "LOCKED — picks below EXTEND the lock:" : "LOCK THE GUARD FOR:"}
              </Mono>
              <View style={styles.pickRow}>
                {GUARD_LOCK_PICKS.map((p) => (
                  <Pressable
                    key={p.hours}
                    testID={`settings-guard-lock-${p.hours}`}
                    onPress={() => lockUninstallGuard(p.hours)}
                    style={styles.pickBtn}
                  >
                    <Mono size={FONT_SIZE.sm} color={COLORS.brand}>{p.label}</Mono>
                  </Pressable>
                ))}
              </View>
              <Pressable
                testID="settings-guard-off"
                onPress={handleGuardOff}
                disabled={guardOffBlocked}
                style={[styles.guardBtn, guardOffBlocked && styles.btnDisabled]}
              >
                <MaterialCommunityIcons
                  name="shield-off-outline"
                  size={18}
                  color={guardOffBlocked ? COLORS.onSurfaceSecondary : COLORS.error}
                />
                <Mono color={guardOffBlocked ? COLORS.onSurfaceSecondary : COLORS.error} weight="bold">
                  TURN OFF GUARD
                </Mono>
              </Pressable>
              {guardOffReason ? (
                <Mono size={FONT_SIZE.sm} color={COLORS.error}>{guardOffReason}</Mono>
              ) : null}
            </>
          )}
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
  guardBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingVertical: SPACING.md,
  },
  btnDisabled: { opacity: 0.4 },
  pickRow: { flexDirection: "row", flexWrap: "wrap", gap: SPACING.sm },
  pickBtn: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
  },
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
