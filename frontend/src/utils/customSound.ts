import { Platform } from "react-native";
import * as DocumentPicker from "expo-document-picker";
// Legacy FS API keeps the simple documentDirectory + copyAsync surface.
import * as FileSystem from "expo-file-system/legacy";

export interface PickedSound {
  uri: string;
  name: string;
}

// Opens Android's document picker (ACTION_OPEN_DOCUMENT under the hood) so the
// user can choose any audio file. We copy the file into the app's private
// document directory so it survives reboots and cache clears — the copied
// file:// URI is fed to the native alarm as `android.soundUri`.
export async function pickCustomSound(): Promise<PickedSound | null> {
  try {
    const res = await DocumentPicker.getDocumentAsync({
      // Allow any audio file plus mp4 (the audio track is extracted on playback).
      type: ["audio/*", "video/mp4"],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (res.canceled || !res.assets?.length) return null;

    const asset = res.assets[0];
    const name = asset.name || "custom-sound";
    let uri = asset.uri;

    if (Platform.OS !== "web" && FileSystem.documentDirectory) {
      try {
        const safe = name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const dest = `${FileSystem.documentDirectory}alarm_${Date.now()}_${safe}`;
        await FileSystem.copyAsync({ from: uri, to: dest });
        uri = dest;
      } catch {
        /* fall back to the cache uri */
      }
    }
    return { uri, name };
  } catch {
    return null;
  }
}
