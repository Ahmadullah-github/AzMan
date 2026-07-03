package expo.modules.azmandownloader

import android.content.Context
import android.net.Uri
import android.os.PowerManager
import android.provider.DocumentsContract
import androidx.documentfile.provider.DocumentFile
import java.io.BufferedInputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors
import org.json.JSONArray

private const val PREFS_NAME = "azman_downloader"
private const val KEY_DIRECTORY_URI = "directoryUri"
private const val KEY_TASKS = "tasks"
private const val UNSUPPORTED_LINK_MESSAGE = "This link is not supported yet."

object AzmanDownloadManager {
  interface NotificationDelegate {
    fun show(task: DownloadTask, speedBytesPerSecond: Long)
    fun idle()
  }

  @Volatile
  var notificationDelegate: NotificationDelegate? = null

  private val lock = Any()
  private val executor = Executors.newSingleThreadExecutor()
  private val tasks = linkedMapOf<String, DownloadTask>()
  private var workerRunning = false
  private var activeConnection: HttpURLConnection? = null

  fun enqueue(context: Context, task: DownloadTask) {
    synchronized(lock) {
      load(context)
      tasks[task.id] = task
      persist(context)
    }
    emitQueue()
    ensureWorker(context)
  }

  fun pause(context: Context, id: String) {
    synchronized(lock) {
      val task = tasks[id] ?: return
      task.status = "paused"
      task.updatedAt = System.currentTimeMillis()
      persist(context)
    }
    activeConnection?.disconnect()
    emitProgress(id)
    emitQueue()
  }

  fun resume(context: Context, id: String) {
    synchronized(lock) {
      val task = tasks[id] ?: return
      task.status = "queued"
      task.updatedAt = System.currentTimeMillis()
      persist(context)
    }
    emitProgress(id)
    emitQueue()
    ensureWorker(context)
  }

  fun cancel(context: Context, id: String) {
    synchronized(lock) {
      val task = tasks.remove(id) ?: return
      task.outputUri?.let { deleteFile(context, it) }
      persist(context)
    }
    activeConnection?.disconnect()
    emitQueue()
  }

  fun ensureWorker(context: Context) {
    synchronized(lock) {
      load(context)
      if (workerRunning) {
        return
      }
      workerRunning = true
    }

    executor.execute {
      try {
        while (true) {
          val next = synchronized(lock) {
            tasks.values.firstOrNull { it.status == "queued" }
          } ?: break
          runTask(context.applicationContext, next.id)
        }
      } finally {
        synchronized(lock) {
          workerRunning = false
        }
        notificationDelegate?.idle()
      }
    }
  }

  fun snapshot(context: Context): List<Map<String, Any?>> {
    synchronized(lock) {
      load(context)
      return tasks.values.map { it.toPayload() }
    }
  }

  fun deleteFile(context: Context, uri: String): Boolean {
    return try {
      DocumentsContract.deleteDocument(context.contentResolver, Uri.parse(uri))
    } catch (_: Throwable) {
      false
    }
  }

  fun renameFile(context: Context, uri: String, fileName: String): String? {
    return try {
      DocumentsContract.renameDocument(context.contentResolver, Uri.parse(uri), fileName)?.toString()
    } catch (_: Throwable) {
      null
    }
  }

  private fun runTask(context: Context, id: String) {
    val wakeLock = acquireWakeLock(context)
    try {
      val task = synchronized(lock) {
        tasks[id]?.also {
          it.status = "downloading"
          it.updatedAt = System.currentTimeMillis()
          persist(context)
        }
      } ?: return

      emitProgress(task.id)
      emitQueue()
      download(context, task)
      complete(context, task.id)
    } catch (error: Throwable) {
      failOrRetry(context, id, error)
    } finally {
      activeConnection = null
      if (wakeLock?.isHeld == true) {
        wakeLock.release()
      }
    }
  }

