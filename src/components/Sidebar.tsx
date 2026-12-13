import {
  FileText,
  Film,
  FolderArchive,
  HardDrive,
  Image,
  LayoutDashboard,
  LogOut,
  Menu,
  UserCircle,
  X,
} from 'lucide-react';
import type { NavSection, UserProfile } from '../types/storage';
import { formatBytes } from '../utils/files';
import { CyberSiteLogo } from './CyberSiteLogo';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  user: UserProfile;
  counts: {
    all: number;
    documents: number;
    pdf: number;
    pictures: number;
    videos: number;
    other: number;
  };
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeSection,
  onSelectSection,
  user,
  counts,
  onLogout,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const usedPercent = Math.min(
    100,
    Math.round((user.storageUsedBytes / Math.max(1, user.storageQuotaBytes)) * 100),
  );

  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'all', label: 'All Files', icon: HardDrive, count: counts.all },
    { id: 'documents', label: 'Documents', icon: FileText, count: counts.documents },
    { id: 'pdf', label: 'PDF Files', icon: FileText, count: counts.pdf },
    { id: 'pictures', label: 'Pictures', icon: Image, count: counts.pictures },
    { id: 'videos', label: 'Videos', icon: Film, count: counts.videos },
    { id: 'other', label: 'Other Files', icon: FolderArchive, count: counts.other },
  ];

  const handleNavClick = (section: NavSection) => {
    onSelectSection(section);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#070d1c] border-r border-slate-800/80">
      <div className="flex items-center justify-between px-5 py-5 border-b border-slate-800/70">
        <CyberSiteLogo size="sm" showTagline />
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-2 text-slate-400 hover:text-slate-100 rounded-lg"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav aria-label="CyberSite sections" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-blue-600/15 text-blue-300 border border-blue-500/30'
                  : 'text-slate-300 hover:bg-slate-800/50 hover:text-white border border-transparent'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${active ? 'text-blue-400' : 'text-slate-400'}`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.count === 'number' && (
                <span className="text-xs font-mono tabular-nums text-slate-400">
                  {item.count}
                </span>
              )}
            </button>
          );
        })}

        <div className="pt-4 mt-4 border-t border-slate-800/70">
          <button
            type="button"
            onClick={() => handleNavClick('profile')}
            aria-current={activeSection === 'profile' ? 'page' : undefined}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
              activeSection === 'profile'
                ? 'bg-blue-600/15 text-blue-300 border border-blue-500/30'
                : 'text-slate-300 hover:bg-slate-800/50 hover:text-white border border-transparent'
            }`}
          >
            <UserCircle
              className={`w-4 h-4 shrink-0 ${
                activeSection === 'profile' ? 'text-blue-400' : 'text-slate-400'
              }`}
            />
            <span>Profile & Settings</span>
          </button>
        </div>
      </nav>

      {/* Storage Quota & Sign Out */}
      <div className="p-4 border-t border-slate-800/70 space-y-4">
        <div className="p-3.5 rounded-lg bg-[#0b1428] border border-slate-800/80 space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-300">Storage Used</span>
            <span className="font-mono tabular-nums text-slate-400">{usedPercent}%</span>
          </div>
          <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-500 rounded-full transition-all duration-200"
              style={{ width: `${Math.max(usedPercent, user.storageUsedBytes > 0 ? 3 : 0)}%` }}
            />
          </div>
          <p className="text-xs font-mono tabular-nums text-slate-400">
            {formatBytes(user.storageUsedBytes)} of {formatBytes(user.storageQuotaBytes)}
          </p>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white bg-[#0a1224] hover:bg-slate-800/80 border border-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full">{sidebarContent}</aside>
        </div>
      )}
    </>
  );
}

export function MobileMenuTrigger({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="Open navigation menu"
      className="lg:hidden p-2 -ml-2 text-slate-300 hover:text-white rounded-lg hover:bg-slate-800/60"
    >
      <Menu className="w-5 h-5" />
    </button>
  );
}
