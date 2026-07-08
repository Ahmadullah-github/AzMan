package expo.modules.azmandownloader

import android.content.Context
import android.net.Uri
import android.util.Log
import android.webkit.CookieManager
import com.yausername.ffmpeg.FFmpeg
import com.yausername.youtubedl_android.YoutubeDL
import com.yausername.youtubedl_android.YoutubeDLException
import com.yausername.youtubedl_android.YoutubeDLRequest
import com.yausername.youtubedl_android.mapper.VideoFormat
import com.yausername.youtubedl_android.mapper.VideoInfo
import java.io.File
import java.net.URLDecoder
import java.util.Locale

private const val SOCIAL_COOKIE_DIR = "azman-social-cookies"
private const val SOCIAL_CACHE_DIR = "azman-social"
private const val TAG = "AzmanSocialExtractor"

object AzmanSocialExtractor {
  @Volatile
  private var initialized = false

  @Synchronized
  fun initialize(context: Context) {
    if (initialized) {
      return
    }

    try {
      YoutubeDL.init(context.applicationContext)
      FFmpeg.init(context.applicationContext)
      initialized = true
    } catch (error: Throwable) {
      throw YoutubeDLException("Social extractor could not be initialized.", error)
    }
  }

  fun analyze(context: Context, url: String): Map<String, Any?> {
    initialize(context)
    val platform = platformFor(url)
    Log.i(TAG, "Analyzing social URL. platform=$platform")
    val request = YoutubeDLRequest(url)
      .addOption("--no-playlist")
      .addOption("--no-warnings")
    cookieFile(context, platform, url)?.let {
      Log.i(TAG, "Using persisted cookies for platform=$platform")
      request.addOption("--cookies", it.absolutePath)
    }

    try {
      val info = YoutubeDL.getInfo(request)
      val title = info.title?.takeIf { it.isNotBlank() }
        ?: info.fulltitle?.takeIf { it.isNotBlank() }
        ?: platformLabel(platform)
      val formats = buildFormats(info)
      val ext = formats.firstOrNull { it["isAdvanced"] != true }?.get("ext") as? String ?: info.ext ?: "mp4"
      Log.i(TAG, "Analysis succeeded. platform=$platform formats=${formats.size}")

      return mapOf(
        "url" to (info.webpageUrl ?: url),
        "platform" to platform,
        "title" to title,
        "fileName" to sanitizeFileName("$title.$ext"),
        "category" to "movies",
        "thumbnailUrl" to info.thumbnail,
        "extractor" to (info.extractorKey ?: info.extractor),
        "formats" to formats
      )
    } catch (error: Throwable) {
      Log.w(TAG, "Analysis failed. platform=$platform message=${error.message}", error)
      throw error
    }
  }

  fun executeToCache(
    context: Context,
    task: DownloadTask,
    onProgress: (Float, String?) -> Unit
  ): File {
    initialize(context)
    val outputDir = File(File(context.cacheDir, SOCIAL_CACHE_DIR), task.id)
    outputDir.deleteRecursively()
    outputDir.mkdirs()

    val outputTemplate = File(outputDir, "${task.id}.%(ext)s").absolutePath
    val request = YoutubeDLRequest(task.url)
      .addOption("--no-playlist")
      .addOption("--no-warnings")
      .addOption("--newline")
      .addOption("--no-mtime")
      .addOption("-f", task.formatId?.takeIf { it.isNotBlank() } ?: task.quality.value)
      .addOption("-o", outputTemplate)

    extensionOf(task.fileName)?.let { ext ->
      if (ext == "mp4" || ext == "mkv" || ext == "webm") {
        request.addOption("--merge-output-format", ext)
      }
    }

    cookieFile(context, task.platform ?: platformFor(task.url), task.url)?.let {
      Log.i(TAG, "Using persisted cookies for social download. id=${task.id} platform=${task.platform ?: platformFor(task.url)}")
      request.addOption("--cookies", it.absolutePath)
    }

    YoutubeDL.execute(request, task.id, true) { progress, _, line ->
      onProgress(progress.coerceIn(0f, 100f), line)
    }

    return outputDir
      .walkTopDown()
      .filter { it.isFile && !it.name.endsWith(".part") && !it.name.endsWith(".ytdl") }
      .maxByOrNull { it.lastModified() }
      ?: throw YoutubeDLException("Downloaded social media file was not found.")
  }

