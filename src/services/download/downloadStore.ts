import { create } from 'zustand';

import { defaultSettings, loadPersistedState, savePersistedState } from '../../storage/appStorage';
import {
  AppSettings,
  DownloadItem,
  MediaQuality,
  PersistedAppState,
  UrlAnalysis,
} from '../../types/download';
import { analyzeUrl, estimateTotalBytes } from '../../utils/url';
import { DownloadPatch } from './downloadEngine';
import { createMockDownloadEngine } from './mockDownloadEngine';

const engine = createMockDownloadEngine();

type DownloadState = PersistedAppState & {
  urlInput: string;
  selectedQuality?: MediaQuality;
  activeDownloadId?: string;
  lastError?: string;
  isHydrated: boolean;
  hydrate: () => Promise<void>;
  setUrlInput: (url: string) => void;
  setSelectedQuality: (quality?: MediaQuality) => void;
  addDownload: (url: string, quality?: MediaQuality) => boolean;
  pauseDownload: (id: string) => void;
  resumeDownload: (id: string) => void;
  retryDownload: (id: string) => void;
  renameFile: (id: string, fileName: string) => void;
  deleteFile: (id: string) => void;
  clearHistory: () => void;
  updateSettings: (settings: Partial<AppSettings>) => void;
  stopEngine: () => void;
};

export const useDownloadStore = create<DownloadState>((set, get) => ({
  downloads: [],
  history: [],
  files: [],
  settings: defaultSettings,
  urlInput: '',
  activeDownloadId: undefined,
  selectedQuality: undefined,
  lastError: undefined,
  isHydrated: false,

  async hydrate() {
    const persisted = await loadPersistedState();

    if (!persisted) {
      set({ isHydrated: true });
      return;
    }

    set({
      downloads: persisted.downloads.map((item) =>
        item.status === 'downloading'
          ? { ...item, status: 'paused', speedBytesPerSecond: 0, updatedAt: Date.now() }
          : item,
      ),
      history: persisted.history,
      files: persisted.files,
      settings: { ...defaultSettings, ...persisted.settings },
      activeDownloadId: undefined,
      isHydrated: true,
    });
  },

  setUrlInput(url: string) {
    set({ urlInput: url, lastError: undefined });
  },

  setSelectedQuality(quality?: MediaQuality) {
    set({ selectedQuality: quality });
  },

  addDownload(url: string, quality?: MediaQuality) {
    const analysis = analyzeUrl(url);

    if (!analysis.isValid) {
      set({ lastError: analysis.error });
      return false;
    }

    const selectedQuality = quality ?? analysis.qualities[0];
    const item = createDownloadItem(analysis, selectedQuality);

    set((state) => ({
      downloads: [...state.downloads, item],
      urlInput: '',
      selectedQuality: undefined,
      lastError: undefined,
    }));
    persist(get());
    get().resumeDownload(item.id);
    return true;
  },

  pauseDownload(id: string) {
    engine.pause(id);
    set((state) => ({
      activeDownloadId: state.activeDownloadId === id ? undefined : state.activeDownloadId,
      downloads: state.downloads.map((item) =>
        item.id === id && item.status === 'downloading'
          ? { ...item, status: 'paused', speedBytesPerSecond: 0, updatedAt: Date.now() }
          : item,
      ),
    }));
    persist(get());
    startNextQueuedDownload(get, set);
  },

  resumeDownload(id: string) {
    if (get().activeDownloadId && get().activeDownloadId !== id) {
      set((state) => ({
        downloads: state.downloads.map((item) =>
          item.id === id ? { ...item, status: 'queued', updatedAt: Date.now() } : item,
        ),
      }));
      persist(get());
      return;
    }

    startDownload(id, get, set);
  },

  retryDownload(id: string) {
    const failedItem = [...get().downloads, ...get().history].find((item) => item.id === id);

    if (!failedItem) {
      return;
    }

    const retryItem: DownloadItem = {
      ...failedItem,
      status: 'queued',
      progress: 0,
      downloadedBytes: 0,
      speedBytesPerSecond: 0,
      retryCount: failedItem.retryCount + 1,
      error: undefined,
      completedAt: undefined,
      localUri: undefined,
      updatedAt: Date.now(),
    };

    set((state) => ({
      downloads: [...state.downloads.filter((item) => item.id !== id), retryItem],
      history: state.history.filter((item) => item.id !== id),
    }));
    persist(get());
    startNextQueuedDownload(get, set);
  },

  renameFile(id: string, fileName: string) {
    const nextName = fileName.trim();

    if (!nextName) {
      return;
    }

    set((state) => ({
      files: state.files.map((item) =>
        item.id === id ? { ...item, fileName: nextName, updatedAt: Date.now() } : item,
      ),
      history: state.history.map((item) =>
        item.id === id ? { ...item, fileName: nextName, updatedAt: Date.now() } : item,
      ),
    }));
    persist(get());
  },

  deleteFile(id: string) {
    set((state) => ({
      files: state.files.filter((item) => item.id !== id),
      history: state.history.filter((item) => item.id !== id),
    }));
    persist(get());
  },

  clearHistory() {
    set({ history: [] });
    persist(get());
  },

  updateSettings(settings: Partial<AppSettings>) {
    set((state) => ({ settings: { ...state.settings, ...settings } }));
    persist(get());
  },

  stopEngine() {
    engine.stopAll();
  },
}));

