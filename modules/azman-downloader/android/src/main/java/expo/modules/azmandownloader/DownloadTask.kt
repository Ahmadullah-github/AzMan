package expo.modules.azmandownloader

import org.json.JSONObject

data class DownloadQuality(
  val id: String,
  val label: String,
  val value: String,
  val estimatedSizeBytes: Long?,
  val ext: String?,
  val resolution: String?,
  val codecSummary: String?,
  val directUrl: String?,
  val httpHeaders: Map<String, String>?,
  val requiresPostProcessing: Boolean?,
  val isAdvanced: Boolean?
) {
  fun toJson(): JSONObject {
    return JSONObject()
      .put("id", id)
      .put("label", label)
      .put("value", value)
      .put("estimatedSizeBytes", estimatedSizeBytes)
      .put("ext", ext)
      .put("resolution", resolution)
      .put("codecSummary", codecSummary)
      .put("directUrl", directUrl)
      .put("httpHeaders", httpHeaders?.let { JSONObject(it) })
      .put("requiresPostProcessing", requiresPostProcessing)
      .put("isAdvanced", isAdvanced)
  }

  fun toPayload(): Map<String, Any?> {
    return mapOf(
      "id" to id,
      "label" to label,
      "value" to value,
      "estimatedSizeBytes" to estimatedSizeBytes?.toDouble(),
      "ext" to ext,
      "resolution" to resolution,
      "codecSummary" to codecSummary,
      "directUrl" to directUrl,
      "httpHeaders" to httpHeaders,
      "requiresPostProcessing" to requiresPostProcessing,
      "isAdvanced" to isAdvanced
    )
  }

  companion object {
    val original = DownloadQuality("original", "کیفیت اصلی", "source", null, null, null, null, null, null, null, null)

    fun fromRequest(request: Map<String, Any?>): DownloadQuality {
      val raw = request["quality"] as? Map<*, *> ?: return original
      return DownloadQuality(
        id = (raw["id"] as? String)?.takeIf { it.isNotBlank() } ?: original.id,
        label = (raw["label"] as? String)?.takeIf { it.isNotBlank() } ?: original.label,
        value = (raw["value"] as? String)?.takeIf { it.isNotBlank() } ?: original.value,
        estimatedSizeBytes = longValue(raw["estimatedSizeBytes"], 0L).takeIf { it > 0L },
        ext = (raw["ext"] as? String)?.takeIf { it.isNotBlank() },
        resolution = (raw["resolution"] as? String)?.takeIf { it.isNotBlank() },
        codecSummary = (raw["codecSummary"] as? String)?.takeIf { it.isNotBlank() },
        directUrl = (raw["directUrl"] as? String)?.takeIf { it.isNotBlank() },
        httpHeaders = stringMap(raw["httpHeaders"]),
        requiresPostProcessing = raw["requiresPostProcessing"] as? Boolean,
        isAdvanced = raw["isAdvanced"] as? Boolean
      )
    }

    fun fromJson(json: JSONObject): DownloadQuality {
      return DownloadQuality(
        id = json.optString("id", original.id),
        label = json.optString("label", original.label),
        value = json.optString("value", original.value),
        estimatedSizeBytes = json.optLong("estimatedSizeBytes", 0L).takeIf { it > 0L },
        ext = json.optString("ext").takeIf { it.isNotBlank() && it != "null" },
        resolution = json.optString("resolution").takeIf { it.isNotBlank() && it != "null" },
        codecSummary = json.optString("codecSummary").takeIf { it.isNotBlank() && it != "null" },
        directUrl = json.optString("directUrl").takeIf { it.isNotBlank() && it != "null" },
        httpHeaders = json.optJSONObject("httpHeaders")?.let { jsonObjectToStringMap(it) },
        requiresPostProcessing = json.optNullableBoolean("requiresPostProcessing"),
        isAdvanced = json.optNullableBoolean("isAdvanced")
      )
    }
  }
}

