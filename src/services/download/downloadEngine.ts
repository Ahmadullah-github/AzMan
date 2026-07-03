import { DownloadItem } from '../../types/download';

export type DownloadPatch = Partial<
  Pick<
    DownloadItem,
    | 'status'
    | 'progress'
    | 'downloadedBytes'
    | 'totalBytes'
    | 'speedBytesPerSecond'
    | 'completedAt'
    | 'error'
    | 'localUri'
    | 'updatedAt'
  >
>;

export type DownloadEngineCallbacks = {
  onProgress: (id: string, patch: DownloadPatch) => void;
  onComplete: (id: string, patch: DownloadPatch) => void;
  onError: (id: string, message: string) => void;
};

export type DownloadEngine = {
  start: (item: DownloadItem, callbacks: DownloadEngineCallbacks) => void;
  pause: (id: string) => void;
  resume?: (id: string) => void;
  cancel?: (id: string) => void;
  stopAll: () => void;
};
