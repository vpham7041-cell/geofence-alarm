import React, { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from "react-native";
import Slider from "@react-native-community/slider";
import { router, useLocalSearchParams } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS, FONT, FONT_SIZE, RADIUS, SPACING } from "@/src/theme/tokens";
import SubHeader from "@/src/components/SubHeader";
import LockCountdown from "@/src/components/LockCountdown";
import { Display, Mono, TacticalButton } from "@/src/components/ui";
import { useAlarms } from "@/src/context/AlarmContext";
import { useToast } from "@/src/context/ToastContext";
import { pickCustomSound } from "@/src/utils/customSound";

const pad = (n: number) => `${n}`.padStart(2, "0");
const DOW = ["S", "M", "T", "W", "T", "F", "S"];

export default function MorningAlarmEditor() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string }>();
  const { morningAlarms, addMorningAlarm, updateMorningAlarm, deleteMorningAlarm } = useAlarms();
  const toast = useToast();

  const editing = useMemo(() => morningAlarms.find((m) => m.id === params.id), [morningAlarms, params.id]);

  const [label, setLabel] = useState(editing?.label ?? "");
  const [startHour, setStartHour] = useState(editing?.startHour ?? 6);
  const [startMinute, setStartMinute] = useState(editing?.startMinute ?? 30);
  const [endHour, setEndHour] = useState(editing?.endHour ?? 7);
  const [endMinute, setEndMinute] = useState(editing?.endMinute ?? 0);
  const [days, setDays] = useState<number[]>(editing?.repeatDays ?? []);
  const [customSoundUri, setCustomSoundUri] = useState<string | undefined>(editing?.customSoundUri);
  const [customSoundName, setCustomSoundName] = useState<string | undefined>(editing?.customSoundName);

  const wasLocked = !!editing?.locked;
  const remainingMs = wasLocked ? Math.max(0, (editing?.lockUntil ?? 0) - Date.now()) : 0;
  const remainingHoursMin = Math.min(720, Math.max(60, Math.ceil(remainingMs / 3600000) * 60));
  const [locked, setLocked] = useState(wasLocked);
  const [lockLead, setLockLead] = useState(wasLocked ? remainingHoursMin : editing?.lockLeadMinutes ?? 120);
  const lockMin = wasLocked ? remainingHoursMin : 60;
  const sliderLead = Math.max(lockLead, lockMin);
  const lockHours = Math.round(sliderLead / 60);

  const bump = (fn: () => void) => { Haptics.selectionAsync().catch(() => {}); fn(); };
  const toggleDay = (d: number) => setDays((p) => (p.includes(d) ? p.filter((x) => x !== d) : [...p, d].sort()));

  const pickSound = async () => {
    const r = await pickCustomSound();
    if (r) {
      setCustomSoundUri(r.uri);
      setCustomSoundName(r.name);
      toast(`SOUND: ${r.name.toUpperCase()}`, "success");
    } else {
      toast("NO SOUND SELECTED", "info");
    }
  };
  const clearSound = () => {
    setCustomSoundUri(undefined);
    setCustomSoundName(undefined);
    toast("DEFAULT ALARM SOUND", "info");
  };

  const save = async () => {
    // Locked alarms are immutable — only the lock timer may be extended.
    if (editing && wasLocked) {
      const chosen = Math.max(lockLead, lockMin);
      const newUntil = Math.max(editing.lockUntil ?? 0, Date.now() + chosen * 60000);
      await updateMorningAlarm(editing.id, { lockLeadMinutes: chosen, lockUntil: newUntil });
      toast("LOCK EXTENDED — ALARM STILL LOCKED", "warning");
      router.back();
      return;
    }
    if (endHour * 60 + endMinute <= startHour * 60 + startMinute) {
      toast("WINDOW END MUST BE AFTER START", "error");
      return;
    }
    const payload = {
      label: label.trim(),
      startHour, startMinute, endHour, endMinute,
      repeatDays: days,
      enabled: true,
      customSoundUri,
      customSoundName,
      locked,
      lockLeadMinutes: locked ? sliderLead : 0,
      lockUntil: locked ? Date.now() + sliderLead * 60000 : undefined,
    };
    if (editing) {
      await updateMorningAlarm(editing.id, payload);
      toast("MORNING ALARM UPDATED", "success");
    } else {
      await addMorningAlarm(payload);
      toast("MORNING ALARM SET", "success");
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    router.back();
  };

  const remove = async () => {
    if (!editing) return;
    await deleteMorningAlarm(editing.id);
    toast("MORNING ALARM DELETED", "warning");
    router.back();
  };

  return (
    <View style={styles.container}>
      <SubHeader title={editing ? "EDIT MORNING" : "NEW MORNING"} subtitle="// LIGHTS-ON WINDOW" />
      <ScrollView contentContainerStyle={{ padding: SPACING.lg, paddingBottom: insets.bottom + 120, gap: SPACING.xl }} showsVerticalScrollIndicator={false}>
        {wasLocked && (
          <View style={styles.lockedBanner} testID="morning-locked-banner">
            <MaterialCommunityIcons name="lock" size={18} color={COLORS.error} />
            <Mono size={FONT_SIZE.sm} color={COLORS.error} style={{ flex: 1 }}>
              THIS ALARM IS LOCKED. FIELDS ARE FROZEN UNTIL THE LOCK TIMER RUNS OUT. YOU MAY ONLY EXTEND THE LOCK.
            </Mono>
          </View>
        )}

        <View pointerEvents={wasLocked ? "none" : "auto"} style={[styles.editGroup, wasLocked && styles.frozen]}>
          <Section label="LIGHTS-ON WINDOW">
            <View style={styles.windowRow}>
              <TimeBlock title="FROM" testPrefix="start" hour={startHour} minute={startMinute}
                onHour={(h) => bump(() => setStartHour(h))} onMinute={(m) => bump(() => setStartMinute(m))} />
              <MaterialCommunityIcons name="arrow-right" size={20} color={COLORS.onSurfaceSecondary} />
              <TimeBlock title="TO" testPrefix="end" hour={endHour} minute={endMinute}
                onHour={(h) => bump(() => setEndHour(h))} onMinute={(m) => bump(() => setEndMinute(m))} />
            </View>
            <Mono size={10} color={COLORS.onSurfaceSecondary}>
              {"// THE ROOM MUST STAY LIT THE WHOLE WINDOW — IF IT GOES DARK THE ALARM SOUNDS"}
            </Mono>
          </Section>

          <Section label="REPEAT">
            <View style={styles.daysRow}>
              {DOW.map((d, i) => (
                <Pressable key={i} testID={`day-${i}`} onPress={() => bump(() => toggleDay(i))}
                  style={[styles.day, days.includes(i) && styles.dayOn]}>
                  <Mono size={FONT_SIZE.sm} weight="bold" color={days.includes(i) ? COLORS.onSurfaceInverse : COLORS.onSurfaceSecondary}>{d}</Mono>
                </Pressable>
              ))}
            </View>
            <Mono size={10} color={COLORS.onSurfaceSecondary}>{days.length === 0 ? "// EVERY DAY" : "// SELECTED DAYS ONLY"}</Mono>
          </Section>

          <Section label="LABEL">
            <TextInput
              testID="morning-label"
              value={label}
              onChangeText={setLabel}
              placeholder="e.g. STAY UP FOR WORK"
              placeholderTextColor={COLORS.onSurfaceSecondary}
              style={styles.input}
            />
          </Section>

          <Section label="CUSTOM SOUND">
            <View style={styles.soundRow}>
              <View style={[styles.rowGap, { flex: 1, marginRight: SPACING.sm }]}>
                <MaterialCommunityIcons name={customSoundUri ? "music-note" : "music-note-off"} size={18} color={customSoundUri ? COLORS.brand : COLORS.onSurfaceSecondary} />
                <Mono size={FONT_SIZE.sm} color={COLORS.onSurface} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {customSoundName ? customSoundName.toUpperCase() : "DEFAULT ALARM TONE"}
                </Mono>
              </View>
              <View style={styles.rowGap}>
                {customSoundUri && (
                  <Pressable testID="morning-clear-sound" onPress={clearSound} hitSlop={8}>
                    <MaterialCommunityIcons name="close-circle-outline" size={20} color={COLORS.error} />
                  </Pressable>
                )}
                <Pressable testID="morning-pick-sound" onPress={pickSound} style={styles.actionChip}>
                  <MaterialCommunityIcons name="folder-music-outline" size={16} color={COLORS.brand} />
                  <Mono size={FONT_SIZE.sm} color={COLORS.onSurface}>PICK</Mono>
                </Pressable>
              </View>
            </View>
            <Mono size={10} color={COLORS.onSurfaceSecondary}>
              {"// PICK ANY AUDIO FILE FROM YOUR DEVICE · PLAYS WHEN THE ROOM GOES DARK"}
            </Mono>
          </Section>
        </View>

        <Section label="COMMITMENT LOCK">
          <View style={styles.soundRow}>
            <View style={styles.rowGap}>
              <MaterialCommunityIcons name={locked ? "lock" : "lock-open-variant"} size={18} color={locked ? COLORS.error : COLORS.brand} />
              <Mono color={COLORS.onSurface}>{wasLocked ? "LOCKED — CANNOT UNDO" : "LOCK THIS ALARM"}</Mono>
            </View>
            <Switch
              testID="morning-lock-toggle"
              value={locked}
              disabled={wasLocked}
              onValueChange={setLocked}
              trackColor={{ false: COLORS.surfaceTertiary, true: "#5a1a1a" }}
              thumbColor={locked ? COLORS.error : COLORS.onSurfaceSecondary}
            />
          </View>

          {wasLocked && !!editing?.lockUntil && (
            <View style={styles.countdownBox} testID="morning-lock-countdown">
              <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>UNLOCKS IN</Mono>
              <LockCountdown until={editing.lockUntil} size={FONT_SIZE["3xl"]} color={COLORS.error} />
            </View>
          )}

          {locked && (
            <View style={{ gap: SPACING.sm }}>
              <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>{wasLocked ? "EXTEND LOCK DURATION" : "LOCK DURATION"}</Mono>
              <View style={styles.radiusRow}>
                <Display testID="morning-lock-lead" size={FONT_SIZE["3xl"]} weight="bold" color={COLORS.error}>{lockHours}</Display>
                <Mono size={FONT_SIZE.lg} color={COLORS.onSurfaceSecondary} style={{ marginBottom: 6 }}>{lockHours === 1 ? "HOUR" : "HOURS"} LOCKED</Mono>
              </View>
              <Slider
                testID="morning-lock-slider"
                minimumValue={lockMin}
                maximumValue={720}
                step={60}
                value={sliderLead}
                onValueChange={(v) => { setLockLead(v); Haptics.selectionAsync().catch(() => {}); }}
                minimumTrackTintColor={COLORS.error}
                maximumTrackTintColor={COLORS.surfaceTertiary}
                thumbTintColor={COLORS.error}
              />
            </View>
          )}
          <Mono size={10} color={COLORS.error}>
            {wasLocked
              ? "This alarm is locked: it can't be disabled, deleted, edited, or shortened. It unlocks when the timer above runs out. You may only EXTEND the lock."
              : "Once saved with lock ON you cannot unlock, shorten, disable, edit, or delete it until the timer runs out."}
          </Mono>
        </Section>

        {editing && !wasLocked && (
          <Pressable testID="morning-delete" onPress={remove} style={styles.deleteBtn}>
            <MaterialCommunityIcons name="trash-can-outline" size={18} color={COLORS.error} />
            <Mono size={FONT_SIZE.sm} color={COLORS.error} weight="bold">DELETE ALARM</Mono>
          </Pressable>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + SPACING.md }]}>
        <TacticalButton testID="morning-save" label={wasLocked ? "EXTEND LOCK" : editing ? "UPDATE ALARM" : "SET ALARM"} onPress={save} />
      </View>
    </View>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: SPACING.sm }}>
      <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary} weight="bold">{label}</Mono>
      {children}
    </View>
  );
}

