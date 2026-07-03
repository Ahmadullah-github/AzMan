import { NativeModule, requireNativeModule } from 'expo';

import {
  AzmanDownloaderModuleEvents,
  DownloadDirectory,
  NativeDownloadPayload,
  NativeDownloadRequest,
} from './AzmanDownloader.types';

declare class AzmanDownloaderModule extends NativeModule<AzmanDownloaderModuleEvents> {
  chooseDownloadDirectory(): Promise<DownloadDirectory | null>;
  getDownloadDirectory(): Promise<DownloadDirectory | null>;
  startDownload(request: NativeDownloadRequest): Promise<void>;
  pauseDownload(id: string): Promise<void>;
  resumeDownload(id: string): Promise<void>;
  cancelDownload(id: string): Promise<void>;
  deleteFile(uri: string): Promise<boolean>;
  renameFile(uri: string, fileName: string): Promise<string | null>;
  getDownloads(): Promise<NativeDownloadPayload[]>;
  getInitialSharedText(): Promise<string | null>;
  openAppNotificationSettings(): Promise<void>;
}

export default requireNativeModule<AzmanDownloaderModule>('AzmanDownloader');
