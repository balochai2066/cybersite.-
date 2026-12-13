import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Download, FileUp, Trash2, X } from 'lucide-react';
import type { FileRecord, FolderItem } from '../types/storage';
import {
  formatBytes,
  getPreviewKind,
  MAX_FILE_SIZE_BYTES,
  validateUploadCandidate,
} from '../utils/files';

interface UploadModalProps {
  open: boolean;
  initialFiles: File[];
  folders: FolderItem[];
  currentFolderId: string | null;
  usedBytes: number;
  quotaBytes: number;
  onClose: () => void;
  onUpload: (files: File[], folderId: string | null) => Promise<void>;
}

export function UploadModal({
  open,
  initialFiles,
  folders,
  currentFolderId,
  usedBytes,
  quotaBytes,
  onClose,
  onUpload,
}: UploadModalProps) {
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [folderId, setFolderId] = useState<string>(currentFolderId ?? '');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedFiles(initialFiles);
      setFolderId(currentFolderId ?? '');
      setError(null);
    }
  }, [open, initialFiles, currentFolderId]);

  if (!open) return null;

  const handleFileChange = (filesList: FileList | null) => {
    if (!filesList) return;
    const list = Array.from(filesList);
    setSelectedFiles(list);
    setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (selectedFiles.length === 0) {
      setError('Please select at least one file.');
      return;
    }

    let runningUsed = usedBytes;
    for (const file of selectedFiles) {
      const check = validateUploadCandidate(
        file.name,
        file.type,
        file.size,
        runningUsed,
        quotaBytes,
      );
      if (!check.valid) {
        setError(`${file.name}: ${check.error}`);
        return;
      }
      runningUsed += file.size;
    }

    try {
      setUploading(true);
      await onUpload(selectedFiles, folderId || null);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl bg-[#080f20] border border-slate-800 p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2 id="upload-modal-title" className="font-display text-lg font-semibold text-white">
            Upload to CyberSite
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close upload dialog"
            className="p-1.5 text-slate-400 hover:text-white rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="px-3.5 py-2.5 rounded-lg bg-red-950/60 border border-red-800/70 text-xs text-red-200"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="upload-folder-select" className="block text-xs font-medium text-slate-300">
              Destination Folder
            </label>
            <select
              id="upload-folder-select"
              value={folderId}
              onChange={(e) => setFolderId(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#050914] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500"
            >
              <option value="">Vault Root (No Folder)</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label htmlFor="upload-file-input" className="block text-xs font-medium text-slate-300">
              Select Files (Max {formatBytes(MAX_FILE_SIZE_BYTES)} per file)
            </label>
            <input
              ref={inputRef}
              id="upload-file-input"
              type="file"
              multiple
              onChange={(e) => handleFileChange(e.target.files)}
              className="block w-full text-xs text-slate-300 file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-blue-600 file:text-white hover:file:bg-blue-500 bg-[#050914] border border-slate-800 rounded-lg p-2 cursor-pointer"
            />
          </div>

          {selectedFiles.length > 0 && (
            <div className="max-h-40 overflow-y-auto divide-y divide-slate-800/70 rounded-lg border border-slate-800 bg-[#050914]">
              {selectedFiles.map((file, idx) => (
                <div
                  key={`${file.name}-${idx}`}
                  className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="text-slate-200 truncate">{file.name}</span>
                  <span className="font-mono tabular-nums text-slate-400 shrink-0">
                    {formatBytes(file.size)}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-white bg-[#0b1428] border border-slate-800 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-lg flex items-center gap-2 cursor-pointer"
            >
              <FileUp className="w-4 h-4" />
              <span>{uploading ? 'Uploading...' : 'Start Upload'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface PreviewModalProps {
  file: FileRecord | null;
  autoPlayVideo: boolean;
  onClose: () => void;
  onDownload: (file: FileRecord) => void;
  getFileAccessToken: (fileId: string) => Promise<{ token: string }>;
  getFileContentUrl: (fileId: string, token: string) => string;
  fetchTextPreview: (fileId: string) => Promise<string>;
}

export function PreviewModal({
  file,
  autoPlayVideo,
  onClose,
  onDownload,
  getFileAccessToken,
  getFileContentUrl,
  fetchTextPreview,
}: PreviewModalProps) {
  const [contentUrl, setContentUrl] = useState<string | null>(null);
  const [textBody, setTextBody] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!file) return;

    const kind = getPreviewKind(file.originalName, file.mimeType);
    setContentUrl(null);
    setTextBody(null);
    setError(null);

    if (kind === 'none') return;

    setLoading(true);
    if (kind === 'text') {
      fetchTextPreview(file.id)
        .then((text) => {
          if (!cancelled) setTextBody(text);
        })
        .catch((err) => {
          if (!cancelled) setError(err instanceof Error ? err.message : 'Preview unavailable.');
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    } else {
      getFileAccessToken(file.id)
        .then(({ token }) => {
          if (!cancelled) setContentUrl(getFileContentUrl(file.id, token));
        })
        .catch((err) => {
          if (!cancelled) setError(err instanceof Error ? err.message : 'Preview unavailable.');
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [file, getFileAccessToken, getFileContentUrl, fetchTextPreview]);

  if (!file) return null;

  const kind = getPreviewKind(file.originalName, file.mimeType);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-modal-title"
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-xl bg-[#080f20] border border-slate-800 overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-800">
          <div className="min-w-0">
            <h2
              id="preview-modal-title"
              className="font-display text-base font-semibold text-white truncate"
            >
              {file.originalName}
            </h2>
            <p className="text-xs text-slate-400 tabular-nums">
              {formatBytes(file.sizeBytes)} · {file.mimeType}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onDownload(file)}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="p-2 text-slate-400 hover:text-white rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-5 bg-[#04070f] flex items-center justify-center min-h-[320px]">
          {loading && <p className="text-sm text-slate-400">Loading preview...</p>}
          {error && <p className="text-sm text-red-300">{error}</p>}

          {!loading && !error && kind === 'image' && contentUrl && (
            <img
              src={contentUrl}
              alt={file.originalName}
              referrerPolicy="no-referrer"
              className="max-w-full max-h-[68vh] rounded-lg object-contain"
            />
          )}

          {!loading && !error && kind === 'video' && contentUrl && (
            <video
              src={contentUrl}
              controls
              autoPlay={autoPlayVideo}
              playsInline
              className="max-w-full max-h-[68vh] rounded-lg bg-black"
            />
          )}

          {!loading && !error && kind === 'pdf' && contentUrl && (
            <iframe
              src={contentUrl}
              title={file.originalName}
              className="w-full h-[68vh] rounded-lg border border-slate-800 bg-white"
            />
          )}

          {!loading && !error && kind === 'text' && textBody !== null && (
            <pre className="w-full max-h-[68vh] overflow-auto p-4 rounded-lg bg-[#080f20] border border-slate-800 text-xs sm:text-sm font-mono text-slate-200 whitespace-pre-wrap break-words leading-relaxed">
              {textBody}
            </pre>
          )}

          {!loading && !error && kind === 'none' && (
            <div className="text-center space-y-3 py-10">
              <p className="text-sm text-slate-300">
                Inline preview is not available for this file format.
              </p>
              <button
                type="button"
                onClick={() => onDownload(file)}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer"
              >
                Download File
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface TextPromptModalProps {
  open: boolean;
  title: string;
  label: string;
  initialValue: string;
  submitLabel: string;
  onClose: () => void;
  onSubmit: (value: string) => Promise<void>;
}

export function TextPromptModal({
  open,
  title,
  label,
  initialValue,
  submitLabel,
  onClose,
  onSubmit,
}: TextPromptModalProps) {
  const [value, setValue] = useState(initialValue);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setValue(initialValue);
      setError(null);
    }
  }, [open, initialValue]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!value.trim()) {
      setError('Value cannot be empty.');
      return;
    }
    try {
      setSaving(true);
      await onSubmit(value.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="prompt-modal-title"
    >
      <div className="w-full max-w-md rounded-xl bg-[#080f20] border border-slate-800 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 id="prompt-modal-title" className="font-display text-lg font-semibold text-white">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-1.5 text-slate-400 hover:text-white rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div role="alert" className="px-3 py-2 rounded-lg bg-red-950/60 border border-red-800/70 text-xs text-red-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="prompt-modal-input" className="block text-xs font-medium text-slate-300">
              {label}
            </label>
            <input
              id="prompt-modal-input"
              type="text"
              autoFocus
              required
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-[#050914] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-300 bg-[#0b1428] border border-slate-800 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {saving ? 'Saving...' : submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface ConfirmDeleteModalProps {
  open: boolean;
  itemName: string;
  itemType: 'file' | 'folder';
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export function ConfirmDeleteModal({
  open,
  itemName,
  itemType,
  onClose,
  onConfirm,
}: ConfirmDeleteModalProps) {
  const [deleting, setDeleting] = useState(false);

  if (!open) return null;

  const handleConfirm = async () => {
    try {
      setDeleting(true);
      await onConfirm();
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-modal-title"
    >
      <div className="w-full max-w-md rounded-xl bg-[#080f20] border border-slate-800 p-6 space-y-4">
        <h2 id="delete-modal-title" className="font-display text-lg font-semibold text-white">
          Delete {itemType === 'folder' ? 'Folder' : 'File'}
        </h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          {itemType === 'folder'
            ? `Delete folder "${itemName}"? Files inside it will be moved safely up to the parent location.`
            : `Permanently delete "${itemName}" from your private storage? This cannot be undone.`}
        </p>
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-300 bg-[#0b1428] border border-slate-800 rounded-lg cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={handleConfirm}
            className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-500 disabled:opacity-60 rounded-lg flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{deleting ? 'Deleting...' : 'Delete'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
