import {
  Users,
  UserCheck,
  UserX,
  Database,
  MessageSquare,
  ArrowRight,
  ShieldAlert,
  Bell,
  ClipboardList,
  CheckCircle2,
} from 'lucide-react';
import { StatusBadge } from '../StatusBadge';
import { formatDateShort, formatDateTime } from '../../lib/format';
import type { AdminOverviewData, AuditLogEntry, SafeUser } from '../../types/agricycle';
import type { AdminNavPage } from './AdminShell';

interface AdminDashboardProps {
  overview: AdminOverviewData;
  users: SafeUser[];
  auditLogs: AuditLogEntry[];
  onNavigate: (page: AdminNavPage) => void;
  onMarkNotificationRead: (id: string) => void;
}

function roleShortLabel(role: SafeUser['role']): string {
  if (role === 'ADMIN') return 'Administrator';
  if (role === 'COORDINATOR') return 'Cooperative Hub';
  if (role === 'LGU') return 'LGU / Institutional';
  return 'Buyer / Inquirer';
}

export function AdminDashboard({
  overview,
  users,
  auditLogs,
  onNavigate,
  onMarkNotificationRead,
}: AdminDashboardProps) {
  const { metrics, usersByRole, recentRegistrations, recentAuditLogs, notifications } = overview;

  const accountActivityLogs = auditLogs
    .filter((log) =>
      [
        'USER_CREATED',
        'USER_UPDATED',
        'ROLE_ASSIGNED',
        'ACCOUNT_ACTIVATED',
        'ACCOUNT_DEACTIVATED',
      ].includes(log.action)
    )
    .slice(0, 6);

  const unreadNotifications = notifications.filter((n) => !n.isRead);

  return (
    <div className="space-y-6">
      {/* 5 Platform Administration Summary Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-[#E1E8E2] rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#647067]">
            <span>Total Registered Users</span>
            <Users className="w-4 h-4 text-[#245D43]" />
          </div>
          <p className="text-3xl font-bold font-mono-num text-[#202B25] mt-2">
            {metrics.totalUsers}
          </p>
          <p className="text-xs text-[#647067] mt-1">Across 4 approved roles</p>
        </div>

        <div className="bg-white border border-[#C5DBC8] rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#245D43]">
            <span>Active Accounts</span>
            <UserCheck className="w-4 h-4 text-[#245D43]" />
          </div>
          <p className="text-3xl font-bold font-mono-num text-[#245D43] mt-2">
            {metrics.activeUsers}
          </p>
          <p className="text-xs text-[#647067] mt-1">Permitted portal sign-in</p>
        </div>

        <div className="bg-white border border-[#E1E8E2] rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#647067]">
            <span>Inactive Accounts</span>
            <UserX className="w-4 h-4 text-[#647067]" />
          </div>
          <p className="text-3xl font-bold font-mono-num text-[#202B25] mt-2">
            {metrics.inactiveUsers}
          </p>
          <p className="text-xs text-[#647067] mt-1">Deactivated / access revoked</p>
        </div>

        <div className="bg-white border border-[#E1E8E2] rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#647067]">
            <span>Total Biomass Records</span>
            <Database className="w-4 h-4 text-[#245D43]" />
          </div>
          <p className="text-3xl font-bold font-mono-num text-[#202B25] mt-2">
            {metrics.totalBiomassRecords}
          </p>
          <p className="text-xs text-[#647067] mt-1 font-mono-num">
            {metrics.validatedBiomassRecords} verified records
          </p>
        </div>

        <div className="bg-white border border-[#E1E8E2] rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#647067]">
            <span>Total Buyer Inquiries</span>
            <MessageSquare className="w-4 h-4 text-[#245D43]" />
          </div>
          <p className="text-3xl font-bold font-mono-num text-[#202B25] mt-2">
            {metrics.totalInquiries}
          </p>
          <p className="text-xs text-[#647067] mt-1">Summary count only</p>
        </div>
      </section>

      {/* Administrative System Notifications (Only actionable admin alerts) */}
      {unreadNotifications.length > 0 && (
        <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E1E8E2] pb-3">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-amber-700" />
              <h2 className="text-base font-bold text-[#202B25]">
                Administrative Notifications Requiring Attention ({unreadNotifications.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onMarkNotificationRead('ALL')}
              className="text-xs font-semibold text-[#245D43] hover:underline cursor-pointer"
            >
              Mark all reviewed
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {unreadNotifications.slice(0, 4).map((n) => (
              <div
                key={n.id}
                className="p-3.5 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] flex items-start justify-between gap-3"
              >
                <div className="space-y-1 text-xs">
                  <p className="font-bold text-[#202B25] flex items-center gap-1.5">
                    {n.type === 'SECURITY_ALERT' ? (
                      <ShieldAlert className="w-3.5 h-3.5 text-red-700 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#245D43] shrink-0" />
                    )}
                    <span>{n.title}</span>
                  </p>
                  <p className="text-[#647067] leading-relaxed">{n.message}</p>
                  <p className="text-[11px] text-[#647067] font-mono-num">
                    {formatDateTime(n.createdAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onMarkNotificationRead(n.id)}
                  className="text-xs font-semibold text-[#245D43] hover:underline shrink-0 cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* A. User Overview & C. Platform Activity Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* A. User Overview by Role */}
        <section className="lg:col-span-7 bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#E1E8E2] pb-3">
            <div>
              <h2 className="text-base font-bold text-[#202B25]">A. Registered Users by Role</h2>
              <p className="text-xs text-[#647067]">
                Live breakdown across the four approved AgriCycle login roles
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('users')}
              className="text-xs font-semibold text-[#245D43] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Manage Users</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3.5">
            {usersByRole.map((item) => {
              const pct =
                metrics.totalUsers > 0
                  ? Math.max(8, Math.round((item.total / metrics.totalUsers) * 100))
                  : 0;
              return (
                <div key={item.role} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-[#202B25]">{item.label}</span>
                    <span className="font-mono-num text-xs text-[#647067]">
                      <strong className="text-[#245D43]">{item.active} active</strong> ·{' '}
                      {item.inactive} inactive · {item.total} total
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-[#EFF5EF] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#245D43]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* C. Platform Activity Overview (Summary Statistics Only) */}
        <section className="lg:col-span-5 bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="border-b border-[#E1E8E2] pb-3">
            <h2 className="text-base font-bold text-[#202B25]">C. Platform Activity Overview</h2>
            <p className="text-xs text-[#647067]">
              Aggregate platform counters (private messages &amp; coop finances omitted)
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
              <span className="text-xs text-[#647067] block">Biomass Records</span>
              <span className="text-2xl font-bold font-mono-num text-[#202B25]">
                {metrics.totalBiomassRecords}
              </span>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
              <span className="text-xs text-[#647067] block">Buyer Inquiries</span>
              <span className="text-2xl font-bold font-mono-num text-[#202B25]">
                {metrics.totalInquiries}
              </span>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
              <span className="text-xs text-[#647067] block">Custom Report Requests</span>
              <span className="text-2xl font-bold font-mono-num text-[#202B25]">
                {metrics.totalCustomReports}
              </span>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
              <span className="text-xs text-[#647067] block">Institutional Feedback</span>
              <span className="text-2xl font-bold font-mono-num text-[#202B25]">
                {metrics.totalInstitutionalFeedbacks}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* B. Account Activity & D. Recent Administrative Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* B. Account Activity */}
        <section className="lg:col-span-6 bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#E1E8E2] pb-3">
            <div>
              <h2 className="text-base font-bold text-[#202B25]">B. Account Activity</h2>
              <p className="text-xs text-[#647067]">
                Recently registered accounts and recent account status/role updates
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('users')}
              className="text-xs font-semibold text-[#245D43] hover:underline cursor-pointer"
            >
              View Directory
            </button>
          </div>

          <div className="space-y-2.5">
            {recentRegistrations.slice(0, 4).map((u) => (
              <div
                key={u.id}
                className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] text-xs"
              >
                <div className="min-w-0">
                  <p className="font-bold text-[#202B25] truncate">{u.name}</p>
                  <p className="text-[#647067] truncate">
                    {u.organization} · {roleShortLabel(u.role)}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono-num text-[#647067] hidden sm:inline">
                    {formatDateShort(u.createdAt)}
                  </span>
                  <StatusBadge status={u.status ?? 'ACTIVE'} />
                </div>
              </div>
            ))}

            {accountActivityLogs.length > 0 && (
              <div className="pt-2 border-t border-[#E1E8E2] space-y-1.5">
                <p className="text-xs font-semibold text-[#647067]">
                  Recent Status, Profile &amp; Role Changes ({users.length} accounts total)
                </p>
                {accountActivityLogs.slice(0, 3).map((ev) => (
                  <p key={ev.id} className="text-xs text-[#202B25] flex items-center justify-between gap-2">
                    <span className="truncate">{ev.details}</span>
                    <span className="font-mono-num text-[#647067] shrink-0">
                      {formatDateShort(ev.createdAt)}
                    </span>
                  </p>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* D. Recent Administrative Activities */}
        <section className="lg:col-span-6 bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#E1E8E2] pb-3">
            <div className="flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-[#245D43]" />
              <div>
                <h2 className="text-base font-bold text-[#202B25]">
                  D. Recent Administrative Activities
                </h2>
                <p className="text-xs text-[#647067]">Account governance &amp; reference updates</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('audit-logs')}
              className="text-xs font-semibold text-[#245D43] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Open Audit Logs</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentAuditLogs.length === 0 ? (
            <p className="text-sm text-[#647067]">No administrative events recorded yet.</p>
          ) : (
            <ul className="divide-y divide-[#E1E8E2]">
              {recentAuditLogs.slice(0, 5).map((log) => (
                <li key={log.id} className="py-2.5 text-xs space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#245D43]">{log.action.replace(/_/g, ' ')}</span>
                    <span className="font-mono-num text-[#647067]">
                      {formatDateTime(log.createdAt)}
                    </span>
                  </div>
                  <p className="text-[#202B25]">{log.details}</p>
                  <p className="text-[#647067]">
                    By {log.actorName} · Ref <span className="font-mono-num">{log.entityRef}</span>
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
