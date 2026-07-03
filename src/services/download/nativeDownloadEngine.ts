import AzmanDownloaderModule from '../../../modules/azman-downloader/src/AzmanDownloaderModule';
import {
  DownloadDirectory,
  NativeDownloadPayload,
  NativeSharedTextPayload,
} from '../../../modules/azman-downloader/src/AzmanDownloader.types';
import { DownloadItem } from '../../types/download';
import { DownloadEngine, DownloadEngineCallbacks, DownloadPatch } from './downloadEngine';

type EngineCallbackMap = Map<string, DownloadEngineCallbacks>;

const callbackMap: EngineCallbackMap = new Map();
let listenersStarted = false;

export function createNativeDownloadEngine(): DownloadEngine {
  ensureListeners();

  return {
    start(item, callbacks) {
      callbackMap.set(item.id, callbacks);
      void AzmanDownloaderModule.startDownload(toNativeRequest(item)).catch((error) => {
        callbacks.onError(item.id, normalizeError(error));
      });
    },
    pause(id) {
      void AzmanDownloaderModule.pauseDownload(id);
    },
    resume(id) {
      void AzmanDownloaderModule.resumeDownload(id);
    },
    cancel(id) {
      callbackMap.delete(id);
      void AzmanDownloaderModule.cancelDownload(id);
    },
    stopAll() {
      callbackMap.clear();
    },
  };
}

export async function chooseDownloadDirectory(): Promise<DownloadDirectory | null> {
  return AzmanDownloaderModule.chooseDownloadDirectory();
}

export async function getDownloadDirectory(): Promise<DownloadDirectory | null> {
  return AzmanDownloaderModule.getDownloadDirectory();
}

export async function getNativeDownloads(): Promise<NativeDownloadPayload[]> {
  return AzmanDownloaderModule.getDownloads();
}

export async function deleteNativeFile(uri: string): Promise<boolean> {
  return AzmanDownloaderModule.deleteFile(uri);
}

export async function renameNativeFile(uri: string, fileName: string): Promise<string | null> {
  return AzmanDownloaderModule.renameFile(uri, fileName);
}

export async function getInitialSharedText(): Promise<string | null> {
  return AzmanDownloaderModule.getInitialSharedText();
}

export function subscribeToSharedText(onText: (text: string) => void): { remove: () => void } {
  ensureListeners();
  return AzmanDownloaderModule.addListener('onSharedText', (event: NativeSharedTextPayload) => {
    if (event.text) {
      onText(event.text);
    }
  });
}

function ensureListeners() {
  if (listenersStarted) {
    return;
  }

  listenersStarted = true;

  AzmanDownloaderModule.addListener('onDownloadProgress', (event) => {
    const callbacks = callbackMap.get(event.id);
    callbacks?.onProgress(event.id, payloadToPatch(event));
  });

  AzmanDownloaderModule.addListener('onDownloadCompleted', (event) => {
    const callbacks = callbackMap.get(event.id);
    callbacks?.onComplete(event.id, {
      ...payloadToPatch(event),
      status: 'completed',
      progress: 1,
      completedAt: event.completedAt ?? Date.now(),
      updatedAt: event.updatedAt ?? Date.now(),
    });
    callbackMap.delete(event.id);
  });

  AzmanDownloaderModule.addListener('onDownloadFailed', (event) => {
    const callbacks = callbackMap.get(event.id);
    callbacks?.onError(event.id, event.message);
    callbackMap.delete(event.id);
  });
}

function payloadToPatch(event: NativeDownloadPayload): DownloadPatch {
  return {
    status: event.status,
    progress: event.progress,
    downloadedBytes: event.downloadedBytes,
    totalBytes: event.totalBytes,
    speedBytesPerSecond: event.speedBytesPerSecond,
    localUri: event.localUri,
    updatedAt: event.updatedAt ?? Date.now(),
  };
}

function toNativeRequest(item: DownloadItem) {
  return {
    id: item.id,
    url: item.url,
    fileName: item.fileName,
    mimeType: mimeTypeFor(item.fileName),
    downloadedBytes: item.downloadedBytes,
    totalBytes: item.totalBytes,
    localUri: item.localUri,
    retryCount: item.retryCount,
    createdAt: item.createdAt,
  };
}

function mimeTypeFor(fileName: string): string {
  const extension = fileName.split('.').pop()?.toLowerCase();

  switch (extension) {
    case 'mp4':
      return 'video/mp4';
    case 'mkv':
      return 'video/x-matroska';
    case 'mov':
      return 'video/quicktime';
    case 'mp3':
      return 'audio/mpeg';
    case 'm4a':
      return 'audio/mp4';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'png':
      return 'image/png';
    case 'pdf':
      return 'application/pdf';
    case 'zip':
      return 'application/zip';
    case 'apk':
      return 'application/vnd.android.package-archive';
    default:
      return 'application/octet-stream';
  }
}

function normalizeError(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return 'Download failed.';
}
