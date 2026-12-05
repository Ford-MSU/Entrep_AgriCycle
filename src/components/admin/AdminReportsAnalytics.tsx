import { useMemo } from 'react';
import { BarChart3, Users, Activity, ShieldCheck, CalendarClock } from 'lucide-react';
import { formatDateShort, formatDateTime } from '../../lib/format';
import type {
  AdminOverviewData,
  AuditLogEntry,
  ReferenceDataItem,
  SafeUser,
} from '../../types/agricycle';

interface AdminReportsAnalyticsProps {
  overview: AdminOverviewData;
  users: SafeUser[];
  auditLogs: AuditLogEntry[];
  referenceData: ReferenceDataItem[];
}

export function AdminReportsAnalytics({
  overview,
  users,
  auditLogs,
  referenceData,
}: AdminReportsAnalyticsProps) {
  const { metrics, usersByRole, lastDataUpdateAt } = overview;

  const registrationTimeline = useMemo(() => {
    const groups = new Map<string, number>();
    users.forEach((u) => {
      const label = formatDateShort(u.createdAt);
      groups.set(label, (groups.get(label) ?? 0) + 1);
    });
    return Array.from(groups.entries()).slice(0, 8);
  }, [users]);

  const auditActionSummary = useMemo(() => {
    const counts = new Map<string, number>();
    auditLogs.forEach((log) => {
      counts.set(log.action, (counts.get(log.action) ?? 0) + 1);
    });
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [auditLogs]);

  const activeRefs = referenceData.filter((r) => r.isActive).length;
  const nonValidatedRecords = Math.max(
    0,
    metrics.totalBiomassRecords - metrics.validatedBiomassRecords
  );

  return (
    <div className="space-y-6">
      {/* Header & Reporting Scope */}
      <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#202B25]">
            Platform Administration Reports &amp; Analytics
          </h2>
          <p className="text-sm text-[#647067] mt-0.5">
            System-level user statistics, module adoption counters, and governance activity. Confidential buyer messages, contributor phone numbers, and cooperative service finances are excluded.
          </p>
        </div>
        <div className="px-4 py-2.5 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] text-xs shrink-0">
          <span className="text-[#647067] flex items-center gap-1.5">
            <CalendarClock className="w-3.5 h-3.5 text-[#245D43]" />
            <span>Reporting Snapshot</span>
          </span>
          <span className="font-mono-num font-bold text-[#202B25] block mt-0.5">
            {formatDateTime(lastDataUpdateAt)}
          </span>
        </div>
      </section>

      {/* A. User Statistics */}
      <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 border-b border-[#E1E8E2] pb-3">
          <Users className="w-4 h-4 text-[#245D43]" />
          <h3 className="text-base font-bold text-[#202B25]">A. User Statistics</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
            <span className="text-xs text-[#647067] block">Total Registered Users</span>
            <span className="text-2xl font-bold font-mono-num text-[#202B25]">
              {metrics.totalUsers}
            </span>
          </div>
          <div className="p-4 rounded-xl bg-[#EFF5EF] border border-[#C5DBC8]">
            <span className="text-xs text-[#245D43] font-semibold block">Active Accounts</span>
            <span className="text-2xl font-bold font-mono-num text-[#245D43]">
              {metrics.activeUsers}
            </span>
          </div>
          <div className="p-4 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
            <span className="text-xs text-[#647067] block">Inactive / Deactivated</span>
            <span className="text-2xl font-bold font-mono-num text-[#202B25]">
              {metrics.inactiveUsers}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-2">
          <div className="space-y-2.5">
            <h4 className="text-xs font-bold text-[#647067]">Accounts by Approved Role</h4>
            <div className="overflow-x-auto border border-[#E1E8E2] rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F7F8F5] border-b border-[#E1E8E2] text-[#647067]">
                    <th className="py-2.5 px-3">Role</th>
                    <th className="py-2.5 px-3 text-right">Active</th>
                    <th className="py-2.5 px-3 text-right">Inactive</th>
                    <th className="py-2.5 px-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E1E8E2]">
                  {usersByRole.map((r) => (
                    <tr key={r.role}>
                      <td className="py-2.5 px-3 font-semibold text-[#202B25]">{r.label}</td>
                      <td className="py-2.5 px-3 text-right font-mono-num text-[#245D43] font-semibold">
                        {r.active}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num text-[#647067]">
                        {r.inactive}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-num font-bold text-[#202B25]">
                        {r.total}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-2.5">
            <h4 className="text-xs font-bold text-[#647067]">
              Account Registration Dates (Observed Records)
            </h4>
            <div className="border border-[#E1E8E2] rounded-xl divide-y divide-[#E1E8E2]">
              {registrationTimeline.map(([dateLabel, count]) => (
                <div key={dateLabel} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                  <span className="font-mono-num text-[#202B25]">{dateLabel}</span>
                  <span className="font-mono-num font-semibold text-[#245D43]">
                    {count} account{count === 1 ? '' : 's'} registered
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* B. Platform Usage & D. High-Level Data Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-6 bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-[#E1E8E2] pb-3">
            <BarChart3 className="w-4 h-4 text-[#245D43]" />
            <h3 className="text-base font-bold text-[#202B25]">B. Platform Usage Summary</h3>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
              <span className="text-xs text-[#647067] block">Biomass Records Entered</span>
              <span className="text-2xl font-bold font-mono-num text-[#202B25]">
                {metrics.totalBiomassRecords}
              </span>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
              <span className="text-xs text-[#647067] block">Buyer Inquiries Submitted</span>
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
              <span className="text-xs text-[#647067] block">Institutional Feedback Entries</span>
              <span className="text-2xl font-bold font-mono-num text-[#202B25]">
                {metrics.totalInstitutionalFeedbacks}
              </span>
            </div>
          </div>
        </section>

        <section className="lg:col-span-6 bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-[#E1E8E2] pb-3">
            <ShieldCheck className="w-4 h-4 text-[#245D43]" />
            <h3 className="text-base font-bold text-[#202B25]">D. High-Level Data Overview</h3>
          </div>

          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#EFF5EF] border border-[#C5DBC8]">
              <span className="text-[#202B25] font-medium">Validated Biomass Records</span>
              <span className="font-mono-num font-bold text-[#245D43]">
                {metrics.validatedBiomassRecords}
              </span>
            </div>
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
              <span className="text-[#202B25] font-medium">
                Pending / Returned / Unavailable Records
              </span>
              <span className="font-mono-num font-bold text-[#202B25]">{nonValidatedRecords}</span>
            </div>
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
              <span className="text-[#202B25] font-medium">Active Reference Data Values</span>
              <span className="font-mono-num font-bold text-[#202B25]">
                {activeRefs} / {referenceData.length}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* C. System Activity */}
      <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2 border-b border-[#E1E8E2] pb-3">
          <Activity className="w-4 h-4 text-[#245D43]" />
          <h3 className="text-base font-bold text-[#202B25]">
            C. System Activity &amp; Audit Event Breakdown ({auditLogs.length} total logged events)
          </h3>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {auditActionSummary.map(([action, count]) => (
            <div
              key={action}
              className="p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] flex items-center justify-between gap-2 text-xs"
            >
              <span className="font-semibold text-[#202B25] truncate">
                {action.replace(/_/g, ' ')}
              </span>
              <span className="font-mono-num font-bold text-[#245D43] shrink-0">{count}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