data class DownloadTask(
  val id: String,
  val url: String,
  var resolvedUrl: String?,
  val fileName: String,
  val sourceType: String,
  val category: String,
  val quality: DownloadQuality,
  val mimeType: String,
  var status: String,
  var downloadedBytes: Long,
  var totalBytes: Long,
  var outputUri: String?,
  var retryCount: Int,
  var error: String?,
  val createdAt: Long,
  var completedAt: Long?,
  var updatedAt: Long,
  val httpHeaders: Map<String, String>?,
  val platform: String?,
  val title: String?,
  val thumbnailUrl: String?,
  val extractor: String?,
  val formatId: String?,
  val requiresPostProcessing: Boolean
) {
  fun toJson(): JSONObject {
    return JSONObject()
      .put("id", id)
      .put("url", url)
      .put("resolvedUrl", resolvedUrl)
      .put("fileName", fileName)
      .put("sourceType", sourceType)
      .put("category", category)
      .put("quality", quality.toJson())
      .put("mimeType", mimeType)
      .put("status", status)
      .put("downloadedBytes", downloadedBytes)
      .put("totalBytes", totalBytes)
      .put("outputUri", outputUri)
      .put("retryCount", retryCount)
      .put("error", error)
      .put("createdAt", createdAt)
      .put("completedAt", completedAt)
      .put("updatedAt", updatedAt)
      .put("httpHeaders", httpHeaders?.let { JSONObject(it) })
      .put("platform", platform)
      .put("title", title)
      .put("thumbnailUrl", thumbnailUrl)
      .put("extractor", extractor)
      .put("formatId", formatId)
      .put("requiresPostProcessing", requiresPostProcessing)
  }

  fun toPayload(): Map<String, Any?> {
    val progress = if (totalBytes > 0L) downloadedBytes.toDouble() / totalBytes.toDouble() else 0.0
    return mapOf(
      "id" to id,
      "url" to url,
      "fileName" to fileName,
      "sourceType" to sourceType,
      "category" to category,
      "quality" to quality.toPayload(),
      "resolvedUrl" to resolvedUrl,
      "httpHeaders" to httpHeaders,
      "platform" to platform,
      "title" to title,
      "thumbnailUrl" to thumbnailUrl,
      "extractor" to extractor,
      "formatId" to formatId,
      "requiresPostProcessing" to requiresPostProcessing,
      "status" to status,
      "progress" to progress.coerceIn(0.0, 1.0),
      "downloadedBytes" to downloadedBytes.toDouble(),
      "totalBytes" to totalBytes.toDouble(),
      "localUri" to outputUri,
      "retryCount" to retryCount,
      "error" to error,
      "createdAt" to createdAt.toDouble(),
      "completedAt" to completedAt?.toDouble(),
      "updatedAt" to updatedAt.toDouble()
    )
  }

  companion object {
    fun fromRequest(request: Map<String, Any?>): DownloadTask {
      val now = System.currentTimeMillis()
      val quality = DownloadQuality.fromRequest(request)
      return DownloadTask(
        id = stringValue(request, "id"),
        url = stringValue(request, "url"),
        resolvedUrl = stringValueOrNull(request, "resolvedUrl"),
        fileName = sanitizeFileName(stringValue(request, "fileName")),
        sourceType = stringValueOrNull(request, "sourceType") ?: "direct",
        category = stringValueOrNull(request, "category") ?: "files",
        quality = quality,
        mimeType = stringValueOrNull(request, "mimeType") ?: "application/octet-stream",
        status = "queued",
        downloadedBytes = longValue(request["downloadedBytes"], 0L),
        totalBytes = longValue(request["totalBytes"], 0L),
        outputUri = stringValueOrNull(request, "localUri"),
        retryCount = longValue(request["retryCount"], 0L).toInt(),
        error = null,
        createdAt = longValue(request["createdAt"], now),
        completedAt = null,
        updatedAt = now,
        httpHeaders = stringMap(request["httpHeaders"]) ?: quality.httpHeaders,
        platform = stringValueOrNull(request, "platform"),
        title = stringValueOrNull(request, "title"),
        thumbnailUrl = stringValueOrNull(request, "thumbnailUrl"),
        extractor = stringValueOrNull(request, "extractor"),
        formatId = stringValueOrNull(request, "formatId") ?: quality.id,
        requiresPostProcessing = (request["requiresPostProcessing"] as? Boolean) ?: quality.requiresPostProcessing ?: false
      )
    }

    fun fromJson(json: JSONObject): DownloadTask {
      return DownloadTask(
        id = json.getString("id"),
        url = json.getString("url"),
        resolvedUrl = json.optString("resolvedUrl").takeIf { it.isNotBlank() && it != "null" },
        fileName = json.getString("fileName"),
        sourceType = json.optString("sourceType", "direct"),
        category = json.optString("category", "files"),
        quality = json.optJSONObject("quality")?.let { DownloadQuality.fromJson(it) } ?: DownloadQuality.original,
        mimeType = json.optString("mimeType", "application/octet-stream"),
        status = json.optString("status", "queued"),
        downloadedBytes = json.optLong("downloadedBytes", 0L),
        totalBytes = json.optLong("totalBytes", 0L),
        outputUri = json.optString("outputUri").takeIf { it.isNotBlank() && it != "null" },
        retryCount = json.optInt("retryCount", 0),
        error = json.optString("error").takeIf { it.isNotBlank() && it != "null" },
        createdAt = json.optLong("createdAt", System.currentTimeMillis()),
        completedAt = json.optLong("completedAt", 0L).takeIf { it > 0L },
        updatedAt = json.optLong("updatedAt", System.currentTimeMillis()),
        httpHeaders = json.optJSONObject("httpHeaders")?.let { jsonObjectToStringMap(it) },
        platform = json.optString("platform").takeIf { it.isNotBlank() && it != "null" },
        title = json.optString("title").takeIf { it.isNotBlank() && it != "null" },
        thumbnailUrl = json.optString("thumbnailUrl").takeIf { it.isNotBlank() && it != "null" },
        extractor = json.optString("extractor").takeIf { it.isNotBlank() && it != "null" },
        formatId = json.optString("formatId").takeIf { it.isNotBlank() && it != "null" },
        requiresPostProcessing = json.optBoolean("requiresPostProcessing", false)
      )
    }

    private fun stringValue(request: Map<String, Any?>, key: String): String {
      return stringValueOrNull(request, key) ?: throw IllegalArgumentException("$key is required.")
    }

    private fun stringValueOrNull(request: Map<String, Any?>, key: String): String? {
      return (request[key] as? String)?.trim()?.takeIf { it.isNotBlank() }
    }

    private fun sanitizeFileName(value: String): String {
      return value.replace(Regex("[<>:\"/\\\\|?*\\u0000-\\u001F]"), "-").take(120)
        .ifBlank { "download-${System.currentTimeMillis()}" }
    }
  }
}

private fun longValue(value: Any?, fallback: Long): Long {
  return when (value) {
    is Number -> value.toLong()
    is String -> value.toLongOrNull() ?: fallback
    else -> fallback
  }
}

private fun stringMap(value: Any?): Map<String, String>? {
  val map = value as? Map<*, *> ?: return null
  return map.entries.mapNotNull { entry ->
    val key = entry.key as? String ?: return@mapNotNull null
    val stringValue = entry.value as? String ?: return@mapNotNull null
    key to stringValue
  }.toMap().takeIf { it.isNotEmpty() }
}

private fun jsonObjectToStringMap(json: JSONObject): Map<String, String> {
  return json.keys().asSequence()
    .mapNotNull { key -> json.optString(key).takeIf { it.isNotBlank() }?.let { key to it } }
    .toMap()
}

private fun JSONObject.optNullableBoolean(key: String): Boolean? {
  return if (has(key) && !isNull(key)) optBoolean(key) else null
}
