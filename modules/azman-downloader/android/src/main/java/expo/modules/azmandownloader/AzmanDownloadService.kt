package expo.modules.azmandownloader

import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.IBinder

private const val ACTION_ENQUEUE = "expo.modules.azmandownloader.ENQUEUE"
private const val ACTION_RESUME = "expo.modules.azmandownloader.RESUME"
private const val EXTRA_TASK = "task"

class AzmanDownloadService : Service(), AzmanDownloadManager.NotificationDelegate {
  override fun onCreate() {
    super.onCreate()
    AzmanDownloadNotifications.createChannel(this)
    AzmanDownloadManager.notificationDelegate = this
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    startForeground(
      NOTIFICATION_ID,
      AzmanDownloadNotifications.build(this, "AzMan", "Preparing downloads", 0, 0, false)
    )

    when (intent?.action) {
      ACTION_ENQUEUE -> intent.getStringExtra(EXTRA_TASK)
        ?.let { DownloadTask.fromJson(org.json.JSONObject(it)) }
        ?.let { AzmanDownloadManager.enqueue(this, it) }
      ACTION_PAUSE -> intent.getStringExtra(EXTRA_ID)?.let {
        AzmanDownloadManager.pause(this, it)
        AzmanDownloadManager.ensureWorker(this)
      }
      ACTION_RESUME -> intent.getStringExtra(EXTRA_ID)?.let { AzmanDownloadManager.resume(this, it) }
      ACTION_CANCEL -> intent.getStringExtra(EXTRA_ID)?.let {
        AzmanDownloadManager.cancel(this, it)
        AzmanDownloadManager.ensureWorker(this)
      }
      else -> AzmanDownloadManager.ensureWorker(this)
    }

    return START_STICKY
  }

  override fun onDestroy() {
    if (AzmanDownloadManager.notificationDelegate === this) {
      AzmanDownloadManager.notificationDelegate = null
    }
    if (AzmanDownloadManager.hasPendingWork(this)) {
      AzmanDownloadRecoveryWorker.schedule(this)
    }
    super.onDestroy()
  }

  override fun onTimeout(startId: Int, fgsType: Int) {
    AzmanDownloadManager.requeueActiveForTimeout(this)
    AzmanDownloadRecoveryWorker.schedule(this)
    stopSelf(startId)
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun show(task: DownloadTask, speedBytesPerSecond: Long) {
    startForeground(
      NOTIFICATION_ID,
      AzmanDownloadNotifications.progressNotification(this, task, speedBytesPerSecond)
    )
  }

  override fun idle() {
    stopForeground(STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  companion object {
    internal const val ACTION_PAUSE = "expo.modules.azmandownloader.PAUSE"
    internal const val ACTION_CANCEL = "expo.modules.azmandownloader.CANCEL"
    internal const val EXTRA_ID = "id"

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
