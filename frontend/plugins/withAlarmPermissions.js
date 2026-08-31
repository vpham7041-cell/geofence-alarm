// Local config plugin replacing react-native-alarm-scheduler's buggy app.plugin.js.
// The upstream plugin passed modResults.manifest (instead of modResults) to
// AndroidConfig.Permissions.addPermission(), crashing prebuild with
// "Cannot read properties of undefined (reading 'uses-permission')".
// This adds the exact same Android permissions correctly. The native alarm
// Activity/Service/Receiver are contributed by the library's own
// AndroidManifest.xml via autolinking manifest-merge, so only permissions are needed.
const { withAndroidManifest, AndroidConfig } = require('@expo/config-plugins');

const withAlarmPermissions = (config) => {
  return withAndroidManifest(config, (modConfig) => {
    const androidManifest = modConfig.modResults;
    if (!androidManifest.manifest['uses-permission']) {
      androidManifest.manifest['uses-permission'] = [];
    }
    const perms = [
      'android.permission.SCHEDULE_EXACT_ALARM',
      'android.permission.USE_EXACT_ALARM',
      'android.permission.POST_NOTIFICATIONS',
      'com.android.alarm.permission.SET_ALARM',
    ];
    for (const p of perms) {
      AndroidConfig.Permissions.addPermission(androidManifest, p);
    }
    return modConfig;
  });
};

module.exports = withAlarmPermissions;
