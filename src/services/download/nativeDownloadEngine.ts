import AzmanDownloaderModule from '../../../modules/azman-downloader/src/AzmanDownloaderModule';
import {
  DownloadDirectory,
  NativeDownloadPayload,
  NativeQueuePayload,
  NativeSharedTextPayload,
  SocialMediaInfo,
} from '../../../modules/azman-downloader/src/AzmanDownloader.types';
import { DownloadItem } from '../../types/download';
import { DownloadEngine } from './downloadEngine';

export type NativeDownloadEventHandlers = {
  onProgress: (payload: NativeDownloadPayload) => void;
  onCompleted: (payload: NativeDownloadPayload) => void;
  onFailed: (payload: NativeDownloadPayload & { message?: string }) => void;
  onQueueChanged: (payload: NativeQueuePayload) => void;
};

export function createNativeDownloadEngine(): DownloadEngine {
  return {
    start(item) {
      const request = toNativeRequest(item);
      if (item.sourceType === 'social' && item.requiresPostProcessing) {
        return AzmanDownloaderModule.startSocialDownload(request);
      }

      return AzmanDownloaderModule.startDownload(request);
    },
    pause(id) {
      return AzmanDownloaderModule.pauseDownload(id);
    },
    resume(id) {
      return AzmanDownloaderModule.resumeDownload(id);
    },
    cancel(id) {
      return AzmanDownloaderModule.cancelDownload(id);
    },
  };
}

export async function chooseDownloadDirectory(): Promise<DownloadDirectory | null> {
  return AzmanDownloaderModule.chooseDownloadDirectory();
}

export async function analyzeNativeSocialUrl(url: string): Promise<SocialMediaInfo> {
  return AzmanDownloaderModule.analyzeSocialUrl(url);
}

export async function deleteNativeSocialCookies(platform: string): Promise<void> {
  await AzmanDownloaderModule.deleteSocialCookies(platform);
}

export async function hasNativeSocialCookies(platform: string): Promise<boolean> {
  return AzmanDownloaderModule.hasSocialCookies(platform);
}

export async function getDownloadDirectory(): Promise<DownloadDirectory | null> {
  return AzmanDownloaderModule.getDownloadDirectory();
}

export async function getNativeDownloads(): Promise<NativeDownloadPayload[]> {
  return AzmanDownloaderModule.getDownloads();
}

export async function acknowledgeTerminalDownloads(ids: string[]): Promise<void> {
  if (ids.length) {
    await AzmanDownloaderModule.acknowledgeTerminalDownloads(ids);
  }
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

export function subscribeToNativeDownloads(handlers: NativeDownloadEventHandlers): { remove: () => void } {
  const subscriptions = [
    AzmanDownloaderModule.addListener('onDownloadProgress', handlers.onProgress),
    AzmanDownloaderModule.addListener('onDownloadCompleted', handlers.onCompleted),
    AzmanDownloaderModule.addListener('onDownloadFailed', handlers.onFailed),
    AzmanDownloaderModule.addListener('onQueueChanged', handlers.onQueueChanged),
  ];

  return {
    remove() {
      subscriptions.forEach((subscription) => subscription.remove());
    },
  };
}

export function subscribeToSharedText(onText: (text: string) => void): { remove: () => void } {
  return AzmanDownloaderModule.addListener('onSharedText', (event: NativeSharedTextPayload) => {
    if (event.text) {
      onText(event.text);
    }
  });
}

function toNativeRequest(item: DownloadItem) {
  return {
    id: item.id,
    url: item.url,
    resolvedUrl: item.resolvedUrl,
    httpHeaders: item.httpHeaders,
    fileName: item.fileName,
    sourceType: item.sourceType,
    category: item.category,
    quality: item.quality,
    mimeType: mimeTypeFor(item.fileName),
    downloadedBytes: item.downloadedBytes,
    totalBytes: item.totalBytes,
    localUri: item.localUri,
    retryCount: item.retryCount,
    createdAt: item.createdAt,
    platform: item.platform,
    title: item.title,
    thumbnailUrl: item.thumbnailUrl,
    extractor: item.extractor,
    formatId: item.formatId ?? item.quality.id,
    requiresPostProcessing: item.requiresPostProcessing,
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
    case 'webm':
      return 'video/webm';
    case 'mp3':
      return 'audio/mpeg';
    case 'm4a':
      return 'audio/mp4';
    case 'opus':
      return 'audio/opus';
    case 'ogg':
      return 'audio/ogg';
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
