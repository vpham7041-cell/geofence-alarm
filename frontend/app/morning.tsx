import React, { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, View } from "react-native";
import { router } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS, FONT_SIZE, RADIUS, SPACING } from "@/src/theme/tokens";
import SubHeader from "@/src/components/SubHeader";
import { Display, Mono } from "@/src/components/ui";
import LockCountdown from "@/src/components/LockCountdown";
import { useAlarms } from "@/src/context/AlarmContext";
import { useToast } from "@/src/context/ToastContext";
import { formatMorningAlarmScheduledNotice } from "@/src/utils/timeUntil";
import { MorningAlarm, morningWindowLabel, isMorningLockActive } from "@/src/utils/containment";

const DOW = ["S", "M", "T", "W", "T", "F", "S"];

export default function MorningSection() {
  const insets = useSafeAreaInsets();
  const { morningAlarms, toggleMorningAlarm, lightAlertId } = useAlarms();
  const toast = useToast();
  // Re-render periodically so the "locked while active" state stays current.
  const [, setTick] = useState(0);
  useEffect(() => {
    const iv = setInterval(() => setTick((t) => t + 1), 15000);
    return () => clearInterval(iv);
  }, []);

  return (
    <View style={styles.container}>
      <SubHeader title="MORNING ALARM" subtitle="// LIGHT-GATED WAKE-UP" />
      <ScrollView contentContainerStyle={{ padding: SPACING.lg, paddingBottom: insets.bottom + 110, gap: SPACING.md }} showsVerticalScrollIndicator={false}>
        <Pressable
          testID="open-morning-settings"
          onPress={() => router.push("/morning-settings")}
          style={({ pressed }) => [styles.calBtn, { opacity: pressed ? 0.8 : 1 }]}
        >
          <View style={styles.rowGap}>
            <MaterialCommunityIcons name="tune-variant" size={18} color={COLORS.brand} />
            <Mono size={FONT_SIZE.sm} color={COLORS.brand} weight="bold">LIGHT CALIBRATION</Mono>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={20} color={COLORS.onSurfaceSecondary} />
        </Pressable>

        {morningAlarms.length === 0 ? (
          <View style={styles.empty}>
            <MaterialCommunityIcons name="weather-sunset-up" size={52} color={COLORS.brand} />
            <Display size={FONT_SIZE.lg} weight="semi" style={{ marginTop: SPACING.md }}>NO MORNING ALARMS</Display>
            <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary} style={{ textAlign: "center", marginTop: SPACING.xs }}>
              ADD AN ALARM THAT SOUNDS IF THE ROOM GOES DARK DURING A WINDOW.
            </Mono>
          </View>
        ) : (
          morningAlarms.map((m) => (
            <MorningRow key={m.id} alarm={m} ringing={lightAlertId === m.id} lockActive={isMorningLockActive(m)} onToggle={(v) => { Haptics.selectionAsync().catch(() => {}); toggleMorningAlarm(m.id, v); if (v) { toast(formatMorningAlarmScheduledNotice(m), "success", 5000); } else { toast("LIGHT ALARM DISABLED", "warning"); } }} />
          ))
        )}
      </ScrollView>

      <Pressable
        testID="add-morning-alarm"
        onPress={() => router.push("/morning-alarm-editor")}
        style={[styles.fab, { bottom: insets.bottom + SPACING.lg }]}
      >
        <MaterialCommunityIcons name="plus" size={28} color={COLORS.onSurfaceInverse} />
      </Pressable>
    </View>
  );
}

function MorningRow({ alarm, ringing, lockActive, onToggle }: { alarm: MorningAlarm; ringing: boolean; lockActive: boolean; onToggle: (v: boolean) => void }) {
  return (
    <Pressable
      testID={`morning-card-${alarm.id}`}
      onPress={() => router.push({ pathname: "/morning-alarm-editor", params: { id: alarm.id } })}
      style={[styles.card, ringing && { borderColor: COLORS.error }]}
    >
      <View style={styles.cardTop}>
        <Display size={FONT_SIZE["2xl"]} weight="bold" color={alarm.enabled ? COLORS.brand : COLORS.onSurfaceSecondary}>
          {morningWindowLabel(alarm)}
        </Display>
        <Switch
          testID={`morning-toggle-${alarm.id}`}
          value={alarm.enabled}
          disabled={lockActive}
          onValueChange={onToggle}
          trackColor={{ false: COLORS.surfaceTertiary, true: COLORS.brandTertiary }}
          thumbColor={alarm.enabled ? COLORS.brand : COLORS.onSurfaceSecondary}
        />
      </View>
      <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>
        {(alarm.label || "MORNING ALARM").toUpperCase()}
      </Mono>
      <View style={styles.metaRow}>
        <View style={styles.daysRow}>
          {DOW.map((d, i) => (
            <Mono key={i} size={10} weight="bold" color={alarm.repeatDays.includes(i) ? COLORS.brand : COLORS.surfaceTertiary}>{d}</Mono>
          ))}
          {alarm.repeatDays.length === 0 && <Mono size={10} color={COLORS.onSurfaceSecondary}>EVERY DAY</Mono>}
        </View>
        <View style={styles.rowGap}>
          <View style={[styles.badge, { borderColor: lockActive ? COLORS.error : COLORS.border }]}>
            <MaterialCommunityIcons name={lockActive ? "lock" : "lock-clock"} size={12} color={lockActive ? COLORS.error : COLORS.onSurfaceSecondary} />
            <Mono size={10} color={lockActive ? COLORS.error : COLORS.onSurfaceSecondary} weight="bold">{lockActive ? "LOCKED" : "LOCKS IN WINDOW"}</Mono>
          </View>
          {lockActive && !!alarm.lockUntil && alarm.lockUntil > Date.now() && (
            <LockCountdown until={alarm.lockUntil} size={10} color={COLORS.error} />
          )}
          <View style={styles.badge}>
            <MaterialCommunityIcons name="lightbulb-on" size={12} color={COLORS.warning} />
            <Mono size={10} color={COLORS.warning} weight="bold">KEEP LIT</Mono>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surface },
  calBtn: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, paddingHorizontal: SPACING.lg, paddingVertical: SPACING.md },
  rowGap: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, flexWrap: "wrap" },
  empty: { alignItems: "center", paddingVertical: SPACING.xl * 2 },
  card: { backgroundColor: COLORS.surfaceSecondary, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md, padding: SPACING.lg, gap: SPACING.xs },
  cardTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  metaRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: SPACING.sm, marginTop: SPACING.xs },
  daysRow: { flexDirection: "row", gap: SPACING.sm },
  badge: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1, borderColor: COLORS.warning, borderRadius: RADIUS.sm, paddingHorizontal: SPACING.sm, paddingVertical: 2 },
  fab: { position: "absolute", right: SPACING.lg, width: 56, height: 56, borderRadius: 28, backgroundColor: COLORS.brand, alignItems: "center", justifyContent: "center", shadowColor: COLORS.brand, shadowOpacity: 0.4, shadowRadius: 8, elevation: 6 },
});
