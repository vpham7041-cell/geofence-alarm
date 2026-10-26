package expo.modules.lightmonitor

import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.hardware.Sensor
import android.hardware.SensorManager
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class LightMonitorModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw IllegalStateException("React context unavailable")

  override fun definition() = ModuleDefinition {
    Name("LightMonitor")

    // Starts (or re-syncs) the foreground service. `configJson` is the
    // serialized LightMonitorConfig from JS.
    AsyncFunction("startMonitoring") { configJson: String ->
      val intent = Intent(context, LightMonitorService::class.java).apply {
        action = LightMonitorService.ACTION_START
        putExtra(LightMonitorService.EXTRA_CONFIG, configJson)
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        context.startForegroundService(intent)
      } else {
        context.startService(intent)
      }
    }

    AsyncFunction("stopMonitoring") {
      val intent = Intent(context, LightMonitorService::class.java).apply {
        action = LightMonitorService.ACTION_STOP
      }
      context.startService(intent)
    }

    Function("isAvailable") {
      val sm = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
      sm?.getDefaultSensor(Sensor.TYPE_LIGHT) != null
    }

    // ---- Uninstall Guard (Device Admin) ----
    // While our DeviceAdminReceiver is an active admin, Android refuses a
    // normal uninstall. The app activates it via the system consent screen
    // (requestUninstallGuard) and removes it itself (removeUninstallGuard) —
    // the app-side refuses removal while an alarm/lock is running.

    Function("isUninstallGuardActive") {
      try {
        val ctx = context
        val dpm = ctx.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
        val component = ComponentName(ctx, UninstallGuardReceiver::class.java)
        dpm?.isAdminActive(component) ?: false
      } catch (e: Exception) {
        false
      }
    }

    // Launches Android's device-admin activation screen. Returns true when the
    // screen was launched (or the admin is already active); the user's answer
    // arrives asynchronously, so JS re-reads isUninstallGuardActive afterwards.
    Function("requestUninstallGuard") {
      try {
        val ctx = context
        val component = ComponentName(ctx, UninstallGuardReceiver::class.java)
        val dpm = ctx.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
        if (dpm?.isAdminActive(component) == true) {
          true
        } else {
          val intent = Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN).apply {
            putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, component)
            putExtra(
              DevicePolicyManager.EXTRA_ADD_EXPLANATION,
              "While the Uninstall Guard is on, Ultimate Alarm can't be uninstalled. " +
                "While an alarm or lock is running, the guard can't be turned off."
            )
          }
          val activity = appContext.currentActivity
          if (activity != null) {
            activity.startActivity(intent)
          } else {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            ctx.startActivity(intent)
          }
          true
        }
      } catch (e: Exception) {
        false
      }
    }

    // Removes our own admin status. Returns true only if it was active and
    // has now been removed.
    Function("removeUninstallGuard") {
      try {
        val ctx = context
        val dpm = ctx.getSystemService(Context.DEVICE_POLICY_SERVICE) as? DevicePolicyManager
        val component = ComponentName(ctx, UninstallGuardReceiver::class.java)
        if (dpm?.isAdminActive(component) == true) {
          dpm.removeActiveAdmin(component)
          true
        } else {
          false
        }
      } catch (e: Exception) {
        false
      }
    }
  }
}
