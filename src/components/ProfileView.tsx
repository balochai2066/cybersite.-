import { useRef, useState, type FormEvent } from 'react';
import { Camera, Check, HardDrive, Lock, Save, User } from 'lucide-react';
import type { AccountSettings, StorageStats, UserProfile } from '../types/storage';
import { formatBytes } from '../utils/files';

interface ProfileViewProps {
  user: UserProfile;
  stats: StorageStats;
  onUpdateProfile: (payload: { fullName: string; accountSettings: AccountSettings }) => Promise<void>;
  onChangePassword: (payload: { currentPassword: string; newPassword: string }) => Promise<void>;
  onUploadAvatar: (file: File) => Promise<void>;
}

export function ProfileView({
  user,
  stats,
  onUpdateProfile,
  onChangePassword,
  onUploadAvatar,
}: ProfileViewProps) {
  const [fullName, setFullName] = useState(user.fullName);
  const [settings, setSettings] = useState<AccountSettings>(user.accountSettings);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwNotice, setPwNotice] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);

  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const usedPercent = Math.min(
    100,
    Math.round((stats.totalBytes / Math.max(1, user.storageQuotaBytes)) * 100),
  );

  const handleProfileSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileNotice(null);
    try {
      setProfileSaving(true);
      await onUpdateProfile({ fullName, accountSettings: settings });
      setProfileNotice('Profile and account settings saved.');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwNotice(null);
    if (newPassword !== confirmPassword) {
      setPwError('New password and confirmation do not match.');
      return;
    }
    try {
      setPwSaving(true);
      await onChangePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwNotice('Your password has been updated.');
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Failed to change password.');
    } finally {
      setPwSaving(false);
    }
  };

  const handleAvatarSelected = async (file: File | undefined) => {
    if (!file) return;
    setProfileError(null);
    try {
      setAvatarBusy(true);
      setAvatarFailed(false);
      await onUploadAvatar(file);
      setProfileNotice('Profile picture updated.');
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : 'Avatar upload failed.');
    } finally {
      setAvatarBusy(false);
    }
  };

  const initials = user.fullName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-white">
          Profile & Account Settings
        </h1>
        <p className="text-sm text-slate-400 mt-0.5">
          Manage your CyberSite personal details, security credentials, and storage quota.
        </p>
      </div>

      {/* Profile Header & Avatar */}
      <section className="p-6 rounded-xl bg-[#080f20] border border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <div className="w-20 h-20 rounded-xl bg-[#0b1428] border border-slate-700/80 overflow-hidden flex items-center justify-center shrink-0">
            {user.avatarUrl && !avatarFailed ? (
              <img
                src={user.avatarUrl}
                alt={user.fullName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="font-display text-xl font-bold text-blue-300">
                {initials || <User className="w-7 h-7" />}
              </span>
            )}
          </div>
          <div className="space-y-1 min-w-0">
            <h2 className="font-display text-lg font-semibold text-white truncate">
              {user.fullName}
            </h2>
            <p className="text-sm text-slate-400 truncate">{user.email}</p>
            <p className="text-xs text-slate-500">
              Member since {new Date(user.createdAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
            </p>
          </div>
        </div>

        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => handleAvatarSelected(e.target.files?.[0])}
          />
          <button
            type="button"
            disabled={avatarBusy}
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0f1c38] hover:bg-[#16274b] border border-slate-700 rounded-lg flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Camera className="w-4 h-4 text-blue-400" />
            <span>{avatarBusy ? 'Uploading...' : 'Change Profile Picture'}</span>
          </button>
        </div>
      </section>

      {/* Account Settings Form */}
      <section className="p-6 rounded-xl bg-[#080f20] border border-slate-800/80 space-y-5">
        <div className="flex items-center gap-2.5">
          <User className="w-4 h-4 text-blue-400" />
          <h2 className="font-display text-base font-semibold text-white">
            Account Information & Preferences
          </h2>
        </div>

        {profileError && (
          <div role="alert" className="px-4 py-2.5 rounded-lg bg-red-950/60 border border-red-800/70 text-xs text-red-200">
            {profileError}
          </div>
        )}
        {profileNotice && (
          <div role="status" className="px-4 py-2.5 rounded-lg bg-blue-950/60 border border-blue-800/70 text-xs text-blue-100 flex items-center gap-2">
            <Check className="w-4 h-4 text-blue-400" />
            <span>{profileNotice}</span>
          </div>
        )}

        <form onSubmit={handleProfileSubmit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="profile-fullname" className="block text-xs font-medium text-slate-300">
                Full Name
              </label>
              <input
                id="profile-fullname"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#050914] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="profile-email" className="block text-xs font-medium text-slate-300">
                Email Address
              </label>
              <input
                id="profile-email"
                type="email"
                readOnly
                value={user.email}
                className="w-full px-3.5 py-2.5 text-sm bg-[#050914]/60 border border-slate-800/70 rounded-lg text-slate-400 cursor-not-allowed"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="setting-sort" className="block text-xs font-medium text-slate-300">
                Default File Sorting
              </label>
              <select
                id="setting-sort"
                value={settings.defaultSort}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    defaultSort: e.target.value as AccountSettings['defaultSort'],
                  }))
                }
                className="w-full px-3.5 py-2.5 text-sm bg-[#050914] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500"
              >
                <option value="date">Date Uploaded</option>
                <option value="name">Filename (A–Z)</option>
                <option value="size">File Size</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="setting-view" className="block text-xs font-medium text-slate-300">
                Default Layout Mode
              </label>
              <select
                id="setting-view"
                value={settings.defaultView}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    defaultView: e.target.value as AccountSettings['defaultView'],
                  }))
                }
                className="w-full px-3.5 py-2.5 text-sm bg-[#050914] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500"
              >
                <option value="list">Table List View</option>
                <option value="grid">Card Grid View</option>
              </select>
            </div>
          </div>

          <div className="space-y-3 pt-1">
            <label className="flex items-center gap-3 text-sm text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.confirmDelete}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, confirmDelete: e.target.checked }))
                }
                className="w-4 h-4 rounded border-slate-700 bg-[#050914] text-blue-600 focus:ring-blue-500"
              />
              <span>Ask for confirmation before deleting files or folders</span>
            </label>

            <label className="flex items-center gap-3 text-sm text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.previewAutoPlay}
                onChange={(e) =>
                  setSettings((prev) => ({ ...prev, previewAutoPlay: e.target.checked }))
                }
                className="w-4 h-4 rounded border-slate-700 bg-[#050914] text-blue-600 focus:ring-blue-500"
              />
              <span>Auto-play video previews when opened</span>
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={profileSaving}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-lg flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{profileSaving ? 'Saving...' : 'Save Account Settings'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Change Password */}
      <section className="p-6 rounded-xl bg-[#080f20] border border-slate-800/80 space-y-5">
        <div className="flex items-center gap-2.5">
          <Lock className="w-4 h-4 text-blue-400" />
          <h2 className="font-display text-base font-semibold text-white">Change Password</h2>
        </div>

        {pwError && (
          <div role="alert" className="px-4 py-2.5 rounded-lg bg-red-950/60 border border-red-800/70 text-xs text-red-200">
            {pwError}
          </div>
        )}
        {pwNotice && (
          <div role="status" className="px-4 py-2.5 rounded-lg bg-blue-950/60 border border-blue-800/70 text-xs text-blue-100">
            {pwNotice}
          </div>
        )}

        <form onSubmit={handlePasswordSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="pw-current" className="block text-xs font-medium text-slate-300">
              Current Password
            </label>
            <input
              id="pw-current"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-[#050914] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pw-new" className="block text-xs font-medium text-slate-300">
              New Password
            </label>
            <input
              id="pw-new"
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="8+ chars, letters & numbers"
              className="w-full px-3.5 py-2.5 text-sm bg-[#050914] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pw-confirm" className="block text-xs font-medium text-slate-300">
              Confirm New Password
            </label>
            <input
              id="pw-confirm"
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-[#050914] border border-slate-800 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="sm:col-span-3 flex justify-end">
            <button
              type="submit"
              disabled={pwSaving}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-lg cursor-pointer"
            >
              {pwSaving ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </form>
      </section>

      {/* Storage Information */}
      <section className="p-6 rounded-xl bg-[#080f20] border border-slate-800/80 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <HardDrive className="w-4 h-4 text-blue-400" />
            <h2 className="font-display text-base font-semibold text-white">Storage Information</h2>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-300">
            {formatBytes(stats.totalBytes)} / {formatBytes(user.storageQuotaBytes)} ({usedPercent}%)
          </span>
        </div>

        <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-blue-500 rounded-full transition-all duration-200"
            style={{ width: `${Math.max(usedPercent, stats.totalBytes > 0 ? 3 : 0)}%` }}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 text-xs">
          <div className="p-3 rounded-lg bg-[#050914] border border-slate-800/80">
            <p className="text-slate-400">Documents</p>
            <p className="font-mono tabular-nums text-white font-semibold mt-1">
              {stats.byCategory.documents.count} · {formatBytes(stats.byCategory.documents.bytes)}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-[#050914] border border-slate-800/80">
            <p className="text-slate-400">PDF Files</p>
            <p className="font-mono tabular-nums text-white font-semibold mt-1">
              {stats.byCategory.pdf.count} · {formatBytes(stats.byCategory.pdf.bytes)}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-[#050914] border border-slate-800/80">
            <p className="text-slate-400">Pictures</p>
            <p className="font-mono tabular-nums text-white font-semibold mt-1">
              {stats.byCategory.pictures.count} · {formatBytes(stats.byCategory.pictures.bytes)}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-[#050914] border border-slate-800/80">
            <p className="text-slate-400">Videos</p>
            <p className="font-mono tabular-nums text-white font-semibold mt-1">
              {stats.byCategory.videos.count} · {formatBytes(stats.byCategory.videos.bytes)}
            </p>
          </div>
          <div className="p-3 rounded-lg bg-[#050914] border border-slate-800/80">
            <p className="text-slate-400">Other Files</p>
            <p className="font-mono tabular-nums text-white font-semibold mt-1">
              {stats.byCategory.other.count} · {formatBytes(stats.byCategory.other.bytes)}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
