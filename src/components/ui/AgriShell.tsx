import { useState, type ComponentType, type ReactNode } from 'react';
import { LogOut, Menu, X } from 'lucide-react';
import { BrandLogo } from '../BrandLogo';
import type { SafeUser } from '../../types/agricycle';

export interface AgriNavItem<T extends string = string> {
  id: T;
  label: string;
  icon: ComponentType<{ className?: string }>;
  isActive: boolean;
  count?: number;
}

export interface AgriNavGroup<T extends string = string> {
  groupLabel?: string;
  items: Array<AgriNavItem<T>>;
}

interface AgriShellProps<T extends string = string> {
  user: SafeUser;
  roleLabel: string;
  navGroups: Array<AgriNavGroup<T>>;
  pageTitle: string;
  pageSubtitle?: string;
  headerActions?: ReactNode;
  sidebarFooterExtra?: ReactNode;
  onNavigate: (page: T) => void;
  onLogoClick?: () => void;
  onSignOut: () => void;
  children: ReactNode;
}

export function AgriShell<T extends string>({
  user,
  roleLabel,
  navGroups,
  pageTitle,
  pageSubtitle,
  headerActions,
  sidebarFooterExtra,
  onNavigate,
  onLogoClick,
  onSignOut,
  children,
}: AgriShellProps<T>) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelect = (id: T) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#203B34] text-white">
      {/* Brand Header on Deep Green */}
      <div className="px-6 pt-6 pb-5 border-b border-white/10 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            onLogoClick?.();
            setMobileOpen(false);
          }}
          className="text-left rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F36B3F] cursor-pointer"
        >
          <BrandLogo variant="compact" surface="dark" />
        </button>

        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Role-Specific Navigation */}
      <nav aria-label={`${roleLabel} navigation`} className="flex-1 px-4 py-5 space-y-5 overflow-y-auto">
        {navGroups.map((group, idx) => (
          <div key={group.groupLabel ?? idx} className="space-y-1.5">
            {group.groupLabel && (
              <p className="px-3 text-[11.5px] font-medium text-[#A7BDB3] tracking-wide">
                {group.groupLabel}
              </p>
            )}
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-[14px] text-[14px] transition-colors text-left cursor-pointer ${
                    item.isActive
                      ? 'bg-[#F36B3F] text-white font-semibold shadow-xs'
                      : 'text-white/85 hover:bg-white/10 hover:text-white font-medium'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-[18px] h-[18px] shrink-0 text-white" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.count !== undefined && (
                    <span
                      className={`font-mono-num text-[11.5px] px-2 py-0.5 rounded-lg font-semibold ${
                        item.isActive
                          ? 'bg-white/25 text-white'
                          : 'bg-white/10 text-white/90'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* User Account Summary & Logout at Bottom */}
      <div className="p-4 border-t border-white/10 space-y-2.5">
        <div className="px-3.5 py-3 rounded-[14px] bg-white/8 border border-white/10">
          <p className="text-[13.5px] font-semibold text-white truncate">{user.name}</p>
          <p className="text-[12px] text-[#C6D8CE] truncate">{user.organization}</p>
          <p className="text-[11.5px] text-[#8CD6A6] font-medium mt-0.5">{roleLabel}</p>
        </div>

        {sidebarFooterExtra}

        <button
          type="button"
          onClick={onSignOut}
          className="w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-[14px] text-[14px] font-medium text-white/90 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F5EF] flex">
      {/* Desktop Sidebar (272px fixed) */}
      <aside className="hidden lg:block w-[272px] shrink-0 sticky top-0 h-screen no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-[272px] max-w-[85vw] h-full z-10">{sidebarContent}</div>
        </div>
      )}

      {/* Main Warm Cream Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Single-Row Workspace Header */}
        <header className="px-5 sm:px-9 lg:px-10 pt-5 pb-4 border-b border-[#E8E4DC] bg-[#F7F5EF]/90 backdrop-blur-xs sticky top-0 z-20 no-print">
          <div className="max-w-[1260px] mx-auto flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 -ml-1 rounded-xl bg-white border border-[#E8E4DC] text-[#26352F] hover:bg-[#EAF2EC] cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h1 className="font-display text-[22px] sm:text-[28px] lg:text-[30px] font-bold text-[#26352F] tracking-tight leading-tight truncate">
                  {pageTitle}
                </h1>
                {pageSubtitle && (
                  <p className="hidden sm:block text-[13.5px] text-[#69756F] mt-0.5 truncate">
                    {pageSubtitle}
                  </p>
                )}
              </div>
            </div>

            {headerActions && (
              <div className="flex items-center gap-3 shrink-0">{headerActions}</div>
            )}
          </div>
        </header>

        <main className="flex-1 px-5 py-6 sm:px-9 sm:py-8 lg:px-10 lg:py-9 max-w-[1340px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
