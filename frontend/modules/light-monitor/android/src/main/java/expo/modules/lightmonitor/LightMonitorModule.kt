package expo.modules.lightmonitor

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
  }
}
