import { FileCategory, MediaQuality, SourceType, UrlAnalysis } from '../types/download';

const directExtensions: Record<string, FileCategory> = {
  mp4: 'movies',
  mkv: 'movies',
  mov: 'movies',
  avi: 'movies',
  mp3: 'music',
  m4a: 'music',
  wav: 'music',
  ogg: 'music',
  jpg: 'images',
  jpeg: 'images',
  png: 'images',
  webp: 'images',
  gif: 'images',
  pdf: 'documents',
  doc: 'documents',
  docx: 'documents',
  ppt: 'documents',
  pptx: 'documents',
  xls: 'documents',
  xlsx: 'documents',
  txt: 'documents',
  zip: 'files',
  rar: 'files',
  '7z': 'files',
  apk: 'files',
  iso: 'files',
};

const authorizedMediaHosts = [
  'cdninstagram.com',
  'vimeo.com',
  'player.vimeo.com',
];

const socialHosts = [
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtu.be',
  'instagram.com',
  'www.instagram.com',
  'm.instagram.com',
];

const directQuality: MediaQuality = {
  id: 'original',
  label: 'کیفیت اصلی',
  value: 'source',
};

const mediaQualities: MediaQuality[] = [
  { id: '360p', label: '360p', value: '360p', estimatedSizeBytes: 80 * 1024 * 1024 },
  { id: '720p', label: '720p', value: '720p', estimatedSizeBytes: 220 * 1024 * 1024 },
  { id: '1080p', label: '1080p', value: '1080p', estimatedSizeBytes: 520 * 1024 * 1024 },
];

export function analyzeUrl(rawUrl: string): UrlAnalysis {
  const url = rawUrl.trim();

  if (!url) {
    return invalid(url, 'لینک را وارد کنید.');
  }

  let parsed: URL;

  try {
    parsed = new URL(url);
  } catch {
    return invalid(url, 'ساختار لینک درست نیست.');
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    return invalid(url, 'تنها لینک‌های HTTP و HTTPS پشتیبانی می‌شود.');
  }

  const extension = getExtension(parsed.pathname);

  const sourceType = detectSourceType(parsed, extension);
  const category = extension ? directExtensions[extension] ?? 'files' : 'files';
  const fileName = inferFileName(parsed, sourceType, extension);
  const qualities = sourceType === 'authorizedMedia' ? mediaQualities : [directQuality];

  return {
    isValid: true,
    url,
    sourceType,
    fileName,
    category,
    qualities,
  };
}

export function isSocialUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return socialHosts.includes(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function detectSocialPlatform(rawUrl: string): string {
  try {
    const host = new URL(rawUrl.trim()).hostname.toLowerCase();
    if (host.includes('youtu')) {
      return 'youtube';
    }
    if (host.includes('instagram')) {
      return 'instagram';
    }
  } catch {
    return 'generic';
  }

  return 'generic';
}

export function estimateTotalBytes(analysis: UrlAnalysis, quality: MediaQuality): number {
  if (quality.estimatedSizeBytes) {
    return quality.estimatedSizeBytes;
  }

  const extension = getExtension(analysis.fileName);

  switch (extension) {
    case 'mp4':
    case 'mkv':
      return 780 * 1024 * 1024;
    case 'mp3':
    case 'm4a':
      return 9 * 1024 * 1024;
    case 'jpg':
    case 'jpeg':
    case 'png':
      return 3 * 1024 * 1024;
    case 'pdf':
      return 18 * 1024 * 1024;
    case 'iso':
      return 1500 * 1024 * 1024;
    default:
      return 75 * 1024 * 1024;
  }
}

function detectSourceType(parsed: URL, extension?: string): SourceType {
  if (extension && directExtensions[extension]) {
    return 'direct';
  }

  if (authorizedMediaHosts.includes(parsed.hostname.toLowerCase())) {
    return 'authorizedMedia';
  }

  if (!extension && socialHosts.includes(parsed.hostname.toLowerCase())) {
    return 'social';
  }

  return extension ? 'direct' : 'unknown';
}

function inferFileName(parsed: URL, sourceType: SourceType, extension?: string): string {
  const lastSegment = parsed.pathname.split('/').filter(Boolean).pop();
  const decoded = safeDecode(lastSegment ?? '');

  if (decoded && decoded.includes('.')) {
    return sanitizeFileName(decoded);
  }

  const host = parsed.hostname.replace(/^www\./, '');
  const suffix = extension ? `.${extension}` : sourceType === 'authorizedMedia' || sourceType === 'social' ? '.mp4' : '.bin';

  return sanitizeFileName(`${host}-${Date.now()}${suffix}`);
}

function getExtension(pathname: string): string | undefined {
  const cleanPath = pathname.split('?')[0] ?? '';
  const match = /\.([a-z0-9]+)$/i.exec(cleanPath);
  return match?.[1]?.toLowerCase();
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function sanitizeFileName(fileName: string): string {
  return fileName.replace(/[<>:"/\\|?*\x00-\x1F]/g, '-').slice(0, 120);
}

function invalid(url: string, error: string): UrlAnalysis {
  return {
    isValid: false,
    error,
    url,
    sourceType: 'unknown',
    fileName: '',
    category: 'files',
    qualities: [directQuality],
  };
}
