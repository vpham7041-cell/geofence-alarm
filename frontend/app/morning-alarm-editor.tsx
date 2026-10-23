import React, { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS, FONT, FONT_SIZE, RADIUS, SPACING } from "@/src/theme/tokens";
import SubHeader from "@/src/components/SubHeader";
import LockCountdown from "@/src/components/LockCountdown";
import ClockTimePicker from "@/src/components/ClockTimePicker";
import { Display, Mono, TacticalButton } from "@/src/components/ui";
import { useAlarms } from "@/src/context/AlarmContext";
import { useToast } from "@/src/context/ToastContext";
import { pickCustomSound } from "@/src/utils/customSound";
import NfcDismissPicker from "@/src/components/NfcDismissPicker";
import { isMorningWindowActive, morningWindowEnd } from "@/src/utils/containment";

const pad = (n: number) => `${n}`.padStart(2, "0");
const DOW = ["S", "M", "T", "W", "T", "F", "S"];

function fmt12(hour24: number, minute: number): string {
  const period = hour24 >= 12 ? "PM" : "AM";
  let h = hour24 % 12;
  if (h === 0) h = 12;
  return `${pad(h)}:${pad(minute)} ${period}`;
}

// Wait for persisted alarms to load so the form never initialises empty and
// overwrites a saved alarm on reload / deep link.
export default function MorningAlarmEditorGate() {
  const { loading } = useAlarms();
  return loading ? null : <MorningAlarmEditor />;
}

