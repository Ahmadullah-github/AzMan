package expo.modules.azmandownloader

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.core.os.bundleOf
import expo.modules.kotlin.activityresult.AppContextActivityResultContract
import expo.modules.kotlin.activityresult.AppContextActivityResultLauncher
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.Serializable

private const val PREFS_NAME = "azman_downloader"
private const val KEY_DIRECTORY_URI = "directoryUri"
private const val KEY_DIRECTORY_NAME = "directoryName"

class AzmanDownloaderModule : Module() {
  private var directoryLauncher: AppContextActivityResultLauncher<String, DirectoryPickerResult>? = null

  override fun definition() = ModuleDefinition {
    Name("AzmanDownloader")

    Events(
      "onDownloadProgress",
      "onDownloadCompleted",
      "onDownloadFailed",
      "onQueueChanged",
      "onSharedText"
    )

    RegisterActivityContracts {
      directoryLauncher = registerForActivityResult(OpenDirectoryContract())
    }

    OnCreate {
      AzmanDownloadEvents.listener = object : AzmanDownloadEvents.Listener {
        override fun emit(name: String, payload: Map<String, Any?>) {
          if (!appContext.hasActiveReactInstance) {
            return
          }
          sendEvent(name, payload)
        }
      }
    }

    OnDestroy {
      if (AzmanDownloadEvents.listener != null) {
        AzmanDownloadEvents.listener = null
      }
    }

    OnNewIntent { intent ->
      extractSharedText(intent)?.let {
        sendEvent("onSharedText", bundleOf("text" to it))
      }
      false
    }

    AsyncFunction("chooseDownloadDirectory").Coroutine<Map<String, Any?>?> {
      val launcher = directoryLauncher ?: throw IllegalStateException("Directory picker is not ready.")
      val result = launcher.launch("azman")
      val uriString = result.uri ?: return@Coroutine null
      val context = reactContext
      val flags = result.flags and
        (Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)

      context.contentResolver.takePersistableUriPermission(Uri.parse(uriString), flags)
      saveDirectory(context, uriString)
      return@Coroutine getDirectory(context)
    }

    AsyncFunction("getDownloadDirectory") {
      getDirectory(reactContext)
    }

    AsyncFunction("startDownload") { request: Map<String, Any?> ->
      val context = reactContext
      requireDirectoryUri(context)
      AzmanDownloadService.enqueue(context, DownloadTask.fromRequest(request))
      null
    }

    AsyncFunction("analyzeSocialUrl").Coroutine { url: String ->
      AzmanSocialExtractor.analyze(reactContext, url)
    }

    AsyncFunction("startSocialDownload") { request: Map<String, Any?> ->
      val context = reactContext
      requireDirectoryUri(context)
      AzmanDownloadService.enqueue(context, DownloadTask.fromRequest(request))
      null
    }

    AsyncFunction("deleteSocialCookies") { platform: String ->
      AzmanSocialExtractor.deleteCookies(reactContext, platform)
      null
    }

    AsyncFunction("hasSocialCookies") { platform: String ->
      AzmanSocialExtractor.hasCookies(reactContext, platform)
    }

    AsyncFunction("pauseDownload") { id: String ->
      AzmanDownloadService.pause(reactContext, id)
      null
    }

    AsyncFunction("resumeDownload") { id: String ->
      AzmanDownloadService.resume(reactContext, id)
      null
    }

    AsyncFunction("cancelDownload") { id: String ->
      AzmanDownloadService.cancel(reactContext, id)
      null
    }

    AsyncFunction("deleteFile") { uri: String ->
      AzmanDownloadManager.deleteFile(reactContext, uri)
    }

    AsyncFunction("renameFile") { uri: String, fileName: String ->
      AzmanDownloadManager.renameFile(reactContext, uri, fileName)
    }

    AsyncFunction("getDownloads") {
      AzmanDownloadManager.snapshot(reactContext)
    }

    AsyncFunction("acknowledgeTerminalDownloads") { ids: List<String> ->
      AzmanDownloadManager.acknowledgeTerminalDownloads(reactContext, ids)
      null
    }

    AsyncFunction("getInitialSharedText") {
      extractSharedText(appContext.currentActivity?.intent)
    }

    AsyncFunction("openAppNotificationSettings") {
      val context = reactContext
      val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
        putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      context.startActivity(intent)
      null
    }
  }

  private val reactContext: Context
    get() = requireNotNull(appContext.reactContext) { "React context is not available." }

  private fun saveDirectory(context: Context, uri: String) {
    val displayName = Uri.parse(uri).lastPathSegment?.substringAfterLast(':')?.ifBlank { null }
      ?: "Selected folder"
    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .putString(KEY_DIRECTORY_URI, uri)
      .putString(KEY_DIRECTORY_NAME, displayName)
      .apply()
  }

  private fun getDirectory(context: Context): Map<String, Any?>? {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val uri = prefs.getString(KEY_DIRECTORY_URI, null) ?: return null
    return mapOf(
      "uri" to uri,
      "name" to (prefs.getString(KEY_DIRECTORY_NAME, null) ?: "Selected folder")
    )
  }

  private fun requireDirectoryUri(context: Context): String {
    return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .getString(KEY_DIRECTORY_URI, null)
      ?: throw IllegalStateException("Select a download folder before downloading.")
  }
}

private data class DirectoryPickerResult(val uri: String?, val flags: Int) : Serializable

private class OpenDirectoryContract : AppContextActivityResultContract<String, DirectoryPickerResult> {
  override fun createIntent(context: Context, input: String): Intent {
    return Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
      addFlags(
        Intent.FLAG_GRANT_READ_URI_PERMISSION or
          Intent.FLAG_GRANT_WRITE_URI_PERMISSION or
          Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION or
          Intent.FLAG_GRANT_PREFIX_URI_PERMISSION
      )
    }
  }

  override fun parseResult(input: String, resultCode: Int, intent: Intent?): DirectoryPickerResult {
    if (resultCode != Activity.RESULT_OK || intent?.data == null) {
      return DirectoryPickerResult(null, 0)
    }
    return DirectoryPickerResult(intent.data.toString(), intent.flags)
  }
}

private fun extractSharedText(intent: Intent?): String? {
  if (intent == null) {
    return null
  }

  val text = when (intent.action) {
    Intent.ACTION_SEND -> intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()
    Intent.ACTION_VIEW -> intent.dataString
    else -> null
  }?.trim()

  return text?.takeIf { it.startsWith("http://") || it.startsWith("https://") }
}
