import { useState, type ReactNode } from 'react';
import {
  LayoutDashboard,
  Database,
  Layers,
  MapPin,
  BarChart3,
  MessageSquarePlus,
  FileBarChart2,
  UserCircle2,
  LogOut,
  Menu,
  X,
  FilePlus2,
} from 'lucide-react';
import { BrandLogo } from '../BrandLogo';
import type { SafeUser } from '../../types/agricycle';

export type LguNavPage =
  | 'dashboard'
  | 'records'
  | 'record-details'
  | 'hubs'
  | 'map'
  | 'analytics'
  | 'feedback'
  | 'custom-reports'
  | 'profile';

interface LguShellProps {
  user: SafeUser;
  activePage: LguNavPage;
  activeFeedbackCount: number;
  reportsCount: number;
  pageTitle: string;
  pageSubtitle?: string;
  onNavigate: (page: LguNavPage) => void;
  onSignOut: () => void;
  children: ReactNode;
}

export function LguShell({
  user,
  activePage,
  activeFeedbackCount,
  reportsCount,
  pageTitle,
  pageSubtitle,
  onNavigate,
  onSignOut,
  children,
}: LguShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const isRecordsGroup = activePage === 'records' || activePage === 'record-details';

  const navGroups: Array<{
    groupLabel: string;
    items: Array<{
      id: LguNavPage;
      label: string;
      icon: typeof LayoutDashboard;
      isActive: boolean;
      count?: number;
    }>;
  }> = [
    {
      groupLabel: 'Institutional Overview',
      items: [
        {
          id: 'dashboard',
          label: 'Dashboard',
          icon: LayoutDashboard,
          isActive: activePage === 'dashboard',
        },
      ],
    },
    {
      groupLabel: 'Biomass Information',
      items: [
        {
          id: 'records',
          label: 'Biomass Records',
          icon: Database,
          isActive: isRecordsGroup,
        },
        {
          id: 'hubs',
          label: 'Aggregation Hubs',
          icon: Layers,
          isActive: activePage === 'hubs',
        },
        {
          id: 'map',
          label: 'Biomass Map',
          icon: MapPin,
          isActive: activePage === 'map',
        },
      ],
    },
    {
      groupLabel: 'Planning & Coordination',
      items: [
        {
          id: 'analytics',
          label: 'Reports & Analytics',
          icon: BarChart3,
          isActive: activePage === 'analytics',
        },
        {
          id: 'feedback',
          label: 'Institutional Feedback',
          icon: MessageSquarePlus,
          isActive: activePage === 'feedback',
          count: activeFeedbackCount > 0 ? activeFeedbackCount : undefined,
        },
        {
          id: 'custom-reports',
          label: 'Custom Report Requests',
          icon: FileBarChart2,
          isActive: activePage === 'custom-reports',
          count: reportsCount > 0 ? reportsCount : undefined,
        },
      ],
    },
    {
      groupLabel: 'Account',
      items: [
        {
          id: 'profile',
          label: 'My Profile',
          icon: UserCircle2,
          isActive: activePage === 'profile',
        },
      ],
    },
  ];

  const handleNavClick = (page: LguNavPage) => {
    onNavigate(page);
    setMobileOpen(false);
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
          className="lg:hidden p-1.5 text-[#647067] hover:text-[#202B25] rounded-lg"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav aria-label="LGU navigation" className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
        {navGroups.map((group) => (
          <div key={group.groupLabel} className="space-y-1">
            <p className="px-3 text-xs font-semibold text-[#647067]">{group.groupLabel}</p>
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-sm transition-colors text-left cursor-pointer ${
                    item.isActive
                      ? 'bg-[#EFF5EF] text-[#245D43] font-semibold'
                      : 'text-[#647067] hover:bg-[#F7F8F5] hover:text-[#202B25] font-medium'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        item.isActive ? 'text-[#245D43]' : 'text-[#647067]'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.count !== undefined && (
                    <span
                      className={`font-mono-num text-xs px-1.5 py-0.5 rounded-md ${
                        item.isActive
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
          <p className="text-xs text-[#245D43] font-medium mt-0.5">
            LGU / Institutional Planner
          </p>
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
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#202B25] hover:bg-[#F7F8F5]"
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

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden md:block text-right">
              <p className="text-xs font-semibold text-[#202B25]">{user.name}</p>
              <p className="text-xs text-[#647067]">Institutional Viewer</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('custom-reports')}
              className="px-3.5 py-2 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <FilePlus2 className="w-4 h-4" />
              <span>Request Custom Report</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1320px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