function MorningAlarmEditor() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string }>();
  const { morningAlarms, addMorningAlarm, updateMorningAlarm, deleteMorningAlarm, nfcChips } = useAlarms();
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
  const [nfcChipId, setNfcChipId] = useState<string | undefined>(editing?.nfcChipId);
  const [picker, setPicker] = useState<null | "start" | "end">(null);

  // Every enabled morning alarm locks itself while its window is running — you
  // can't disable, edit or delete it until the end time passes.
  const lockActive = !!editing && editing.enabled && isMorningWindowActive(editing);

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
    if (lockActive) return;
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
      nfcChipId,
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
        {lockActive && (
          <View style={styles.lockedBanner} testID="morning-locked-banner">
            <MaterialCommunityIcons name="lock" size={18} color={COLORS.error} />
            <View style={{ flex: 1, gap: 4 }}>
              <Mono size={FONT_SIZE.sm} color={COLORS.error}>
                LOCKED — THE WINDOW IS ACTIVE. YOU CAN&apos;T DISABLE, EDIT, OR DELETE THIS ALARM UNTIL IT ENDS.
              </Mono>
              <View style={styles.rowGap}>
                <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>UNLOCKS IN</Mono>
                <LockCountdown until={morningWindowEnd(editing!)} size={FONT_SIZE.lg} color={COLORS.error} />
              </View>
            </View>
          </View>
        )}

        <View style={[styles.editGroup, lockActive && styles.frozen, { pointerEvents: lockActive ? "none" : "auto" }]}>
          <Section label="LIGHTS-ON WINDOW">
            <View style={styles.windowRow}>
              <TimeButton title="FROM" testID="pick-start" value={fmt12(startHour, startMinute)} onPress={() => setPicker("start")} />
              <MaterialCommunityIcons name="arrow-right" size={20} color={COLORS.onSurfaceSecondary} />
              <TimeButton title="TO" testID="pick-end" value={fmt12(endHour, endMinute)} onPress={() => setPicker("end")} />
            </View>
            <Mono size={10} color={COLORS.onSurfaceSecondary}>
              {"// THE ROOM MUST STAY LIT THE WHOLE WINDOW — IF IT GOES DARK THE ALARM SOUNDS"}
            </Mono>
          </Section>

          <Section label="REPEAT">
            <View style={styles.daysRow}>
              {DOW.map((d, i) => (
                <Pressable key={i} testID={`day-${i}`} onPress={() => { Haptics.selectionAsync().catch(() => {}); toggleDay(i); }}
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

          <Section label="NFC DISMISSAL">
            <NfcDismissPicker chips={nfcChips} value={nfcChipId} onChange={setNfcChipId} />
            <Mono size={10} color={COLORS.onSurfaceSecondary}>
              {"// WHEN SET, THE ALARM ONLY STOPS ONCE THE LIGHTS ARE ON *AND* YOU TAP THIS CHIP. THE LIGHT ALARM STILL WORKS NORMALLY."}
            </Mono>
          </Section>

          <Section label="COMMITMENT LOCK">
            <View style={styles.lockInfo}>
              <MaterialCommunityIcons name="lock-clock" size={18} color={COLORS.error} />
              <Mono size={10} color={COLORS.error} style={{ flex: 1 }}>
                {"WHILE THE WINDOW IS RUNNING THIS ALARM LOCKS ITSELF — THE ON/OFF SWITCH GREYS OUT AND YOU CAN'T DISABLE, EDIT OR DELETE IT. KEEP THE LIGHTS ON AND WAIT FOR THE END TIME."}
              </Mono>
            </View>
          </Section>
        </View>

        {editing && !lockActive && (
          <Pressable testID="morning-delete" onPress={remove} style={styles.deleteBtn}>
            <MaterialCommunityIcons name="trash-can-outline" size={18} color={COLORS.error} />
            <Mono size={FONT_SIZE.sm} color={COLORS.error} weight="bold">DELETE ALARM</Mono>
          </Pressable>
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + SPACING.md }]}>
        <TacticalButton testID="morning-save" label={lockActive ? "LOCKED" : editing ? "UPDATE ALARM" : "SET ALARM"} onPress={save} disabled={lockActive} />
      </View>

      <ClockTimePicker
        visible={picker === "start"}
        title="WINDOW START"
        initialHour24={startHour}
        initialMinute={startMinute}
        onCancel={() => setPicker(null)}
        onConfirm={(h, m) => { setStartHour(h); setStartMinute(m); setPicker(null); }}
      />
      <ClockTimePicker
        visible={picker === "end"}
        title="WINDOW END"
        initialHour24={endHour}
        initialMinute={endMinute}
        onCancel={() => setPicker(null)}
        onConfirm={(h, m) => { setEndHour(h); setEndMinute(m); setPicker(null); }}
      />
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

function TimeButton({ title, testID, value, onPress }: { title: string; testID: string; value: string; onPress: () => void }) {
  return (
    <View style={{ alignItems: "center", gap: 4, flex: 1 }}>
      <Mono size={10} color={COLORS.onSurfaceSecondary}>{title}</Mono>
      <Pressable testID={testID} onPress={onPress} style={styles.timeBtn}>
        <Display size={FONT_SIZE["2xl"]} weight="bold" color={COLORS.onSurface}>{value}</Display>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surface },
  editGroup: { gap: SPACING.xl },
  frozen: { opacity: 0.4 },
  lockedBanner: { flexDirection: "row", alignItems: "flex-start", gap: SPACING.sm, backgroundColor: "#2a0f0f", borderWidth: 1, borderColor: COLORS.error, borderRadius: RADIUS.sm, paddingHorizontal: SPACING.md, paddingVertical: SPACING.md },
  windowRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: SPACING.sm },
  timeBtn: { borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md, paddingHorizontal: SPACING.md, paddingVertical: SPACING.md, alignItems: "center", alignSelf: "stretch" },
  daysRow: { flexDirection: "row", justifyContent: "space-between" },
  day: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: COLORS.border, alignItems: "center", justifyContent: "center" },
  dayOn: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, paddingHorizontal: SPACING.md, paddingVertical: SPACING.md, color: COLORS.onSurface, fontFamily: FONT.mono, fontSize: FONT_SIZE.base },
  soundRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: COLORS.surfaceSecondary, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, paddingHorizontal: SPACING.lg, paddingVertical: SPACING.md },
  rowGap: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, flexWrap: "wrap" },
  actionChip: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, backgroundColor: COLORS.surfaceSecondary },
  lockInfo: { flexDirection: "row", alignItems: "flex-start", gap: SPACING.sm, backgroundColor: "#1a0d0d", borderWidth: 1, borderColor: COLORS.error, borderRadius: RADIUS.sm, paddingHorizontal: SPACING.md, paddingVertical: SPACING.md },
  deleteBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: SPACING.sm, borderWidth: 1, borderColor: COLORS.error, borderRadius: RADIUS.sm, paddingVertical: SPACING.md },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: COLORS.surface, borderTopWidth: 1, borderTopColor: COLORS.border, paddingHorizontal: SPACING.lg, paddingTop: SPACING.md },
});
