import { Platform } from "react-native";

// react-native-nfc-manager is a native module with no web support, and it is
// absent inside Expo Go. Load it lazily and defensively so the JS bundle never
// crashes in preview — NFC simply reports "unsupported" there.
type NfcModule = typeof import("react-native-nfc-manager");
let mod: NfcModule | null = null;
let started = false;

function load(): NfcModule | null {
  if (Platform.OS === "web") return null;
  if (mod) return mod;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require("react-native-nfc-manager");
    return mod;
  } catch {
    return null;
  }
}

/** True only on a native build where the device actually has NFC hardware. */
export async function isNfcSupported(): Promise<boolean> {
  const m = load();
  if (!m) return false;
  try {
    const Nfc = m.default;
    return await Nfc.isSupported();
  } catch {
    return false;
  }
}

function normalizeUid(raw: unknown): string | null {
  if (!raw) return null;
  // react-native-nfc-manager returns tag.id as a hex string on Android.
  if (typeof raw === "string") return raw.replace(/[^0-9a-fA-F]/g, "").toLowerCase() || null;
  if (Array.isArray(raw)) {
    return raw.map((b: number) => (b & 0xff).toString(16).padStart(2, "0")).join("");
  }
  return null;
}

/**
 * Scan a single NFC tag and return its UID as a lowercase hex string.
 * Resolves null if NFC is unsupported or the scan is cancelled / fails.
 */
export async function scanTagUid(): Promise<string | null> {
  const m = load();
  if (!m) return null;
  const Nfc = m.default;
  const NfcTech = m.NfcTech;
  try {
    if (!started) {
      await Nfc.start();
      started = true;
    }
    // Request several techs so blank / non-NDEF chips (most cheap stickers,
    // keyfobs, cards) can still be read — we only need the hardware UID.
    const techs =
      Platform.OS === "ios"
        ? [NfcTech.MifareIOS, NfcTech.Iso15693IOS, NfcTech.Ndef]
        : [NfcTech.NfcA, NfcTech.NfcB, NfcTech.NfcF, NfcTech.NfcV, NfcTech.IsoDep, NfcTech.Ndef];
    await Nfc.requestTechnology(techs, { alertMessage: "Hold your NFC chip near the phone" });
    const tag = await Nfc.getTag();
    return normalizeUid(tag?.id);
  } catch {
    return null;
  } finally {
    try {
      await Nfc.cancelTechnologyRequest();
    } catch {
      /* ignore */
    }
  }
}