  private fun download(context: Context, task: DownloadTask) {
    val directory = selectedDirectory(context)
    if (task.outputUri == null) {
      task.outputUri = createOutputFile(directory, task.fileName, task.mimeType)
    }

    val resolvedUrl = task.resolvedUrl ?: resolveDownloadUrl(task.url).also {
      task.resolvedUrl = it
    }

    var existingBytes = task.downloadedBytes.coerceAtLeast(0L)
    var connection = openConnection(resolvedUrl, existingBytes)
    activeConnection = connection
    var responseCode = connection.responseCode

    if (existingBytes > 0L && responseCode != HttpURLConnection.HTTP_PARTIAL) {
      existingBytes = 0L
      task.downloadedBytes = 0L
      connection.disconnect()
      connection = openConnection(resolvedUrl, 0L)
      activeConnection = connection
      responseCode = connection.responseCode
    }

    if (responseCode !in 200..299) {
      throw IllegalStateException("HTTP $responseCode")
    }

    val total = contentTotal(connection, existingBytes)
    if (total > 0L) {
      task.totalBytes = total
    }

    synchronized(lock) {
      tasks[task.id] = task
      persist(context)
    }

    val mode = if (existingBytes > 0L) "wa" else "wt"
    val outputUri = task.outputUri ?: throw IllegalStateException("Destination file is not available.")
    val output = context.contentResolver.openOutputStream(Uri.parse(outputUri), mode)
      ?: throw IllegalStateException("Could not open destination file.")

    output.use { out ->
      BufferedInputStream(connection.inputStream).use { input ->
        val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
        var bytesSinceTick = 0L
        var lastTick = System.currentTimeMillis()

        while (true) {
          if (statusOf(task.id) != "downloading") {
            throw DownloadPausedException()
          }

          val read = input.read(buffer)
          if (read == -1) {
            break
          }

          out.write(buffer, 0, read)
          task.downloadedBytes += read.toLong()
          task.updatedAt = System.currentTimeMillis()
          bytesSinceTick += read.toLong()

          val now = System.currentTimeMillis()
          if (now - lastTick >= 1000L) {
            val speed = (bytesSinceTick * 1000L) / (now - lastTick).coerceAtLeast(1L)
            updateProgress(context, task, speed)
            notificationDelegate?.show(task, speed)
            bytesSinceTick = 0L
            lastTick = now
          }
        }
      }
    }

    connection.disconnect()
    updateProgress(context, task, 0L)
  }

  private fun complete(context: Context, id: String) {
    val completed = synchronized(lock) {
      val task = tasks.remove(id) ?: return
      task.status = "completed"
      task.updatedAt = System.currentTimeMillis()
      persist(context)
      task
    }

    AzmanDownloadEvents.emit(
      "onDownloadCompleted",
      completed.toPayload() + mapOf(
        "progress" to 1.0,
        "completedAt" to System.currentTimeMillis().toDouble(),
        "speedBytesPerSecond" to 0.0
      )
    )
    emitQueue()
  }

  private fun failOrRetry(context: Context, id: String, error: Throwable) {
    if (error is DownloadPausedException) {
      emitProgress(id)
      emitQueue()
      return
    }

    val failed = synchronized(lock) {
      val task = tasks[id] ?: return
      if (task.retryCount < 2) {
        task.retryCount += 1
        task.status = "queued"
        task.updatedAt = System.currentTimeMillis()
        persist(context)
        return
      }
      tasks.remove(id)
      task.status = "failed"
      task.updatedAt = System.currentTimeMillis()
      persist(context)
      task
    }

    AzmanDownloadEvents.emit(
      "onDownloadFailed",
      failed.toPayload() + mapOf("message" to (error.message ?: "Download failed."))
    )
    emitQueue()
  }

  private fun updateProgress(context: Context, task: DownloadTask, speedBytesPerSecond: Long) {
    synchronized(lock) {
      tasks[task.id] = task
      persist(context)
    }
    AzmanDownloadEvents.emit(
      "onDownloadProgress",
      task.toPayload() + mapOf("speedBytesPerSecond" to speedBytesPerSecond.toDouble())
    )
  }

  private fun emitProgress(id: String) {
    val task = synchronized(lock) { tasks[id] } ?: return
    AzmanDownloadEvents.emit(
      "onDownloadProgress",
      task.toPayload() + mapOf("speedBytesPerSecond" to 0.0)
    )
  }

  private fun emitQueue() {
    val payload = synchronized(lock) {
      mapOf("downloads" to tasks.values.map { it.toPayload() })
    }
    AzmanDownloadEvents.emit("onQueueChanged", payload)
  }

  private fun selectedDirectory(context: Context): DocumentFile {
    val uriString = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .getString(KEY_DIRECTORY_URI, null)
      ?: throw IllegalStateException("Select a download folder before downloading.")
    val uri = Uri.parse(uriString)
    return DocumentFile.fromTreeUri(context, uri)
      ?: throw IllegalStateException("The selected folder is not available.")
  }

