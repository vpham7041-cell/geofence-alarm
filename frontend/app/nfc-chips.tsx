import React, { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { COLORS, FONT, FONT_SIZE, RADIUS, SPACING } from "@/src/theme/tokens";
import SubHeader from "@/src/components/SubHeader";
import { Mono, TacticalButton } from "@/src/components/ui";
import { useAlarms } from "@/src/context/AlarmContext";
import { useToast } from "@/src/context/ToastContext";
import { scanTagUid, isNfcSupported } from "@/src/utils/nfc";

export default function NfcChips() {
  const insets = useSafeAreaInsets();
  const { nfcChips, addNfcChip, renameNfcChip, deleteNfcChip, alarms, morningAlarms } = useAlarms();
  const toast = useToast();

  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [scanning, setScanning] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameText, setRenameText] = useState("");

  const scanAndSave = async () => {
    const supported = await isNfcSupported();
    if (!supported) {
      toast("NFC UNAVAILABLE — NEEDS A DEVICE BUILD", "error");
      return;
    }
    setScanning(true);
    toast("HOLD A CHIP TO THE PHONE...", "info");
    const uid = await scanTagUid();
    setScanning(false);
    if (!uid) {
      toast("SCAN CANCELLED / FAILED", "warning");
      return;
    }
    if (nfcChips.some((c) => c.uid === uid)) {
      toast("THAT CHIP IS ALREADY SAVED", "warning");
      return;
    }
    await addNfcChip(name, uid);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    toast("CHIP SAVED", "success");
    setName("");
    setAdding(false);
  };

  // A chip still assigned to an alarm can't be deleted — otherwise that alarm
  // would become impossible to dismiss. Unassign it in the alarm editor first.
  const removeChip = async (id: string) => {
    const inUse = alarms.filter((a) => a.nfcChipId === id).length + morningAlarms.filter((m) => m.nfcChipId === id).length;
    if (inUse > 0) {
      toast(`IN USE BY ${inUse} ALARM${inUse > 1 ? "S" : ""} — UNASSIGN FIRST`, "error");
      return;
    }
    await deleteNfcChip(id);
    toast("CHIP DELETED", "warning");
  };

  const saveRename = async () => {
    if (renaming) {
      await renameNfcChip(renaming, renameText);
      toast("CHIP RENAMED", "success");
      setRenaming(null);
    }
  };

  return (
    <View style={styles.container}>
      <SubHeader title="NFC CHIPS" subtitle="// SAVED TAGS · SHARED BY ALL ALARMS" />
      <ScrollView contentContainerStyle={{ padding: SPACING.lg, paddingBottom: insets.bottom + 120, gap: SPACING.lg }} showsVerticalScrollIndicator={false}>
        <View style={styles.infoBox}>
          <MaterialCommunityIcons name="nfc-variant" size={18} color={COLORS.brand} />
          <Mono size={10} color={COLORS.onSurfaceSecondary} style={{ flex: 1 }}>
            {"// SCAN A CHIP AND NAME IT, THEN ASSIGN IT AS A DISMISSAL OPTION ON ANY MORNING OR GEOFENCE ALARM. NFC WORKS ONLY ON A REAL DEVICE BUILD, NOT IN PREVIEW/EXPO GO."}
          </Mono>
        </View>

        {nfcChips.length === 0 ? (
          <View style={styles.empty}>
            <MaterialCommunityIcons name="nfc-tap" size={40} color={COLORS.surfaceTertiary} />
            <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary}>NO CHIPS SAVED YET</Mono>
          </View>
        ) : (
          nfcChips.map((c) => (
            <View key={c.id} style={styles.chipRow} testID={`nfc-chip-${c.id}`}>
              <MaterialCommunityIcons name="integrated-circuit-chip" size={22} color={COLORS.brand} />
              <View style={{ flex: 1 }}>
                <Mono size={FONT_SIZE.base} color={COLORS.onSurface} weight="bold">{c.name.toUpperCase()}</Mono>
                <Mono size={10} color={COLORS.onSurfaceSecondary}>UID {c.uid}</Mono>
              </View>
              <Pressable testID={`nfc-rename-${c.id}`} onPress={() => { setRenaming(c.id); setRenameText(c.name); }} hitSlop={8} style={{ padding: 4 }}>
                <MaterialCommunityIcons name="pencil-outline" size={20} color={COLORS.onSurfaceSecondary} />
              </Pressable>
              <Pressable testID={`nfc-delete-${c.id}`} onPress={() => removeChip(c.id)} hitSlop={8} style={{ padding: 4 }}>
                <MaterialCommunityIcons name="trash-can-outline" size={20} color={COLORS.error} />
              </Pressable>
            </View>
          ))
        )}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + SPACING.md }]}>
        <TacticalButton
          testID="nfc-add"
          label="ADD CHIP"
          onPress={() => { setName(""); setAdding(true); }}
          icon={<MaterialCommunityIcons name="plus" size={18} color={COLORS.onSurfaceInverse} />}
        />
      </View>

      {/* add modal */}
      <Modal visible={adding} transparent animationType="fade" onRequestClose={() => setAdding(false)}>
        <View style={styles.backdrop}>
          <View style={styles.panel}>
            <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary} weight="bold">NAME THIS CHIP</Mono>
            <TextInput
              testID="nfc-name"
              value={name}
              onChangeText={setName}
              placeholder="e.g. BATHROOM TAG"
              placeholderTextColor={COLORS.onSurfaceSecondary}
              style={styles.input}
              autoFocus
            />
            <Mono size={10} color={COLORS.onSurfaceSecondary}>{scanning ? "// HOLD THE CHIP TO THE BACK OF YOUR PHONE..." : "// TAP SCAN, THEN TOUCH THE CHIP TO YOUR PHONE"}</Mono>
            <View style={styles.modalActions}>
              <Pressable testID="nfc-cancel" onPress={() => setAdding(false)} style={[styles.mBtn, styles.mGhost]}>
                <Mono weight="bold" color={COLORS.onSurfaceSecondary}>CANCEL</Mono>
              </Pressable>
              <Pressable testID="nfc-scan" onPress={scanAndSave} disabled={scanning} style={[styles.mBtn, styles.mPrimary, scanning && { opacity: 0.5 }]}>
                <MaterialCommunityIcons name="nfc" size={16} color={COLORS.onSurfaceInverse} />
                <Mono weight="bold" color={COLORS.onSurfaceInverse}>{scanning ? "SCANNING" : "SCAN & SAVE"}</Mono>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* rename modal */}
      <Modal visible={!!renaming} transparent animationType="fade" onRequestClose={() => setRenaming(null)}>
        <View style={styles.backdrop}>
          <View style={styles.panel}>
            <Mono size={FONT_SIZE.sm} color={COLORS.onSurfaceSecondary} weight="bold">RENAME CHIP</Mono>
            <TextInput
              testID="nfc-rename-input"
              value={renameText}
              onChangeText={setRenameText}
              placeholderTextColor={COLORS.onSurfaceSecondary}
              style={styles.input}
              autoFocus
            />
            <View style={styles.modalActions}>
              <Pressable onPress={() => setRenaming(null)} style={[styles.mBtn, styles.mGhost]}>
                <Mono weight="bold" color={COLORS.onSurfaceSecondary}>CANCEL</Mono>
              </Pressable>
              <Pressable testID="nfc-rename-save" onPress={saveRename} style={[styles.mBtn, styles.mPrimary]}>
                <Mono weight="bold" color={COLORS.onSurfaceInverse}>SAVE</Mono>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.surface },
  infoBox: { flexDirection: "row", alignItems: "flex-start", gap: SPACING.sm, backgroundColor: COLORS.surfaceSecondary, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, padding: SPACING.md },
  empty: { alignItems: "center", gap: SPACING.sm, paddingVertical: SPACING.xl * 2 },
  chipRow: { flexDirection: "row", alignItems: "center", gap: SPACING.md, backgroundColor: COLORS.surfaceSecondary, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.md, paddingHorizontal: SPACING.lg, paddingVertical: SPACING.md },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: COLORS.surface, borderTopWidth: 1, borderTopColor: COLORS.border, paddingHorizontal: SPACING.lg, paddingTop: SPACING.md },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.75)", alignItems: "center", justifyContent: "center", padding: SPACING.lg },
  panel: { width: "100%", maxWidth: 360, backgroundColor: COLORS.surfaceSecondary, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.lg, padding: SPACING.lg, gap: SPACING.md },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: RADIUS.sm, paddingHorizontal: SPACING.md, paddingVertical: SPACING.md, color: COLORS.onSurface, fontFamily: FONT.mono, fontSize: FONT_SIZE.base },
  modalActions: { flexDirection: "row", gap: SPACING.md, marginTop: SPACING.sm },
  mBtn: { flex: 1, flexDirection: "row", gap: SPACING.sm, paddingVertical: SPACING.md, borderRadius: RADIUS.sm, alignItems: "center", justifyContent: "center" },
  mGhost: { borderWidth: 1, borderColor: COLORS.border },
  mPrimary: { backgroundColor: COLORS.brand },
});
