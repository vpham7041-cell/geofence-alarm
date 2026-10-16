package expo.modules.lightmonitor

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build

// Restarts the light monitor after a reboot if the user had it running.
class BootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    if (intent?.action != Intent.ACTION_BOOT_COMPLETED) return
    val cfg = LightMonitorService.savedConfig(context) ?: return
    val svc = Intent(context, LightMonitorService::class.java).apply {
      action = LightMonitorService.ACTION_START
      putExtra(LightMonitorService.EXTRA_CONFIG, cfg)
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      context.startForegroundService(svc)
    } else {
      context.startService(svc)
    }
  }
}
