import React, { useEffect, useMemo, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";
import Slider from "@react-native-community/slider";
import { router, useLocalSearchParams } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  KeyboardAwareScrollView,
  KeyboardStickyView,
} from "react-native-keyboard-controller";
import * as Haptics from "expo-haptics";
import { COLORS, FONT, FONT_SIZE, RADIUS, SPACING } from "@/src/theme/tokens";
import { useAlarms } from "@/src/context/AlarmContext";
import { useToast } from "@/src/context/ToastContext";
import GeofenceMap from "@/src/components/GeofenceMap";
import { Display, Mono, TacticalButton } from "@/src/components/ui";
import { formatCoord } from "@/src/utils/geo";
import { TriggerType } from "@/src/types";

const DEFAULT_COORD = { latitude: 37.7749, longitude: -122.4194 };

export default function GeofenceEditor() {
  const insets = useSafeAreaInsets();
  const { alarmId } = useLocalSearchParams<{ alarmId?: string }>();
  const {
    alarms,
    zones,
    addAlarm,
    updateAlarm,
    deleteAlarm,
    captureCurrentPosition,
    currentPosition,
  } = useAlarms();
  const toast = useToast();

  const editing = useMemo(
    () => alarms.find((a) => a.id === alarmId),
    [alarms, alarmId],
  );

  const [label, setLabel] = useState(editing?.label ?? "");
  const [coord, setCoord] = useState({
    latitude: editing?.latitude ?? DEFAULT_COORD.latitude,
    longitude: editing?.longitude ?? DEFAULT_COORD.longitude,
  });
  const [radius, setRadius] = useState(editing?.radius ?? 200);
  const [trigger, setTrigger] = useState<TriggerType>(editing?.trigger ?? "arrival");

  useEffect(() => {
    if (!editing) {
      (async () => {
        const c = await captureCurrentPosition();
        if (c) setCoord(c);
      })();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const useCurrent = async () => {
    const c = await captureCurrentPosition();
    if (c) {
      setCoord(c);
      toast("POSITION LOCKED TO CURRENT GPS", "success");
    } else {
      toast("GPS FIX UNAVAILABLE", "error");
    }
  };

  const save = () => {
    const name = label.trim() || "UNNAMED ZONE";
    if (editing) {
      updateAlarm(editing.id, {
        label: name,
        latitude: coord.latitude,
        longitude: coord.longitude,
        radius: Math.round(radius),
        trigger,
      });
      toast("GEOFENCE UPDATED", "success");
    } else {
      addAlarm({
        label: name,
        latitude: coord.latitude,
        longitude: coord.longitude,
        radius: Math.round(radius),
        trigger,
      });
      toast("GEOFENCE SAVED", "success");
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    router.back();
  };

  const remove = () => {
    if (editing) {
      deleteAlarm(editing.id);
      toast("GEOFENCE PURGED", "warning");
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
          {editing ? "EDIT GEOFENCE" : "NEW GEOFENCE"}
        </Display>
        {editing ? (
          <Pressable testID="editor-delete" onPress={remove} hitSlop={12}>
            <MaterialCommunityIcons name="trash-can-outline" size={24} color={COLORS.error} />
          </Pressable>
        ) : (
          <View style={{ width: 24 }} />
        )}
      </View>

      <GeofenceMap
        latitude={coord.latitude}
        longitude={coord.longitude}
        radius={radius}
        interactive
        userLocation={currentPosition}
        onChangeCoordinate={setCoord}
        style={styles.map}
      />

      <KeyboardAwareScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.body}
        bottomOffset={90}
        showsVerticalScrollIndicator={false}
      >
        {/* label */}
        <Section label="OPERATIONAL LABEL">
          <TextInput
            testID="editor-label-input"
            value={label}
            onChangeText={setLabel}
            placeholder="e.g. HOME BASE / WORK SITE"
            placeholderTextColor={COLORS.onSurfaceSecondary}
            style={styles.input}
            maxLength={40}
            returnKeyType="done"
          />
        </Section>

        {/* coordinate actions */}
        <Section label="TARGET COORDINATE">
          <Mono size={FONT_SIZE.sm} color={COLORS.brand} style={{ marginBottom: SPACING.sm }}>
            {formatCoord(coord)}
          </Mono>
          <View style={styles.rowGap}>
            <ActionChip icon="crosshairs-gps" label="USE CURRENT" onPress={useCurrent} />
          </View>
          {zones.length > 0 && (
            <>
              <Mono size={10} color={COLORS.onSurfaceSecondary} style={{ marginTop: SPACING.md }}>
                SAVED ZONES
              </Mono>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chipRow}
              >
                {zones.map((z) => (
                  <Pressable
                    key={z.id}
                    testID={`zone-chip-${z.id}`}
                    onPress={() => {
                      setCoord({ latitude: z.latitude, longitude: z.longitude });
                      if (!label.trim()) setLabel(z.name);
                      toast(`SNAPPED TO ${z.name.toUpperCase()}`, "info");
                    }}
                    style={styles.chip}
                  >
                    <MaterialCommunityIcons name="map-marker" size={14} color={COLORS.brand} />
                    <Mono size={FONT_SIZE.sm} color={COLORS.onSurface}>
                      {z.name}
                    </Mono>
                  </Pressable>
                ))}
              </ScrollView>
            </>
          )}
        </Section>

        {/* radius */}
        <Section label="PERIMETER RADIUS">
          <View style={styles.radiusRow}>
            <Display size={FONT_SIZE["3xl"]} weight="bold" color={COLORS.brand}>
              {Math.round(radius)}
            </Display>
            <Mono size={FONT_SIZE.lg} color={COLORS.onSurfaceSecondary} style={{ marginBottom: 6 }}>
              METERS
            </Mono>
          </View>
          <Slider
            testID="editor-radius-slider"
            minimumValue={50}
            maximumValue={2000}
            step={10}
            value={radius}
            onValueChange={(v) => {
              setRadius(v);
              Haptics.selectionAsync().catch(() => {});
            }}
            minimumTrackTintColor={COLORS.brand}
            maximumTrackTintColor={COLORS.surfaceTertiary}
            thumbTintColor={COLORS.brand}
          />
          <View style={styles.rangeLabels}>
            <Mono size={10} color={COLORS.onSurfaceSecondary}>50M</Mono>
            <Mono size={10} color={COLORS.onSurfaceSecondary}>2000M</Mono>
          </View>
        </Section>

        {/* trigger */}
        <Section label="TRIGGER CONDITION">
          <View style={styles.segment}>
            <SegBtn
              testID="trigger-arrival"
              active={trigger === "arrival"}
              icon="location-enter"
              label="ON ARRIVAL"
              onPress={() => setTrigger("arrival")}
            />
            <SegBtn
              testID="trigger-departure"
              active={trigger === "departure"}
              icon="location-exit"
              label="ON DEPARTURE"
              onPress={() => setTrigger("departure")}
            />
          </View>
          <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary} style={{ marginTop: SPACING.sm }}>
            {trigger === "arrival"
              ? "// ALARM ENGAGES WHEN YOU ENTER THE PERIMETER"
              : "// ALARM ENGAGES WHEN YOU LEAVE THE PERIMETER"}
          </Mono>
        </Section>
      </KeyboardAwareScrollView>

      <KeyboardStickyView offset={{ closed: 0, opened: insets.bottom }}>
        <View style={[styles.footer, { paddingBottom: insets.bottom + SPACING.md }]}>
          <TacticalButton
            testID="editor-save"
            label={editing ? "UPDATE GEOFENCE" : "SAVE GEOFENCE"}
            onPress={save}
          />
        </View>
      </KeyboardStickyView>
    </View>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary} weight="bold" style={styles.sectionLabel}>
        {label}
      </Mono>
      {children}
    </View>
  );
}

function ActionChip({
  icon,
  label,
  onPress,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable testID={`action-${label}`} onPress={onPress} style={styles.actionChip}>
      <MaterialCommunityIcons name={icon} size={16} color={COLORS.brand} />
      <Mono size={FONT_SIZE.sm} color={COLORS.onSurface}>
        {label}
      </Mono>
    </Pressable>
  );
}

function SegBtn({
  active,
  icon,
  label,
  onPress,
  testID,
}: {
  active: boolean;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  label: string;
  onPress: () => void;
  testID: string;
}) {
  return (
    <Pressable
      testID={testID}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={[
        styles.segBtn,
        {
          backgroundColor: active ? COLORS.brandTertiary : "transparent",
          borderColor: active ? COLORS.brand : COLORS.border,
        },
      ]}
    >
      <MaterialCommunityIcons
        name={icon}
        size={18}
        color={active ? COLORS.brand : COLORS.onSurfaceSecondary}
      />
      <Mono
        size={FONT_SIZE.sm}
        weight={active ? "bold" : "reg"}
        color={active ? COLORS.brand : COLORS.onSurfaceSecondary}
      >
        {label}
      </Mono>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surface },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  map: { height: 240, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  body: { padding: SPACING.lg, gap: SPACING.lg, paddingBottom: SPACING.xl },
  section: { gap: SPACING.sm },
  sectionLabel: { letterSpacing: 1.5 },
  input: {
    backgroundColor: COLORS.surfaceSecondary,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.md,
    height: 48,
    color: COLORS.onSurface,
    fontFamily: FONT.mono,
    fontSize: FONT_SIZE.base,
  },
  rowGap: { flexDirection: "row", gap: SPACING.sm, flexWrap: "wrap" },
  actionChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    backgroundColor: COLORS.surfaceSecondary,
  },
  chipRow: { gap: SPACING.sm, paddingVertical: SPACING.sm },
  chip: {
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.xs,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.pill,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    backgroundColor: COLORS.surfaceSecondary,
  },
  radiusRow: { flexDirection: "row", alignItems: "flex-end", gap: SPACING.sm },
  rangeLabels: { flexDirection: "row", justifyContent: "space-between" },
  segment: { flexDirection: "row", gap: SPACING.sm },
  segBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.sm,
    height: 52,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
  },
  footer: {
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
  },
});
