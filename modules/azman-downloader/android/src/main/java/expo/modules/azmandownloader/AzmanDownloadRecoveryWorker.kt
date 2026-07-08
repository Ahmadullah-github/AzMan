package expo.modules.azmandownloader

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import kotlinx.coroutines.runBlocking

private const val RECOVERY_WORK_NAME = "azman-download-recovery"

class AzmanDownloadRecoveryWorker(
  appContext: Context,
  workerParams: WorkerParameters
) : CoroutineWorker(appContext, workerParams), AzmanDownloadManager.NotificationDelegate {
  override suspend fun doWork(): Result {
    if (!AzmanDownloadManager.hasPendingWork(applicationContext)) {
      return Result.success()
    }

    if (AzmanDownloadManager.isQueueRunning()) {
      return Result.retry()
    }

    setForeground(AzmanDownloadNotifications.foregroundInfo(applicationContext, null))

    return try {
      AzmanDownloadManager.runQueueBlocking(applicationContext, this)
      Result.success()
    } catch (_: Throwable) {
      Result.retry()
    }
  }

  override fun show(task: DownloadTask, speedBytesPerSecond: Long) {
    runBlocking {
      setForeground(AzmanDownloadNotifications.foregroundInfo(applicationContext, task))
    }
  }

  override fun idle() = Unit

  companion object {
    fun schedule(context: Context) {
      val request = OneTimeWorkRequestBuilder<AzmanDownloadRecoveryWorker>()
        .setConstraints(
          Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build()
        )
        .build()

      WorkManager.getInstance(context.applicationContext).enqueueUniqueWork(
        RECOVERY_WORK_NAME,
        ExistingWorkPolicy.KEEP,
        request
      )
    }
  }
}
