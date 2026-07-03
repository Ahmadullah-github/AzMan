package expo.modules.azmandownloader

import org.json.JSONObject

data class DownloadTask(
  val id: String,
  val url: String,
  var resolvedUrl: String?,
  val fileName: String,
  val mimeType: String,
  var status: String,
  var downloadedBytes: Long,
  var totalBytes: Long,
  var outputUri: String?,
  var retryCount: Int,
  val createdAt: Long,
  var updatedAt: Long
) {
  fun toJson(): JSONObject {
    return JSONObject()
      .put("id", id)
      .put("url", url)
      .put("resolvedUrl", resolvedUrl)
      .put("fileName", fileName)
      .put("mimeType", mimeType)
      .put("status", status)
      .put("downloadedBytes", downloadedBytes)
      .put("totalBytes", totalBytes)
      .put("outputUri", outputUri)
      .put("retryCount", retryCount)
      .put("createdAt", createdAt)
      .put("updatedAt", updatedAt)
  }

  fun toPayload(): Map<String, Any?> {
    val progress = if (totalBytes > 0L) downloadedBytes.toDouble() / totalBytes.toDouble() else 0.0
    return mapOf(
      "id" to id,
      "url" to url,
      "fileName" to fileName,
      "status" to status,
      "progress" to progress.coerceIn(0.0, 1.0),
      "downloadedBytes" to downloadedBytes.toDouble(),
      "totalBytes" to totalBytes.toDouble(),
      "localUri" to outputUri,
      "retryCount" to retryCount,
      "updatedAt" to updatedAt.toDouble()
    )
  }

  companion object {
    fun fromRequest(request: Map<String, Any?>): DownloadTask {
      val now = System.currentTimeMillis()
      return DownloadTask(
        id = stringValue(request, "id"),
        url = stringValue(request, "url"),
        resolvedUrl = stringValueOrNull(request, "resolvedUrl"),
        fileName = sanitizeFileName(stringValue(request, "fileName")),
        mimeType = stringValueOrNull(request, "mimeType") ?: "application/octet-stream",
        status = "queued",
        downloadedBytes = longValue(request, "downloadedBytes", 0L),
        totalBytes = longValue(request, "totalBytes", 0L),
        outputUri = stringValueOrNull(request, "localUri"),
        retryCount = longValue(request, "retryCount", 0L).toInt(),
        createdAt = longValue(request, "createdAt", now),
        updatedAt = now
      )
    }

    fun fromJson(json: JSONObject): DownloadTask {
      return DownloadTask(
        id = json.getString("id"),
        url = json.getString("url"),
        resolvedUrl = json.optString("resolvedUrl").takeIf { it.isNotBlank() && it != "null" },
        fileName = json.getString("fileName"),
        mimeType = json.optString("mimeType", "application/octet-stream"),
        status = json.optString("status", "queued"),
        downloadedBytes = json.optLong("downloadedBytes", 0L),
        totalBytes = json.optLong("totalBytes", 0L),
        outputUri = json.optString("outputUri").takeIf { it.isNotBlank() && it != "null" },
        retryCount = json.optInt("retryCount", 0),
        createdAt = json.optLong("createdAt", System.currentTimeMillis()),
        updatedAt = json.optLong("updatedAt", System.currentTimeMillis())
      )
    }

    private fun stringValue(request: Map<String, Any?>, key: String): String {
      return stringValueOrNull(request, key) ?: throw IllegalArgumentException("$key is required.")
    }

    private fun stringValueOrNull(request: Map<String, Any?>, key: String): String? {
      return (request[key] as? String)?.trim()?.takeIf { it.isNotBlank() }
    }

    private fun longValue(request: Map<String, Any?>, key: String, fallback: Long): Long {
      val value = request[key] ?: return fallback
      return when (value) {
        is Number -> value.toLong()
        is String -> value.toLongOrNull() ?: fallback
        else -> fallback
      }
    }

    private fun sanitizeFileName(value: String): String {
      return value.replace(Regex("[<>:\"/\\\\|?*\\u0000-\\u001F]"), "-").take(120)
        .ifBlank { "download-${System.currentTimeMillis()}" }
    }
  }
}
