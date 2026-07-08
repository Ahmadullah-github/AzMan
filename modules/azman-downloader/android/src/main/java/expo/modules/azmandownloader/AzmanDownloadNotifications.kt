package expo.modules.azmandownloader

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import androidx.work.ForegroundInfo

private const val CHANNEL_ID = "azman-downloads"
internal const val NOTIFICATION_ID = 3127

object AzmanDownloadNotifications {
  fun createChannel(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      return
    }

    val channel = NotificationChannel(
      CHANNEL_ID,
      "AzMan downloads",
      NotificationManager.IMPORTANCE_LOW
    )
    val manager = context.getSystemService(NotificationManager::class.java)
    manager.createNotificationChannel(channel)
  }

  fun build(
    context: Context,
    title: String,
    text: String,
    progress: Int,
    max: Int,
    ongoing: Boolean,
    activeId: String? = null
  ): Notification {
    createChannel(context)

    val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent()
    val contentIntent = PendingIntent.getActivity(
      context,
      0,
      launchIntent,
      PendingIntent.FLAG_UPDATE_CURRENT or immutableFlag()
    )

    val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      Notification.Builder(context, CHANNEL_ID)
    } else {
      Notification.Builder(context)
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
        commandIntent(context, AzmanDownloadService.ACTION_PAUSE, activeId, 10)
      )
      builder.addAction(
        android.R.drawable.ic_menu_close_clear_cancel,
        "Cancel",
        commandIntent(context, AzmanDownloadService.ACTION_CANCEL, activeId, 11)
      )
    }

    return builder.build()
  }

  fun foregroundInfo(context: Context, task: DownloadTask?): ForegroundInfo {
    val notification = if (task == null) {
      build(context, "AzMan", "Recovering downloads", 0, 0, true)
    } else {
      val percent = percent(task)
      build(context, task.fileName, "$percent%", percent, 100, true, task.id)
    }

    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      ForegroundInfo(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
    } else {
      ForegroundInfo(NOTIFICATION_ID, notification)
    }
  }

  fun progressNotification(context: Context, task: DownloadTask, speedBytesPerSecond: Long): Notification {
    val percent = percent(task)
    val speed = if (speedBytesPerSecond > 0L) " - ${formatSpeed(speedBytesPerSecond)}" else ""
    return build(context, task.fileName, "$percent%$speed", percent, 100, true, task.id)
  }

  private fun percent(task: DownloadTask): Int {
    return if (task.totalBytes > 0L) {
      ((task.downloadedBytes * 100L) / task.totalBytes).toInt().coerceIn(0, 100)
    } else {
      0
    }
  }

  private fun commandIntent(context: Context, action: String, id: String, requestCode: Int): PendingIntent {
    val intent = Intent(context, AzmanDownloadService::class.java).apply {
      this.action = action
      putExtra(AzmanDownloadService.EXTRA_ID, id)
    }
    return PendingIntent.getService(
      context,
      requestCode,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or immutableFlag()
    )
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
