export type DownloadDirectory = {
  uri: string;
  name: string;
};

export type NativeDownloadRequest = {
  id: string;
  url: string;
  resolvedUrl?: string;
  httpHeaders?: Record<string, string>;
  fileName: string;
  sourceType: string;
  category: string;
  quality: {
    id: string;
    label: string;
    value: string;
    estimatedSizeBytes?: number;
    ext?: string;
    resolution?: string;
    codecSummary?: string;
    directUrl?: string;
    httpHeaders?: Record<string, string>;
    requiresPostProcessing?: boolean;
    isAdvanced?: boolean;
  };
  mimeType: string;
  downloadedBytes: number;
  totalBytes: number;
  localUri?: string;
  retryCount: number;
  createdAt: number;
  platform?: string;
  title?: string;
  thumbnailUrl?: string;
  extractor?: string;
  formatId?: string;
  requiresPostProcessing?: boolean;
};

export type NativeDownloadPayload = {
  id: string;
  url?: string;
  fileName?: string;
  sourceType?: string;
  category?: string;
  quality?: {
    id?: string;
    label?: string;
    value?: string;
    estimatedSizeBytes?: number;
    ext?: string;
    resolution?: string;
    codecSummary?: string;
    directUrl?: string;
    httpHeaders?: Record<string, string>;
    requiresPostProcessing?: boolean;
    isAdvanced?: boolean;
  };
  resolvedUrl?: string;
  httpHeaders?: Record<string, string>;
  platform?: string;
  title?: string;
  thumbnailUrl?: string;
  extractor?: string;
  formatId?: string;
  requiresPostProcessing?: boolean;
  status?: 'queued' | 'downloading' | 'paused' | 'completed' | 'failed';
  progress?: number;
  downloadedBytes?: number;
  totalBytes?: number;
  speedBytesPerSecond?: number;
  localUri?: string;
  retryCount?: number;
  error?: string;
  createdAt?: number;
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

export type SocialMediaFormat = {
  id: string;
  label: string;
  value: string;
  ext?: string;
  resolution?: string;
  codecSummary?: string;
  estimatedSizeBytes?: number;
  directUrl?: string;
  httpHeaders?: Record<string, string>;
  requiresPostProcessing?: boolean;
  isAdvanced?: boolean;
};

export type SocialMediaInfo = {
  url: string;
  platform: string;
  title: string;
  fileName: string;
  category: string;
  thumbnailUrl?: string;
  extractor?: string;
  formats: SocialMediaFormat[];
};

export type AzmanDownloaderModuleEvents = {
  onDownloadProgress: (params: NativeDownloadPayload) => void;
  onDownloadCompleted: (params: NativeDownloadPayload) => void;
  onDownloadFailed: (params: NativeDownloadFailedPayload) => void;
  onQueueChanged: (params: NativeQueuePayload) => void;
  onSharedText: (params: NativeSharedTextPayload) => void;
};
