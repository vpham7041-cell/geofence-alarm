import React, { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from "react-native";
import Slider from "@react-native-community/slider";
import { router, useLocalSearchParams } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAwareScrollView, KeyboardStickyView } from "react-native-keyboard-controller";
import * as Haptics from "expo-haptics";
import { COLORS, FONT, FONT_SIZE, RADIUS, SPACING } from "@/src/theme/tokens";
import { useAlarms } from "@/src/context/AlarmContext";
import { useToast } from "@/src/context/ToastContext";
import GeofenceMap from "@/src/components/GeofenceMap";
import LockCountdown from "@/src/components/LockCountdown";
import { Display, Mono, TacticalButton } from "@/src/components/ui";
import { formatCoord } from "@/src/utils/geo";
import { pickCustomSound } from "@/src/utils/customSound";
import { formatAlarmScheduledNotice } from "@/src/utils/timeUntil";
import { nextWindowEnd } from "@/src/utils/containment";
import { AlarmKind, DismissMode, GeofenceCondition } from "@/src/types";
import NfcDismissPicker from "@/src/components/NfcDismissPicker";

const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
const pad = (n: number) => `${n}`.padStart(2, "0");
const DEFAULT_COORD = { latitude: 37.7749, longitude: -122.4194 };

// Wait for persisted alarms to load so the form never initialises empty and
// overwrites a saved alarm on reload / deep link.
export default function AlarmEditorGate() {
  const { loading } = useAlarms();
  return loading ? null : <AlarmEditor />;
}

