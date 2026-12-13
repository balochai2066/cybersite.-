import { useEffect, useState } from 'react';
import {
  ArrowDownUp,
  ChevronRight,
  Download,
  Eye,
  FileText,
  Film,
  Folder,
  FolderArchive,
  FolderPlus,
  Image,
  LayoutGrid,
  List,
  Pencil,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  FileCategory,
  FileRecord,
  FolderItem,
  NavSection,
  SortDirection,
  SortField,
  ViewMode,
} from '../types/storage';
import { filterFiles, formatBytes, getPreviewKind, sortFiles } from '../utils/files';

interface FileManagerViewProps {
  section: Exclude<NavSection, 'dashboard' | 'profile'>;
  files: FileRecord[];
  folders: FolderItem[];
  currentFolderId: string | null;
  onSelectFolder: (folderId: string | null) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  sortBy: SortField;
  sortDir: SortDirection;
  onChangeSort: (field: SortField) => void;
  onToggleSortDir: () => void;
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
  onOpenUpload: () => void;
  onCreateFolder: () => void;
  onRenameFolder: (folder: FolderItem) => void;
  onDeleteFolder: (folder: FolderItem) => void;
  onPreviewFile: (file: FileRecord) => void;
  onDownloadFile: (file: FileRecord) => void;
  onRenameFile: (file: FileRecord) => void;
  onDeleteFile: (file: FileRecord) => void;
  getFileAccessToken: (fileId: string) => Promise<{ token: string }>;
  getFileContentUrl: (fileId: string, token: string) => string;
}

const SECTION_META: Record<
  Exclude<NavSection, 'dashboard' | 'profile'>,
  { title: string; subtitle: string; category: FileCategory | 'all' }
> = {
  all: {
    title: 'All Files & Folders',
    subtitle: 'Browse your complete private storage hierarchy.',
    category: 'all',
  },
  documents: {
    title: 'Documents',
    subtitle: 'Text notes, Markdown, CSV spreadsheets, Word, and structured files.',
    category: 'documents',
  },
  pdf: {
    title: 'PDF Files',
    subtitle: 'Portable documents, whitepapers, contracts, and statements.',
    category: 'pdf',
  },
  pictures: {
    title: 'Pictures',
    subtitle: 'High-resolution photographs, renders, and graphics.',
    category: 'pictures',
  },
  videos: {
    title: 'Videos',
    subtitle: 'Uploaded MP4, WebM, and MOV recordings with instant playback.',
    category: 'videos',
  },
  other: {
    title: 'Other Files',
    subtitle: 'Archives, audio tracks, and specialized data files.',
    category: 'other',
  },
};

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function FileTypeIcon({ category }: { category: FileCategory }) {
  switch (category) {
    case 'documents':
    case 'pdf':
      return <FileText className="w-4 h-4 text-blue-400 shrink-0" />;
    case 'pictures':
      return <Image className="w-4 h-4 text-indigo-400 shrink-0" />;
    case 'videos':
      return <Film className="w-4 h-4 text-cyan-400 shrink-0" />;
    default:
      return <FolderArchive className="w-4 h-4 text-slate-400 shrink-0" />;
  }
}

