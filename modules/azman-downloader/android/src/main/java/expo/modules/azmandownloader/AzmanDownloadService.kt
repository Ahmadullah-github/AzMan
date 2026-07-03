package expo.modules.azmandownloader

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.IBinder

private const val ACTION_ENQUEUE = "expo.modules.azmandownloader.ENQUEUE"
private const val ACTION_PAUSE = "expo.modules.azmandownloader.PAUSE"
private const val ACTION_RESUME = "expo.modules.azmandownloader.RESUME"
private const val ACTION_CANCEL = "expo.modules.azmandownloader.CANCEL"
private const val EXTRA_TASK = "task"
private const val EXTRA_ID = "id"
private const val CHANNEL_ID = "azman-downloads"
private const val NOTIFICATION_ID = 3127

class AzmanDownloadService : Service(), AzmanDownloadManager.NotificationDelegate {
  override fun onCreate() {
    super.onCreate()
    createChannel()
    AzmanDownloadManager.notificationDelegate = this
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    startForeground(NOTIFICATION_ID, buildNotification("AzMan", "Preparing downloads", 0, 0, false))

    when (intent?.action) {
      ACTION_ENQUEUE -> intent.getStringExtra(EXTRA_TASK)
        ?.let { DownloadTask.fromJson(org.json.JSONObject(it)) }
        ?.let { AzmanDownloadManager.enqueue(this, it) }
      ACTION_PAUSE -> intent.getStringExtra(EXTRA_ID)?.let { AzmanDownloadManager.pause(this, it) }
      ACTION_RESUME -> intent.getStringExtra(EXTRA_ID)?.let { AzmanDownloadManager.resume(this, it) }
      ACTION_CANCEL -> intent.getStringExtra(EXTRA_ID)?.let { AzmanDownloadManager.cancel(this, it) }
      else -> AzmanDownloadManager.ensureWorker(this)
    }

    return START_STICKY
  }

  override fun onDestroy() {
    if (AzmanDownloadManager.notificationDelegate === this) {
      AzmanDownloadManager.notificationDelegate = null
    }
    super.onDestroy()
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun show(task: DownloadTask, speedBytesPerSecond: Long) {
    val percent = if (task.totalBytes > 0L) {
      ((task.downloadedBytes * 100L) / task.totalBytes).toInt().coerceIn(0, 100)
    } else {
      0
    }
    val speed = if (speedBytesPerSecond > 0L) " - ${formatSpeed(speedBytesPerSecond)}" else ""
    val notification = buildNotification(task.fileName, "$percent%$speed", percent, 100, true, task.id)
    startForeground(NOTIFICATION_ID, notification)
  }

  override fun idle() {
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  private fun createChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      return
    }

    val channel = NotificationChannel(
      CHANNEL_ID,
      "AzMan downloads",
      NotificationManager.IMPORTANCE_LOW
    )
    val manager = getSystemService(NotificationManager::class.java)
    manager.createNotificationChannel(channel)
  }

  private fun buildNotification(
    title: String,
    text: String,
    progress: Int,
    max: Int,
    ongoing: Boolean,
    activeId: String? = null
  ): Notification {
    val launchIntent = packageManager.getLaunchIntentForPackage(packageName) ?: Intent()
    val contentIntent = PendingIntent.getActivity(
      this,
      0,
      launchIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or immutableFlag()
    )

    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(this, CHANNEL_ID)
    } else {
      Notification.Builder(this)
    }

    builder
      .setContentTitle(title)
      .setContentText(text)
      .setSmallIcon(android.R.drawable.stat_sys_download)
      .setContentIntent(contentIntent)
      .setOngoing(ongoing)
      .setOnlyAlertOnce(true)

    if (max > 0) {
      builder.setProgress(max, progress, false)
    } else {
      builder.setProgress(0, 0, true)
    }

    if (activeId != null) {
      builder.addAction(
        android.R.drawable.ic_media_pause,
        "Pause",
        commandIntent(ACTION_PAUSE, activeId, 10)
      )
      builder.addAction(
        android.R.drawable.ic_menu_close_clear_cancel,
        "Cancel",
        commandIntent(ACTION_CANCEL, activeId, 11)
      )
    }

    return builder.build()
  }

  private fun commandIntent(action: String, id: String, requestCode: Int): PendingIntent {
    val intent = Intent(this, AzmanDownloadService::class.java).apply {
      this.action = action
      putExtra(EXTRA_ID, id)
    }
    return PendingIntent.getService(
      this,
      requestCode,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or immutableFlag()
    )
  }

  companion object {
    fun enqueue(context: Context, task: DownloadTask) {
      start(context, Intent(context, AzmanDownloadService::class.java).apply {
        action = ACTION_ENQUEUE
        putExtra(EXTRA_TASK, task.toJson().toString())
      })
    }

    fun pause(context: Context, id: String) {
      start(context, command(context, ACTION_PAUSE, id))
    }

    fun resume(context: Context, id: String) {
      start(context, command(context, ACTION_RESUME, id))
    }

    fun cancel(context: Context, id: String) {
      start(context, command(context, ACTION_CANCEL, id))
    }

    private fun command(context: Context, action: String, id: String): Intent {
      return Intent(context, AzmanDownloadService::class.java).apply {
        this.action = action
        putExtra(EXTRA_ID, id)
      }
    }

    private fun start(context: Context, intent: Intent) {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        context.startForegroundService(intent)
      } else {
        context.startService(intent)
      }
    }
  }
}

private fun immutableFlag(): Int {
  return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0
}

private fun formatSpeed(bytesPerSecond: Long): String {
  val units = arrayOf("B/s", "KB/s", "MB/s", "GB/s")
  var value = bytesPerSecond.toDouble()
  var unit = 0
  while (value >= 1024.0 && unit < units.lastIndex) {
    value /= 1024.0
    unit += 1
  }
  return "%.1f %s".format(value, units[unit])
}