function AlarmEditor() {
  const insets = useSafeAreaInsets();
  const { alarmId } = useLocalSearchParams<{ alarmId?: string }>();
  const { alarms, zones, addAlarm, updateAlarm, deleteAlarm, captureCurrentPosition, currentPosition, nfcChips } = useAlarms();
  const toast = useToast();

  const editing = useMemo(() => alarms.find((a) => a.id === alarmId), [alarms, alarmId]);
  const now = new Date();

  const [hour, setHour] = useState(editing?.hour ?? now.getHours());
  const [minute, setMinute] = useState(editing?.minute ?? 0);
  const [kind, setKind] = useState<AlarmKind>(editing?.kind ?? "scheduled");
  const [endHour, setEndHour] = useState(editing?.endHour ?? ((editing?.hour ?? now.getHours()) + 1) % 24);
  const [endMinute, setEndMinute] = useState(editing?.endMinute ?? 0);
  const [days, setDays] = useState<number[]>(editing?.repeatDays ?? []);
  const [label, setLabel] = useState(editing?.label ?? "");
  const [soundEnabled, setSoundEnabled] = useState(editing?.soundEnabled ?? true);
  const [customSoundUri, setCustomSoundUri] = useState<string | undefined>(editing?.customSoundUri);
  const [customSoundName, setCustomSoundName] = useState<string | undefined>(editing?.customSoundName);
  const [nfcChipId, setNfcChipId] = useState<string | undefined>(editing?.nfcChipId);
  const [dismissMode, setDismissMode] = useState<DismissMode>(editing?.dismissMode ?? "standard");
  const [coord, setCoord] = useState({
    latitude: editing?.latitude ?? DEFAULT_COORD.latitude,
    longitude: editing?.longitude ?? DEFAULT_COORD.longitude,
  });
  const [radius, setRadius] = useState(editing?.radius ?? 150);
  const [condition, setCondition] = useState<GeofenceCondition>(editing?.condition ?? "arrival");
  const wasLocked = !!editing?.locked;
  // Remaining lock time (for extend). Rounded up to whole hours, 1H floor.
  const remainingMs = wasLocked ? Math.max(0, (editing?.lockUntil ?? 0) - Date.now()) : 0;
  const remainingHoursMin = Math.min(720, Math.max(60, Math.ceil(remainingMs / 3600000) * 60));
  const [locked, setLocked] = useState(wasLocked);
  const [lockLead, setLockLead] = useState(
    wasLocked ? remainingHoursMin : editing?.lockLeadMinutes ?? 120,
  );
  const lockMin = wasLocked ? remainingHoursMin : 60; // never allow shortening an active lock
  const sliderLead = Math.max(lockLead, lockMin);
  const lockHours = Math.round(sliderLead / 60);
  const isContain = kind === "containment";
  const showGeo = isContain || dismissMode === "geofence";

  const bump = (fn: () => void) => {
    Haptics.selectionAsync().catch(() => {});
    fn();
  };
  const toggleDay = (d: number) =>
    setDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort()));

  const enableGeofence = async () => {
    setDismissMode("geofence");
    if (!editing?.latitude) {
      const c = await captureCurrentPosition();
      if (c) setCoord(c);
    }
  };

  const useCurrent = async () => {
    const c = await captureCurrentPosition();
    if (c) {
      setCoord(c);
      toast("DISMISS ZONE SET TO CURRENT GPS", "success");
    } else toast("GPS FIX UNAVAILABLE", "error");
  };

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
    if (editing && wasLocked) {
      if (editing.kind === "containment") {
        toast("LOCKED UNTIL THE WINDOW ENDS", "warning");
        router.back();
        return;
      }
      // Immutable: only allow extending the lock timer, never shortening it.
      const chosen = Math.max(lockLead, lockMin);
      const newUntil = Math.max(editing.lockUntil ?? 0, Date.now() + chosen * 60000);
      await updateAlarm(editing.id, { lockLeadMinutes: chosen, lockUntil: newUntil });
      toast("LOCK EXTENDED — ALARM STILL LOCKED", "warning");
      router.back();
      return;
    }
    if (isContain) {
      const sMin = hour * 60 + minute;
      const eMin = endHour * 60 + endMinute;
      if (eMin <= sMin) {
        toast("WINDOW END MUST BE AFTER START", "error");
        return;
      }
    }
    const containPatch = {
      kind,
      endHour: isContain ? endHour : undefined,
      endMinute: isContain ? endMinute : undefined,
    };
    const lockUntil = locked
      ? isContain
        ? nextWindowEnd({ hour, minute, endHour, endMinute, repeatDays: days, kind: "containment", id: "", label, dismissMode, createdAt: 0, soundEnabled, enabled: true, notifIds: [] })
        : Date.now() + lockLead * 60000
      : undefined;
    const payload = {
      label: label.trim(),
      hour,
      minute,
      ...containPatch,
      repeatDays: days,
      soundEnabled,
      customSoundUri,
      customSoundName,
      nfcChipId: isContain ? undefined : nfcChipId,
      dismissMode: isContain ? "standard" : dismissMode,
      latitude: showGeo ? coord.latitude : undefined,
      longitude: showGeo ? coord.longitude : undefined,
      radius: showGeo ? Math.round(radius) : undefined,
      condition: !isContain && dismissMode === "geofence" ? condition : undefined,
      locked,
      lockLeadMinutes: locked && !isContain ? lockLead : 0,
      lockUntil,
    };
    const countdownMsg = formatAlarmScheduledNotice({
      hour,
      minute,
      repeatDays: days,
      kind,
      endHour,
      endMinute,
    });
    if (editing) {
      await updateAlarm(editing.id, payload);
      toast(countdownMsg, "success", 5000);
    } else {
      await addAlarm(payload);
      toast(countdownMsg, "success", 5000);
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    router.back();
  };

  const remove = async () => {
    if (editing) {
      await deleteAlarm(editing.id);
      toast("ALARM DELETED", "warning");
      router.back();
    }
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + SPACING.sm }]}>
        <Pressable testID="editor-back" onPress={() => router.back()} hitSlop={12}>
          <MaterialCommunityIcons name="close" size={26} color={COLORS.onSurface} />
        </Pressable>
        <Display size={FONT_SIZE.xl} weight="bold" style={{ letterSpacing: 1.5 }}>
          {editing ? "EDIT ALARM" : "NEW ALARM"}
        </Display>
        {editing && !wasLocked ? (
          <Pressable testID="editor-delete" onPress={remove} hitSlop={12}>
            <MaterialCommunityIcons name="trash-can-outline" size={24} color={COLORS.error} />
          </Pressable>
        ) : editing && wasLocked ? (
          <MaterialCommunityIcons name="lock" size={22} color={COLORS.error} />
        ) : (
          <View style={{ width: 24 }} />
        )}
      </View>

      <KeyboardAwareScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.body}
        bottomOffset={90}
        showsVerticalScrollIndicator={false}
      >
        {wasLocked && (
          <View style={styles.lockedBanner} testID="locked-banner">
            <MaterialCommunityIcons name="lock" size={18} color={COLORS.error} />
            <Mono size={FONT_SIZE.sm} color={COLORS.error} style={{ flex: 1 }}>
              THIS ALARM IS LOCKED. FIELDS ARE FROZEN UNTIL THE LOCK TIMER RUNS OUT OR THE ALARM IS DISMISSED. YOU MAY ONLY EXTEND THE LOCK.
            </Mono>
          </View>
        )}

      <View
        pointerEvents={wasLocked ? "none" : "auto"}
        style={[styles.editGroup, wasLocked && styles.frozen]}
      >
        {/* alarm kind */}
        <Section label="ALARM TYPE">
          <View style={styles.segment}>
            <SegBtn testID="kind-scheduled" active={!isContain} icon="clock-outline" label="SCHEDULED" onPress={() => setKind("scheduled")} />
            <SegBtn testID="kind-containment" active={isContain} icon="map-marker-radius" label="STAY-IN-ZONE" onPress={() => setKind("containment")} />
          </View>
          <Mono size={10} color={COLORS.onSurfaceSecondary}>
            {isContain
              ? "// RINGS IF YOU LEAVE THE ZONE DURING THE WINDOW · STOPS WHEN YOU RETURN"
              : "// CLASSIC ALARM THAT RINGS AT A SET TIME"}
          </Mono>
        </Section>

        {/* time / window */}
        {isContain ? (
          <View style={{ gap: SPACING.lg }}>
            <Section label="WINDOW START">
              <View style={styles.timeRow} testID="time-picker">
                <TimeCol value={hour} onUp={() => bump(() => setHour((v) => (v + 1) % 24))} onDown={() => bump(() => setHour((v) => (v + 23) % 24))} upTest="hour-up" downTest="hour-down" valueTest="hour-value" />
                <Display size={64} weight="bold" color={COLORS.onSurfaceSecondary}>:</Display>
                <TimeCol value={minute} onUp={() => bump(() => setMinute((v) => (v + 1) % 60))} onDown={() => bump(() => setMinute((v) => (v + 59) % 60))} upTest="min-up" downTest="min-down" valueTest="min-value" />
              </View>
            </Section>
            <Section label="WINDOW END">
              <View style={styles.timeRow} testID="end-time-picker">
                <TimeCol value={endHour} onUp={() => bump(() => setEndHour((v) => (v + 1) % 24))} onDown={() => bump(() => setEndHour((v) => (v + 23) % 24))} upTest="end-hour-up" downTest="end-hour-down" valueTest="end-hour-value" />
                <Display size={64} weight="bold" color={COLORS.onSurfaceSecondary}>:</Display>
                <TimeCol value={endMinute} onUp={() => bump(() => setEndMinute((v) => (v + 1) % 60))} onDown={() => bump(() => setEndMinute((v) => (v + 59) % 60))} upTest="end-min-up" downTest="end-min-down" valueTest="end-min-value" />
              </View>
            </Section>
          </View>
        ) : (
          <View style={styles.timeRow} testID="time-picker">
            <TimeCol value={hour} onUp={() => bump(() => setHour((v) => (v + 1) % 24))} onDown={() => bump(() => setHour((v) => (v + 23) % 24))} upTest="hour-up" downTest="hour-down" valueTest="hour-value" />
            <Display size={64} weight="bold" color={COLORS.onSurfaceSecondary}>:</Display>
            <TimeCol value={minute} onUp={() => bump(() => setMinute((v) => (v + 1) % 60))} onDown={() => bump(() => setMinute((v) => (v + 59) % 60))} upTest="min-up" downTest="min-down" valueTest="min-value" />
          </View>
        )}

        {/* presets */}
        <View style={styles.presetRow}>
          <Preset label="ONCE" active={days.length === 0} onPress={() => setDays([])} />
          <Preset label="WEEKDAYS" active={days.length === 5 && [1, 2, 3, 4, 5].every((d) => days.includes(d))} onPress={() => setDays([1, 2, 3, 4, 5])} />
          <Preset label="EVERY DAY" active={days.length === 7} onPress={() => setDays([0, 1, 2, 3, 4, 5, 6])} />
        </View>

        {/* repeat */}
        <Section label="REPEAT">
          <View style={styles.days}>
            {DAY_LETTERS.map((d, i) => {
              const active = days.includes(i);
              return (\n                <Pressable key={i} testID={`day-${i}`} onPress={() => bump(() => toggleDay(i))} style={[styles.day, active && { backgroundColor: COLORS.brandTertiary, borderColor: COLORS.brand }]}>\n                  <Mono size={FONT_SIZE.base} color={active ? COLORS.brand : COLORS.onSurfaceSecondary} weight={active ? "bold" : "reg"}>{d}</Mono>\n                </Pressable>\n              );
            })}
          </View>
        </Section>

        {/* label */}
        <Section label="LABEL">
          <TextInput
            testID="editor-label-input"
            value={label}
            onChangeText={setLabel}
            placeholder="e.g. WAKE UP / GET TO GYM"
            placeholderTextColor={COLORS.onSurfaceSecondary}
            style={styles.input}
            maxLength={40}
            returnKeyType="done"
          />
        </Section>

        {/* sound */}
        <View style={styles.soundRow}>
          <View style={styles.rowGap}>
            <MaterialCommunityIcons name="volume-high" size={18} color={COLORS.brand} />
            <Mono color={COLORS.onSurface}>ALARM SOUND</Mono>
          </View>
          <Switch testID="editor-sound-toggle" value={soundEnabled} onValueChange={setSoundEnabled} trackColor={{ false: COLORS.surfaceTertiary, true: COLORS.brandTertiary }} thumbColor={soundEnabled ? COLORS.brand : COLORS.onSurfaceSecondary} />
        </View>

        {/* custom sound from device storage */}
        {soundEnabled && (
          <Section label="CUSTOM SOUND">
            <View style={styles.soundRow}>
              <View style={[styles.rowGap, { flex: 1, marginRight: SPACING.sm }]}>
                <MaterialCommunityIcons name={customSoundUri ? "music-note" : "music-note-off"} size={18} color={customSoundUri ? COLORS.brand : COLORS.onSurfaceSecondary} />
                <Mono size={FONT_SIZE.sm} color={COLORS.onSurface} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {customSoundName ? customSoundName.toUpperCase() : "DEFAULT ALARM RINGTONE"}
                </Mono>
              </View>
              <View style={styles.rowGap}>
                {customSoundUri && (
                  <Pressable testID="clear-sound" onPress={clearSound} hitSlop={8} style={styles.chev}>
                    <MaterialCommunityIcons name="close-circle-outline" size={20} color={COLORS.error} />
                  </Pressable>
                )}
                <Pressable testID="pick-sound" onPress={pickSound} style={styles.actionChip}>
                  <MaterialCommunityIcons name="folder-music-outline" size={16} color={COLORS.brand} />
                  <Mono size={FONT_SIZE.sm} color={COLORS.onSurface}>PICK</Mono>
                </Pressable>
              </View>
            </View>
            <Mono size={10} color={COLORS.onSurfaceSecondary}>
              // PICK ANY AUDIO FILE FROM YOUR DEVICE · PLAYS ON THE NATIVE BUILD ALARM
            </Mono>
          </Section>
        )}

        {/* NFC dismissal (stacks with the dismiss method above) */}
        {!isContain && (
          <Section label="NFC DISMISSAL">
            <NfcDismissPicker chips={nfcChips} value={nfcChipId} onChange={setNfcChipId} />
            <Mono size={10} color={COLORS.onSurfaceSecondary}>
              {"// IF SET, YOU MUST ALSO TAP THIS CHIP BEFORE DISMISS UNLOCKS"}
            </Mono>
          </Section>
        )}

        {/* dismiss method (scheduled alarms only) */}
        {!isContain && (
          <Section label="DISMISS METHOD">
            <View style={styles.segment}>
              <SegBtn testID="dismiss-standard" active={dismissMode === "standard"} icon="gesture-tap" label="TAP TO DISMISS" onPress={() => setDismissMode("standard")} />
              <SegBtn testID="dismiss-geofence" active={dismissMode === "geofence"} icon="lock-alert" label="GEOFENCE LOCK" onPress={enableGeofence} />
            </View>
            <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary} style={{ marginTop: SPACING.sm }}>
              {dismissMode === "standard"
                ? "// ALARM CAN BE DISMISSED WITH A TAP"
                : "// ALARM STAYS LOCKED UNTIL YOU PHYSICALLY REACH / LEAVE THE ZONE"}
            </Mono>
          </Section>
        )}

        {/* geofence config */}
        {showGeo && (
          <View style={{ gap: SPACING.lg }}>
            {isContain && (
              <Mono size={FONT_SIZE.sm} color={COLORS.warning}>
                {"// YOU MUST STAY INSIDE THIS ZONE DURING THE WINDOW"}
              </Mono>
            )}
            <GeofenceMap
              latitude={coord.latitude}
              longitude={coord.longitude}
              radius={radius}
              interactive
              userLocation={currentPosition}
              onChangeCoordinate={setCoord}
              style={styles.map}
            />

            <Section label={isContain ? "CONTAINMENT ZONE" : "DISMISS ZONE"}>
              <Mono size={FONT_SIZE.sm} color={COLORS.brand} style={{ marginBottom: SPACING.sm }}>
                {formatCoord(coord)}
              </Mono>
              <View style={styles.rowGap}>
                <Pressable testID="use-current" onPress={useCurrent} style={styles.actionChip}>
                  <MaterialCommunityIcons name="crosshairs-gps" size={16} color={COLORS.brand} />
                  <Mono size={FONT_SIZE.sm} color={COLORS.onSurface}>USE CURRENT</Mono>
                </Pressable>
              </View>
              {zones.length > 0 && (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                  {zones.map((z) => (
                    <Pressable
                      key={z.id}
                      testID={`zone-chip-${z.id}`}
                      onPress={() => {
                        setCoord({ latitude: z.latitude, longitude: z.longitude });
                        toast(`ZONE: ${z.name.toUpperCase()}`, "info");
                      }}
                      style={styles.chip}
                    >
                      <MaterialCommunityIcons name="map-marker" size={14} color={COLORS.brand} />
                      <Mono size={FONT_SIZE.sm} color={COLORS.onSurface}>{z.name}</Mono>
                    </Pressable>
                  ))}
                </ScrollView>
              )}
            </Section>

            <Section label="PERIMETER RADIUS">
              <View style={styles.radiusRow}>
                <Display size={FONT_SIZE["3xl"]} weight="bold" color={COLORS.brand}>{Math.round(radius)}</Display>
                <Mono size={FONT_SIZE.lg} color={COLORS.onSurfaceSecondary} style={{ marginBottom: 6 }}>METERS</Mono>
              </View>
              <Slider
                testID="editor-radius-slider"
                minimumValue={50}
                maximumValue={2000}
                step={10}
                value={radius}
                onValueChange={(v) => { setRadius(v); Haptics.selectionAsync().catch(() => {}); }}
                minimumTrackTintColor={COLORS.brand}
                maximumTrackTintColor={COLORS.surfaceTertiary}
                thumbTintColor={COLORS.brand}
              />
            </Section>

            <Section label="DISMISS CONDITION" >
              {!isContain ? (
                <View style={styles.segment}>
                  <SegBtn testID="cond-arrival" active={condition === "arrival"} icon="location-enter" label="ARRIVE AT ZONE" onPress={() => setCondition("arrival")} />
                  <SegBtn testID="cond-departure" active={condition === "departure"} icon="location-exit" label="LEAVE ZONE" onPress={() => setCondition("departure")} />
                </View>
              ) : (
                <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>
                  {"// RINGS WHENEVER YOU LEAVE · SILENCES WHEN YOU RETURN"}
                </Mono>
              )}
            </Section>
          </View>
        )}
      </View>

        <Section label="COMMITMENT LOCK">
          <View style={styles.soundRow}>
            <View style={styles.rowGap}>
              <MaterialCommunityIcons name={locked ? "lock" : "lock-open-variant"} size={18} color={locked ? COLORS.error : COLORS.brand} />
              <Mono color={COLORS.onSurface}>{wasLocked ? "LOCKED — CANNOT UNDO" : "LOCK THIS ALARM"}</Mono>
            </View>
            <Switch
              testID="lock-toggle"
              value={locked}
              disabled={wasLocked}
              onValueChange={setLocked}
              trackColor={{ false: COLORS.surfaceTertiary, true: "#5a1a1a" }}
              thumbColor={locked ? COLORS.error : COLORS.onSurfaceSecondary}
            />
          </View>

          {wasLocked && !!editing?.lockUntil && (
            <View style={styles.countdownBox} testID="lock-countdown">
              <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>UNLOCKS IN</Mono>
              <LockCountdown until={editing.lockUntil} size={FONT_SIZE["3xl"]} color={COLORS.error} />
              <Mono size={10} color={COLORS.onSurfaceSecondary}>
                {editing?.kind === "containment" ? "// WHEN THE STAY-IN-ZONE WINDOW ENDS" : "// OR AS SOON AS THIS ALARM RINGS AND IS DISMISSED"}
              </Mono>
            </View>
          )}

          {locked && !isContain && (
            <View style={{ gap: SPACING.sm }}>
              <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>{wasLocked ? "EXTEND LOCK DURATION" : "LOCK DURATION"}</Mono>
              <View style={styles.radiusRow}>
                <Display testID="lock-lead" size={FONT_SIZE["3xl"]} weight="bold" color={COLORS.error}>{lockHours}</Display>
                <Mono size={FONT_SIZE.lg} color={COLORS.onSurfaceSecondary} style={{ marginBottom: 6 }}>{lockHours === 1 ? "HOUR" : "HOURS"} LOCKED</Mono>
              </View>
              <Slider
                testID="lock-lead-slider"
                minimumValue={lockMin}
                maximumValue={720}
                step={60}
                value={sliderLead}
                onValueChange={(v) => { setLockLead(v); Haptics.selectionAsync().catch(() => {}); }}
                minimumTrackTintColor={COLORS.error}
                maximumTrackTintColor={COLORS.surfaceTertiary}
                thumbTintColor={COLORS.error}
              />
              <View style={styles.sliderScale}>
                <Mono size={10} color={COLORS.onSurfaceSecondary}>{Math.round(lockMin / 60)}H</Mono>
                <Mono size={10} color={COLORS.onSurfaceSecondary}>12H</Mono>
              </View>
            </View>
          )}
          {locked && isContain && !wasLocked && (
            <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>
              {"// LOCKS NOW AND STAYS LOCKED UNTIL THE WINDOW ENDS"}
            </Mono>
          )}
          <Mono size={10} color={COLORS.error}>
            {isContain
              ? "Locked stay-in-zone alarms can't be disabled, deleted, or edited. The lock releases automatically when the window ends."
              : wasLocked
                ? "This alarm is locked: it can't be disabled, deleted, edited, or shortened. It unlocks when the timer above runs out OR when the alarm rings and is dismissed. You may only EXTEND the lock."
                : "Once saved with lock ON you cannot unlock, shorten, disable, edit, or delete it. It stays locked until the timer runs out OR the alarm rings and is dismissed — whichever comes first."}
          </Mono>
        </Section>

        <Mono size={FONT_SIZE.sm} color={COLORS.warning}>
          {"⚠ Alarms fire even when the app is closed on a published/native build. Expo Go & web preview may not fire in the background."}
        </Mono>
      </KeyboardAwareScrollView>

      <KeyboardStickyView offset={{ closed: 0, opened: insets.bottom }}>
        <View style={[styles.footer, { paddingBottom: insets.bottom + SPACING.md }]}>
          <TacticalButton testID="editor-save" label={wasLocked ? (editing?.kind === "containment" ? "LOCKED" : "EXTEND LOCK") : editing ? "UPDATE ALARM" : "SET ALARM"} onPress={save} />
        </View>
      </KeyboardStickyView>
    </View>
  );
}

