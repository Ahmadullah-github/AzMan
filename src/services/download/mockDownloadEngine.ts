import { DownloadEngine, DownloadEngineCallbacks } from './downloadEngine';
import { DownloadItem, FileCategory } from '../../types/download';

const folderByCategory: Record<FileCategory, string> = {
  movies: 'Movies',
  music: 'Music',
  images: 'Images',
  documents: 'Documents',
  files: 'Files',
};

export function createMockDownloadEngine(): DownloadEngine {
  const timers = new Map<string, ReturnType<typeof setInterval>>();

  function clear(id: string) {
    const timer = timers.get(id);

    if (timer) {
      clearInterval(timer);
      timers.delete(id);
    }
  }

  return {
    start(item: DownloadItem, callbacks: DownloadEngineCallbacks) {
      clear(item.id);

      let downloadedBytes = item.downloadedBytes;
      const totalBytes = Math.max(item.totalBytes, 1024 * 1024);
      const baseSpeed = speedFor(item);

      callbacks.onProgress(item.id, {
        status: 'downloading',
        totalBytes,
        speedBytesPerSecond: baseSpeed,
        updatedAt: Date.now(),
      });

      const timer = setInterval(() => {
        const jitter = 0.76 + Math.random() * 0.48;
        const speedBytesPerSecond = Math.round(baseSpeed * jitter);
        downloadedBytes = Math.min(totalBytes, downloadedBytes + speedBytesPerSecond);
        const progress = downloadedBytes / totalBytes;

        if (downloadedBytes >= totalBytes) {
          clear(item.id);
          callbacks.onComplete(item.id, {
            status: 'completed',
            progress: 1,
            downloadedBytes,
            totalBytes,
            speedBytesPerSecond: 0,
            completedAt: Date.now(),
            updatedAt: Date.now(),
            localUri: buildLocalUri(item),
          });
          return;
        }

        callbacks.onProgress(item.id, {
          status: 'downloading',
          progress,
          downloadedBytes,
          totalBytes,
          speedBytesPerSecond,
          updatedAt: Date.now(),
        });
      }, 1000);

      timers.set(item.id, timer);
    },
    pause(id: string) {
      clear(id);
    },
    stopAll() {
      timers.forEach((timer) => clearInterval(timer));
      timers.clear();
    },
  };
}

function speedFor(item: DownloadItem): number {
  const seed = item.fileName.split('').reduce((total, char) => total + char.charCodeAt(0), 0);
  return (2_300_000 + (seed % 5_200_000)) * (item.quality.id === '1080p' ? 1.3 : 1);
}

function buildLocalUri(item: DownloadItem): string {
  const folder = folderByCategory[item.category];
  return `file:///storage/emulated/0/Download/AzMan/${folder}/${encodeURIComponent(item.fileName)}`;
}
