export type RootTabParamList = {
  Home: undefined;
  Downloads: undefined;
  History: undefined;
  Files: undefined;
  Settings: undefined;
};

export type SourceType = 'direct' | 'authorizedMedia' | 'unknown';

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
};

export type UrlAnalysis = {
  isValid: boolean;
  error?: string;
  url: string;
  sourceType: SourceType;
  fileName: string;
  category: FileCategory;
  qualities: MediaQuality[];
};

export type DownloadItem = {
  id: string;
  url: string;
  fileName: string;
  sourceType: SourceType;
  category: FileCategory;
  quality: MediaQuality;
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
