import type { AccountSettings, FileRecord, FolderItem, UserProfile } from '../types/storage';

class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      typeof data?.error === 'string' ? data.error : `Request failed (${res.status})`;
    throw new ApiError(message, res.status);
  }
  return data as T;
}

export interface AuthResponse {
  token: string;
  user: UserProfile;
}

export interface FilesResponse {
  files: FileRecord[];
  storageUsedBytes: number;
  totalFiles: number;
  storageQuotaBytes: number;
}

export function createApiClient(getToken: () => string | null) {
  const authHeaders = (extra?: Record<string, string>): HeadersInit => {
    const token = getToken();
    return {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...extra,
    };
  };

  return {
    async register(payload: { fullName: string; email: string; password: string }) {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      return parseJsonResponse<AuthResponse>(res);
    },

    async login(payload: { email: string; password: string }) {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      return parseJsonResponse<AuthResponse>(res);
    },

    async forgotPassword(email: string) {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      return parseJsonResponse<{ message: string; sandboxCode?: string }>(res);
    },

    async resetPassword(payload: { email: string; code: string; newPassword: string }) {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      return parseJsonResponse<{ message: string }>(res);
    },

    async getMe() {
      const res = await fetch('/api/auth/me', { headers: authHeaders() });
      return parseJsonResponse<{ user: UserProfile }>(res);
    },

    async updateProfile(payload: { fullName: string; accountSettings: AccountSettings }) {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });
      return parseJsonResponse<{ user: UserProfile }>(res);
    },

    async changePassword(payload: { currentPassword: string; newPassword: string }) {
      const res = await fetch('/api/profile/change-password', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });
      return parseJsonResponse<{ message: string }>(res);
    },

    async uploadAvatar(file: File) {
      const form = new FormData();
      form.append('avatar', file);
      const res = await fetch('/api/profile/avatar', {
        method: 'POST',
        headers: authHeaders(),
        body: form,
      });
      return parseJsonResponse<{ user: UserProfile }>(res);
    },

    async listFolders() {
      const res = await fetch('/api/folders', { headers: authHeaders() });
      return parseJsonResponse<{ folders: FolderItem[] }>(res);
    },

    async createFolder(payload: { name: string; parentId: string | null }) {
      const res = await fetch('/api/folders', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });
      return parseJsonResponse<{ folder: FolderItem }>(res);
    },

    async renameFolder(id: string, name: string) {
      const res = await fetch(`/api/folders/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ name }),
      });
      return parseJsonResponse<{ folder: FolderItem }>(res);
    },

    async deleteFolder(id: string) {
      const res = await fetch(`/api/folders/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      return parseJsonResponse<{ deleted: boolean }>(res);
    },

    async listFiles() {
      const res = await fetch('/api/files', { headers: authHeaders() });
      return parseJsonResponse<FilesResponse>(res);
    },

    async uploadFiles(files: File[], folderId: string | null) {
      const form = new FormData();
      if (folderId) {
        form.append('folderId', folderId);
      }
      for (const file of files) {
        form.append('files', file);
      }
      const res = await fetch('/api/files/upload', {
        method: 'POST',
        headers: authHeaders(),
        body: form,
      });
      return parseJsonResponse<{
        files: FileRecord[];
        storageUsedBytes: number;
        totalFiles: number;
      }>(res);
    },

    async renameFile(id: string, payload: { name?: string; folderId?: string | null }) {
      const res = await fetch(`/api/files/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });
      return parseJsonResponse<{ file: FileRecord }>(res);
    },

    async deleteFile(id: string) {
      const res = await fetch(`/api/files/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      return parseJsonResponse<{
        deleted: boolean;
        storageUsedBytes: number;
        totalFiles: number;
      }>(res);
    },

    async getFileAccessToken(id: string) {
      const res = await fetch(`/api/files/${encodeURIComponent(id)}/access-token`, {
        method: 'POST',
        headers: authHeaders(),
      });
      return parseJsonResponse<{ token: string }>(res);
    },

    async fetchTextPreview(id: string) {
      const res = await fetch(`/api/files/${encodeURIComponent(id)}/content`, {
        headers: authHeaders(),
      });
      if (!res.ok) {
        throw new ApiError('Unable to load text preview.', res.status);
      }
      return res.text();
    },

    getFileContentUrl(id: string, accessToken: string) {
      return `/api/files/${encodeURIComponent(id)}/content?token=${encodeURIComponent(accessToken)}`;
    },

    getFileDownloadUrl(id: string, accessToken: string) {
      return `/api/files/${encodeURIComponent(id)}/download?token=${encodeURIComponent(accessToken)}`;
    },
  };
}
