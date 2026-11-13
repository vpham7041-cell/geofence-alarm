import React, { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS, FONT_SIZE, SPACING } from "@/src/theme/tokens";
import ScreenHeader from "@/src/components/ScreenHeader";
import { Display, Mono, Panel, TacticalButton } from "@/src/components/ui";

function fmt(ms: number): string {
  const p = (n: number) => String(n).padStart(2, "0");
  const cs = Math.floor(ms / 10) % 100;
  const s = Math.floor(ms / 1000) % 60;
  const m = Math.floor(ms / 60000) % 60;
  const h = Math.floor(ms / 3600000);
  return h > 0 ? `${h}:${p(m)}:${p(s)}.${p(cs)}` : `${p(m)}:${p(s)}.${p(cs)}`;
}

export default function Stopwatch() {
  const insets = useSafeAreaInsets();
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [laps, setLaps] = useState<number[]>([]);
  const baseRef = useRef(0);
  const startRef = useRef(0);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setElapsed(baseRef.current + (Date.now() - startRef.current));
    }, 31);
    return () => clearInterval(id);
  }, [running]);

  const now = () => baseRef.current + (Date.now() - startRef.current);

  const start = () => {
    startRef.current = Date.now();
    setRunning(true);
  };

  const pause = () => {
    const t = now();
    baseRef.current = t;
    setElapsed(t);
    setRunning(false);
  };

  const reset = () => {
    setRunning(false);
    baseRef.current = 0;
    setElapsed(0);
    setLaps([]);
  };

  const lap = () => {
    setLaps((prev) => [now(), ...prev]);
  };

  const statusLabel = running ? "RUNNING" : elapsed > 0 ? "PAUSED" : "READY";
  const statusColor = running ? COLORS.brand : elapsed > 0 ? COLORS.warning : COLORS.onSurfaceSecondary;
  const currentLapMs = elapsed - (laps.length > 0 ? laps[0] : 0);

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="STOPWATCH"
        subtitle="// PRECISION TIMING"
        home
        statusColor={statusColor}
        statusLabel={statusLabel}
      />
      <ScrollView
        contentContainerStyle={{ padding: SPACING.lg, paddingBottom: insets.bottom + SPACING.xl, gap: SPACING.lg }}
        showsVerticalScrollIndicator={false}
      >
        <Panel style={styles.readout}>
          <Mono size={54} weight="bold" color={COLORS.onSurface}>
            {fmt(elapsed)}
          </Mono>
          <Mono size={FONT_SIZE.lg} color={COLORS.onSurfaceSecondary}>
            {laps.length > 0 || running ? `LAP ${fmt(currentLapMs)}` : "LAP --:--.--"}
          </Mono>
        </Panel>

        <View style={styles.controls}>
          {!running && elapsed === 0 && (
            <TacticalButton testID="sw-start" label="START" onPress={start} style={{ flex: 1 }} />
          )}
          {running && (
            <>
              <TacticalButton testID="sw-lap" label="LAP" variant="ghost" onPress={lap} style={{ flex: 1 }} />
              <TacticalButton testID="sw-pause" label="PAUSE" variant="warning" onPress={pause} style={{ flex: 1 }} />
            </>
          )}
          {!running && elapsed > 0 && (
            <>
              <TacticalButton testID="sw-reset" label="RESET" variant="ghost" onPress={reset} style={{ flex: 1 }} />
              <TacticalButton testID="sw-resume" label="RESUME" onPress={start} style={{ flex: 1 }} />
            </>
          )}
        </View>

        {laps.length > 0 && (
          <View style={{ gap: SPACING.sm }}>
            <Display size={FONT_SIZE.lg} weight="semi" color={COLORS.onSurfaceSecondary} style={{ letterSpacing: 2 }}>
              LAPS
            </Display>
            {laps.map((total, i) => {
              const prevTotal = i + 1 < laps.length ? laps[i + 1] : 0;
              return (
                <View key={`${total}-${i}`} style={styles.lapRow}>
                  <Mono size={FONT_SIZE.base} color={COLORS.onSurfaceSecondary}>
                    LAP {String(laps.length - i).padStart(2, "0")}
                  </Mono>
                  <Mono size={FONT_SIZE.base} color={COLORS.brand}>
                    +{fmt(total - prevTotal)}
                  </Mono>
                  <Mono size={FONT_SIZE.base} color={COLORS.onSurface}>
                    {fmt(total)}
                  </Mono>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surface },
  readout: { alignItems: "center", gap: SPACING.sm, paddingVertical: SPACING["2xl"] },
  controls: { flexDirection: "row", gap: SPACING.md },
  lapRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    backgroundColor: COLORS.surfaceSecondary,
  },
});
