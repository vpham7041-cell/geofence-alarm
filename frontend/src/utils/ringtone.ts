import { Platform } from "react-native";
import Constants, { ExecutionEnvironment } from "expo-constants";

// react-native-volume-manager is a native module (not in Expo Go/web). We use
// it on the in-app ring screen to force the alarm stream to max and to swallow
// the hardware volume buttons while the alarm is ringing. expo-audio plays the
// user's custom sound in-app when the native alarm engine isn't the one ringing
// (i.e. inside Expo Go / web preview, or the "test ring" preview).
const IS_EXPO_GO =
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
const NATIVE =
  Platform.OS !== "web" && !(Platform.OS === "android" && IS_EXPO_GO);

let VolumeManager: any;
if (NATIVE) {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    VolumeManager = require("react-native-volume-manager").VolumeManager;
  } catch {
    VolumeManager = undefined;
  }
}

let AudioModule: any;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  AudioModule = require("expo-audio");
} catch {
  AudioModule = undefined;
}

let player: any = null;

export const ringtone = {
  async forceMaxVolume() {
    if (!VolumeManager) return;
    try {
      await VolumeManager.setVolume(1.0, {
        type: "alarm",
        showUI: false,
        playSound: false,
      });
      // Hiding the native UI makes the library intercept the hardware volume
      // keys while the app is in the foreground.
      VolumeManager.showNativeVolumeUI?.({ enabled: false });
    } catch {
      /* ignore */
    }
  },

  restoreVolumeUI() {
    if (!VolumeManager) return;
    try {
      VolumeManager.showNativeVolumeUI?.({ enabled: true });
    } catch {
      /* ignore */
    }
  },

  play(uri: string) {
    if (!AudioModule?.createAudioPlayer) return;
    try {
      this.stop();
      const p = AudioModule.createAudioPlayer({ uri });
      p.loop = true;
      p.volume = 1;
      p.play();
      player = p;
    } catch {
      /* ignore */
    }
  },

  stop() {
    if (player) {
      try {
        player.remove();
      } catch {
        /* ignore */
      }
      player = null;
    }
  },
};
