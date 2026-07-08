export type SourceType = 'direct' | 'authorizedMedia' | 'social' | 'unknown';

export type DownloadStatus =
  | 'queued'
  | 'downloading'
  | 'paused'
  | 'completed'
  | 'failed';

export type FileCategory = 'movies' | 'music' | 'images' | 'documents' | 'files';

export type LanguageCode = 'fa-AF';

export type MediaQuality = {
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

export type UrlAnalysis = {
  isValid: boolean;
  error?: string;
  url: string;
  sourceType: SourceType;
  fileName: string;
  category: FileCategory;
  qualities: MediaQuality[];
  platform?: string;
  title?: string;
  thumbnailUrl?: string;
  extractor?: string;
};

export type DownloadItem = {
  id: string;
  url: string;
  fileName: string;
  sourceType: SourceType;
  category: FileCategory;
  quality: MediaQuality;
  resolvedUrl?: string;
  httpHeaders?: Record<string, string>;
  platform?: string;
  title?: string;
  thumbnailUrl?: string;
  extractor?: string;
  formatId?: string;
  requiresPostProcessing?: boolean;
  status: DownloadStatus;
  progress: number;
  downloadedBytes: number;
  totalBytes: number;
  speedBytesPerSecond: number;
  retryCount: number;
  canResume: boolean;
  createdAt: number;
  updatedAt: number;
  completedAt?: number;
  error?: string;
  localUri?: string;
};

export type AppSettings = {
  language: LanguageCode;
  downloadRoot: string;
  autoRetry: boolean;
};

export type PersistedAppState = {
  downloads: DownloadItem[];
  history: DownloadItem[];
  files: DownloadItem[];
  settings: AppSettings;
};
