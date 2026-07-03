package expo.modules.azmandownloader

import android.os.Handler
import android.os.Looper

object AzmanDownloadEvents {
  interface Listener {
    fun emit(name: String, payload: Map<String, Any?>)
  }

  @Volatile
  var listener: Listener? = null

  private val mainHandler = Handler(Looper.getMainLooper())

  fun emit(name: String, payload: Map<String, Any?>) {
    val currentListener = listener ?: return
    mainHandler.post {
      currentListener.emit(name, payload)
    }
  }
}
