import { useState, type DragEvent } from 'react';
import {
  ArrowUpRight,
  Download,
  Eye,
  FileText,
  Film,
  FolderOpen,
  HardDrive,
  Image,
  Search,
  Upload,
} from 'lucide-react';
import type { FileCategory, FileRecord, FolderItem, NavSection, StorageStats, UserProfile } from '../types/storage';
import { formatBytes, getPreviewKind } from '../utils/files';

interface DashboardViewProps {
  user: UserProfile;
  files: FileRecord[];
  folders: FolderItem[];
  stats: StorageStats;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenSearchResults: () => void;
  onNavigateSection: (section: NavSection) => void;
  onOpenUpload: (droppedFiles?: File[]) => void;
  onPreviewFile: (file: FileRecord) => void;
  onDownloadFile: (file: FileRecord) => void;
}

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function getCategoryLabel(category: FileCategory): string {
  switch (category) {
    case 'documents':
      return 'Document';
    case 'pdf':
      return 'PDF';
    case 'pictures':
      return 'Picture';
    case 'videos':
      return 'Video';
    default:
      return 'Other';
  }
}

export function DashboardView({
  user,
  files,
  folders,
  stats,
  searchQuery,
  onSearchChange,
  onOpenSearchResults,
  onNavigateSection,
  onOpenUpload,
  onPreviewFile,
  onDownloadFile,
}: DashboardViewProps) {
  const [dragOver, setDragOver] = useState(false);

  const recentUploads = [...files]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 6);

  const availableBytes = Math.max(0, user.storageQuotaBytes - stats.totalBytes);
  const usedPercent = Math.min(
    100,
    Math.round((stats.totalBytes / Math.max(1, user.storageQuotaBytes)) * 100),
  );

  const categoryCards: Array<{
    section: NavSection;
    title: string;
    count: number;
    bytes: number;
    icon: typeof FileText;
    accentClass: string;
  }> = [
    {
      section: 'documents',
      title: 'Documents',
      count: stats.byCategory.documents.count,
      bytes: stats.byCategory.documents.bytes,
      icon: FileText,
      accentClass: 'text-blue-400',
    },
    {
      section: 'pdf',
      title: 'PDF Files',
      count: stats.byCategory.pdf.count,
      bytes: stats.byCategory.pdf.bytes,
      icon: FileText,
      accentClass: 'text-sky-400',
    },
    {
      section: 'pictures',
      title: 'Pictures',
      count: stats.byCategory.pictures.count,
      bytes: stats.byCategory.pictures.bytes,
      icon: Image,
      accentClass: 'text-indigo-400',
    },
    {
      section: 'videos',
      title: 'Videos',
      count: stats.byCategory.videos.count,
      bytes: stats.byCategory.videos.bytes,
      icon: Film,
      accentClass: 'text-cyan-400',
    },
  ];

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const dropped = Array.from(e.dataTransfer.files || []);
    if (dropped.length > 0) {
      onOpenUpload(dropped);
    }
  };

  return (
    <div className="space-y-8">
      {/* Welcome Banner + Search + Upload CTA */}
      <section className="p-6 sm:p-8 rounded-xl bg-[#080f20] border border-slate-800/80 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-medium text-blue-400">
            CyberSite · Your Personal Digital Storage
          </p>
          <h1
            className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white"
            style={{ textWrap: 'balance' }}
          >
            Welcome back, {user.fullName}
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            Manage your private documents, PDFs, pictures, and videos from a single workspace.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full lg:w-auto">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onOpenSearchResults();
            }}
            className="relative flex-1 sm:w-64"
          >
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search your files..."
              aria-label="Search files by filename"
              className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-[#050914] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
          </form>
          <button
            type="button"
            onClick={() => onOpenUpload()}
            className="px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Upload File</span>
          </button>
        </div>
      </section>

      {/* Primary Storage Overview Metrics */}
      <section aria-label="Storage summary" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl bg-[#080f20] border border-slate-800/80 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Total Storage Used</span>
            <HardDrive className="w-4 h-4 text-blue-400" aria-hidden="true" />
          </div>
          <p className="font-display text-2xl font-bold text-white tabular-nums">
            {formatBytes(stats.totalBytes)}
          </p>
          <div className="space-y-1.5 pt-1">
            <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-500 rounded-full transition-all duration-200"
                style={{ width: `${Math.max(usedPercent, stats.totalBytes > 0 ? 3 : 0)}%` }}
              />
            </div>
            <p className="text-xs text-slate-400 tabular-nums">
              {usedPercent}% of {formatBytes(user.storageQuotaBytes)}
            </p>
          </div>
        </div>

        <div className="p-5 rounded-xl bg-[#080f20] border border-slate-800/80 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Total Files</span>
            <FileText className="w-4 h-4 text-blue-400" aria-hidden="true" />
          </div>
          <p className="font-display text-2xl font-bold text-white tabular-nums">
            {stats.totalFiles}
          </p>
          <p className="text-xs text-slate-400 tabular-nums">
            {stats.byCategory.other.count} in Other Files
          </p>
        </div>

        <div className="p-5 rounded-xl bg-[#080f20] border border-slate-800/80 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Available Space</span>
            <HardDrive className="w-4 h-4 text-sky-400" aria-hidden="true" />
          </div>
          <p className="font-display text-2xl font-bold text-white tabular-nums">
            {formatBytes(availableBytes)}
          </p>
          <p className="text-xs text-slate-400">50 MB max per upload</p>
        </div>

        <div className="p-5 rounded-xl bg-[#080f20] border border-slate-800/80 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Folders</span>
            <FolderOpen className="w-4 h-4 text-blue-400" aria-hidden="true" />
          </div>
          <p className="font-display text-2xl font-bold text-white tabular-nums">
            {folders.length}
          </p>
          <button
            type="button"
            onClick={() => onNavigateSection('all')}
            className="text-xs font-medium text-blue-400 hover:text-blue-300 inline-flex items-center gap-1 cursor-pointer"
          >
            <span>Browse all folders</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* Documents, PDFs, Pictures and Videos Statistics */}
      <section aria-label="Category breakdown" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-white">Storage by Category</h2>
          <button
            type="button"
            onClick={() => onNavigateSection('all')}
            className="text-xs font-medium text-blue-400 hover:text-blue-300 cursor-pointer whitespace-nowrap"
          >
            View all files
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {categoryCards.map((cat) => {
            const Icon = cat.icon;
            return (
              <button
                key={cat.section}
                type="button"
                onClick={() => onNavigateSection(cat.section)}
                className="text-left p-5 rounded-xl bg-[#080f20] hover:bg-[#0d1730] border border-slate-800/80 hover:border-blue-500/40 transition-colors group cursor-pointer space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 rounded-lg bg-[#050914] border border-slate-800 flex items-center justify-center">
                    <Icon className={`w-4 h-4 ${cat.accentClass}`} />
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-blue-400 transition-colors" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">{cat.title}</h3>
                  <p className="text-xs text-slate-400 tabular-nums mt-0.5">
                    {cat.count} {cat.count === 1 ? 'file' : 'files'} · {formatBytes(cat.bytes)}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Drag-and-Drop Quick Upload & Recent Uploads */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            className={`h-full p-6 rounded-xl border border-dashed transition-colors flex flex-col items-center justify-center text-center gap-4 ${
              dragOver
                ? 'border-blue-400 bg-blue-950/30'
                : 'border-slate-700/80 bg-[#080f20]'
            }`}
          >
            <div className="w-12 h-12 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center">
              <Upload className="w-5 h-5 text-blue-400" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-base font-semibold text-white">
                Quick Upload Dropzone
              </h2>
              <p className="text-xs text-slate-400 max-w-xs leading-relaxed">
                Drag and drop documents, PDFs, pictures, or videos here, or click to select files.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenUpload()}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              Choose Files
            </button>
          </div>
        </div>

        <div className="xl:col-span-8 rounded-xl bg-[#080f20] border border-slate-800/80 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800/80">
            <h2 className="font-display text-base font-semibold text-white">Recent Uploads</h2>
            <button
              type="button"
              onClick={() => onNavigateSection('all')}
              className="text-xs font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
            >
              Open explorer
            </button>
          </div>

          {recentUploads.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm text-slate-300 font-medium">No files uploaded yet</p>
              <p className="text-xs text-slate-400">
                Upload your first document, PDF, picture, or video to see it here.
              </p>
              <button
                type="button"
                onClick={() => onOpenUpload()}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors cursor-pointer"
              >
                Upload First File
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/60">
              {recentUploads.map((file) => {
                const canPreview = getPreviewKind(file.originalName, file.mimeType) !== 'none';
                return (
                  <div
                    key={file.id}
                    className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-slate-800/30 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-100 truncate">
                        {file.originalName}
                      </p>
                      <p className="text-xs text-slate-400 tabular-nums truncate">
                        {getCategoryLabel(file.category)} · {formatBytes(file.sizeBytes)} ·{' '}
                        {formatShortDate(file.createdAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {canPreview && (
                        <button
                          type="button"
                          onClick={() => onPreviewFile(file)}
                          aria-label={`Preview "${file.originalName}"`}
                          className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDownloadFile(file)}
                        aria-label={`Download "${file.originalName}"`}
                        className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