function ThumbnailPreview({
  file,
  getFileAccessToken,
  getFileContentUrl,
}: {
  file: FileRecord;
  getFileAccessToken: (fileId: string) => Promise<{ token: string }>;
  getFileContentUrl: (fileId: string, token: string) => string;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (file.category !== 'pictures') return;
    getFileAccessToken(file.id)
      .then(({ token }) => {
        if (!cancelled) {
          setSrc(getFileContentUrl(file.id, token));
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [file.id, file.category, getFileAccessToken, getFileContentUrl]);

  if (file.category === 'pictures' && src && !failed) {
    return (
      <img
        src={src}
        alt={file.originalName}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-36 object-cover object-[50%_20%] bg-[#050914]"
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className="w-full h-36 bg-[#050914] flex flex-col items-center justify-center gap-2 border-b border-slate-800/70"
    >
      <FileTypeIcon category={file.category} />
      <span className="text-xs font-mono text-slate-500 uppercase">
        {file.category === 'pdf' ? 'PDF' : file.category}
      </span>
    </div>
  );
}

export function FileManagerView({
  section,
  files,
  folders,
  currentFolderId,
  onSelectFolder,
  searchQuery,
  onSearchChange,
  sortBy,
  sortDir,
  onChangeSort,
  onToggleSortDir,
  viewMode,
  onChangeViewMode,
  onOpenUpload,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onPreviewFile,
  onDownloadFile,
  onRenameFile,
  onDeleteFile,
  getFileAccessToken,
  getFileContentUrl,
}: FileManagerViewProps) {
  const meta = SECTION_META[section];
  const isFolderBrowse = section === 'all' && !searchQuery.trim();

  // Build folder breadcrumb chain
  const breadcrumbs: FolderItem[] = [];
  if (section === 'all' && currentFolderId) {
    let cursor: string | null = currentFolderId;
    const guard = new Set<string>();
    while (cursor && !guard.has(cursor)) {
      guard.add(cursor);
      const match = folders.find((f) => f.id === cursor);
      if (!match) break;
      breadcrumbs.unshift(match);
      cursor = match.parentId;
    }
  }

  const visibleFolders = isFolderBrowse
    ? folders.filter((f) => (f.parentId ?? null) === currentFolderId)
    : [];

  const filteredFiles = filterFiles(files, {
    category: meta.category,
    folderId: isFolderBrowse ? currentFolderId : undefined,
    query: searchQuery,
    ignoreFolderFilter: !isFolderBrowse,
  });

  const sortedFiles = sortFiles(filteredFiles, sortBy, sortDir);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">
            {meta.title}
          </h1>
          <p className="text-sm text-slate-400 mt-0.5">{meta.subtitle}</p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {section === 'all' && (
            <button
              type="button"
              onClick={onCreateFolder}
              className="px-3.5 py-2 text-xs font-medium text-slate-200 bg-[#0b1428] hover:bg-[#111f3d] border border-slate-700/80 rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <FolderPlus className="w-4 h-4 text-blue-400" />
              <span>New Folder</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenUpload}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Upload File</span>
          </button>
        </div>
      </div>

      {/* Breadcrumbs when inside folders */}
      {section === 'all' && (
        <nav aria-label="Folder breadcrumbs" className="flex items-center gap-1.5 text-xs text-slate-400 flex-wrap">
          <button
            type="button"
            onClick={() => onSelectFolder(null)}
            className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
              currentFolderId === null
                ? 'text-white font-semibold bg-[#0b1428]'
                : 'hover:text-slate-200'
            }`}
          >
            Vault Root
          </button>
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <span key={crumb.id} className="inline-flex items-center gap-1.5">
                <ChevronRight className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => onSelectFolder(crumb.id)}
                  className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                    isLast
                      ? 'text-white font-semibold bg-[#0b1428]'
                      : 'hover:text-slate-200'
                  }`}
                >
                  {crumb.name}
                </button>
              </span>
            );
          })}
        </nav>
      )}

      {/* Search, Sort & View Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3.5 rounded-xl bg-[#080f20] border border-slate-800/80">
        <div className="relative flex-1">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search files by filename..."
            aria-label="Search files by filename"
            className="w-full pl-9 pr-3 py-2 text-sm bg-[#050914] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <label htmlFor="sort-files-select" className="text-xs text-slate-400">
            Sort by
          </label>
          <select
            id="sort-files-select"
            value={sortBy}
            onChange={(e) => onChangeSort(e.target.value as SortField)}
            className="px-3 py-2 text-xs font-medium bg-[#050914] border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            <option value="date">Date</option>
            <option value="name">Name</option>
            <option value="size">Size</option>
          </select>

          <button
            type="button"
            onClick={onToggleSortDir}
            aria-label={`Sort direction: ${sortDir === 'asc' ? 'Ascending' : 'Descending'}`}
            className="px-2.5 py-2 text-xs font-medium bg-[#050914] hover:bg-slate-800 border border-slate-800 rounded-lg text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ArrowDownUp className="w-3.5 h-3.5 text-blue-400" />
            <span>{sortDir === 'asc' ? 'Asc' : 'Desc'}</span>
          </button>

          <div
            role="group"
            aria-label="Layout view"
            className="inline-flex items-center p-0.5 bg-[#050914] border border-slate-800 rounded-lg"
          >
            <button
              type="button"
              onClick={() => onChangeViewMode('list')}
              aria-label="List view"
              aria-pressed={viewMode === 'list'}
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                viewMode === 'list' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('grid')}
              aria-label="Grid view"
              aria-pressed={viewMode === 'grid'}
              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                viewMode === 'grid' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Subfolders Section */}
      {visibleFolders.length > 0 && (
        <section aria-label="Folders" className="space-y-3">
          <h2 className="text-xs font-semibold text-slate-400 tracking-wide">Folders</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {visibleFolders.map((folder) => {
              const count = files.filter((f) => f.folderId === folder.id).length;
              return (
                <div
                  key={folder.id}
                  className="p-3.5 rounded-xl bg-[#080f20] border border-slate-800/80 hover:border-blue-500/40 transition-colors flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => onSelectFolder(folder.id)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-lg bg-blue-600/15 border border-blue-500/25 flex items-center justify-center shrink-0">
                      <Folder className="w-4 h-4 text-blue-400" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-100 truncate">{folder.name}</p>
                      <p className="text-xs text-slate-400 tabular-nums">
                        {count} {count === 1 ? 'file' : 'files'}
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRenameFolder(folder)}
                      aria-label={`Rename folder "${folder.name}"`}
                      className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-md cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteFolder(folder)}
                      aria-label={`Delete folder "${folder.name}"`}
                      className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-slate-800 rounded-md cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Files List or Grid */}
      {sortedFiles.length === 0 ? (
        <div className="p-12 rounded-xl bg-[#080f20] border border-slate-800/80 text-center space-y-3">
          <p className="text-sm font-medium text-slate-200">
            {searchQuery.trim()
              ? `No files matched "${searchQuery.trim()}".`
              : `No files in ${meta.title} yet.`}
          </p>
          <p className="text-xs text-slate-400">
            {searchQuery.trim()
              ? 'Try another filename or clear your search filter.'
              : 'Upload a file to store it securely in this section.'}
          </p>
          <div className="pt-1 flex items-center justify-center gap-3">
            {searchQuery.trim() && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="px-4 py-2 text-xs font-medium text-slate-200 bg-[#0b1428] border border-slate-700 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                Clear Search
              </button>
            )}
            <button
              type="button"
              onClick={onOpenUpload}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors cursor-pointer"
            >
              Upload File
            </button>
          </div>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {sortedFiles.map((file) => {
            const canPreview = getPreviewKind(file.originalName, file.mimeType) !== 'none';
            return (
              <div
                key={file.id}
                className="rounded-xl bg-[#080f20] border border-slate-800/80 overflow-hidden flex flex-col justify-between hover:border-blue-500/40 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => (canPreview ? onPreviewFile(file) : onDownloadFile(file))}
                  className="text-left cursor-pointer"
                >
                  <ThumbnailPreview
                    file={file}
                    getFileAccessToken={getFileAccessToken}
                    getFileContentUrl={getFileContentUrl}
                  />
                  <div className="p-4 space-y-1">
                    <p className="text-sm font-medium text-slate-100 truncate">
                      {file.originalName}
                    </p>
                    <p className="text-xs text-slate-400 tabular-nums">
                      {formatBytes(file.sizeBytes)} · {formatDate(file.createdAt)}
                    </p>
                  </div>
                </button>
                <div className="px-3 py-2.5 border-t border-slate-800/70 flex items-center justify-end gap-1">
                  {canPreview && (
                    <button
                      type="button"
                      onClick={() => onPreviewFile(file)}
                      aria-label={`Preview "${file.originalName}"`}
                      className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-md cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDownloadFile(file)}
                    aria-label={`Download "${file.originalName}"`}
                    className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-md cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRenameFile(file)}
                    aria-label={`Rename "${file.originalName}"`}
                    className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-md cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteFile(file)}
                    aria-label={`Delete "${file.originalName}"`}
                    className="p-2 text-slate-400 hover:text-red-400 hover:bg-slate-800 rounded-md cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl bg-[#080f20] border border-slate-800/80 overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[640px]">
            <thead>
              <tr className="border-b border-slate-800/80 text-xs font-medium text-slate-400">
                <th className="py-3 px-4">Filename</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4 text-right">Size</th>
                <th className="py-3 px-4 text-right">Uploaded</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60 text-sm">
              {sortedFiles.map((file) => {
                const canPreview = getPreviewKind(file.originalName, file.mimeType) !== 'none';
                return (
                  <tr key={file.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-3 px-4 max-w-[300px]">
                      <div className="flex items-center gap-3 min-w-0">
                        <FileTypeIcon category={file.category} />
                        <button
                          type="button"
                          onClick={() => (canPreview ? onPreviewFile(file) : onDownloadFile(file))}
                          className="font-medium text-slate-100 hover:text-blue-300 truncate text-left cursor-pointer"
                        >
                          {file.originalName}
                        </button>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-400 capitalize">
                      {file.category === 'pdf' ? 'PDF' : file.category}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-300 text-right whitespace-nowrap">
                      {formatBytes(file.sizeBytes)}
                    </td>
                    <td className="py-3 px-4 text-xs tabular-nums text-slate-400 text-right whitespace-nowrap">
                      {formatDate(file.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {canPreview && (
                          <button
                            type="button"
                            onClick={() => onPreviewFile(file)}
                            aria-label={`Preview "${file.originalName}"`}
                            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-md cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDownloadFile(file)}
                          aria-label={`Download "${file.originalName}"`}
                          className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-md cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRenameFile(file)}
                          aria-label={`Rename "${file.originalName}"`}
                          className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-md cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteFile(file)}
                          aria-label={`Delete "${file.originalName}"`}
                          className="p-2 text-slate-400 hover:text-red-400 hover:bg-slate-800 rounded-md cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
