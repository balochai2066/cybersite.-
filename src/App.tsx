/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Upload, User, X } from 'lucide-react';
import { createApiClient } from './api/client';
import { AuthScreen } from './components/AuthScreen';
import { DashboardView } from './components/DashboardView';
import { FileManagerView } from './components/FileManagerView';
import {
  ConfirmDeleteModal,
  PreviewModal,
  TextPromptModal,
  UploadModal,
} from './components/FileModals';
import { ProfileView } from './components/ProfileView';
import { MobileMenuTrigger, Sidebar } from './components/Sidebar';
import type {
  AccountSettings,
  FileRecord,
  FolderItem,
  NavSection,
  SortDirection,
  SortField,
  UserProfile,
  ViewMode,
} from './types/storage';
import { computeStorageStats } from './utils/files';

const SECTION_LABELS: Record<NavSection, string> = {
  dashboard: 'Dashboard',
  all: 'All Files',
  documents: 'Documents',
  pdf: 'PDF Files',
  pictures: 'Pictures',
  videos: 'Videos',
  other: 'Other Files',
  profile: 'Profile & Settings',
};

export default function App() {
  const tokenRef = useRef<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [files, setFiles] = useState<FileRecord[]>([]);
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);

  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortField>('date');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Modals & notifications
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadInitialFiles, setUploadInitialFiles] = useState<File[]>([]);
  const [previewFile, setPreviewFile] = useState<FileRecord | null>(null);
  const [folderModal, setFolderModal] = useState<
    { mode: 'create' } | { mode: 'rename'; folder: FolderItem } | null
  >(null);
  const [renameFileTarget, setRenameFileTarget] = useState<FileRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<
    { type: 'file'; item: FileRecord } | { type: 'folder'; item: FolderItem } | null
  >(null);
  const [banner, setBanner] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);

  const api = useMemo(() => createApiClient(() => tokenRef.current), []);

  const showBanner = useCallback((kind: 'info' | 'error', text: string) => {
    setBanner({ kind, text });
  }, []);

  useEffect(() => {
    if (!banner) return;
    const timer = window.setTimeout(() => setBanner(null), 5000);
    return () => window.clearTimeout(timer);
  }, [banner]);

  const loadWorkspace = useCallback(async () => {
    if (!tokenRef.current) return;
    setLoadingWorkspace(true);
    try {
      const [meRes, filesRes, foldersRes] = await Promise.all([
        api.getMe(),
        api.listFiles(),
        api.listFolders(),
      ]);
      setUser(meRes.user);
      setFiles(filesRes.files);
      setFolders(foldersRes.folders);
      setSortBy(meRes.user.accountSettings.defaultSort);
      setViewMode(meRes.user.accountSettings.defaultView);
    } catch (err) {
      showBanner('error', err instanceof Error ? err.message : 'Unable to load workspace.');
    } finally {
      setLoadingWorkspace(false);
    }
  }, [api, showBanner]);

  const handleAuthenticated = (newToken: string, authedUser: UserProfile) => {
    tokenRef.current = newToken;
    setToken(newToken);
    setUser(authedUser);
    setSortBy(authedUser.accountSettings.defaultSort);
    setViewMode(authedUser.accountSettings.defaultView);
    setActiveSection('dashboard');
    setCurrentFolderId(null);
    setSearchQuery('');
  };

  useEffect(() => {
    if (token) {
      void loadWorkspace();
    }
  }, [token, loadWorkspace]);

  const handleLogout = () => {
    tokenRef.current = null;
    setToken(null);
    setUser(null);
    setFiles([]);
    setFolders([]);
    setPreviewFile(null);
    setUploadOpen(false);
    setActiveSection('dashboard');
    setCurrentFolderId(null);
    setSearchQuery('');
    setBanner(null);
  };

  const stats = useMemo(() => computeStorageStats(files), [files]);

  const syncedUser = useMemo(() => {
    if (!user) return null;
    return {
      ...user,
      storageUsedBytes: stats.totalBytes,
      totalFiles: stats.totalFiles,
    };
  }, [user, stats]);

  const handleNavigateSection = (section: NavSection) => {
    setActiveSection(section);
    if (section !== 'all') {
      setCurrentFolderId(null);
    }
  };

  const handleOpenUpload = (droppedFiles?: File[]) => {
    setUploadInitialFiles(droppedFiles ?? []);
    setUploadOpen(true);
  };

  const handleUploadFiles = async (selectedFiles: File[], folderId: string | null) => {
    const res = await api.uploadFiles(selectedFiles, folderId);
    setFiles((prev) => [...res.files, ...prev]);
    showBanner(
      'info',
      `Uploaded ${res.files.length} ${res.files.length === 1 ? 'file' : 'files'} to CyberSite.`,
    );
  };

  const handleDownloadFile = async (file: FileRecord) => {
    try {
      const { token: accessToken } = await api.getFileAccessToken(file.id);
      const url = api.getFileDownloadUrl(file.id, accessToken);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = file.originalName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } catch (err) {
      showBanner('error', err instanceof Error ? err.message : 'Download failed.');
    }
  };

  const executeDeleteFile = async (file: FileRecord) => {
    await api.deleteFile(file.id);
    setFiles((prev) => prev.filter((f) => f.id !== file.id));
    showBanner('info', `Deleted "${file.originalName}".`);
  };

  const executeDeleteFolder = async (folder: FolderItem) => {
    await api.deleteFolder(folder.id);
    setFolders((prev) =>
      prev
        .filter((f) => f.id !== folder.id)
        .map((f) => (f.parentId === folder.id ? { ...f, parentId: folder.parentId } : f)),
    );
    setFiles((prev) =>
      prev.map((f) => (f.folderId === folder.id ? { ...f, folderId: folder.parentId } : f)),
    );
    if (currentFolderId === folder.id) {
      setCurrentFolderId(folder.parentId);
    }
    showBanner('info', `Deleted folder "${folder.name}".`);
  };

  const handleRequestDeleteFile = (file: FileRecord) => {
    if (user?.accountSettings.confirmDelete === false) {
      void executeDeleteFile(file).catch((err) =>
        showBanner('error', err instanceof Error ? err.message : 'Delete failed.'),
      );
    } else {
      setDeleteTarget({ type: 'file', item: file });
    }
  };

  const handleRequestDeleteFolder = (folder: FolderItem) => {
    if (user?.accountSettings.confirmDelete === false) {
      void executeDeleteFolder(folder).catch((err) =>
        showBanner('error', err instanceof Error ? err.message : 'Delete failed.'),
      );
    } else {
      setDeleteTarget({ type: 'folder', item: folder });
    }
  };

  const handleUpdateProfile = async (payload: {
    fullName: string;
    accountSettings: AccountSettings;
  }) => {
    const res = await api.updateProfile(payload);
    setUser(res.user);
    setSortBy(res.user.accountSettings.defaultSort);
    setViewMode(res.user.accountSettings.defaultView);
  };

  const handleUploadAvatar = async (file: File) => {
    const res = await api.uploadAvatar(file);
    setUser(res.user);
  };

  if (!token || !syncedUser) {
    return <AuthScreen onAuthenticated={handleAuthenticated} api={api} />;
  }

  return (
    <div className="min-h-screen bg-[#04070f] text-slate-100 flex">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={handleNavigateSection}
        user={syncedUser}
        counts={{
          all: stats.totalFiles,
          documents: stats.byCategory.documents.count,
          pdf: stats.byCategory.pdf.count,
          pictures: stats.byCategory.pictures.count,
          videos: stats.byCategory.videos.count,
          other: stats.byCategory.other.count,
        }}
        onLogout={handleLogout}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Workspace Header */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-8 bg-[#050914]/95 backdrop-blur-sm border-b border-slate-800/80 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <MobileMenuTrigger onOpen={() => setMobileMenuOpen(true)} />
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline">CyberSite</span>
              <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-display font-semibold text-white truncate">
                {SECTION_LABELS[activeSection]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleOpenUpload()}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavigateSection('profile')}
              aria-label="Open profile and account settings"
              className="flex items-center gap-2.5 p-1.5 sm:pl-1.5 sm:pr-3 rounded-lg bg-[#0a1224] hover:bg-slate-800/80 border border-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <div className="w-7 h-7 rounded-md bg-blue-600/20 border border-blue-500/30 overflow-hidden flex items-center justify-center shrink-0">
                {syncedUser.avatarUrl ? (
                  <img
                    src={syncedUser.avatarUrl}
                    alt={syncedUser.fullName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-4 h-4 text-blue-300" />
                )}
              </div>
              <span className="text-xs font-medium text-slate-200 hidden sm:inline max-w-[140px] truncate">
                {syncedUser.fullName}
              </span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-8 max-w-[1440px] w-full mx-auto">
          {banner && (
            <div
              role={banner.kind === 'error' ? 'alert' : 'status'}
              className={`mb-6 px-4 py-3 rounded-lg border text-sm flex items-center justify-between gap-4 ${
                banner.kind === 'error'
                  ? 'bg-red-950/60 border-red-800/70 text-red-100'
                  : 'bg-blue-950/60 border-blue-800/70 text-blue-100'
              }`}
            >
              <span>{banner.text}</span>
              <button
                type="button"
                onClick={() => setBanner(null)}
                aria-label="Dismiss message"
                className="p-1 text-slate-300 hover:text-white rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {loadingWorkspace && files.length === 0 ? (
            <div className="space-y-4">
              <div className="h-32 rounded-xl bg-[#080f20] border border-slate-800/70 animate-pulse" />
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-28 rounded-xl bg-[#080f20] border border-slate-800/70 animate-pulse"
                  />
                ))}
              </div>
            </div>
          ) : activeSection === 'dashboard' ? (
            <DashboardView
              user={syncedUser}
              files={files}
              folders={folders}
              stats={stats}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onOpenSearchResults={() => setActiveSection('all')}
              onNavigateSection={handleNavigateSection}
              onOpenUpload={handleOpenUpload}
              onPreviewFile={setPreviewFile}
              onDownloadFile={handleDownloadFile}
            />
          ) : activeSection === 'profile' ? (
            <ProfileView
              user={syncedUser}
              stats={stats}
              onUpdateProfile={handleUpdateProfile}
              onChangePassword={async (payload) => {
                await api.changePassword(payload);
              }}
              onUploadAvatar={handleUploadAvatar}
            />
          ) : (
            <FileManagerView
              section={activeSection}
              files={files}
              folders={folders}
              currentFolderId={currentFolderId}
              onSelectFolder={setCurrentFolderId}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              sortBy={sortBy}
              sortDir={sortDir}
              onChangeSort={(field) => setSortBy(field)}
              onToggleSortDir={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
              viewMode={viewMode}
              onChangeViewMode={setViewMode}
              onOpenUpload={() => handleOpenUpload()}
              onCreateFolder={() => setFolderModal({ mode: 'create' })}
              onRenameFolder={(folder) => setFolderModal({ mode: 'rename', folder })}
              onDeleteFolder={handleRequestDeleteFolder}
              onPreviewFile={setPreviewFile}
              onDownloadFile={handleDownloadFile}
              onRenameFile={setRenameFileTarget}
              onDeleteFile={handleRequestDeleteFile}
              getFileAccessToken={api.getFileAccessToken}
              getFileContentUrl={api.getFileContentUrl}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      <UploadModal
        open={uploadOpen}
        initialFiles={uploadInitialFiles}
        folders={folders}
        currentFolderId={activeSection === 'all' ? currentFolderId : null}
        usedBytes={stats.totalBytes}
        quotaBytes={syncedUser.storageQuotaBytes}
        onClose={() => setUploadOpen(false)}
        onUpload={handleUploadFiles}
      />

      <PreviewModal
        file={previewFile}
        autoPlayVideo={syncedUser.accountSettings.previewAutoPlay}
        onClose={() => setPreviewFile(null)}
        onDownload={handleDownloadFile}
        getFileAccessToken={api.getFileAccessToken}
        getFileContentUrl={api.getFileContentUrl}
        fetchTextPreview={api.fetchTextPreview}
      />

      <TextPromptModal
        open={folderModal !== null}
        title={folderModal?.mode === 'rename' ? 'Rename Folder' : 'Create New Folder'}
        label="Folder Name"
        initialValue={folderModal?.mode === 'rename' ? folderModal.folder.name : ''}
        submitLabel={folderModal?.mode === 'rename' ? 'Save Name' : 'Create Folder'}
        onClose={() => setFolderModal(null)}
        onSubmit={async (name) => {
          if (!folderModal) return;
          if (folderModal.mode === 'create') {
            const res = await api.createFolder({ name, parentId: currentFolderId });
            setFolders((prev) => [...prev, res.folder]);
            showBanner('info', `Created folder "${res.folder.name}".`);
          } else {
            const res = await api.renameFolder(folderModal.folder.id, name);
            setFolders((prev) =>
              prev.map((f) => (f.id === res.folder.id ? res.folder : f)),
            );
            showBanner('info', `Renamed folder to "${res.folder.name}".`);
          }
        }}
      />

      <TextPromptModal
        open={renameFileTarget !== null}
        title="Rename File"
        label="File Name"
        initialValue={renameFileTarget?.originalName ?? ''}
        submitLabel="Save File Name"
        onClose={() => setRenameFileTarget(null)}
        onSubmit={async (name) => {
          if (!renameFileTarget) return;
          const res = await api.renameFile(renameFileTarget.id, { name });
          setFiles((prev) => prev.map((f) => (f.id === res.file.id ? res.file : f)));
          showBanner('info', `Renamed file to "${res.file.originalName}".`);
        }}
      />

      <ConfirmDeleteModal
        open={deleteTarget !== null}
        itemName={
          deleteTarget
            ? deleteTarget.type === 'file'
              ? deleteTarget.item.originalName
              : deleteTarget.item.name
            : ''
        }
        itemType={deleteTarget?.type ?? 'file'}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          if (deleteTarget.type === 'file') {
            await executeDeleteFile(deleteTarget.item);
          } else {
            await executeDeleteFolder(deleteTarget.item);
          }
        }}
      />
    </div>
  );
}
