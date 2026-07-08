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

export type DownloadEngine = {
  start: (item: DownloadItem) => Promise<void>;
  pause: (id: string) => Promise<void>;
  resume?: (id: string) => Promise<void>;
  cancel?: (id: string) => Promise<void>;
};