  private fun createOutputFile(directory: DocumentFile, fileName: String, mimeType: String): String {
    val existing = directory.findFile(fileName)
    val document = existing ?: directory.createFile(mimeType, fileName)
    return document?.uri?.toString() ?: throw IllegalStateException("Could not create destination file.")
  }

  private fun resolveDownloadUrl(url: String): String {
    val directConnection = openConnection(url, 0L, "HEAD")
    try {
      val type = directConnection.contentType.orEmpty().lowercase()
      if (directConnection.responseCode in 200..399 && !type.contains("text/html")) {
        return url
      }
    } finally {
      directConnection.disconnect()
    }

    val pageConnection = openConnection(url, 0L, "GET")
    try {
      val type = pageConnection.contentType.orEmpty().lowercase()
      if (!type.contains("text/html")) {
        return url
      }
      val html = pageConnection.inputStream.bufferedReader().use { it.readText().take(1_000_000) }
      return extractMediaUrl(html, url) ?: throw IllegalStateException(UNSUPPORTED_LINK_MESSAGE)
    } finally {
      pageConnection.disconnect()
    }
  }

  private fun extractMediaUrl(html: String, baseUrl: String): String? {
    val patterns = listOf(
      """<meta[^>]+property=["']og:video(?::url)?["'][^>]+content=["']([^"']+)["']""",
      """<meta[^>]+name=["']twitter:player:stream["'][^>]+content=["']([^"']+)["']""",
      """<video[^>]+src=["']([^"']+)["']""",
      """<source[^>]+src=["']([^"']+)["']""",
      """"contentUrl"\s*:\s*"([^"]+)""""
    )

    return patterns.asSequence()
      .mapNotNull { Regex(it, setOf(RegexOption.IGNORE_CASE, RegexOption.DOT_MATCHES_ALL)).find(html)?.groupValues?.get(1) }
      .map { decodeHtml(it) }
      .map { URL(URL(baseUrl), it).toString() }
      .firstOrNull { it.startsWith("http://") || it.startsWith("https://") }
  }

  private fun decodeHtml(value: String): String {
    return value
      .replace("&amp;", "&")
      .replace("&quot;", "\"")
      .replace("&#39;", "'")
      .replace("&lt;", "<")
      .replace("&gt;", ">")
  }

  private fun openConnection(url: String, downloadedBytes: Long, method: String = "GET"): HttpURLConnection {
    val connection = URL(url).openConnection() as HttpURLConnection
    connection.requestMethod = method
    connection.instanceFollowRedirects = true
    connection.connectTimeout = 20_000
    connection.readTimeout = 30_000
    connection.setRequestProperty("User-Agent", "AzMan/1.0")
    if (downloadedBytes > 0L) {
      connection.setRequestProperty("Range", "bytes=$downloadedBytes-")
    }
    return connection
  }

  private fun contentTotal(connection: HttpURLConnection, existingBytes: Long): Long {
    val contentRange = connection.getHeaderField("Content-Range")
    val rangeTotal = contentRange?.substringAfterLast('/')?.toLongOrNull()
    if (rangeTotal != null && rangeTotal > 0L) {
      return rangeTotal
    }
    val length = connection.contentLengthLong
    return if (length > 0L) length + existingBytes else 0L
  }

  private fun statusOf(id: String): String? {
    return synchronized(lock) { tasks[id]?.status }
  }

  private fun load(context: Context) {
    if (tasks.isNotEmpty()) {
      return
    }

    val raw = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).getString(KEY_TASKS, null) ?: return
    val array = JSONArray(raw)
    for (index in 0 until array.length()) {
      val task = DownloadTask.fromJson(array.getJSONObject(index))
      if (task.status == "downloading") {
        task.status = "queued"
      }
      tasks[task.id] = task
    }
  }

  private fun persist(context: Context) {
    val array = JSONArray()
    tasks.values.forEach { array.put(it.toJson()) }
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .putString(KEY_TASKS, array.toString())
      .apply()
  }

  private fun acquireWakeLock(context: Context): PowerManager.WakeLock? {
    val powerManager = context.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return null
    return powerManager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "AzMan:Download").apply {
      setReferenceCounted(false)
      acquire(60L * 60L * 1000L)
    }
  }
}

private class DownloadPausedException : RuntimeException("Download paused.")
