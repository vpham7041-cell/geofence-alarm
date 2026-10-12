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
      // Pin the alarm stream (native alarm engine plays here).
      await VolumeManager.setVolume(1.0, {
        type: "alarm",
        showUI: false,
        playSound: false,
      });
      // The in-app custom-sound player (expo-audio) plays on the MUSIC stream,
      // so raise that too or the picked file is inaudible even while vibrating.
      await VolumeManager.setVolume(1.0, {
        type: "music",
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

  async play(uri: string) {
    if (!AudioModule?.createAudioPlayer) return;
    try {
      this.stop();
      // CRITICAL: without this the OS mutes playback when the phone is on
      // silent/vibrate, so the alarm would only buzz. This forces the sound to
      // play regardless of the ringer switch and keeps it going in background.
      if (AudioModule.setAudioModeAsync) {
        await AudioModule.setAudioModeAsync({
          playsInSilentMode: true,
          shouldPlayInBackground: true,
          interruptionMode: "doNotMix",
          shouldRouteThroughEarpiece: false,
        });
      }
      const p = AudioModule.createAudioPlayer({ uri });
      p.loop = true;
      p.volume = 1;
      p.play();
      player = p;
    } catch {
      /* ignore */
    }
  },

  // Plays the bundled alarm tone on loop (used by the morning light alarm,
  // which has no user-picked sound).
  async playDefault() {
    if (!AudioModule?.createAudioPlayer) return;
    try {
      this.stop();
      if (AudioModule.setAudioModeAsync) {
        await AudioModule.setAudioModeAsync({
          playsInSilentMode: true,
          shouldPlayInBackground: true,
          interruptionMode: "doNotMix",
          shouldRouteThroughEarpiece: false,
        });
      }
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const p = AudioModule.createAudioPlayer(require("@/assets/sounds/alarm.wav"));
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
