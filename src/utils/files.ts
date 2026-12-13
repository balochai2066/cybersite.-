import type { FileCategory, FileRecord, SortDirection, SortField, StorageStats } from '../types/storage';

export const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB per upload
export const MAX_AVATAR_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB for profile avatars
export const DEFAULT_QUOTA_BYTES = 1024 * 1024 * 1024; // 1 GB per user

export const BLOCKED_EXTENSIONS = new Set([
  '.exe',
  '.bat',
  '.cmd',
  '.com',
  '.msi',
  '.dll',
  '.scr',
  '.vbs',
  '.vbe',
  '.ps1',
  '.sh',
  '.app',
  '.jar',
  '.pif',
]);

export const DOCUMENT_EXTENSIONS = new Set([
  '.doc',
  '.docx',
  '.txt',
  '.md',
  '.markdown',
  '.rtf',
  '.odt',
  '.csv',
  '.tsv',
  '.xls',
  '.xlsx',
  '.ods',
  '.ppt',
  '.pptx',
  '.odp',
  '.json',
  '.xml',
  '.yaml',
  '.yml',
  '.log',
]);

export const PICTURE_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.bmp',
  '.avif',
  '.svg',
  '.ico',
]);

export const VIDEO_EXTENSIONS = new Set([
  '.mp4',
  '.webm',
  '.mov',
  '.avi',
  '.mkv',
  '.m4v',
  '.ogv',
]);

export const ALLOWED_OTHER_EXTENSIONS = new Set([
  '.zip',
  '.tar',
  '.gz',
  '.tgz',
  '.7z',
  '.rar',
  '.mp3',
  '.wav',
  '.ogg',
  '.m4a',
  '.flac',
  '.aac',
  '.sql',
  '.ics',
  '.vcf',
]);

export function getFileExtension(filename: string): string {
  const trimmed = filename.trim();
  const lastDot = trimmed.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === trimmed.length - 1) {
    return '';
  }
  return trimmed.slice(lastDot).toLowerCase();
}

export function sanitizeFilename(filename: string): string {
  const base = filename.replace(/[/\\]/g, '_').replace(/[\x00-\x1f\x7f]/g, '').trim();
  if (!base || base === '.' || base === '..') {
    return 'untitled-file';
  }
  return base.slice(0, 180);
}

export function classifyFile(filename: string, mimeType: string): FileCategory {
  const ext = getFileExtension(filename);
  const mime = (mimeType || '').toLowerCase();

  if (ext === '.pdf' || mime === 'application/pdf') {
    return 'pdf';
  }
  if (PICTURE_EXTENSIONS.has(ext) || mime.startsWith('image/')) {
    return 'pictures';
  }
  if (VIDEO_EXTENSIONS.has(ext) || mime.startsWith('video/')) {
    return 'videos';
  }
  if (
    DOCUMENT_EXTENSIONS.has(ext) ||
    mime.startsWith('text/') ||
    mime.includes('wordprocessingml') ||
    mime.includes('spreadsheetml') ||
    mime.includes('presentationml') ||
    mime === 'application/msword' ||
    mime === 'application/rtf' ||
    mime === 'application/json' ||
    mime === 'application/xml'
  ) {
    return 'documents';
  }
  return 'other';
}

export function isAllowedUploadType(filename: string, mimeType: string): boolean {
  const ext = getFileExtension(filename);
  if (ext && BLOCKED_EXTENSIONS.has(ext)) {
    return false;
  }
  const mime = (mimeType || '').toLowerCase();
  if (
    ext === '.pdf' ||
    DOCUMENT_EXTENSIONS.has(ext) ||
    PICTURE_EXTENSIONS.has(ext) ||
    VIDEO_EXTENSIONS.has(ext) ||
    ALLOWED_OTHER_EXTENSIONS.has(ext)
  ) {
    return true;
  }
  if (
    mime === 'application/pdf' ||
    mime.startsWith('image/') ||
    mime.startsWith('video/') ||
    mime.startsWith('audio/') ||
    mime.startsWith('text/') ||
    mime === 'application/json' ||
    mime === 'application/zip' ||
    mime === 'application/x-zip-compressed'
  ) {
    return true;
  }
  return false;
}

export interface UploadValidationResult {
  valid: boolean;
  error?: string;
  category?: FileCategory;
  sanitizedName?: string;
}