function createDownloadItem(analysis: UrlAnalysis, quality: MediaQuality): DownloadItem {
  const now = Date.now();

  return {
    id: `${now}-${Math.random().toString(36).slice(2, 10)}`,
    url: analysis.url,
    fileName: analysis.fileName,
    sourceType: analysis.sourceType,
    category: analysis.category,
    quality,
    status: 'queued',
    progress: 0,
    downloadedBytes: 0,
    totalBytes: estimateTotalBytes(analysis, quality),
    speedBytesPerSecond: 0,
    retryCount: 0,
    canResume: true,
    createdAt: now,
    updatedAt: now,
  };
}

function startDownload(id: string, get: () => DownloadState, set: (partial: Partial<DownloadState> | ((state: DownloadState) => Partial<DownloadState>)) => void) {
  const item = get().downloads.find((download) => download.id === id);

  if (!item) {
    return;
  }

  set((state) => ({
    activeDownloadId: id,
    downloads: state.downloads.map((download) =>
      download.id === id
        ? { ...download, status: 'downloading', speedBytesPerSecond: 0, updatedAt: Date.now() }
        : download,
    ),
  }));

  engine.start(item, {
    onProgress: (downloadId, patch) => {
      patchDownload(downloadId, patch, get, set);
    },
    onComplete: (downloadId, patch) => {
      completeDownload(downloadId, patch, get, set);
    },
    onError: (downloadId, message) => {
      failDownload(downloadId, message, get, set);
    },
  });
}

function startNextQueuedDownload(get: () => DownloadState, set: (partial: Partial<DownloadState> | ((state: DownloadState) => Partial<DownloadState>)) => void) {
  if (get().activeDownloadId) {
    return;
  }

  const next = get().downloads.find((item) => item.status === 'queued');

  if (next) {
    startDownload(next.id, get, set);
  }
}

function patchDownload(id: string, patch: DownloadPatch, get: () => DownloadState, set: (partial: Partial<DownloadState> | ((state: DownloadState) => Partial<DownloadState>)) => void) {
  set((state) => ({
    downloads: state.downloads.map((item) => (item.id === id ? { ...item, ...patch } : item)),
  }));
  persist(get());
}

function completeDownload(id: string, patch: DownloadPatch, get: () => DownloadState, set: (partial: Partial<DownloadState> | ((state: DownloadState) => Partial<DownloadState>)) => void) {
  const current = get().downloads.find((item) => item.id === id);

  if (!current) {
    return;
  }

  const completed: DownloadItem = {
    ...current,
    ...patch,
    status: 'completed',
    progress: 1,
    speedBytesPerSecond: 0,
    updatedAt: Date.now(),
    completedAt: patch.completedAt ?? Date.now(),
  };

  set((state) => ({
    activeDownloadId: state.activeDownloadId === id ? undefined : state.activeDownloadId,
    downloads: state.downloads.filter((item) => item.id !== id),
    history: [completed, ...state.history.filter((item) => item.id !== id)],
    files: [completed, ...state.files.filter((item) => item.id !== id)],
  }));
  persist(get());
  startNextQueuedDownload(get, set);
}

function failDownload(id: string, message: string, get: () => DownloadState, set: (partial: Partial<DownloadState> | ((state: DownloadState) => Partial<DownloadState>)) => void) {
  const failedAt = Date.now();

  set((state) => {
    const failed = state.downloads.find((item) => item.id === id);

    return {
      activeDownloadId: state.activeDownloadId === id ? undefined : state.activeDownloadId,
      downloads: state.downloads.filter((item) => item.id !== id),
      history: failed
        ? [
            {
              ...failed,
              status: 'failed',
              error: message,
              speedBytesPerSecond: 0,
              updatedAt: failedAt,
            },
            ...state.history,
          ]
        : state.history,
    };
  });
  persist(get());
  startNextQueuedDownload(get, set);
}

function persist(state: DownloadState) {
  void savePersistedState({
    downloads: state.downloads,
    history: state.history,
    files: state.files,
    settings: state.settings,
  });
}
