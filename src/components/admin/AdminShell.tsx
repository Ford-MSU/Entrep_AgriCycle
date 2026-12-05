import { useState, type ReactNode } from 'react';
import {
  LayoutDashboard,
  Users,
  ShieldCheck,
  Database,
  BarChart3,
  ClipboardList,
  UserCircle2,
  LogOut,
  Menu,
  X,
  Bell,
  UserPlus,
  CheckCheck,
} from 'lucide-react';
import { BrandLogo } from '../BrandLogo';
import { formatDateTime } from '../../lib/format';
import type { AdminNotification, SafeUser } from '../../types/agricycle';

export type AdminNavPage =
  | 'dashboard'
  | 'users'
  | 'roles'
  | 'reference-data'
  | 'analytics'
  | 'audit-logs'
  | 'profile';

interface AdminShellProps {
  user: SafeUser;
  activePage: AdminNavPage;
  inactiveUsersCount: number;
  notifications: AdminNotification[];
  pageTitle: string;
  pageSubtitle?: string;
  onNavigate: (page: AdminNavPage) => void;
  onQuickAddUser: () => void;
  onMarkNotificationRead: (id: string) => void;
  onSignOut: () => void;
  children: ReactNode;
}

export function AdminShell({
  user,
  activePage,
  inactiveUsersCount,
  notifications,
  pageTitle,
  pageSubtitle,
  onNavigate,
  onQuickAddUser,
  onMarkNotificationRead,
  onSignOut,
  children,
}: AdminShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const navGroups: Array<{
    groupLabel: string;
    items: Array<{
      id: AdminNavPage;
      label: string;
      icon: typeof LayoutDashboard;
      count?: number;
    }>;
  }> = [
    {
      groupLabel: 'Platform Overview',
      items: [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }],
    },
    {
      groupLabel: 'Accounts & Governance',
      items: [
        {
          id: 'users',
          label: 'User Management',
          icon: Users,
          count: inactiveUsersCount > 0 ? inactiveUsersCount : undefined,
        },
        { id: 'roles', label: 'Role & Access Overview', icon: ShieldCheck },
        { id: 'reference-data', label: 'Reference Data', icon: Database },
      ],
    },
    {
      groupLabel: 'Monitoring & Accountability',
      items: [
        { id: 'analytics', label: 'Reports & Analytics', icon: BarChart3 },
        { id: 'audit-logs', label: 'Audit Logs', icon: ClipboardList },
      ],
    },
    {
      groupLabel: 'Account',
      items: [{ id: 'profile', label: 'My Profile', icon: UserCircle2 }],
    },
  ];

  const handleNavClick = (page: AdminNavPage) => {
    onNavigate(page);
    setMobileOpen(false);
    setNotifOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-[#E1E8E2]">
      <div className="px-5 py-4 border-b border-[#E1E8E2] flex items-center justify-between">
        <button
          type="button"
          onClick={() => handleNavClick('dashboard')}
          className="text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#245D43] rounded-lg cursor-pointer"
        >
          <BrandLogo variant="compact" />
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 text-[#647067] hover:text-[#202B25] rounded-lg cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav aria-label="Administrator navigation" className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
        {navGroups.map((group) => (
          <div key={group.groupLabel} className="space-y-1">
            <p className="px-3 text-xs font-semibold text-[#647067]">{group.groupLabel}</p>
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = activePage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-sm transition-colors text-left cursor-pointer ${
                    isActive
                      ? 'bg-[#EFF5EF] text-[#245D43] font-semibold'
                      : 'text-[#647067] hover:bg-[#F7F8F5] hover:text-[#202B25] font-medium'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-[#245D43]' : 'text-[#647067]'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.count !== undefined && (
                    <span
                      title="Inactive accounts"
                      className={`font-mono-num text-xs px-1.5 py-0.5 rounded-md ${
                        isActive
                          ? 'bg-[#245D43] text-white'
                          : 'bg-[#F7F8F5] text-[#647067] border border-[#E1E8E2]'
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

      <div className="p-3 border-t border-[#E1E8E2] space-y-2">
        <div className="px-3 py-2 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
          <p className="text-sm font-semibold text-[#202B25] truncate">{user.name}</p>
          <p className="text-xs text-[#647067] truncate">{user.organization}</p>
          <p className="text-xs text-[#245D43] font-medium mt-0.5">System Administrator</p>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F8F5] flex">
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen no-print">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-black/35"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{sidebarContent}</div>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white border-b border-[#E1E8E2] px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sticky top-0 z-20 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#202B25] hover:bg-[#F7F8F5] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-[#202B25] truncate">
                {pageTitle}
              </h1>
              {pageSubtitle && (
                <p className="hidden sm:block text-xs text-[#647067] truncate">{pageSubtitle}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 relative">
            {/* Administrative System Notifications Button */}
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label="Administrative system notifications"
              className="relative h-10 px-3 rounded-xl border border-[#E1E8E2] bg-white hover:bg-[#F7F8F5] text-xs font-semibold text-[#202B25] inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Bell className="w-4 h-4 text-[#245D43]" />
              <span className="hidden sm:inline">Notifications</span>
              {unreadCount > 0 && (
                <span className="font-mono-num text-xs px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-900 font-bold">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setNotifOpen(false);
                onQuickAddUser();
              }}
              className="h-10 px-3.5 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Add User</span>
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-12 w-80 sm:w-96 bg-white border border-[#E1E8E2] rounded-2xl shadow-lg z-40 overflow-hidden">
                <div className="px-4 py-3 border-b border-[#E1E8E2] bg-[#F7F8F5] flex items-center justify-between">
                  <span className="text-xs font-bold text-[#202B25]">
                    System Notifications ({notifications.length})
                  </span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => onMarkNotificationRead('ALL')}
                      className="text-xs font-semibold text-[#245D43] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>Mark all read</span>
                    </button>
                  )}
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-[#E1E8E2]">
                  {notifications.length === 0 ? (
                    <p className="p-4 text-xs text-[#647067]">
                      No administrative alerts recorded yet.
                    </p>
                  ) : (
                    notifications.slice(0, 8).map((n) => (
                      <div
                        key={n.id}
                        className={`p-3.5 text-xs space-y-1 ${
                          n.isRead ? 'bg-white' : 'bg-[#EFF5EF]/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-bold ${
                              n.type === 'SECURITY_ALERT' ? 'text-red-700' : 'text-[#202B25]'
                            }`}
                          >
                            {n.title}
                          </span>
                          {!n.isRead && (
                            <button
                              type="button"
                              onClick={() => onMarkNotificationRead(n.id)}
                              className="text-[11px] font-semibold text-[#245D43] hover:underline cursor-pointer shrink-0"
                            >
                              Mark read
                            </button>
                          )}
                        </div>
                        <p className="text-[#647067] leading-relaxed">{n.message}</p>
                        <p className="text-[11px] text-[#647067] font-mono-num">
                          {formatDateTime(n.createdAt)}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1320px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