  fun cancel(id: String) {
    YoutubeDL.destroyProcessById(id)
  }

  fun hasCookies(context: Context, platform: String, sourceUrl: String? = null): Boolean {
    val file = cookieFile(context, platform, sourceUrl) ?: return false
    val normalizedPlatform = platform.lowercase(Locale.US)
    return when (normalizedPlatform) {
      "youtube" -> file.readLines().any { it.startsWith(".youtube.com\t") }
      "instagram" -> file.readLines().any { it.startsWith(".instagram.com\t") }
      "all" -> file.exists() && file.length() > 0L
      else -> file.exists() && file.length() > 0L
    }
  }

  fun deleteCookies(context: Context, platform: String) {
    cookieDirectory(context).listFiles()
      ?.filter { it.name.startsWith(platform.lowercase(Locale.US)) || platform == "all" }
      ?.forEach { it.delete() }

    CookieManager.getInstance().removeAllCookies(null)
    CookieManager.getInstance().flush()
  }

  private fun buildFormats(info: VideoInfo): List<Map<String, Any?>> {
    val rawFormats = info.formats.orEmpty()
      .filter { !it.formatId.isNullOrBlank() }
      .map { it.toPayload(true) }

    val recommendations = mutableListOf<Map<String, Any?>>()
    recommendations += mapOf(
      "id" to "bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]/best",
      "label" to "ویدیو پیشنهادی · MP4",
      "value" to "bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]/best",
      "ext" to "mp4",
      "resolution" to bestResolution(info, rawFormats),
      "codecSummary" to "ویدیو + صدا",
      "estimatedSizeBytes" to estimateBestVideoBytes(info),
      "requiresPostProcessing" to true,
      "isAdvanced" to false
    )
    recommendations += mapOf(
      "id" to "ba[ext=m4a]/ba/bestaudio",
      "label" to "صدا پیشنهادی · M4A",
      "value" to "ba[ext=m4a]/ba/bestaudio",
      "ext" to "m4a",
      "resolution" to "audio",
      "codecSummary" to "صدا",
      "estimatedSizeBytes" to estimateBestAudioBytes(info),
      "requiresPostProcessing" to true,
      "isAdvanced" to false
    )

    return (recommendations + rawFormats).distinctBy { it["id"] as? String ?: "" }
  }

  private fun VideoFormat.toPayload(isAdvanced: Boolean): Map<String, Any?> {
    val hasDirectUrl = !url.isNullOrBlank() && manifestUrl.isNullOrBlank()
    val extValue = ext?.lowercase(Locale.US)
    val codecSummary = listOfNotNull(
      vcodec?.takeIf { it.isNotBlank() && it != "none" },
      acodec?.takeIf { it.isNotBlank() && it != "none" }
    ).joinToString(" + ").ifBlank {
      when {
        vcodec == "none" -> "صدا"
        acodec == "none" -> "ویدیو"
        else -> "رسانه"
      }
    }
    val resolution = when {
      height > 0 -> "${height}p"
      !formatNote.isNullOrBlank() -> formatNote
      vcodec == "none" -> "audio"
      else -> null
    }
    val labelParts = listOfNotNull(
      resolution,
      extValue?.uppercase(Locale.US),
      if (hasDirectUrl) "مستقیم" else "پردازش"
    )

    return mapOf(
      "id" to formatId,
      "label" to labelParts.joinToString(" · ").ifBlank { format ?: formatId ?: "format" },
      "value" to (formatId ?: ""),
      "ext" to extValue,
      "resolution" to resolution,
      "codecSummary" to codecSummary,
      "estimatedSizeBytes" to sizeBytes()?.toDouble(),
      "directUrl" to url?.takeIf { hasDirectUrl },
      "httpHeaders" to httpHeaders,
      "requiresPostProcessing" to !hasDirectUrl,
      "isAdvanced" to isAdvanced
    )
  }

  private fun VideoFormat.sizeBytes(): Long? {
    return fileSize.takeIf { it > 0L } ?: fileSizeApproximate.takeIf { it > 0L }
  }

  private fun estimateBestVideoBytes(info: VideoInfo): Double? {
    val formats = info.formats.orEmpty()
    val bestVideo = formats
      .filter { it.vcodec != "none" }
      .maxByOrNull { it.height }
      ?.sizeBytes() ?: 0L
    val bestAudio = formats
      .filter { it.acodec != "none" && it.vcodec == "none" }
      .maxByOrNull { it.abr }
      ?.sizeBytes() ?: 0L
    val total = bestVideo + bestAudio
    return total.takeIf { it > 0L }?.toDouble()
  }

