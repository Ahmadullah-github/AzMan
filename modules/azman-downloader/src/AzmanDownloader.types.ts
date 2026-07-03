export type DownloadDirectory = {
  uri: string;
  name: string;
};

export type NativeDownloadRequest = {
  id: string;
  url: string;
  resolvedUrl?: string;
  fileName: string;
  mimeType: string;
  downloadedBytes: number;
  totalBytes: number;
  localUri?: string;
  retryCount: number;
  createdAt: number;
};

export type NativeDownloadPayload = {
  id: string;
  url?: string;
  fileName?: string;
  status?: 'queued' | 'downloading' | 'paused' | 'completed' | 'failed';
  progress?: number;
  downloadedBytes?: number;
  totalBytes?: number;
  speedBytesPerSecond?: number;
  localUri?: string;
  retryCount?: number;
  completedAt?: number;
  updatedAt?: number;
};

export type NativeDownloadFailedPayload = NativeDownloadPayload & {
  message: string;
};

export type NativeQueuePayload = {
  downloads: NativeDownloadPayload[];
};

export type NativeSharedTextPayload = {
  text: string;
};

export type AzmanDownloaderModuleEvents = {
  onDownloadProgress: (params: NativeDownloadPayload) => void;
  onDownloadCompleted: (params: NativeDownloadPayload) => void;
  onDownloadFailed: (params: NativeDownloadFailedPayload) => void;
  onQueueChanged: (params: NativeQueuePayload) => void;
  onSharedText: (params: NativeSharedTextPayload) => void;
};
