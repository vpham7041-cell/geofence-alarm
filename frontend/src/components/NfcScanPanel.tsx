import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { COLORS, FONT_SIZE, RADIUS, SPACING } from "@/src/theme/tokens";
import { Mono } from "@/src/components/ui";
import { NfcChip } from "@/src/types";
import { isNfcSupported, scanTagUid } from "@/src/utils/nfc";

/** Ring-screen panel: tap the assigned chip to satisfy the NFC dismissal step. */
export default function NfcScanPanel({
  chip,
  done,
  onMatched,
}: {
  chip?: NfcChip;
  done: boolean;
  onMatched: () => void;
}) {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [scanning, setScanning] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    isNfcSupported().then(setSupported);
  }, []);

  const scan = async () => {
    if (!chip) return;
    setScanning(true);
    setMsg("HOLD THE CHIP TO YOUR PHONE...");
    const uid = await scanTagUid();
    setScanning(false);
    if (uid && uid === chip.uid.toLowerCase()) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setMsg(null);
      onMatched();
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      setMsg(uid ? "WRONG CHIP — TRY AGAIN" : "SCAN CANCELLED — TRY AGAIN");
    }
  };

  const color = done ? COLORS.brand : COLORS.warning;
  return (
    <View style={styles.panel} testID="nfc-scan-panel">
      <View style={styles.row}>
        <MaterialCommunityIcons name={done ? "check-decagram" : "nfc-tap"} size={18} color={color} />
        <Mono size={FONT_SIZE.sm} color={color} weight="bold" style={{ flex: 1 }}>
          {done ? "CHIP TAPPED" : `TAP CHIP: ${(chip?.name ?? "MISSING CHIP").toUpperCase()}`}
        </Mono>
      </View>
      {!chip && <Mono size={10} color={COLORS.error}>{"// ASSIGNED CHIP WAS DELETED — RE-ADD IT IN NFC CHIPS"}</Mono>}
      {!done && chip && (
        supported ? (
          <Pressable testID="nfc-scan-btn" onPress={scan} disabled={scanning} style={[styles.btn, scanning && { opacity: 0.5 }]}>
            <MaterialCommunityIcons name="nfc" size={16} color={COLORS.onSurfaceInverse} />
            <Mono weight="bold" color={COLORS.onSurfaceInverse}>{scanning ? "SCANNING..." : "SCAN CHIP"}</Mono>
          </Pressable>
        ) : (
          <Pressable testID="nfc-sim-tap" onPress={onMatched} style={styles.diag}>
            <MaterialCommunityIcons name="flask-outline" size={16} color={COLORS.info} />
            <Mono size={FONT_SIZE.sm} color={COLORS.info}>DIAGNOSTIC · SIMULATE CHIP TAP</Mono>
          </Pressable>
        )
      )}
      {!!msg && <Mono size={10} color={COLORS.onSurfaceSecondary}>{msg}</Mono>}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { alignSelf: "stretch", marginTop: SPACING.lg, backgroundColor: COLORS.surfaceSecondary, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md, padding: SPACING.lg, gap: SPACING.sm },
  row: { flexDirection: "row", alignItems: "center", gap: SPACING.sm },
  btn: { flexDirection: "row", gap: SPACING.sm, alignItems: "center", justifyContent: "center", backgroundColor: COLORS.brand, borderRadius: RADIUS.sm, paddingVertical: SPACING.md, minHeight: 48 },
  diag: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: SPACING.sm, paddingVertical: SPACING.sm, minHeight: 48 },
});
