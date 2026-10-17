import React, { useEffect, useMemo, useRef, useState } from "react";
import { Modal, PanResponder, Pressable, StyleSheet, View } from "react-native";
import Svg, { Circle, Line } from "react-native-svg";
import * as Haptics from "expo-haptics";
import { COLORS, FONT_SIZE, RADIUS, SPACING } from "@/src/theme/tokens";
import { Display, Mono } from "@/src/components/ui";

const SIZE = 260;
const CENTER = SIZE / 2;
const LABEL_R = CENTER - 26;

type Mode = "hour" | "minute";

function to12(hour24: number): { h12: number; ampm: "AM" | "PM" } {
  const ampm = hour24 >= 12 ? "PM" : "AM";
  let h12 = hour24 % 12;
  if (h12 === 0) h12 = 12;
  return { h12, ampm };
}
function to24(h12: number, ampm: "AM" | "PM"): number {
  if (ampm === "AM") return h12 === 12 ? 0 : h12;
  return h12 === 12 ? 12 : h12 + 12;
}
const pad = (n: number) => `${n}`.padStart(2, "0");

export default function ClockTimePicker({
  visible,
  initialHour24,
  initialMinute,
  title,
  onCancel,
  onConfirm,
}: {
  visible: boolean;
  initialHour24: number;
  initialMinute: number;
  title: string;
  onCancel: () => void;
  onConfirm: (hour24: number, minute: number) => void;
}) {
  const init = to12(initialHour24);
  const [mode, setMode] = useState<Mode>("hour");
  const [h12, setH12] = useState(init.h12);
  const [minute, setMinute] = useState(initialMinute);
  const [ampm, setAmpm] = useState<"AM" | "PM">(init.ampm);
  const modeRef = useRef<Mode>("hour");
  modeRef.current = mode;

  useEffect(() => {
    if (visible) {
      const i = to12(initialHour24);
      setH12(i.h12);
      setMinute(initialMinute);
      setAmpm(i.ampm);
      setMode("hour");
    }
  }, [visible, initialHour24, initialMinute]);

  const applyFromPoint = (x: number, y: number, commitMode: Mode) => {
    const dx = x - CENTER;
    const dy = y - CENTER;
    let deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
    if (deg < 0) deg += 360;
    if (commitMode === "hour") {
      let hr = Math.round(deg / 30) % 12;
      if (hr === 0) hr = 12;
      setH12((prev) => {
        if (prev !== hr) Haptics.selectionAsync().catch(() => {});
        return hr;
      });
    } else {
      const m = Math.round(deg / 6) % 60;
      setMinute((prev) => {
        if (prev !== m) Haptics.selectionAsync().catch(() => {});
        return m;
      });
    }
  };

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (e) => applyFromPoint(e.nativeEvent.locationX, e.nativeEvent.locationY, modeRef.current),
        onPanResponderMove: (e) => applyFromPoint(e.nativeEvent.locationX, e.nativeEvent.locationY, modeRef.current),
        onPanResponderRelease: () => {
          if (modeRef.current === "hour") setMode("minute");
        },
      }),
    [],
  );

  const activeVal = mode === "hour" ? h12 : minute;
  const handDeg = mode === "hour" ? h12 * 30 : minute * 6;
  const rad = (handDeg * Math.PI) / 180;
  const handX = CENTER + LABEL_R * Math.sin(rad);
  const handY = CENTER - LABEL_R * Math.cos(rad);

  const labels = mode === "hour"
    ? Array.from({ length: 12 }, (_, i) => i + 1)
    : Array.from({ length: 12 }, (_, i) => i * 5);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={styles.panel}>
          <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary} weight="bold">{title}</Mono>

          {/* digital readout + AM/PM */}
          <View style={styles.readoutRow}>
            <Pressable testID="clock-hour" onPress={() => setMode("hour")}>
              <Display size={FONT_SIZE["4xl"]} weight="bold" color={mode === "hour" ? COLORS.brand : COLORS.onSurface}>{pad(h12)}</Display>
            </Pressable>
            <Display size={FONT_SIZE["4xl"]} weight="bold" color={COLORS.onSurfaceSecondary}>:</Display>
            <Pressable testID="clock-minute" onPress={() => setMode("minute")}>
              <Display size={FONT_SIZE["4xl"]} weight="bold" color={mode === "minute" ? COLORS.brand : COLORS.onSurface}>{pad(minute)}</Display>
            </Pressable>
            <View style={styles.ampmCol}>
              <Pressable testID="clock-am" onPress={() => { Haptics.selectionAsync().catch(() => {}); setAmpm("AM"); }} style={[styles.ampmBtn, ampm === "AM" && styles.ampmOn]}>
                <Mono size={FONT_SIZE.sm} weight="bold" color={ampm === "AM" ? COLORS.onSurfaceInverse : COLORS.onSurfaceSecondary}>AM</Mono>
              </Pressable>
              <Pressable testID="clock-pm" onPress={() => { Haptics.selectionAsync().catch(() => {}); setAmpm("PM"); }} style={[styles.ampmBtn, ampm === "PM" && styles.ampmOn]}>
                <Mono size={FONT_SIZE.sm} weight="bold" color={ampm === "PM" ? COLORS.onSurfaceInverse : COLORS.onSurfaceSecondary}>PM</Mono>
              </Pressable>
            </View>
          </View>

          {/* clock face */}
          <View style={{ width: SIZE, height: SIZE, alignSelf: "center" }}>
            <Svg width={SIZE} height={SIZE}>
              <Circle cx={CENTER} cy={CENTER} r={CENTER - 2} stroke={COLORS.border} strokeWidth={1.5} fill={COLORS.surface} />
              <Line x1={CENTER} y1={CENTER} x2={handX} y2={handY} stroke={COLORS.brand} strokeWidth={2} />
              <Circle cx={handX} cy={handY} r={20} fill={COLORS.brandTertiary} stroke={COLORS.brand} strokeWidth={1.5} />
              <Circle cx={CENTER} cy={CENTER} r={4} fill={COLORS.brand} />
            </Svg>
            {labels.map((val, i) => {
              const a = ((mode === "hour" ? val * 30 : val * 6) * Math.PI) / 180;
              const x = CENTER + LABEL_R * Math.sin(a);
              const y = CENTER - LABEL_R * Math.cos(a);
              const selected = val === activeVal;
              return (
                <View key={i} pointerEvents="none" style={[styles.label, { left: x - 22, top: y - 14 }]}>
                  <Mono size={FONT_SIZE.lg} weight="bold" numberOfLines={1} color={selected ? COLORS.onSurfaceInverse : COLORS.onSurfaceTertiary}>
                    {mode === "hour" ? `${val}` : pad(val)}
                  </Mono>
                </View>
              );
            })}
            <View style={StyleSheet.absoluteFill} {...pan.panHandlers} />
          </View>

          {/* actions */}
          <View style={styles.actions}>
            <Pressable testID="clock-cancel" onPress={onCancel} style={[styles.btn, styles.btnGhost]}>
              <Mono weight="bold" color={COLORS.onSurfaceSecondary}>CANCEL</Mono>
            </Pressable>
            <Pressable testID="clock-set" onPress={() => { Haptics.selectionAsync().catch(() => {}); onConfirm(to24(h12, ampm), minute); }} style={[styles.btn, styles.btnPrimary]}>
              <Mono weight="bold" color={COLORS.onSurfaceInverse}>SET</Mono>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.75)", alignItems: "center", justifyContent: "center", padding: SPACING.lg },
  panel: { width: "100%", maxWidth: 340, backgroundColor: COLORS.surfaceSecondary, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.lg, padding: SPACING.lg, gap: SPACING.lg },
  readoutRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: SPACING.xs },
  ampmCol: { marginLeft: SPACING.md, gap: SPACING.xs },
  ampmBtn: { borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, paddingHorizontal: SPACING.md, paddingVertical: 6, alignItems: "center" },
  ampmOn: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  label: { position: "absolute", width: 44, height: 28, alignItems: "center", justifyContent: "center" },
  actions: { flexDirection: "row", gap: SPACING.md },
  btn: { flex: 1, paddingVertical: SPACING.md, borderRadius: RADIUS.sm, alignItems: "center" },
  btnGhost: { borderWidth: 1, borderColor: COLORS.border },
  btnPrimary: { backgroundColor: COLORS.brand },
});
