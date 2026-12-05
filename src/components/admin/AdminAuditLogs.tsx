import { useMemo, useState } from 'react';
import { ClipboardList, Download, Eye, Search, X } from 'lucide-react';
import { formatDateTime } from '../../lib/format';
import type { AuditLogEntry, SafeUser, UserRole } from '../../types/agricycle';

interface AdminAuditLogsProps {
  logs: AuditLogEntry[];
  users: SafeUser[];
}

export function AdminAuditLogs({ logs, users }: AdminAuditLogsProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [userFilter, setUserFilter] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole | 'SYSTEM'>('ALL');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [entityFilter, setEntityFilter] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selectedLog, setSelectedLog] = useState<AuditLogEntry | null>(null);

  const uniqueActions = useMemo(
    () => Array.from(new Set(logs.map((l) => l.action))).sort(),
    [logs]
  );
  const uniqueEntities = useMemo(
    () => Array.from(new Set(logs.map((l) => l.entityType))).sort(),
    [logs]
  );

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((log) => {
      if (userFilter !== 'ALL' && log.actorId !== userFilter) return false;
      if (roleFilter !== 'ALL' && log.actorRole !== roleFilter) return false;
      if (actionFilter !== 'ALL' && log.action !== actionFilter) return false;
      if (entityFilter !== 'ALL' && log.entityType !== entityFilter) return false;

      if (dateFrom) {
        const startMs = new Date(`${dateFrom}T00:00:00`).getTime();
        if (new Date(log.createdAt).getTime() < startMs) return false;
      }
      if (dateTo) {
        const endMs = new Date(`${dateTo}T23:59:59.999`).getTime();
        if (new Date(log.createdAt).getTime() > endMs) return false;
      }

      if (q) {
        const hay = `${log.id} ${log.actorName} ${log.action} ${log.entityType} ${log.entityRef} ${log.details}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [logs, searchQuery, userFilter, roleFilter, actionFilter, entityFilter, dateFrom, dateTo]);

  const hasFilters =
    Boolean(searchQuery) ||
    userFilter !== 'ALL' ||
    roleFilter !== 'ALL' ||
    actionFilter !== 'ALL' ||
    entityFilter !== 'ALL' ||
    Boolean(dateFrom) ||
    Boolean(dateTo);

  const handleExportCsv = () => {
    const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const headers = [
      'Audit ID',
      'Date & Time',
      'Actor Name',
      'Actor Role',
      'Action',
      'Entity Type',
      'Record Reference',
      'Details',
    ];
    const rows = filteredLogs.map((log) =>
      [
        log.id,
        log.createdAt,
        log.actorName,
        log.actorRole,
        log.action,
        log.entityType,
        log.entityRef,
        log.details,
      ]
        .map((v) => escapeCsv(String(v ?? '')))
        .join(',')
    );
    const csv = [headers.map(escapeCsv).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `agricycle-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header & Filters */}
      <section className="bg-white border border-[#E1E8E2] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ClipboardList className="w-5 h-5 text-[#245D43] shrink-0" />
            <div>
              <h2 className="text-lg font-bold text-[#202B25]">System Audit Logs</h2>
              <p className="text-xs sm:text-sm text-[#647067]">
                Traceable record of sign-ins, account changes, role assignments, reference updates, and blocked access attempts. Passwords and private chats are never logged.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredLogs.length === 0}
            className="h-10 px-4 rounded-xl border border-[#E1E8E2] bg-white hover:bg-[#F7F8F5] disabled:opacity-50 text-xs sm:text-sm font-semibold text-[#202B25] inline-flex items-center gap-2 shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#245D43]" />
            <span>Export CSV</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 text-[#647067] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search actor, ref ID, or details..."
              aria-label="Search audit logs"
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
            />
          </div>

          <select
            value={userFilter}
            onChange={(e) => setUserFilter(e.target.value)}
            aria-label="Filter logs by user"
            className="h-10 px-3 rounded-xl border border-[#E1E8E2] text-xs sm:text-sm text-[#202B25] bg-white"
          >
            <option value="ALL">All Users</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as 'ALL' | UserRole | 'SYSTEM')}
            aria-label="Filter logs by role"
            className="h-10 px-3 rounded-xl border border-[#E1E8E2] text-xs sm:text-sm text-[#202B25] bg-white"
          >
            <option value="ALL">All Roles</option>
            <option value="ADMIN">Administrator</option>
            <option value="COORDINATOR">Coordinator</option>
            <option value="LGU">LGU</option>
            <option value="BUYER">Buyer</option>
            <option value="SYSTEM">System</option>
          </select>

          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            aria-label="Filter logs by action"
            className="h-10 px-3 rounded-xl border border-[#E1E8E2] text-xs sm:text-sm text-[#202B25] bg-white"
          >
            <option value="ALL">All Actions</option>
            {uniqueActions.map((act) => (
              <option key={act} value={act}>
                {act.replace(/_/g, ' ')}
              </option>
            ))}
          </select>

          <select
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value)}
            aria-label="Filter logs by entity type"
            className="h-10 px-3 rounded-xl border border-[#E1E8E2] text-xs sm:text-sm text-[#202B25] bg-white"
          >
            <option value="ALL">All Entity Types</option>
            {uniqueEntities.map((ent) => (
              <option key={ent} value={ent}>
                {ent}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label htmlFor="audit-from" className="text-[#647067] font-semibold">
              From:
            </label>
            <input
              id="audit-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="h-9 px-2.5 rounded-lg border border-[#E1E8E2] text-xs text-[#202B25]"
            />
            <label htmlFor="audit-to" className="text-[#647067] font-semibold ml-1">
              To:
            </label>
            <input
              id="audit-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="h-9 px-2.5 rounded-lg border border-[#E1E8E2] text-xs text-[#202B25]"
            />
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setUserFilter('ALL');
                setRoleFilter('ALL');
                setActionFilter('ALL');
                setEntityFilter('ALL');
                setDateFrom('');
                setDateTo('');
              }}
              className="text-xs font-semibold text-[#245D43] hover:underline cursor-pointer"
            >
              Clear all filters
            </button>
          )}
        </div>
      </section>

      {/* Audit Logs Table */}
      <section className="bg-white border border-[#E1E8E2] rounded-2xl overflow-hidden">
        <div className="px-5 py-3 border-b border-[#E1E8E2] bg-[#F7F8F5] text-xs font-semibold text-[#647067]">
          Showing <strong className="font-mono-num text-[#202B25]">{filteredLogs.length}</strong> of{' '}
          <strong className="font-mono-num text-[#202B25]">{logs.length}</strong> recorded events
        </div>

        {filteredLogs.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#647067]">
            No audit log entries match the selected filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E1E8E2] text-xs font-semibold text-[#647067] bg-[#F7F8F5]/60">
                  <th className="py-3 px-4">Date &amp; Time</th>
                  <th className="py-3 px-4">User / Actor</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Entity Type</th>
                  <th className="py-3 px-4">Record Reference</th>
                  <th className="py-3 px-4">Details</th>
                  <th className="py-3 px-4 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E1E8E2]">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#F7F8F5]/50">
                    <td className="py-3 px-4 text-xs font-mono-num text-[#647067] whitespace-nowrap">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold text-[#202B25]">
                      {log.actorName}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#647067]">{log.actorRole}</td>
                    <td className="py-3 px-4 text-xs font-bold">
                      <span
                        className={
                          log.action === 'UNAUTHORIZED_ACTION' || log.action === 'LOGIN_FAILED'
                            ? 'text-red-700'
                            : 'text-[#245D43]'
                        }
                      >
                        {log.action.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#202B25]">{log.entityType}</td>
                    <td className="py-3 px-4 text-xs font-mono-num text-[#647067]">
                      {log.entityRef}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#202B25] max-w-xs truncate">
                      {log.details}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedLog(log)}
                        className="px-2.5 py-1.5 rounded-lg border border-[#E1E8E2] bg-white hover:bg-[#F7F8F5] text-xs font-semibold text-[#202B25] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#245D43]" />
                        <span>View</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Log Detail Modal */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
          <div className="bg-white border border-[#E1E8E2] rounded-2xl max-w-lg w-full p-6 space-y-4">
            <div className="flex items-start justify-between border-b border-[#E1E8E2] pb-3">
              <div>
                <h3 className="text-lg font-bold text-[#202B25]">Audit Event Inspection</h3>
                <p className="text-xs text-[#647067] font-mono-num">{selectedLog.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                aria-label="Close audit detail modal"
                className="p-1.5 rounded-lg text-[#647067] hover:bg-[#F7F8F5] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
                <span className="text-[#647067] block">Timestamp</span>
                <span className="font-mono-num font-semibold text-[#202B25]">
                  {formatDateTime(selectedLog.createdAt)}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
                <span className="text-[#647067] block">Action</span>
                <span className="font-bold text-[#245D43]">
                  {selectedLog.action.replace(/_/g, ' ')}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
                <span className="text-[#647067] block">Actor</span>
                <span className="font-semibold text-[#202B25]">{selectedLog.actorName}</span>
                <span className="text-[#647067] block font-mono-num">{selectedLog.actorId}</span>
              </div>
              <div className="p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
                <span className="text-[#647067] block">Actor Role</span>
                <span className="font-semibold text-[#202B25]">{selectedLog.actorRole}</span>
              </div>
              <div className="p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
                <span className="text-[#647067] block">Entity Type</span>
                <span className="font-semibold text-[#202B25]">{selectedLog.entityType}</span>
              </div>
              <div className="p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
                <span className="text-[#647067] block">Record Reference</span>
                <span className="font-mono-num font-semibold text-[#202B25]">
                  {selectedLog.entityRef}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#EFF5EF] border border-[#C5DBC8] text-sm text-[#202B25]">
              <span className="text-xs font-bold text-[#245D43] block mb-1">Event Summary</span>
              <p>{selectedLog.details}</p>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="h-10 px-4 rounded-xl bg-[#245D43] text-white text-sm font-semibold hover:bg-[#1D4C37] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