  private fun estimateBestAudioBytes(info: VideoInfo): Double? {
    return info.formats.orEmpty()
      .filter { it.acodec != "none" && it.vcodec == "none" }
      .maxByOrNull { it.abr }
      ?.sizeBytes()
      ?.toDouble()
  }

  private fun bestResolution(info: VideoInfo, rawFormats: List<Map<String, Any?>>): String? {
    return info.resolution?.takeIf { it.isNotBlank() }
      ?: rawFormats.mapNotNull { it["resolution"] as? String }
        .firstOrNull { it != "audio" }
  }

  private fun cookieFile(context: Context, platform: String, sourceUrl: String?): File? {
    CookieManager.getInstance().flush()
    val rows = cookieRows(platform, sourceUrl)
    val lines = mutableListOf("# Netscape HTTP Cookie File")
    var cookieCount = 0

    rows.forEach { row ->
      val cookies = CookieManager.getInstance().getCookie(row.url).orEmpty()
      cookies.split(';')
        .map { it.trim() }
        .filter { it.contains('=') }
        .forEach { cookie ->
          val name = cookie.substringBefore('=').trim()
          val value = cookie.substringAfter('=').trim()
          if (name.isNotBlank()) {
            cookieCount += 1
            lines += listOf(
              row.domain,
              "TRUE",
              "/",
              "TRUE",
              "2147483647",
              name,
              decodeCookieValue(value)
            ).joinToString("\t")
          }
        }
    }

    val uniqueLines = lines.distinct()
    val file = File(cookieDirectory(context), "${platform.lowercase(Locale.US)}.txt")
    if (uniqueLines.size > 1) {
      file.writeText(uniqueLines.joinToString("\n") + "\n")
      Log.i(TAG, "Cookie snapshot saved. platform=$platform rows=${rows.size} cookies=$cookieCount")
      return file
    }

    Log.i(TAG, "No live cookies found. platform=$platform existingFile=${file.exists()}")
    return file.takeIf { it.exists() }
  }

  private fun cookieRows(platform: String, sourceUrl: String?): List<CookieRow> {
    val sourceHost = sourceUrl?.let {
      runCatching { Uri.parse(it).host }.getOrNull()
    }?.takeIf { it.isNotBlank() }

    return when (platform.lowercase(Locale.US)) {
      "youtube" -> listOf(
        CookieRow(".youtube.com", "https://www.youtube.com"),
        CookieRow(".youtube.com", "https://m.youtube.com"),
        CookieRow(".youtube.com", "https://youtube.com"),
        CookieRow(".google.com", "https://accounts.google.com"),
        CookieRow(".google.com", "https://myaccount.google.com")
      )
      "instagram" -> listOf(
        CookieRow(".instagram.com", "https://www.instagram.com")
      )
      else -> listOfNotNull(sourceHost?.let { CookieRow(".$it", "https://$it") })
    }
  }

  private fun cookieDirectory(context: Context): File {
    return File(context.filesDir, SOCIAL_COOKIE_DIR).apply { mkdirs() }
  }

  private fun decodeCookieValue(value: String): String {
    return runCatching { URLDecoder.decode(value, "UTF-8") }.getOrDefault(value)
  }

  private fun platformFor(url: String): String {
    val host = runCatching { Uri.parse(url).host.orEmpty().lowercase(Locale.US) }.getOrDefault("")
    return when {
      host.contains("youtu") -> "youtube"
      host.contains("instagram") -> "instagram"
      else -> "generic"
    }
  }

  private fun platformLabel(platform: String): String {
    return when (platform) {
      "youtube" -> "YouTube"
      "instagram" -> "Instagram"
      else -> "Social media"
    }
  }

  private fun sanitizeFileName(value: String): String {
    return value.replace(Regex("[<>:\"/\\\\|?*\\u0000-\\u001F]"), "-").take(120)
      .ifBlank { "social-${System.currentTimeMillis()}.mp4" }
  }

  private fun extensionOf(fileName: String): String? {
    return fileName.substringAfterLast('.', "").takeIf { it.isNotBlank() }?.lowercase(Locale.US)
  }
}

private data class CookieRow(val domain: String, val url: String)