function TimeBlock({ title, testPrefix, hour, minute, onHour, onMinute }: {
  title: string; testPrefix: string; hour: number; minute: number; onHour: (h: number) => void; onMinute: (m: number) => void;
}) {
  return (
    <View style={{ alignItems: "center", gap: 4 }}>
      <Mono size={10} color={COLORS.onSurfaceSecondary}>{title}</Mono>
      <View style={styles.timeBlock}>
        <Col testID={`${testPrefix}-hour`} value={pad(hour)} onUp={() => onHour((hour + 1) % 24)} onDown={() => onHour((hour + 23) % 24)} />
        <Display size={FONT_SIZE.xl} weight="bold" color={COLORS.onSurfaceSecondary}>:</Display>
        <Col testID={`${testPrefix}-min`} value={pad(minute)} onUp={() => onMinute((minute + 1) % 60)} onDown={() => onMinute((minute + 59) % 60)} />
      </View>
    </View>
  );
}

function Col({ testID, value, onUp, onDown }: { testID: string; value: string; onUp: () => void; onDown: () => void }) {
  return (
    <View style={{ alignItems: "center" }}>
      <Pressable testID={`${testID}-up`} onPress={onUp} hitSlop={8}><MaterialCommunityIcons name="chevron-up" size={22} color={COLORS.brand} /></Pressable>
      <Display testID={`${testID}-value`} size={FONT_SIZE["2xl"]} weight="bold" color={COLORS.onSurface}>{value}</Display>
      <Pressable testID={`${testID}-down`} onPress={onDown} hitSlop={8}><MaterialCommunityIcons name="chevron-down" size={22} color={COLORS.brand} /></Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surface },
  editGroup: { gap: SPACING.xl },
  frozen: { opacity: 0.4 },
  lockedBanner: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, backgroundColor: "#2a0f0f", borderWidth: 1, borderColor: COLORS.error, borderRadius: RADIUS.sm, paddingHorizontal: SPACING.md, paddingVertical: SPACING.md },
  countdownBox: { alignItems: "center", gap: 2, backgroundColor: "#1a0d0d", borderWidth: 1, borderColor: COLORS.error, borderRadius: RADIUS.sm, paddingVertical: SPACING.md, paddingHorizontal: SPACING.md },
  windowRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACING.sm },
  timeBlock: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm },
  daysRow: { flexDirection: "row", justifyContent: "space-between" },
  day: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: COLORS.border, alignItems: "center", justifyContent: "center" },
  dayOn: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, paddingHorizontal: SPACING.md, paddingVertical: SPACING.md, color: COLORS.onSurface, fontFamily: FONT.mono, fontSize: FONT_SIZE.base },
  soundRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: COLORS.surfaceSecondary, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, paddingHorizontal: SPACING.lg, paddingVertical: SPACING.md },
  rowGap: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, flexWrap: "wrap" },
  actionChip: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, backgroundColor: COLORS.surfaceSecondary },
  radiusRow: { flexDirection: "row", alignItems: "flex-end", gap: SPACING.sm },
  deleteBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: SPACING.sm, borderWidth: 1, borderColor: COLORS.error, borderRadius: RADIUS.sm, paddingVertical: SPACING.md },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: COLORS.surface, borderTopWidth: 1, borderTopColor: COLORS.border, paddingHorizontal: SPACING.lg, paddingTop: SPACING.md },
});
