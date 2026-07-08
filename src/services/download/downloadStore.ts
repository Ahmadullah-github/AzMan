import { create } from 'zustand';

import { NativeDownloadPayload, SocialMediaInfo } from '../../../modules/azman-downloader/src/AzmanDownloader.types';
import { defaultSettings, loadPersistedState, savePersistedState } from '../../storage/appStorage';
import {
  AppSettings,
  DownloadItem,
  DownloadStatus,
  FileCategory,
  MediaQuality,
  PersistedAppState,
  SourceType,
  UrlAnalysis,
} from '../../types/download';
import { analyzeUrl, estimateTotalBytes } from '../../utils/url';
import {
  acknowledgeTerminalDownloads,
  chooseDownloadDirectory,
  createNativeDownloadEngine,
  deleteNativeFile,
  getDownloadDirectory,
  getNativeDownloads,
  renameNativeFile,
  subscribeToNativeDownloads,
} from './nativeDownloadEngine';

const engine = createNativeDownloadEngine();
let nativeSubscription: { remove: () => void } | undefined;

type DownloadState = PersistedAppState & {
  urlInput: string;
  selectedQuality?: MediaQuality;
  lastError?: string;
  isHydrated: boolean;
  hydrate: () => Promise<void>;
  setUrlInput: (url: string) => void;
  setSelectedQuality: (quality?: MediaQuality) => void;
  addDownload: (url: string, quality?: MediaQuality) => boolean;
  addSocialDownload: (info: SocialMediaInfo, quality: MediaQuality) => boolean;
  pauseDownload: (id: string) => void;
  resumeDownload: (id: string) => void;
  cancelDownload: (id: string) => void;
  retryDownload: (id: string) => void;
  renameFile: (id: string, fileName: string) => Promise<void>;
  deleteFile: (id: string) => void;
  chooseDownloadFolder: () => Promise<boolean>;
  ensureDownloadFolder: () => Promise<boolean>;
  clearHistory: () => void;
  updateSettings: (settings: Partial<AppSettings>) => void;
};

type SetDownloadState = (
  partial: Partial<DownloadState> | ((state: DownloadState) => Partial<DownloadState>),
) => void;

