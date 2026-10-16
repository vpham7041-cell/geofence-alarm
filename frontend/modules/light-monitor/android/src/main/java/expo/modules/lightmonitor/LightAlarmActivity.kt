package expo.modules.lightmonitor

import android.app.Activity
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.WindowManager
import android.widget.LinearLayout
import android.widget.TextView

// Full-screen "TURN THE LIGHTS ON" screen shown over the lock screen while the
// morning alarm is ringing. There is no manual dismiss — it finishes itself the
// moment the service reports the lights are back on (ringing = false).
class LightAlarmActivity : Activity() {

  private val handler = Handler(Looper.getMainLooper())
  private lateinit var luxText: TextView
  private lateinit var labelText: TextView

  private val poll = object : Runnable {
    override fun run() {
      if (!LightMonitorService.ringing) {
        finish()
        return
      }
      val lux = LightMonitorService.latestLux
      luxText.text = if (lux < 0f) "-- LUX" else "${lux.toInt()} LUX  ·  NEED ≥ ${LightMonitorService.thresholdLux.toInt()}"
      handler.postDelayed(this, 500)
    }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      setShowWhenLocked(true)
      setTurnScreenOn(true)
    } else {
      @Suppress("DEPRECATION")
      window.addFlags(
        WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
          WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON or
          WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
      )
    }
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

    val root = LinearLayout(this).apply {
      orientation = LinearLayout.VERTICAL
      gravity = Gravity.CENTER
      setBackgroundColor(Color.parseColor("#0A0A0A"))
      setPadding(48, 48, 48, 48)
    }

    val heading = TextView(this).apply {
      text = "TURN THE LIGHTS ON"
      setTextColor(Color.parseColor("#FF4136"))
      textSize = 30f
      gravity = Gravity.CENTER
    }
    labelText = TextView(this).apply {
      text = LightMonitorService.ringingLabel.uppercase()
      setTextColor(Color.parseColor("#00FF66"))
      textSize = 16f
      gravity = Gravity.CENTER
      setPadding(0, 24, 0, 0)
    }
    luxText = TextView(this).apply {
      setTextColor(Color.parseColor("#AAAAAA"))
      textSize = 18f
      gravity = Gravity.CENTER
      setPadding(0, 32, 0, 0)
    }
    val hint = TextView(this).apply {
      text = "ALARM STOPS AUTOMATICALLY WHEN THE LIGHTS ARE BACK ON"
      setTextColor(Color.parseColor("#FF4136"))
      textSize = 13f
      gravity = Gravity.CENTER
      setPadding(0, 48, 0, 0)
    }

    root.addView(heading)
    root.addView(labelText)
    root.addView(luxText)
    root.addView(hint)
    setContentView(root)

    LightMonitorService.onAlarmStopped = { handler.post { finish() } }
  }

  override fun onResume() {
    super.onResume()
    handler.post(poll)
  }

  override fun onPause() {
    super.onPause()
    handler.removeCallbacks(poll)
  }

  override fun onDestroy() {
    super.onDestroy()
    handler.removeCallbacks(poll)
    if (LightMonitorService.onAlarmStopped != null) LightMonitorService.onAlarmStopped = null
  }

  @Deprecated("Blocked on purpose — no manual dismiss")
  override fun onBackPressed() {
    // Intentionally ignore the back button: the only way out is to light the room.
  }
}