export function validateUploadCandidate(
  filename: string,
  mimeType: string,
  sizeBytes: number,
  currentUsedBytes: number,
  quotaBytes: number,
): UploadValidationResult {
  const sanitizedName = sanitizeFilename(filename);
  if (!sanitizedName || sanitizedName.length === 0) {
    return { valid: false, error: 'Filename is required.' };
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return { valid: false, error: 'File appears to be empty.' };
  }
  if (sizeBytes > MAX_FILE_SIZE_BYTES) {
    return {
      valid: false,
      error: `File exceeds the ${formatBytes(MAX_FILE_SIZE_BYTES)} per-file upload limit.`,
    };
  }
  if (currentUsedBytes + sizeBytes > quotaBytes) {
    return {
      valid: false,
      error: `Uploading this file exceeds your ${formatBytes(quotaBytes)} storage quota.`,
    };
  }
  if (!isAllowedUploadType(sanitizedName, mimeType)) {
    return {
      valid: false,
      error: 'Unsupported or blocked file type. Upload documents, PDFs, images, videos, audio, or archives.',
    };
  }
  return {
    valid: true,
    category: classifyFile(sanitizedName, mimeType),
    sanitizedName,
  };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** idx;
  if (idx === 0) return `${Math.round(value)} B`;
  return `${value >= 100 ? value.toFixed(0) : value >= 10 ? value.toFixed(1) : value.toFixed(2)} ${units[idx]}`;
}

export type PreviewKind = 'image' | 'video' | 'pdf' | 'text' | 'none';

export function getPreviewKind(filename: string, mimeType: string): PreviewKind {
  const ext = getFileExtension(filename);
  const mime = (mimeType || '').toLowerCase();

  if (ext === '.pdf' || mime === 'application/pdf') return 'pdf';
  if (PICTURE_EXTENSIONS.has(ext) || mime.startsWith('image/')) return 'image';
  if (VIDEO_EXTENSIONS.has(ext) || mime.startsWith('video/')) return 'video';
  if (
    ext === '.txt' ||
    ext === '.md' ||
    ext === '.markdown' ||
    ext === '.csv' ||
    ext === '.tsv' ||
    ext === '.json' ||
    ext === '.xml' ||
    ext === '.yaml' ||
    ext === '.yml' ||
    ext === '.log' ||
    ext === '.sql' ||
    mime.startsWith('text/') ||
    mime === 'application/json'
  ) {
    return 'text';
  }
  return 'none';
}

export function sortFiles(
  files: readonly FileRecord[],
  sortBy: SortField,
  sortDir: SortDirection,
): FileRecord[] {
  const factor = sortDir === 'asc' ? 1 : -1;
  return [...files].sort((a, b) => {
    if (sortBy === 'name') {
      return a.originalName.localeCompare(b.originalName, undefined, { sensitivity: 'base' }) * factor;
    }
    if (sortBy === 'size') {
      return (a.sizeBytes - b.sizeBytes) * factor;
    }
    const timeA = Date.parse(a.createdAt) || 0;
    const timeB = Date.parse(b.createdAt) || 0;
    return (timeA - timeB) * factor;
  });
}

export function filterFiles(
  files: readonly FileRecord[],
  options: {
    category?: FileCategory | 'all';
    folderId?: string | null;
    query?: string;
    ignoreFolderFilter?: boolean;
  },
): FileRecord[] {
  const normalizedQuery = (options.query || '').trim().toLowerCase();
  return files.filter((file) => {
    if (options.category && options.category !== 'all' && file.category !== options.category) {
      return false;
    }
    if (!options.ignoreFolderFilter && options.folderId !== undefined) {
      if ((file.folderId ?? null) !== (options.folderId ?? null)) {
        return false;
      }
    }
    if (normalizedQuery && !file.originalName.toLowerCase().includes(normalizedQuery)) {
      return false;
    }
    return true;
  });
}

export function computeStorageStats(files: readonly FileRecord[]): StorageStats {
  const stats: StorageStats = {
    totalBytes: 0,
    totalFiles: files.length,
    byCategory: {
      documents: { count: 0, bytes: 0 },
      pdf: { count: 0, bytes: 0 },
      pictures: { count: 0, bytes: 0 },
      videos: { count: 0, bytes: 0 },
      other: { count: 0, bytes: 0 },
    },
  };

  for (const file of files) {
    stats.totalBytes += file.sizeBytes;
    const bucket = stats.byCategory[file.category] ?? stats.byCategory.other;
    bucket.count += 1;
    bucket.bytes += file.sizeBytes;
  }

  return stats;
}
