import { useState, type ReactNode } from 'react';
import {
  LayoutDashboard,
  Wheat,
  MapPin,
  MessageSquare,
  FilePlus2,
  FolderKanban,
  UserCircle2,
  LogOut,
  Menu,
  X,
  RotateCcw,
  Truck,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import type { SafeUser } from '../types/agricycle';

export type BuyerNavPage =
  | 'dashboard'
  | 'explore'
  | 'details'
  | 'submit-inquiry'
  | 'map'
  | 'inquiries'
  | 'service-orders'
  | 'request-report'
  | 'my-reports'
  | 'profile';

interface BuyerShellProps {
  user: SafeUser;
  activePage: BuyerNavPage;
  activeInquiriesCount: number;
  serviceOrdersCount?: number;
  reportsCount: number;
  pageTitle: string;
  pageSubtitle?: string;
  onNavigate: (page: BuyerNavPage) => void;
  onSignOut: () => void;
  onResetDemo?: () => void;
  children: ReactNode;
}

export function BuyerShell({
  user,
  activePage,
  activeInquiriesCount,
  serviceOrdersCount = 0,
  reportsCount,
  pageTitle,
  pageSubtitle,
  onNavigate,
  onSignOut,
  onResetDemo,
  children,
}: BuyerShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const isExploreGroup =
    activePage === 'explore' || activePage === 'details' || activePage === 'submit-inquiry';

  const navItems: Array<{
    id: BuyerNavPage;
    label: string;
    icon: typeof LayoutDashboard;
    isActive: boolean;
    count?: number;
  }> = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      isActive: activePage === 'dashboard',
    },
    {
      id: 'explore',
      label: 'Explore Biomass',
      icon: Wheat,
      isActive: isExploreGroup,
    },
    {
      id: 'map',
      label: 'Biomass Map',
      icon: MapPin,
      isActive: activePage === 'map',
    },
    {
      id: 'inquiries',
      label: 'My Inquiries',
      icon: MessageSquare,
      isActive: activePage === 'inquiries',
      count: activeInquiriesCount > 0 ? activeInquiriesCount : undefined,
    },
    {
      id: 'service-orders',
      label: 'Service Orders',
      icon: Truck,
      isActive: activePage === 'service-orders',
      count: serviceOrdersCount > 0 ? serviceOrdersCount : undefined,
    },
    {
      id: 'request-report',
      label: 'Request a Customized Report',
      icon: FilePlus2,
      isActive: activePage === 'request-report',
    },
    {
      id: 'my-reports',
      label: 'My Report Requests',
      icon: FolderKanban,
      isActive: activePage === 'my-reports',
      count: reportsCount > 0 ? reportsCount : undefined,
    },
    {
      id: 'profile',
      label: 'My Profile',
      icon: UserCircle2,
      isActive: activePage === 'profile',
    },
  ];

  const handleNavClick = (page: BuyerNavPage) => {
    onNavigate(page);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-[#E1E8E2]">
      {/* Brand Header with clean white surface matching the AgriCycle logo */}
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

      {/* Navigation Links */}
      <nav aria-label="Buyer navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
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
      </nav>

      {/* Bottom User & Sign Out */}
      <div className="p-3 border-t border-[#E1E8E2] space-y-2">
        <div className="px-3 py-2 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
          <p className="text-sm font-semibold text-[#202B25] truncate">{user.name}</p>
          <p className="text-xs text-[#647067] truncate">{user.organization}</p>
          <p className="text-xs text-[#245D43] font-medium mt-0.5">Buyer / Institutional Inquirer</p>
        </div>

        {onResetDemo && (
          <button
            type="button"
            onClick={onResetDemo}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#647067] hover:bg-[#F7F8F5] hover:text-[#202B25] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>Reset Workspace Data</span>
          </button>
        )}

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
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/35"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Single-Row Top Header */}
        <header className="bg-white border-b border-[#E1E8E2] px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sticky top-0 z-20">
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
            <div className="hidden sm:block text-right">
              <p className="text-xs font-semibold text-[#202B25]">{user.name}</p>
              <p className="text-xs text-[#647067]">{user.organization}</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('explore')}
              className="px-3.5 py-2 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              Explore Biomass
            </button>
          </div>
        </header>

        {/* Main Page Content (24px padding on desktop) */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1280px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
