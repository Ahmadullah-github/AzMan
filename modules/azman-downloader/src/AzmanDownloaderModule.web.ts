import { NativeModule, registerWebModule } from 'expo';

import {
  AzmanDownloaderModuleEvents,
  DownloadDirectory,
  NativeDownloadPayload,
  NativeDownloadRequest,
  SocialMediaInfo,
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

  analyzeSocialUrl(_url: string): Promise<SocialMediaInfo> {
    return Promise.reject(new Error('Social extraction is only available on Android builds.'));
  }

  startSocialDownload(_request: NativeDownloadRequest): Promise<void> {
    return Promise.reject(new Error('Social extraction is only available on Android builds.'));
  }

  deleteSocialCookies(_platform: string): Promise<void> {
    return Promise.resolve();
  }

  hasSocialCookies(_platform: string): Promise<boolean> {
    return Promise.resolve(false);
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

  acknowledgeTerminalDownloads(_ids: string[]): Promise<void> {
    return Promise.resolve();
  }

  getInitialSharedText(): Promise<string | null> {
    return Promise.resolve(null);
  }

  openAppNotificationSettings(): Promise<void> {
    return Promise.resolve();
  }
}

export default registerWebModule(AzmanDownloaderModule, 'AzmanDownloader');
