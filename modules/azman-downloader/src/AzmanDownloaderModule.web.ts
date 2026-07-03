import { NativeModule, registerWebModule } from 'expo';

import {
  AzmanDownloaderModuleEvents,
  DownloadDirectory,
  NativeDownloadPayload,
  NativeDownloadRequest,
} from './AzmanDownloader.types';

class AzmanDownloaderModule extends NativeModule<AzmanDownloaderModuleEvents> {
  chooseDownloadDirectory(): Promise<DownloadDirectory | null> {
    return Promise.reject(new Error('AzMan downloader is only available on Android builds.'));
  }

  getDownloadDirectory(): Promise<DownloadDirectory | null> {
    return Promise.resolve(null);
  }

  startDownload(_request: NativeDownloadRequest): Promise<void> {
    return Promise.reject(new Error('AzMan downloader is only available on Android builds.'));
  }

  pauseDownload(_id: string): Promise<void> {
    return Promise.resolve();
  }

  resumeDownload(_id: string): Promise<void> {
    return Promise.resolve();
  }

  cancelDownload(_id: string): Promise<void> {
    return Promise.resolve();
  }

  deleteFile(_uri: string): Promise<boolean> {
    return Promise.resolve(false);
  }

  renameFile(_uri: string, _fileName: string): Promise<string | null> {
    return Promise.resolve(null);
  }

  getDownloads(): Promise<NativeDownloadPayload[]> {
    return Promise.resolve([]);
  }

  getInitialSharedText(): Promise<string | null> {
    return Promise.resolve(null);
  }

  openAppNotificationSettings(): Promise<void> {
    return Promise.resolve();
  }
}

export default registerWebModule(AzmanDownloaderModule, 'AzmanDownloader');
