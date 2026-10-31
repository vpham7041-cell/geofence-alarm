import React, { useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Vibration, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  cancelAnimation,
} from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { COLORS, FONT_SIZE, RADIUS, SPACING } from "@/src/theme/tokens";
import { useAlarms } from "@/src/context/AlarmContext";
import { useToast } from "@/src/context/ToastContext";
import { nativeAlarm } from "@/src/utils/nativeAlarm";
import { ringtone } from "@/src/utils/ringtone";
import { Display, Mono, TacticalButton } from "@/src/components/ui";
import { formatCoord, formatDistance } from "@/src/utils/geo";
import NfcScanPanel from "@/src/components/NfcScanPanel";

const pad = (n: number) => `${n}`.padStart(2, "0");
const DAY_NAMES = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

export default function Ring() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ alarmId?: string; preview?: string; containment?: string }>();
  const {
    alarms,
    snoozeAlarm,
    toggleAlarm,
    releaseLock,
    addLog,
    distanceTo,
    isDismissSatisfied,
    startLocationWatch,
    stopLocationWatch,
    setMockPosition,
    mockPosition,
    currentPosition,
    containmentAlertId,
    nfcChips,
    loading,
  } = useAlarms();
  const toast = useToast();
  const [nfcOk, setNfcOk] = useState(false);

  const alarm = useMemo(() => alarms.find((a) => a.id === params.alarmId), [alarms, params.alarmId]);
  const preview = params.preview === "1";
  const isContain = params.containment === "1" || alarm?.kind === "containment";
  const geo = !isContain && alarm?.dismissMode === "geofence";
  const satisfied = alarm ? isDismissSatisfied(alarm) : true;
  const distance = alarm ? distanceTo(alarm) : null;
  const insideZone = distance !== null && alarm?.radius !== undefined && distance <= alarm.radius;
  const warn = isContain ? !insideZone : !satisfied;

  const scale = useSharedValue(1);
  const flash = useSharedValue(0);

  useEffect(() => {
    scale.value = withRepeat(withTiming(1.12, { duration: 620 }), -1, true);
    const haptic = setInterval(() => {
      if (!satisfied) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    }, 1200);
    if (Platform.OS !== "web") Vibration.vibrate([0, 500, 300, 500], true);
    // Force the alarm stream to max & swallow the volume buttons while ringing.
    ringtone.forceMaxVolume();
    // On a native build the alarm foreground service already plays the sound.
    // In preview (Expo Go / web / test-ring) play the picked sound in-app.
    if (!nativeAlarm.available && alarm?.soundEnabled && alarm?.customSoundUri) {
      ringtone.play(alarm.customSoundUri);
    }
    if (geo || isContain) startLocationWatch();
    return () => {
      cancelAnimation(scale);
      clearInterval(haptic);
      Vibration.cancel();
      ringtone.restoreVolumeUI();
      ringtone.stop();
      if (geo) stopLocationWatch();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Containment: auto-close this screen the moment the monitor says we are back
  // inside the zone (or the window ended). Only arms after the alert is active
  // so the first mount never pops prematurely.
  const armedRef = useRef(false);
  // Auto-dismiss (battery redesign): the effect below fires handleDismiss
  // through this ref so it can be declared before handleDismiss exists.
  const handleDismissRef = useRef<() => void>(() => {});
  const autoDismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!isContain || preview || !alarm) return;
    if (containmentAlertId === alarm.id) {
      armedRef.current = true;
      return;
    }
    if (armedRef.current) {
      Vibration.cancel();
      ringtone.stop();
      router.dismissAll?.();
      router.replace("/");
    }
  }, [isContain, preview, containmentAlertId, alarm]);

  useEffect(() => {
    if (warn) flash.value = withRepeat(withTiming(1, { duration: 600 }), -1, true);
    else {
      cancelAnimation(flash);
      flash.value = withTiming(0, { duration: 200 });
    }
    return () => cancelAnimation(flash);
  }, [warn, flash]);

  useEffect(() => {
    if (!loading && alarm === undefined && params.alarmId) router.back();
  }, [loading, alarm, params.alarmId]);

  // Geofence alarms dismiss THEMSELVES (battery redesign): once the full
  // dismissal condition — zone condition met, plus the NFC chip tap when a
  // chip is assigned — holds steady for 3 seconds, the alarm stops on its
  // own and location tracking shuts off with it. No tap needed. (Zone-lock
  // rings already auto-close on re-entry above; previews never auto-dismiss.)
  useEffect(() => {
    if (!geo || preview || !alarm) return;
    const conditionMet = satisfied && (!alarm.nfcChipId || nfcOk);
    if (!conditionMet) return;
    autoDismissTimer.current = setTimeout(() => {
      addLog("DISMISS", "AUTO-DISMISS — ZONE CONDITION MET");
      handleDismissRef.current();
    }, 3000);
    return () => {
      if (autoDismissTimer.current) clearTimeout(autoDismissTimer.current);
      autoDismissTimer.current = null;
    };
  }, [geo, preview, alarm, satisfied, nfcOk, addLog]);

  const iconStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const borderStyle = useAnimatedStyle(() => ({ opacity: warn ? 0.35 + flash.value * 0.65 : 0 }));

  if (!alarm) {
    return (
      <View style={styles.container}>
        <View style={styles.center}><Mono color={COLORS.onSurfaceSecondary}>NO ACTIVE ALARM</Mono></View>
      </View>
    );
  }

  // Stacked dismissal: geofence condition (if any) AND the NFC chip (if any).
  const needsNfc = !isContain && !!alarm.nfcChipId && !preview;
  const canDismiss = (!geo || satisfied) && (!needsNfc || nfcOk);
  const accent = isContain
    ? insideZone
      ? COLORS.brand
      : COLORS.error
    : geo
      ? satisfied
        ? COLORS.brand
        : COLORS.warning
      : COLORS.brand;

  const stop = () => {
    Vibration.cancel();
    ringtone.stop();
  };

  const handleDismiss = async () => {
    if (!canDismiss) return;
    stop();
    await nativeAlarm.complete(alarm.id);
    if (!preview) {
      // Fulfilled the commitment — release the lock so the alarm can be edited again.
      if (alarm.locked) releaseLock(alarm.id);
      if (alarm.repeatDays.length === 0 && alarm.enabled) {
        await toggleAlarm(alarm.id, false);
      }
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    toast(preview ? "PREVIEW ENDED" : "ALARM DISMISSED", "success");
    router.dismissAll?.();
    router.replace("/ops");
  };
  handleDismissRef.current = () => {
    void handleDismiss();
  };

  const handleSnooze = async () => {
    stop();
    if (!preview) {
      await nativeAlarm.complete(alarm.id);
      await snoozeAlarm(alarm.id, 9);
      toast("SNOOZED +9 MIN", "warning");
    } else toast("PREVIEW — SNOOZE DISABLED", "info");
    router.dismissAll?.();
    router.replace("/ops");
  };

  const handleSimulate = () => {
    if (!alarm.latitude || !alarm.radius) return;
    if (alarm.condition === "departure") {
      setMockPosition({ latitude: alarm.latitude + (alarm.radius + 500) / 111000, longitude: alarm.longitude! });
      toast("DIAGNOSTIC: SIMULATED DEPARTURE", "info");
    } else {
      setMockPosition({ latitude: alarm.latitude, longitude: alarm.longitude! });
      toast("DIAGNOSTIC: SIMULATED ARRIVAL", "info");
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  };

  const repeat = alarm.repeatDays.length > 0 ? alarm.repeatDays.map((d) => DAY_NAMES[d]).join(" ") : "ONCE";

  return (
    <View style={styles.container}>
      <Animated.View pointerEvents="none" style={[styles.warnBorder, { borderColor: accent }, borderStyle]} />

      <View style={[styles.top, { paddingTop: insets.top + SPACING.xl }]}>
        <View style={styles.badge}>
          <MaterialCommunityIcons name={isContain ? "map-marker-alert" : "alarm"} size={16} color={accent} />
          <Mono size={FONT_SIZE.sm} color={accent} weight="bold">{isContain ? (preview ? "ZONE BREACH · PREVIEW" : "ZONE BREACH") : preview ? "ALARM PREVIEW" : "ALARM RINGING"}</Mono>
        </View>
      </View>

      <View style={styles.center}>
        <Animated.View style={[styles.iconWrap, iconStyle]}>
          <MaterialCommunityIcons name="bell-ring" size={56} color={COLORS.onSurfaceInverse} />
        </Animated.View>

        <Display testID="ring-time" size={FONT_SIZE["4xl"]} weight="bold" color={COLORS.onSurface} style={{ marginTop: SPACING.lg, letterSpacing: 2 }}>
          {isContain ? `${pad(alarm.hour)}:${pad(alarm.minute)}–${pad(alarm.endHour ?? alarm.hour)}:${pad(alarm.endMinute ?? alarm.minute)}` : `${pad(alarm.hour)}:${pad(alarm.minute)}`}
        </Display>
        <Display size={FONT_SIZE.xl} weight="semi" color={COLORS.brand}>{(alarm.label || "ALARM").toUpperCase()}</Display>
        <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary} style={{ marginTop: 2 }}>{repeat}</Mono>

        {isContain && (
          <View style={styles.geoPanel}>
            <View style={styles.geoRow}>
              <MaterialCommunityIcons name={insideZone ? "shield-check" : "run-fast"} size={16} color={accent} />
              <Mono size={FONT_SIZE.sm} color={accent} weight="bold">
                {insideZone ? "INSIDE ZONE" : "GET BACK INTO THE ZONE"}
              </Mono>
            </View>
            <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>
              STAY INSIDE UNTIL {pad(alarm.endHour ?? alarm.hour)}:{pad(alarm.endMinute ?? alarm.minute)} · R={alarm.radius}M
            </Mono>
            <View style={styles.geoMeta}>
              <View>
                <Mono size={10} color={COLORS.onSurfaceSecondary}>DIST FROM ZONE EDGE</Mono>
                <Display testID="ring-distance" size={FONT_SIZE.xl} weight="bold" color={accent}>{formatDistance(distance)}</Display>
              </View>
              <Mono size={10} color={mockPosition ? COLORS.warning : currentPosition ? COLORS.brand : COLORS.error}>
                {mockPosition ? "SIM" : currentPosition ? "GPS" : "NO FIX"}
              </Mono>
            </View>
            <Mono size={10} color={COLORS.onSurfaceSecondary}>ALARM STOPS AUTOMATICALLY WHEN YOU RETURN</Mono>
          </View>
        )}

        {geo && (
          <View style={styles.geoPanel}>
            <View style={styles.geoRow}>
              <MaterialCommunityIcons name={satisfied ? "lock-open-variant" : "lock"} size={16} color={accent} />
              <Mono size={FONT_SIZE.sm} color={accent} weight="bold">
                {satisfied ? "DISMISS UNLOCKED" : "DISMISS LOCKED"}
              </Mono>
            </View>
            <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>
              {alarm.condition === "departure" ? "LEAVE" : "ARRIVE AT"} ZONE · R={alarm.radius}M
            </Mono>
            <View style={styles.geoMeta}>
              <View>
                <Mono size={10} color={COLORS.onSurfaceSecondary}>{alarm.condition === "departure" ? "DIST FROM TARGET" : "DIST TO TARGET"}</Mono>
                <Display testID="ring-distance" size={FONT_SIZE.xl} weight="bold" color={accent}>{formatDistance(distance)}</Display>
              </View>
              <Mono size={10} color={mockPosition ? COLORS.warning : currentPosition ? COLORS.brand : COLORS.error}>
                {mockPosition ? "SIM" : currentPosition ? "GPS" : "NO FIX"}
              </Mono>
            </View>
            <Mono size={10} color={COLORS.onSurfaceSecondary}>{formatCoord({ latitude: alarm.latitude!, longitude: alarm.longitude! })}</Mono>
          </View>
        )}

        {needsNfc && (
          <NfcScanPanel chip={nfcChips.find((c) => c.id === alarm.nfcChipId)} done={nfcOk} onMatched={() => setNfcOk(true)} />
        )}
      </View>

      <View style={[styles.footer, { paddingBottom: insets.bottom + SPACING.lg }]}>
        {isContain && !preview ? (
          <>
            <View style={styles.diag}>
              <MaterialCommunityIcons name="lock" size={16} color={COLORS.error} />
              <Mono size={FONT_SIZE.sm} color={COLORS.error}>RETURN TO THE ZONE TO SILENCE — NO MANUAL DISMISS</Mono>
            </View>
            <Pressable testID="ring-simulate" onPress={handleSimulate} style={styles.diag}>
              <MaterialCommunityIcons name="flask-outline" size={16} color={COLORS.info} />
              <Mono size={FONT_SIZE.sm} color={COLORS.info}>DIAGNOSTIC · SIMULATE RETURN</Mono>
            </Pressable>
          </>
        ) : isContain && preview ? (
          <TacticalButton
            testID="ring-dismiss"
            label="END PREVIEW"
            variant="primary"
            onPress={handleDismiss}
            icon={<MaterialCommunityIcons name="close-circle-outline" size={18} color={COLORS.onSurfaceInverse} />}
          />
        ) : (
          <>
            {geo && !satisfied && (
              <Pressable testID="ring-simulate" onPress={handleSimulate} style={styles.diag}>
                <MaterialCommunityIcons name="flask-outline" size={16} color={COLORS.info} />
                <Mono size={FONT_SIZE.sm} color={COLORS.info}>DIAGNOSTIC · SIMULATE {alarm.condition === "departure" ? "DEPARTURE" : "ARRIVAL"}</Mono>
              </Pressable>
            )}
            <TacticalButton
              testID="ring-snooze"
              label="SNOOZE +9 MIN"
              variant="ghost"
              onPress={handleSnooze}
              icon={<MaterialCommunityIcons name="alarm-snooze" size={18} color={COLORS.brand} />}
            />
            <TacticalButton
              testID="ring-dismiss"
              label={canDismiss ? "DISMISS" : "DISMISS LOCKED"}
              variant={canDismiss ? "primary" : "ghost"}
              disabled={!canDismiss}
              onPress={handleDismiss}
              icon={<MaterialCommunityIcons name={canDismiss ? "close-circle-outline" : "lock"} size={18} color={canDismiss ? COLORS.onSurfaceInverse : COLORS.brand} />}
            />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surface },
  warnBorder: { ...StyleSheet.absoluteFillObject, borderWidth: 3 },
  top: { alignItems: "center" },
  badge: { flexDirection: "row", alignItems: "center", gap: SPACING.sm, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, paddingHorizontal: SPACING.md, paddingVertical: SPACING.sm },
  center: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: SPACING.lg },
  iconWrap: { width: 108, height: 108, borderRadius: 54, backgroundColor: COLORS.brand, alignItems: "center", justifyContent: "center", shadowColor: COLORS.brand, shadowOpacity: 0.6, shadowRadius: 20, elevation: 8 },
  geoPanel: { marginTop: SPACING.xl, alignSelf: "stretch", marginHorizontal: SPACING.sm, backgroundColor: COLORS.surfaceSecondary, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md, padding: SPACING.lg, gap: SPACING.sm },
  geoRow: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  geoMeta: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: COLORS.divider, paddingTop: SPACING.sm },
  footer: { paddingHorizontal: SPACING.lg, paddingTop: SPACING.md, gap: SPACING.md, borderTopWidth: 1, borderTopColor: COLORS.border },
  diag: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: SPACING.sm, paddingVertical: SPACING.sm },
});
