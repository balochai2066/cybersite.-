export type FileCategory = 'documents' | 'pdf' | 'pictures' | 'videos' | 'other';

export type NavSection =
  | 'dashboard'
  | 'all'
  | 'documents'
  | 'pdf'
  | 'pictures'
  | 'videos'
  | 'other'
  | 'profile';

export type SortField = 'date' | 'name' | 'size';
export type SortDirection = 'asc' | 'desc';
export type ViewMode = 'list' | 'grid';

export interface AccountSettings {
  defaultSort: SortField;
  defaultView: ViewMode;
  confirmDelete: boolean;
  previewAutoPlay: boolean;
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  storageQuotaBytes: number;
  storageUsedBytes: number;
  totalFiles: number;
  accountSettings: AccountSettings;
  createdAt: string;
}

export interface FolderItem {
  id: string;
  userId: string;
  parentId: string | null;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface FileRecord {
  id: string;
  userId: string;
  folderId: string | null;
  originalName: string;
  mimeType: string;
  category: FileCategory;
  sizeBytes: number;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryStat {
  count: number;
  bytes: number;
}

export interface StorageStats {
  totalBytes: number;
  totalFiles: number;
  byCategory: Record<FileCategory, CategoryStat>;
}
