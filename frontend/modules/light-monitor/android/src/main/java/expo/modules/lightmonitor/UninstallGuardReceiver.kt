package expo.modules.lightmonitor

import android.app.admin.DeviceAdminReceiver
import android.content.Context
import android.content.Intent

/**
 * Device-admin receiver backing the Uninstall Guard.
 *
 * While this admin is active, Android refuses a normal uninstall of the app —
 * the admin has to be deactivated first. Ultimate Alarm only deactivates it
 * from inside the app (LightMonitorModule.removeUninstallGuard), and the app
 * refuses to do that while an alarm is ringing, a commitment lock / morning
 * window is active, or a guard time-lock is still running.
 *
 * Deliberately minimal: no policies are enforced by this receiver itself; the
 * admin status alone is what blocks the simple uninstall path.
 */
class UninstallGuardReceiver : DeviceAdminReceiver() {

  // Shown by Android when the user tries to deactivate the admin from the
  // system Settings page — one last speed bump pointing back into the app.
  override fun onDisableRequested(context: Context, intent: Intent): CharSequence {
    return "An alarm lock is active — the guard can only be turned off inside Ultimate Alarm."
  }
}
