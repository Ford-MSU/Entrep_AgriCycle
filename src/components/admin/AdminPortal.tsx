import { useCallback, useEffect, useState } from 'react';
import { AdminShell, type AdminNavPage } from './AdminShell';
import { AdminDashboard } from './AdminDashboard';
import { AdminUserManagement } from './AdminUserManagement';
import { AdminRoleAccess } from './AdminRoleAccess';
import { AdminReferenceData } from './AdminReferenceData';
import { AdminReportsAnalytics } from './AdminReportsAnalytics';
import { AdminAuditLogs } from './AdminAuditLogs';
import { AdminProfile } from './AdminProfile';
import { api } from '../../lib/api';
import type {
  AdminOverviewData,
  AuditLogEntry,
  ReferenceDataItem,
  SafeUser,
} from '../../types/agricycle';

interface AdminPortalProps {
  user: SafeUser;
  onUserUpdated: (user: SafeUser) => void;
  onSignOut: () => void;
}

const ADMIN_PAGE_HEADERS: Record<AdminNavPage, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Administrator Dashboard',
    subtitle: 'Platform governance, account oversight, and system-level usage summary',
  },
  users: {
    title: 'User Management',
    subtitle: 'Create accounts, assign approved AgriCycle roles, and manage access status',
  },
  roles: {
    title: 'Role & Access Overview',
    subtitle: 'Permissions and separation-of-duties across the four approved login roles',
  },
  'reference-data': {
    title: 'Reference Data Management',
    subtitle: 'Standardize biomass types, locations, conditions, and shared dropdown values',
  },
  analytics: {
    title: 'Reports & Analytics',
    subtitle: 'Platform-wide user statistics, usage summaries, and system activity snapshots',
  },
  'audit-logs': {
    title: 'Audit Logs',
    subtitle: 'Accountability trail for authentication, access governance, and system changes',
  },
  profile: {
    title: 'My Profile',
    subtitle: 'Manage your System Administrator account and contact information',
  },
};

export function AdminPortal({ user, onUserUpdated, onSignOut }: AdminPortalProps) {
  const [activePage, setActivePage] = useState<AdminNavPage>('dashboard');
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [users, setUsers] = useState<SafeUser[]>([]);
  const [referenceData, setReferenceData] = useState<ReferenceDataItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [addModalSignal, setAddModalSignal] = useState(0);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ovRes, usrRes, refRes, logRes] = await Promise.all([
        api.getAdminOverview(user.id),
        api.getAdminUsers(user.id),
        api.getReferenceData(true),
        api.getAuditLogs(user.id),
      ]);
      setOverview(ovRes.overview);
      setUsers(usrRes.users);
      setReferenceData(refRes.items);
      setAuditLogs(logRes.logs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Administrator workspace.');
    } finally {
      setLoading(false);
    }
  }, [user.id]);

  const refreshGovernanceFeed = useCallback(async () => {
    try {
      const [ovRes, logRes] = await Promise.all([
        api.getAdminOverview(user.id),
        api.getAuditLogs(user.id),
      ]);
      setOverview(ovRes.overview);
      setAuditLogs(logRes.logs);
    } catch {
      // keep existing UI state if silent refresh fails
    }
  }, [user.id]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const handleMarkNotificationRead = async (id: string) => {
    try {
      await api.markAdminNotificationRead(id, user.id);
      setOverview((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          notifications: prev.notifications.map((n) =>
            id === 'ALL' || n.id === id ? { ...n, isRead: true } : n
          ),
        };
      });
    } catch {
      // ignore
    }
  };

  const inactiveUsersCount = users.filter((u) => (u.status ?? 'ACTIVE') === 'INACTIVE').length;
  const headerInfo = ADMIN_PAGE_HEADERS[activePage];

  return (
    <AdminShell
      user={user}
      activePage={activePage}
      inactiveUsersCount={inactiveUsersCount}
      notifications={overview?.notifications ?? []}
      pageTitle={headerInfo.title}
      pageSubtitle={headerInfo.subtitle}
      onNavigate={setActivePage}
      onQuickAddUser={() => {
        setActivePage('users');
        setAddModalSignal((c) => c + 1);
      }}
      onMarkNotificationRead={handleMarkNotificationRead}
      onSignOut={onSignOut}
    >
      {loading && !overview ? (
        <div className="bg-white border border-[#E1E8E2] rounded-2xl p-8 text-sm text-[#647067]">
          Loading Administrator governance workspace...
        </div>
      ) : error && !overview ? (
        <div className="bg-white border border-red-200 rounded-2xl p-6 text-sm text-red-800 space-y-3">
          <p>{error}</p>
          <button
            type="button"
            onClick={loadWorkspace}
            className="h-10 px-4 rounded-xl bg-[#245D43] text-white text-xs font-semibold cursor-pointer"
          >
            Retry Loading
          </button>
        </div>
      ) : activePage === 'dashboard' && overview ? (
        <AdminDashboard
          overview={overview}
          users={users}
          auditLogs={auditLogs}
          onNavigate={setActivePage}
          onMarkNotificationRead={handleMarkNotificationRead}
        />
      ) : activePage === 'users' ? (
        <AdminUserManagement
          currentUser={user}
          users={users}
          auditLogs={auditLogs}
          openAddModalSignal={addModalSignal}
          onUserCreated={(created) => {
            setUsers((prev) => [created, ...prev]);
          }}
          onUserUpdated={(updated) => {
            setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
            if (updated.id === user.id) {
              onUserUpdated(updated);
            }
          }}
          onRefreshLogs={refreshGovernanceFeed}
        />
      ) : activePage === 'roles' && overview ? (
        <AdminRoleAccess overview={overview} onNavigateUsers={setActivePage} />
      ) : activePage === 'reference-data' ? (
        <AdminReferenceData
          currentUser={user}
          items={referenceData}
          onItemCreated={(item) => {
            setReferenceData((prev) => [...prev, item]);
          }}
          onItemUpdated={(item) => {
            setReferenceData((prev) => prev.map((r) => (r.id === item.id ? item : r)));
          }}
          onRefreshLogs={refreshGovernanceFeed}
        />
      ) : activePage === 'analytics' && overview ? (
        <AdminReportsAnalytics
          overview={overview}
          users={users}
          auditLogs={auditLogs}
          referenceData={referenceData}
        />
      ) : activePage === 'audit-logs' ? (
        <AdminAuditLogs logs={auditLogs} users={users} />
      ) : activePage === 'profile' ? (
        <AdminProfile
          user={user}
          onUpdated={(updated) => {
            onUserUpdated(updated);
            setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
          }}
        />
      ) : null}
    </AdminShell>
  );
}
