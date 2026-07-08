package expo.modules.azmandownloader

import android.content.Context
import android.net.Uri
import android.provider.DocumentsContract
import androidx.documentfile.provider.DocumentFile
import java.io.BufferedInputStream
import java.io.File
import java.io.IOException
import java.net.URL
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import okhttp3.Call
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.ResponseBody
import org.json.JSONArray
import org.json.JSONObject
import org.json.JSONTokener
import org.jsoup.Jsoup

private const val PREFS_NAME = "azman_downloader"
private const val KEY_DIRECTORY_URI = "directoryUri"
private const val KEY_TASKS = "tasks"
private const val UNSUPPORTED_LINK_MESSAGE = "این لینک در نسخه فعلی پشتیبانی نمی‌شود."
private const val MAX_HTML_CHARS = 1_000_000
private const val MAX_RETRIES = 2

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
  private val httpClient = OkHttpClient.Builder()
    .followRedirects(true)
    .followSslRedirects(true)
    .connectTimeout(20, TimeUnit.SECONDS)
    .readTimeout(30, TimeUnit.SECONDS)
    .build()

  private var workerRunning = false

  @Volatile
  private var activeCall: Call? = null

  fun enqueue(context: Context, task: DownloadTask) {
    synchronized(lock) {
      load(context)
      tasks[task.id] = task
      persist(context)
    }
    emitQueue()
    AzmanDownloadRecoveryWorker.schedule(context)
    ensureWorker(context)
  }

  fun pause(context: Context, id: String) {
    synchronized(lock) {
      val task = tasks[id] ?: return
      if (task.status == "completed" || task.status == "failed") {
        return
      }
      task.status = "paused"
      task.updatedAt = System.currentTimeMillis()
      persist(context)
    }
    activeCall?.cancel()
    AzmanSocialExtractor.cancel(id)
    emitProgress(id)
    emitQueue()
  }

  fun resume(context: Context, id: String) {
    synchronized(lock) {
      val task = tasks[id] ?: return
      if (task.status == "completed" || task.status == "failed") {
        return
      }
      task.status = "queued"
      task.updatedAt = System.currentTimeMillis()
      persist(context)
    }
    emitProgress(id)
    emitQueue()
    AzmanDownloadRecoveryWorker.schedule(context)
    ensureWorker(context)
  }

  fun cancel(context: Context, id: String) {
    synchronized(lock) {
      val task = tasks.remove(id) ?: return
      task.outputUri?.let { deleteFile(context, it) }
      persist(context)
    }
    activeCall?.cancel()
    AzmanSocialExtractor.cancel(id)
    emitQueue()
  }

  fun acknowledgeTerminalDownloads(context: Context, ids: List<String>) {
    if (ids.isEmpty()) {
      return
    }

    synchronized(lock) {
      load(context)
      ids.forEach { id ->
        val status = tasks[id]?.status
        if (status == "completed" || status == "failed") {
          tasks.remove(id)
        }
      }
      persist(context)
    }
    emitQueue()
  }

  fun requeueActiveForTimeout(context: Context) {
    val interruptedIds = mutableListOf<String>()
    synchronized(lock) {
      load(context)
      tasks.values
        .filter { it.status == "downloading" }
        .forEach {
          interruptedIds += it.id
          it.status = "queued"
          it.error = "Download paused because Android stopped the foreground service."
          it.updatedAt = System.currentTimeMillis()
        }
      persist(context)
    }
    activeCall?.cancel()
    interruptedIds.forEach { AzmanSocialExtractor.cancel(it) }
    emitQueue()
  }

  fun hasPendingWork(context: Context): Boolean {
    synchronized(lock) {
      load(context)
      return tasks.values.any { it.status == "queued" || it.status == "downloading" }
    }
  }

  fun isQueueRunning(): Boolean {
    return synchronized(lock) { workerRunning }
  }

  fun ensureWorker(context: Context) {
    executor.execute {
      val didRun = runQueueBlocking(context.applicationContext, notificationDelegate)
      if (didRun) {
        notificationDelegate?.idle()
      }
    }
  }

  fun runQueueBlocking(context: Context, delegate: NotificationDelegate? = notificationDelegate): Boolean {
    synchronized(lock) {
      load(context)
      if (workerRunning) {
        return false
      }
      workerRunning = true
      tasks.values
        .filter { it.status == "downloading" }
        .forEach {
          it.status = "queued"
          it.error = "Download recovery resumed interrupted work."
          it.updatedAt = System.currentTimeMillis()
        }
      persist(context)
    }

    try {
      while (true) {
        val next = synchronized(lock) {
          tasks.values.firstOrNull { it.status == "queued" }
        } ?: break
        runTask(context.applicationContext, next.id, delegate)
      }
    } finally {
      synchronized(lock) {
        workerRunning = false
      }
    }

    return true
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

  private fun runTask(context: Context, id: String, delegate: NotificationDelegate?) {
    try {
      val task = synchronized(lock) {
        tasks[id]?.also {
          it.status = "downloading"
          it.error = null
          it.updatedAt = System.currentTimeMillis()
          persist(context)
        }
      } ?: return

      emitProgress(task.id)
      emitQueue()
      if (task.sourceType == "social" && task.requiresPostProcessing) {
        downloadSocial(context, task, delegate)
      } else {
        download(context, task, delegate)
      }
      complete(context, task.id)
    } catch (error: Throwable) {
      failOrRetry(context, id, error)
    } finally {
      activeCall = null
    }
  }

  private fun download(context: Context, task: DownloadTask, delegate: NotificationDelegate?) {
    val directory = selectedDirectory(context)
    if (task.outputUri == null) {
      task.outputUri = createOutputFile(directory, task.fileName, task.mimeType)
    }

    val resolvedUrl = task.resolvedUrl ?: resolveDownloadUrl(task).also {
      task.resolvedUrl = it
    }

    var existingBytes = task.downloadedBytes.coerceAtLeast(0L)
    var response = openResponse(resolvedUrl, existingBytes, headers = task.httpHeaders)
    var responseCode = response.code

    if (existingBytes > 0L && responseCode != 206) {
      existingBytes = 0L
      task.downloadedBytes = 0L
      response.close()
      response = openResponse(resolvedUrl, 0L, headers = task.httpHeaders)
      responseCode = response.code
    }

    response.use { currentResponse ->
      if (responseCode !in 200..299) {
        throw HttpStatusException(responseCode)
      }

      val body = currentResponse.body ?: throw IOException("Download response is empty.")
      val total = contentTotal(currentResponse, body, existingBytes)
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
        BufferedInputStream(body.byteStream()).use { input ->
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
              delegate?.show(task, speed)
              bytesSinceTick = 0L
              lastTick = now
            }
          }
        }
      }
    }

    updateProgress(context, task, 0L)
  }

  private fun downloadSocial(context: Context, task: DownloadTask, delegate: NotificationDelegate?) {
    val directory = selectedDirectory(context)
    if (task.outputUri == null) {
      task.outputUri = createOutputFile(directory, task.fileName, task.mimeType)
    }

    val estimatedBytes = task.totalBytes.takeIf { it > 0L } ?: task.quality.estimatedSizeBytes ?: 0L
    if (estimatedBytes > 0L) {
      task.totalBytes = estimatedBytes
    }

    var lastProgressTick = 0L
    val cachedFile = AzmanSocialExtractor.executeToCache(context, task) { progress, _ ->
      if (statusOf(task.id) != "downloading") {
        throw DownloadPausedException()
      }

      if (estimatedBytes > 0L) {
        task.downloadedBytes = ((estimatedBytes.toDouble() * progress.toDouble()) / 100.0).toLong()
          .coerceAtMost(estimatedBytes)
      }
      task.updatedAt = System.currentTimeMillis()

      val now = System.currentTimeMillis()
      if (now - lastProgressTick >= 1000L || progress >= 100f) {
        updateProgress(context, task, 0L)
        delegate?.show(task, 0L)
        lastProgressTick = now
      }
    }

    copyCachedSocialFile(context, task, cachedFile, delegate)
    cachedFile.parentFile?.deleteRecursively()
  }

  private fun copyCachedSocialFile(
    context: Context,
    task: DownloadTask,
    cachedFile: File,
    delegate: NotificationDelegate?
  ) {
    val outputUri = task.outputUri ?: throw IllegalStateException("Destination file is not available.")
    val total = cachedFile.length().takeIf { it > 0L } ?: task.totalBytes
    task.totalBytes = total
    task.downloadedBytes = 0L
    updateProgress(context, task, 0L)

    val output = context.contentResolver.openOutputStream(Uri.parse(outputUri), "wt")
      ?: throw IllegalStateException("Could not open destination file.")

    output.use { out ->
      cachedFile.inputStream().use { input ->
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
            delegate?.show(task, speed)
            bytesSinceTick = 0L
            lastTick = now
          }
        }
      }
    }

    task.downloadedBytes = total
    updateProgress(context, task, 0L)
  }

  private fun complete(context: Context, id: String) {
    val completed = synchronized(lock) {
      val task = tasks[id] ?: return
      val now = System.currentTimeMillis()
      task.status = "completed"
      task.error = null
      task.completedAt = now
      task.updatedAt = now
      persist(context)
      task
    }

    AzmanDownloadEvents.emit(
      "onDownloadCompleted",
      completed.toPayload() + mapOf(
        "progress" to 1.0,
        "completedAt" to (completed.completedAt ?: System.currentTimeMillis()).toDouble(),
        "speedBytesPerSecond" to 0.0
      )
    )
    emitQueue()
  }

  private fun failOrRetry(context: Context, id: String, error: Throwable) {
    val currentStatus = statusOf(id)
    if (error is DownloadPausedException || currentStatus == "paused" || currentStatus == "queued") {
      emitProgress(id)
      emitQueue()
      return
    }

    val failed = synchronized(lock) {
      val task = tasks[id] ?: return
      if (task.retryCount < MAX_RETRIES && isRetryable(error)) {
        task.retryCount += 1
        task.status = "queued"
        task.error = error.message
        task.updatedAt = System.currentTimeMillis()
        persist(context)
        emitQueue()
        return
      }
      task.status = "failed"
      task.error = error.message ?: "Download failed."
      task.updatedAt = System.currentTimeMillis()
      persist(context)
      task
    }

    AzmanDownloadEvents.emit(
      "onDownloadFailed",
      failed.toPayload() + mapOf("message" to (failed.error ?: "Download failed."))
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

  private fun resolveDownloadUrl(task: DownloadTask): String {
    val url = task.url

    openResponse(url, 0L, "HEAD", task.httpHeaders).use { response ->
      val type = response.header("Content-Type").orEmpty().lowercase()
      if (response.code in 200..399 && isDownloadContentType(type)) {
        return url
      }
    }

    openResponse(url, 0L, "GET", task.httpHeaders).use { response ->
      if (response.code !in 200..399) {
        throw HttpStatusException(response.code)
      }

      val type = response.header("Content-Type").orEmpty().lowercase()
      if (isDownloadContentType(type)) {
        return url
      }

      if (type.isBlank() && task.sourceType == "direct") {
        return url
      }

      val body = response.body ?: throw UnsupportedLinkException(UNSUPPORTED_LINK_MESSAGE)
      val html = readCapped(body, MAX_HTML_CHARS)
      return extractMediaUrl(html, url) ?: throw UnsupportedLinkException(UNSUPPORTED_LINK_MESSAGE)
    }
  }

  private fun isDownloadContentType(contentType: String): Boolean {
    if (contentType.isBlank() || contentType.contains("text/html")) {
      return false
    }

    return contentType.startsWith("video/") ||
      contentType.startsWith("audio/") ||
      contentType.startsWith("image/") ||
      contentType.startsWith("application/octet-stream") ||
      contentType.startsWith("application/pdf") ||
      contentType.startsWith("application/zip") ||
      contentType.startsWith("application/vnd.android.package-archive")
  }

  private fun extractMediaUrl(html: String, baseUrl: String): String? {
    val document = Jsoup.parse(html, baseUrl)
    val candidates = mutableListOf<String>()

    document.select("meta[property], meta[name]").forEach { element ->
      val key = element.attr("property").ifBlank { element.attr("name") }
      if (
        key.equals("og:video", ignoreCase = true) ||
        key.equals("og:video:url", ignoreCase = true) ||
        key.equals("twitter:player:stream", ignoreCase = true)
      ) {
        element.attr("content").takeIf { it.isNotBlank() }?.let(candidates::add)
      }
    }

    document.select("video[src], source[src]").forEach { element ->
      element.attr("src").takeIf { it.isNotBlank() }?.let(candidates::add)
    }

    document.select("script[type=application/ld+json]").forEach { element ->
      jsonContentUrl(element.data().ifBlank { element.html() })?.let(candidates::add)
    }

    return candidates.asSequence()
      .mapNotNull { absoluteUrl(baseUrl, it) }
      .firstOrNull { it.startsWith("http://") || it.startsWith("https://") }
  }

  private fun jsonContentUrl(rawJson: String): String? {
    return try {
      findContentUrl(JSONTokener(rawJson).nextValue())
    } catch (_: Throwable) {
      null
    }
  }

  private fun findContentUrl(value: Any?): String? {
    return when (value) {
      is JSONObject -> {
        value.opt("contentUrl")?.let {
          when (it) {
            is String -> return it
            is JSONArray -> return findContentUrl(it)
          }
        }
        value.keys().asSequence().mapNotNull { findContentUrl(value.opt(it)) }.firstOrNull()
      }
      is JSONArray -> {
        for (index in 0 until value.length()) {
          findContentUrl(value.opt(index))?.let { return it }
        }
        null
      }
      else -> null
    }
  }

  private fun absoluteUrl(baseUrl: String, value: String): String? {
    return try {
      URL(URL(baseUrl), decodeHtml(value)).toString()
    } catch (_: Throwable) {
      null
    }
  }

  private fun decodeHtml(value: String): String {
    return value
      .replace("&amp;", "&")
      .replace("&quot;", "\"")
      .replace("&#39;", "'")
      .replace("&lt;", "<")
      .replace("&gt;", ">")
  }

  private fun openResponse(
    url: String,
    downloadedBytes: Long,
    method: String = "GET",
    headers: Map<String, String>? = null
  ): Response {
    val builder = Request.Builder()
      .url(url)
      .header("User-Agent", "AzMan/1.0")

    headers.orEmpty().forEach { (name, value) ->
      if (name.isNotBlank() && value.isNotBlank()) {
        builder.header(name, value)
      }
    }

    if (downloadedBytes > 0L) {
      builder.header("Range", "bytes=$downloadedBytes-")
    }

    if (method == "HEAD") {
      builder.head()
    } else {
      builder.get()
    }

    val call = httpClient.newCall(builder.build())
    activeCall = call
    return call.execute()
  }

  private fun readCapped(body: ResponseBody, maxChars: Int): String {
    val builder = StringBuilder()
    val buffer = CharArray(8192)
    body.charStream().use { reader ->
      while (builder.length < maxChars) {
        val remaining = maxChars - builder.length
        val read = reader.read(buffer, 0, minOf(buffer.size, remaining))
        if (read == -1) {
          break
        }
        builder.append(buffer, 0, read)
      }
    }
    return builder.toString()
  }

  private fun contentTotal(response: Response, body: ResponseBody, existingBytes: Long): Long {
    val rangeTotal = response.header("Content-Range")?.substringAfterLast('/')?.toLongOrNull()
    if (rangeTotal != null && rangeTotal > 0L) {
      return rangeTotal
    }

    val length = body.contentLength()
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

  private fun isRetryable(error: Throwable): Boolean {
    return when (error) {
      is UnsupportedLinkException -> false
      is HttpStatusException -> error.code == 408 || error.code == 429 || error.code >= 500
      is IOException -> true
      else -> false
    }
  }
}

private class DownloadPausedException : RuntimeException("Download paused.")
private class UnsupportedLinkException(message: String) : RuntimeException(message)
private class HttpStatusException(val code: Int) : IOException("HTTP $code")
