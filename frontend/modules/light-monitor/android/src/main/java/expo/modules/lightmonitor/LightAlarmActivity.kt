package expo.modules.lightmonitor

import android.app.Activity
import android.graphics.Color
import android.nfc.NfcAdapter
import android.nfc.Tag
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
// moment the service reports the lights are back on (ringing = false). When the
// alarm also requires an NFC chip, this screen reads tags and reports matches to
// the service so the alarm only clears once BOTH the lights are on AND the chip
// has been tapped.
class LightAlarmActivity : Activity(), NfcAdapter.ReaderCallback {

  private val handler = Handler(Looper.getMainLooper())
  private lateinit var luxText: TextView
  private lateinit var nfcText: TextView
  private var nfcAdapter: NfcAdapter? = null

  private val poll = object : Runnable {
    override fun run() {
      if (!LightMonitorService.ringing) {
        finish()
        return
      }
      val lux = LightMonitorService.latestLux
      luxText.text = if (lux < 0f) "-- LUX" else "${lux.toInt()} LUX  ·  NEED ≥ ${LightMonitorService.thresholdLux.toInt()}"
      val req = LightMonitorService.requiredNfcUid
      nfcText.text = when {
        req == null -> ""
        LightMonitorService.nfcTapped -> "✓ CHIP TAPPED"
        else -> "TAP YOUR NFC CHIP"
      }
      nfcText.setTextColor(if (LightMonitorService.nfcTapped) Color.parseColor("#00FF66") else Color.parseColor("#FFB700"))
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

    nfcAdapter = NfcAdapter.getDefaultAdapter(this)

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
    val labelText = TextView(this).apply {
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
    nfcText = TextView(this).apply {
      setTextColor(Color.parseColor("#FFB700"))
      textSize = 20f
      gravity = Gravity.CENTER
      setPadding(0, 28, 0, 0)
    }
    val hint = TextView(this).apply {
      text = "ALARM STOPS WHEN THE LIGHTS ARE ON" +
        (if (LightMonitorService.requiredNfcUid != null) " AND YOUR CHIP IS TAPPED" else "")
      setTextColor(Color.parseColor("#FF4136"))
      textSize = 13f
      gravity = Gravity.CENTER
      setPadding(0, 48, 0, 0)
    }

    root.addView(heading)
    root.addView(labelText)
    root.addView(luxText)
    root.addView(nfcText)
    root.addView(hint)
    setContentView(root)

    LightMonitorService.onAlarmStopped = { handler.post { finish() } }
  }

  private fun enableReader() {
    try {
      val flags = NfcAdapter.FLAG_READER_NFC_A or NfcAdapter.FLAG_READER_NFC_B or
        NfcAdapter.FLAG_READER_NFC_F or NfcAdapter.FLAG_READER_NFC_V or
        NfcAdapter.FLAG_READER_NO_PLATFORM_SOUNDS
      nfcAdapter?.enableReaderMode(this, this, flags, null)
    } catch (_: Throwable) {
    }
  }

  override fun onTagDiscovered(tag: Tag?) {
    val id = tag?.id ?: return
    val hex = id.joinToString("") { (it.toInt() and 0xff).toString(16).padStart(2, '0') }
    LightMonitorService.reportNfcUid(hex)
  }

  override fun onResume() {
    super.onResume()
    handler.post(poll)
    if (LightMonitorService.requiredNfcUid != null) enableReader()
  }

  override fun onPause() {
    super.onPause()
    handler.removeCallbacks(poll)
    try {
      nfcAdapter?.disableReaderMode(this)
    } catch (_: Throwable) {
    }
  }

  override fun onDestroy() {
    super.onDestroy()
    handler.removeCallbacks(poll)
    if (LightMonitorService.onAlarmStopped != null) LightMonitorService.onAlarmStopped = null
  }

  @Deprecated("Blocked on purpose — no manual dismiss")
  override fun onBackPressed() {
    // Intentionally ignore the back button: the only way out is to light the
    // room (and tap the chip when required).
  }
}