function TimeCol({ value, onUp, onDown, upTest, downTest, valueTest }: { value: number; onUp: () => void; onDown: () => void; upTest: string; downTest: string; valueTest: string; }) {
  return (
    <View style={styles.timeCol}>
      <Pressable testID={upTest} onPress={onUp} hitSlop={8} style={styles.chev}>
        <MaterialCommunityIcons name="chevron-up" size={30} color={COLORS.brand} />
      </Pressable>
      <Display size={64} weight="bold" color={COLORS.brand} testID={valueTest}>{pad(value)}</Display>
      <Pressable testID={downTest} onPress={onDown} hitSlop={8} style={styles.chev}>
        <MaterialCommunityIcons name="chevron-down" size={30} color={COLORS.brand} />
      </Pressable>
    </View>
  );
}

function Preset({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable testID={`preset-${label}`} onPress={onPress} style={[styles.preset, { backgroundColor: active ? COLORS.brandTertiary : "transparent", borderColor: active ? COLORS.brand : COLORS.border }]}>
      <Mono size={FONT_SIZE.sm} weight={active ? "bold" : "reg"} color={active ? COLORS.brand : COLORS.onSurfaceSecondary}>{label}</Mono>
    </Pressable>
  );
}

function SegBtn({ active, icon, label, onPress, testID }: { active: boolean; icon: keyof typeof MaterialCommunityIcons.glyphMap; label: string; onPress: () => void; testID: string; }) {
  return (
    <Pressable testID={testID} onPress={() => { Haptics.selectionAsync().catch(() => {}); onPress(); }} style={[styles.segBtn, { backgroundColor: active ? COLORS.brandTertiary : "transparent", borderColor: active ? COLORS.brand : COLORS.border }]}>
      <MaterialCommunityIcons name={icon} size={18} color={active ? COLORS.brand : COLORS.onSurfaceSecondary} />
      <Mono size={FONT_SIZE.sm} weight={active ? "bold" : "reg"} color={active ? COLORS.brand : COLORS.onSurfaceSecondary}>{label}</Mono>
    </Pressable>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: SPACING.sm }}>
      <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary} weight="bold" style={{ letterSpacing: 1.5 }}>{label}</Mono>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surface },
  editGroup: { gap: SPACING.xl },
  frozen: { opacity: 0.4 },
  lockedBanner: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, backgroundColor: "#2a0f0f", borderWidth: 1, borderColor: COLORS.error, borderRadius: RADIUS.sm, paddingHorizontal: SPACING.md, paddingVertical: SPACING.md },
  countdownBox: { alignItems: "center", gap: 2, backgroundColor: "#1a0d0d", borderWidth: 1, borderColor: COLORS.error, borderRadius: RADIUS.sm, paddingVertical: SPACING.md, paddingHorizontal: SPACING.md },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: SPACING.lg, paddingBottom: SPACING.md, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  body: { padding: SPACING.lg, gap: SPACING.xl, paddingBottom: SPACING.xl },
  timeRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: SPACING.md },
  timeCol: { alignItems: "center" },
  chev: { width: 56, height: 40, alignItems: "center", justifyContent: "center" },
  presetRow: { flexDirection: "row", gap: SPACING.sm },
  preset: { flex: 1, alignItems: "center", justifyContent: "center", height: 40, borderWidth: 1, borderRadius: RADIUS.sm },
  days: { flexDirection: "row", gap: SPACING.sm, justifyContent: "space-between" },
  day: { flex: 1, height: 44, borderRadius: RADIUS.sm, borderWidth: 1, borderColor: COLORS.border, alignItems: "center", justifyContent: "center" },
  input: { backgroundColor: COLORS.surfaceSecondary, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, paddingHorizontal: SPACING.md, height: 48, color: COLORS.onSurface, fontFamily: FONT.mono, fontSize: FONT_SIZE.base },
  soundRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: COLORS.surfaceSecondary, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, paddingHorizontal: SPACING.lg, paddingVertical: SPACING.md },
  rowGap: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, flexWrap: "wrap" },
  segment: { flexDirection: "row", gap: SPACING.sm },
  segBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: SPACING.sm, height: 52, borderWidth: 1, borderRadius: RADIUS.sm },
  map: { height: 220, borderRadius: RADIUS.md, borderWidth: 1, borderColor: COLORS.border },
  actionChip: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, backgroundColor: COLORS.surfaceSecondary },
  chipRow: { gap: SPACING.sm, paddingVertical: SPACING.sm },
  chip: { flexShrink: 0, flexDirection: "row", alignItems: "center", gap: SPACING.xs, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.pill, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm, backgroundColor: COLORS.surfaceSecondary },
  radiusRow: { flexDirection: "row", alignItems: "flex-end", gap: SPACING.sm },
  sliderScale: { flexDirection: "row", justifyContent: "space-between" },
  footer: { backgroundColor: COLORS.surface, borderTopWidth: 1, borderTopColor: COLORS.border, paddingHorizontal: SPACING.lg, paddingTop: SPACING.md },
});