export const useDownloadStore = create<DownloadState>((set, get) => ({
  downloads: [],
  history: [],
  files: [],
  settings: defaultSettings,
  urlInput: '',
  selectedQuality: undefined,
  lastError: undefined,
  isHydrated: false,

  async hydrate() {
    ensureNativeSubscriptions(get, set);

    const persisted = await loadPersistedState();
    const directory = await getDownloadDirectory().catch(() => undefined);
    const nativeDownloads = await getNativeDownloads().catch(() => []);
    const hydrated = hydrateFromNative(persisted, nativeDownloads);

    set({
      ...hydrated.state,
      settings: {
        ...defaultSettings,
        ...persisted?.settings,
        ...(directory ? { downloadRoot: directory.name } : undefined),
      },
      isHydrated: true,
    });
    persistAndAcknowledge(get(), hydrated.terminalIds);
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
      downloads: [...state.downloads.filter((download) => download.id !== item.id), item],
      urlInput: '',
      selectedQuality: undefined,
      lastError: undefined,
    }));
    persist(get());
    void engine.start(item).catch((error) => failLocalDownload(item.id, normalizeError(error), get, set));
    return true;
  },

  addSocialDownload(info: SocialMediaInfo, quality: MediaQuality) {
    const item = createSocialDownloadItem(info, quality);

    set((state) => ({
      downloads: [...state.downloads.filter((download) => download.id !== item.id), item],
      urlInput: '',
      selectedQuality: undefined,
      lastError: undefined,
    }));
    persist(get());
    void engine.start(item).catch((error) => failLocalDownload(item.id, normalizeError(error), get, set));
    return true;
  },

  pauseDownload(id: string) {
    set((state) => ({
      downloads: state.downloads.map((item) =>
        item.id === id && item.status === 'downloading'
          ? { ...item, status: 'paused', speedBytesPerSecond: 0, updatedAt: Date.now() }
          : item,
      ),
    }));
    persist(get());
    void engine.pause(id).catch((error) => set({ lastError: normalizeError(error) }));
  },

  resumeDownload(id: string) {
    const item = get().downloads.find((download) => download.id === id);

    if (!item) {
      return;
    }

    set((state) => ({
      downloads: state.downloads.map((download) =>
        download.id === id ? { ...download, status: 'queued', speedBytesPerSecond: 0, updatedAt: Date.now() } : download,
      ),
    }));
    persist(get());

    const command = engine.resume ? engine.resume(id) : engine.start({ ...item, status: 'queued' });
    void command.catch((error) => failLocalDownload(id, normalizeError(error), get, set));
  },

  cancelDownload(id: string) {
    set((state) => ({
      downloads: state.downloads.filter((item) => item.id !== id),
      lastError: undefined,
    }));
    persist(get());
    void engine.cancel?.(id).catch((error) => set({ lastError: normalizeError(error) }));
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
      files: state.files.filter((item) => item.id !== id),
    }));
    persist(get());
    void engine.start(retryItem).catch((error) => failLocalDownload(id, normalizeError(error), get, set));
  },

  async renameFile(id: string, fileName: string) {
    const nextName = fileName.trim();

    if (!nextName) {
      return;
    }

    const current = [...get().files, ...get().history].find((item) => item.id === id);
    const nextUri = current?.localUri ? await renameNativeFile(current.localUri, nextName).catch(() => null) : null;

    set((state) => ({
      files: state.files.map((item) =>
        item.id === id ? { ...item, fileName: nextName, localUri: nextUri ?? item.localUri, updatedAt: Date.now() } : item,
      ),
      history: state.history.map((item) =>
        item.id === id ? { ...item, fileName: nextName, localUri: nextUri ?? item.localUri, updatedAt: Date.now() } : item,
      ),
    }));
    persist(get());
  },

  deleteFile(id: string) {
    const current = [...get().files, ...get().history].find((item) => item.id === id);
    if (current?.localUri) {
      void deleteNativeFile(current.localUri);
    }

    set((state) => ({
      files: state.files.filter((item) => item.id !== id),
      history: state.history.filter((item) => item.id !== id),
    }));
    persist(get());
  },

  async chooseDownloadFolder() {
    const directory = await chooseDownloadDirectory().catch(() => null);

    if (!directory) {
      return false;
    }

    set((state) => ({
      settings: { ...state.settings, downloadRoot: directory.name },
      lastError: undefined,
    }));
    persist(get());
    return true;
  },

  async ensureDownloadFolder() {
    const directory = await getDownloadDirectory().catch(() => null);

    if (directory) {
      set((state) => ({
        settings: { ...state.settings, downloadRoot: directory.name },
      }));
      persist(get());
      return true;
    }

    return get().chooseDownloadFolder();
  },

  clearHistory() {
    set({ history: [] });
    persist(get());
  },

  updateSettings(settings: Partial<AppSettings>) {
    set((state) => ({ settings: { ...state.settings, ...settings } }));
    persist(get());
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

function createSocialDownloadItem(info: SocialMediaInfo, quality: MediaQuality): DownloadItem {
  const now = Date.now();
  const category = categoryForQuality(quality, categoryOrFallback(info.category, 'movies'));

  return {
    id: `${now}-${Math.random().toString(36).slice(2, 10)}`,
    url: info.url,
    resolvedUrl: quality.directUrl,
    httpHeaders: quality.httpHeaders,
    fileName: ensureFileExtension(info.fileName, quality.ext),
    sourceType: 'social',
    category,
    quality,
    platform: info.platform,
    title: info.title,
    thumbnailUrl: info.thumbnailUrl,
    extractor: info.extractor,
    formatId: quality.id,
    requiresPostProcessing: quality.requiresPostProcessing ?? !quality.directUrl,
    status: 'queued',
    progress: 0,
    downloadedBytes: 0,
    totalBytes: quality.estimatedSizeBytes ?? 0,
    speedBytesPerSecond: 0,
    retryCount: 0,
    canResume: true,
    createdAt: now,
    updatedAt: now,
  };
}

function ensureNativeSubscriptions(get: () => DownloadState, set: SetDownloadState) {
  if (nativeSubscription) {
    return;
  }

  nativeSubscription = subscribeToNativeDownloads({
    onProgress(payload) {
      applyNativePayload(payload, get, set);
    },
    onCompleted(payload) {
      applyNativePayload({ ...payload, status: 'completed' }, get, set);
    },
    onFailed(payload) {
      applyNativePayload({ ...payload, status: 'failed', error: payload.message }, get, set);
    },
    onQueueChanged(payload) {
      syncNativeSnapshot(payload.downloads, get, set);
    },
  });
}

function hydrateFromNative(
  persisted: PersistedAppState | undefined,
  nativePayloads: NativeDownloadPayload[],
): { state: Pick<PersistedAppState, 'downloads' | 'history' | 'files'>; terminalIds: string[] } {
  const base: Pick<PersistedAppState, 'downloads' | 'history' | 'files'> = {
    downloads: persisted?.downloads ?? [],
    history: persisted?.history ?? [],
    files: persisted?.files ?? [],
  };

  if (!nativePayloads.length) {
    return { state: base, terminalIds: [] };
  }

  const existing = indexById([...base.downloads, ...base.history, ...base.files]);
  const nativeIds = new Set(nativePayloads.map((payload) => payload.id));
  const activeNative = nativePayloads.filter((payload) => !isTerminalStatus(payload.status));
  const terminalNative = nativePayloads.filter((payload) => isTerminalStatus(payload.status));
  const activeItems = activeNative.map((payload) => nativePayloadToDownloadItem(payload, existing.get(payload.id)));
  const terminalItems = terminalNative.map((payload) => nativePayloadToDownloadItem(payload, existing.get(payload.id)));
  const localActive = base.downloads.filter((item) => !nativeIds.has(item.id));

  return {
    state: {
      downloads: [...localActive, ...activeItems],
      history: mergeHistory(base.history, terminalItems),
      files: mergeFiles(base.files, terminalItems),
    },
    terminalIds: terminalItems.map((item) => item.id),
  };
}

function syncNativeSnapshot(payloads: NativeDownloadPayload[], get: () => DownloadState, set: SetDownloadState) {
  const current = get();
  const existing = indexById([...current.downloads, ...current.history, ...current.files]);
  const activeItems = payloads
    .filter((payload) => !isTerminalStatus(payload.status))
    .map((payload) => nativePayloadToDownloadItem(payload, existing.get(payload.id)));
  const terminalItems = payloads
    .filter((payload) => isTerminalStatus(payload.status))
    .map((payload) => nativePayloadToDownloadItem(payload, existing.get(payload.id)));

  set((state) => ({
    downloads: activeItems,
    history: mergeHistory(state.history, terminalItems),
    files: mergeFiles(state.files, terminalItems),
  }));
  persistAndAcknowledge(get(), terminalItems.map((item) => item.id));
}

function applyNativePayload(payload: NativeDownloadPayload, get: () => DownloadState, set: SetDownloadState) {
  const state = get();
  const existing = indexById([...state.downloads, ...state.history, ...state.files]);
  const item = nativePayloadToDownloadItem(payload, existing.get(payload.id));

  if (isTerminalStatus(item.status)) {
    set((current) => ({
      downloads: current.downloads.filter((download) => download.id !== item.id),
      history: mergeHistory(current.history, [item]),
      files: mergeFiles(current.files, [item]),
    }));
    persistAndAcknowledge(get(), [item.id]);
    return;
  }

  set((current) => ({
    downloads: upsertById(current.downloads, item),
  }));
  persist(get());
}

function failLocalDownload(id: string, message: string, get: () => DownloadState, set: SetDownloadState) {
  const failedAt = Date.now();

  set((state) => {
    const failed = state.downloads.find((item) => item.id === id);

    return {
      downloads: state.downloads.filter((item) => item.id !== id),
      history: failed
        ? mergeHistory(state.history, [
            {
              ...failed,
              status: 'failed',
              error: message,
              speedBytesPerSecond: 0,
              updatedAt: failedAt,
            },
          ])
        : state.history,
      lastError: message,
    };
  });
  persist(get());
}

function nativePayloadToDownloadItem(payload: NativeDownloadPayload, fallback?: DownloadItem): DownloadItem {
  const now = Date.now();
  const status = isDownloadStatus(payload.status) ? payload.status : fallback?.status ?? 'queued';
  const quality = {
    id: payload.quality?.id ?? fallback?.quality.id ?? 'original',
    label: payload.quality?.label ?? fallback?.quality.label ?? 'کیفیت اصلی',
    value: payload.quality?.value ?? fallback?.quality.value ?? 'source',
    estimatedSizeBytes: payload.quality?.estimatedSizeBytes ?? fallback?.quality.estimatedSizeBytes,
    ext: payload.quality?.ext ?? fallback?.quality.ext,
    resolution: payload.quality?.resolution ?? fallback?.quality.resolution,
    codecSummary: payload.quality?.codecSummary ?? fallback?.quality.codecSummary,
    directUrl: payload.quality?.directUrl ?? fallback?.quality.directUrl,
    httpHeaders: payload.quality?.httpHeaders ?? fallback?.quality.httpHeaders,
    requiresPostProcessing: payload.quality?.requiresPostProcessing ?? fallback?.quality.requiresPostProcessing,
    isAdvanced: payload.quality?.isAdvanced ?? fallback?.quality.isAdvanced,
  };

  return {
    id: payload.id,
    url: payload.url ?? fallback?.url ?? '',
    fileName: payload.fileName ?? fallback?.fileName ?? 'download.bin',
    sourceType: sourceTypeOrFallback(payload.sourceType, fallback?.sourceType),
    category: categoryOrFallback(payload.category, fallback?.category),
    quality,
    resolvedUrl: payload.resolvedUrl ?? fallback?.resolvedUrl,
    httpHeaders: payload.httpHeaders ?? fallback?.httpHeaders,
    platform: payload.platform ?? fallback?.platform,
    title: payload.title ?? fallback?.title,
    thumbnailUrl: payload.thumbnailUrl ?? fallback?.thumbnailUrl,
    extractor: payload.extractor ?? fallback?.extractor,
    formatId: payload.formatId ?? fallback?.formatId,
    requiresPostProcessing: payload.requiresPostProcessing ?? fallback?.requiresPostProcessing,
    status,
    progress: payload.progress ?? fallback?.progress ?? 0,
    downloadedBytes: payload.downloadedBytes ?? fallback?.downloadedBytes ?? 0,
    totalBytes: payload.totalBytes ?? fallback?.totalBytes ?? 0,
    speedBytesPerSecond: payload.speedBytesPerSecond ?? fallback?.speedBytesPerSecond ?? 0,
    retryCount: payload.retryCount ?? fallback?.retryCount ?? 0,
    canResume: true,
    createdAt: payload.createdAt ?? fallback?.createdAt ?? now,
    updatedAt: payload.updatedAt ?? fallback?.updatedAt ?? now,
    completedAt: payload.completedAt ?? fallback?.completedAt,
    error: payload.error ?? fallback?.error,
    localUri: payload.localUri ?? fallback?.localUri,
  };
}

function mergeHistory(history: DownloadItem[], terminalItems: DownloadItem[]): DownloadItem[] {
  if (!terminalItems.length) {
    return history;
  }

  const ids = new Set(terminalItems.map((item) => item.id));
  return [...terminalItems, ...history.filter((item) => !ids.has(item.id))];
}

function mergeFiles(files: DownloadItem[], terminalItems: DownloadItem[]): DownloadItem[] {
  const completed = terminalItems.filter((item) => item.status === 'completed');

  if (!completed.length) {
    return files;
  }

  const ids = new Set(completed.map((item) => item.id));
  return [...completed, ...files.filter((item) => !ids.has(item.id))];
}

function upsertById(items: DownloadItem[], next: DownloadItem): DownloadItem[] {
  if (!items.some((item) => item.id === next.id)) {
    return [...items, next];
  }

  return items.map((item) => (item.id === next.id ? next : item));
}

function indexById(items: DownloadItem[]): Map<string, DownloadItem> {
  return new Map(items.map((item) => [item.id, item]));
}

function persist(state: DownloadState) {
  void persistState(state);
}

function persistAndAcknowledge(state: DownloadState, terminalIds: string[]) {
  void persistState(state)
    .then(() => acknowledgeTerminalDownloads([...new Set(terminalIds)]))
    .catch(() => undefined);
}

function persistState(state: DownloadState): Promise<void> {
  return savePersistedState({
    downloads: state.downloads,
    history: state.history,
    files: state.files,
    settings: state.settings,
  });
}

function isTerminalStatus(status?: string): status is 'completed' | 'failed' {
  return status === 'completed' || status === 'failed';
}

function isDownloadStatus(status?: string): status is DownloadStatus {
  return status === 'queued' || status === 'downloading' || status === 'paused' || status === 'completed' || status === 'failed';
}

function sourceTypeOrFallback(value: string | undefined, fallback: SourceType | undefined): SourceType {
  return value === 'direct' || value === 'authorizedMedia' || value === 'social' || value === 'unknown' ? value : fallback ?? 'direct';
}

function categoryOrFallback(value: string | undefined, fallback: FileCategory | undefined): FileCategory {
  return value === 'movies' || value === 'music' || value === 'images' || value === 'documents' || value === 'files'
    ? value
    : fallback ?? 'files';
}

function normalizeError(error: unknown): string {
  if (error instanceof Error) {
    if (error.message.includes('not supported') || error.message.includes('پشتیبانی')) {
      return 'این لینک در نسخه فعلی پشتیبانی نمی‌شود.';
    }

    return error.message;
  }

  return 'دانلود ناکام شد.';
}

function ensureFileExtension(fileName: string, ext?: string): string {
  const cleanExt = ext?.replace(/^\./, '').trim();
  if (!cleanExt || /\.[a-z0-9]+$/i.test(fileName)) {
    return fileName;
  }

  return `${fileName}.${cleanExt}`;
}

function categoryForQuality(quality: MediaQuality, fallback: FileCategory): FileCategory {
  const ext = quality.ext?.toLowerCase();
  if (ext === 'mp3' || ext === 'm4a' || ext === 'opus' || ext === 'ogg' || quality.resolution === 'audio') {
    return 'music';
  }

  return fallback;
}
