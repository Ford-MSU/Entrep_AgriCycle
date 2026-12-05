import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Search,
  UserPlus,
  Eye,
  Edit3,
  Power,
  X,
  AlertCircle,
  CheckCircle2,
  ShieldAlert,
} from 'lucide-react';
import { api } from '../../lib/api';
import { formatDateShort, formatDateTime } from '../../lib/format';
import { StatusBadge } from '../StatusBadge';
import type { AccountStatus, AuditLogEntry, SafeUser, UserRole } from '../../types/agricycle';

interface AdminUserManagementProps {
  currentUser: SafeUser;
  users: SafeUser[];
  auditLogs: AuditLogEntry[];
  openAddModalSignal?: number;
  onUserCreated: (user: SafeUser) => void;
  onUserUpdated: (user: SafeUser) => void;
  onRefreshLogs: () => void;
}

const APPROVED_ROLE_OPTIONS: Array<{ value: UserRole; label: string }> = [
  { value: 'ADMIN', label: 'Administrator' },
  { value: 'COORDINATOR', label: 'Cooperative / Biomass Hub Coordinator' },
  { value: 'LGU', label: 'LGU / Institutional User' },
  { value: 'BUYER', label: 'Buyer / Institutional Inquirer' },
];

function roleLabel(role: UserRole): string {
  return APPROVED_ROLE_OPTIONS.find((r) => r.value === role)?.label ?? role;
}

export function AdminUserManagement({
  currentUser,
  users,
  auditLogs,
  openAddModalSignal = 0,
  onUserCreated,
  onUserUpdated,
  onRefreshLogs,
}: AdminUserManagementProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | AccountStatus>('ALL');

  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // View Details Modal
  const [detailUser, setDetailUser] = useState<SafeUser | null>(null);

  // Add User Modal
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addName, setAddName] = useState('');
  const [addEmail, setAddEmail] = useState('');
  const [addPhone, setAddPhone] = useState('');
  const [addOrg, setAddOrg] = useState('');
  const [addDept, setAddDept] = useState('');
  const [addPassword, setAddPassword] = useState('');
  const [addRole, setAddRole] = useState<UserRole>('BUYER');
  const [addStatus, setAddStatus] = useState<AccountStatus>('ACTIVE');
  const [addSubmitting, setAddSubmitting] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  // Edit User Modal
  const [editUser, setEditUser] = useState<SafeUser | null>(null);
  const [editName, setEditName] = useState('');
  const [editOrg, setEditOrg] = useState('');
  const [editDept, setEditDept] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('BUYER');
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Status Toggle Confirmation Modal
  const [statusTarget, setStatusTarget] = useState<SafeUser | null>(null);
  const [statusReason, setStatusReason] = useState('');
  const [statusSubmitting, setStatusSubmitting] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  useEffect(() => {
    if (openAddModalSignal > 0) {
      setAddError(null);
      setAddName('');
      setAddEmail('');
      setAddPhone('');
      setAddOrg('');
      setAddDept('');
      setAddPassword('');
      setAddRole('BUYER');
      setAddStatus('ACTIVE');
      setAddModalOpen(true);
    }
  }, [openAddModalSignal]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      const accountStatus: AccountStatus = u.status ?? 'ACTIVE';
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (statusFilter !== 'ALL' && accountStatus !== statusFilter) return false;
      if (q) {
        const hay = `${u.name} ${u.email} ${u.organization} ${u.department ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [users, searchQuery, roleFilter, statusFilter]);

  const detailUserLogs = useMemo(() => {
    if (!detailUser) return [];
    return auditLogs
      .filter((log) => log.entityRef === detailUser.id || log.actorId === detailUser.id)
      .slice(0, 8);
  }, [detailUser, auditLogs]);

  const openEditModal = (u: SafeUser) => {
    setEditUser(u);
    setEditName(u.name);
    setEditOrg(u.organization);
    setEditDept(u.department ?? '');
    setEditPhone(u.phone ?? '');
    setEditRole(u.role);
    setEditError(null);
  };

  const openStatusModal = (u: SafeUser) => {
    setStatusTarget(u);
    setStatusReason('');
    setStatusError(null);
  };

  const handleAddUser = async (e: FormEvent) => {
    e.preventDefault();
    setAddError(null);
    if (!addName.trim() || !addEmail.trim() || !addOrg.trim() || !addPassword) {
      setAddError('Full name, email address, organization, and initial password are required.');
      return;
    }
    if (addPassword.length < 6) {
      setAddError('Initial password must be at least 6 characters.');
      return;
    }
    setAddSubmitting(true);
    try {
      const { user: created } = await api.createAdminUser({
        actorId: currentUser.id,
        name: addName.trim(),
        email: addEmail.trim(),
        password: addPassword,
        phone: addPhone.trim(),
        organization: addOrg.trim(),
        department: addDept.trim() || undefined,
        role: addRole,
        status: addStatus,
      });
      onUserCreated(created);
      onRefreshLogs();
      setAddModalOpen(false);
      setBanner({
        type: 'success',
        message: `Created ${roleLabel(created.role)} account for ${created.name} (${created.email}).`,
      });
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Unable to create user account.');
    } finally {
      setAddSubmitting(false);
    }
  };

  const handleEditUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!editUser) return;
    setEditError(null);
    if (!editName.trim() || !editOrg.trim()) {
      setEditError('Full name and organization cannot be empty.');
      return;
    }
    if (editUser.id === currentUser.id && editRole !== 'ADMIN') {
      setEditError('You cannot downgrade your own currently signed-in Administrator role.');
      return;
    }

    setEditSubmitting(true);
    try {
      const { user: updated } = await api.updateAdminUser(editUser.id, {
        actorId: currentUser.id,
        name: editName.trim(),
        organization: editOrg.trim(),
        department: editDept.trim(),
        phone: editPhone.trim(),
        role: editRole,
      });
      onUserUpdated(updated);
      onRefreshLogs();
      if (detailUser?.id === updated.id) {
        setDetailUser(updated);
      }
      setEditUser(null);
      setBanner({
        type: 'success',
        message: `Updated account profile and role settings for ${updated.name}.`,
      });
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to update user account.');
    } finally {
      setEditSubmitting(false);
    }
  };

  const handleConfirmStatusChange = async () => {
    if (!statusTarget) return;
    setStatusError(null);
    const currentStatus: AccountStatus = statusTarget.status ?? 'ACTIVE';
    const nextStatus: AccountStatus = currentStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';

    if (statusTarget.id === currentUser.id && nextStatus === 'INACTIVE') {
      setStatusError('You cannot deactivate your own currently signed-in Administrator account.');
      return;
    }

    setStatusSubmitting(true);
    try {
      const { user: updated } = await api.updateAdminUserStatus(statusTarget.id, {
        actorId: currentUser.id,
        status: nextStatus,
        reason: statusReason.trim() || undefined,
      });
      onUserUpdated(updated);
      onRefreshLogs();
      if (detailUser?.id === updated.id) {
        setDetailUser(updated);
      }
      setStatusTarget(null);
      setBanner({
        type: 'success',
        message:
          nextStatus === 'INACTIVE'
            ? `${updated.name} has been deactivated. Portal access is revoked and historical records remain preserved.`
            : `${updated.name} has been reactivated and can now sign in.`,
      });
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Unable to update account status.');
    } finally {
      setStatusSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {banner && (
        <div
          className={`flex items-center justify-between gap-3 p-4 rounded-xl border text-sm ${
            banner.type === 'success'
              ? 'bg-[#EFF5EF] border-[#C5DBC8] text-[#245D43] font-medium'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{banner.message}</span>
          </span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs font-semibold hover:underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Search, Filters & Add CTA */}
      <section className="bg-white border border-[#E1E8E2] rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#202B25]">User Directory &amp; Access Control</h2>
            <p className="text-xs sm:text-sm text-[#647067]">
              Create accounts, assign one of the four approved AgriCycle roles, or activate/deactivate access without deleting historical data.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setAddError(null);
              setAddModalOpen(true);
            }}
            className="h-11 px-4 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-sm font-semibold inline-flex items-center gap-2 shrink-0 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add New User</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1">
          <div className="sm:col-span-6 relative">
            <Search className="w-4 h-4 text-[#647067] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by user name, email, or organization..."
              aria-label="Search users"
              className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25] placeholder:text-[#647067]"
            />
          </div>

          <div className="sm:col-span-3">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'ALL' | UserRole)}
              aria-label="Filter by role"
              className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25] bg-white"
            >
              <option value="ALL">All Roles (4 Approved)</option>
              {APPROVED_ROLE_OPTIONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | AccountStatus)}
              aria-label="Filter by account status"
              className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25] bg-white"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active Accounts</option>
              <option value="INACTIVE">Inactive Accounts</option>
            </select>
          </div>
        </div>
      </section>

      {/* Users Table */}
      <section className="bg-white border border-[#E1E8E2] rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E1E8E2] bg-[#F7F8F5] flex items-center justify-between text-xs font-semibold text-[#647067]">
          <span>
            Showing <strong className="font-mono-num text-[#202B25]">{filteredUsers.length}</strong> of{' '}
            <strong className="font-mono-num text-[#202B25]">{users.length}</strong> registered accounts
          </span>
          {(searchQuery || roleFilter !== 'ALL' || statusFilter !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setRoleFilter('ALL');
                setStatusFilter('ALL');
              }}
              className="text-[#245D43] hover:underline cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>

        {filteredUsers.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#647067]">
            No registered accounts match your current search or filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E1E8E2] text-xs font-semibold text-[#647067] bg-[#F7F8F5]/60">
                  <th className="py-3 px-4">User Name</th>
                  <th className="py-3 px-4">Email Address</th>
                  <th className="py-3 px-4">Organization</th>
                  <th className="py-3 px-4">Assigned Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Date Created</th>
                  <th className="py-3 px-4">Last Login</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E1E8E2]">
                {filteredUsers.map((u) => {
                  const accountStatus: AccountStatus = u.status ?? 'ACTIVE';
                  const isSelf = u.id === currentUser.id;
                  return (
                    <tr key={u.id} className="hover:bg-[#F7F8F5]/60 transition-colors">
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-[#202B25]">
                          {u.name}
                          {isSelf && (
                            <span className="ml-1.5 text-[11px] font-semibold text-[#245D43]">
                              (You)
                            </span>
                          )}
                        </p>
                        {u.department && (
                          <p className="text-xs text-[#647067]">{u.department}</p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#202B25]">{u.email}</td>
                      <td className="py-3.5 px-4 text-xs text-[#202B25]">{u.organization}</td>
                      <td className="py-3.5 px-4 text-xs font-medium text-[#245D43]">
                        {roleLabel(u.role)}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={accountStatus} />
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#647067] font-mono-num whitespace-nowrap">
                        {formatDateShort(u.createdAt)}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#647067] font-mono-num whitespace-nowrap">
                        {u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Never signed in'}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailUser(u)}
                            className="px-2.5 py-1.5 rounded-lg border border-[#E1E8E2] bg-white hover:bg-[#F7F8F5] text-xs font-semibold text-[#202B25] inline-flex items-center gap-1 cursor-pointer"
                            title="View account details"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#245D43]" />
                            <span>View</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(u)}
                            className="px-2.5 py-1.5 rounded-lg border border-[#E1E8E2] bg-white hover:bg-[#F7F8F5] text-xs font-semibold text-[#202B25] inline-flex items-center gap-1 cursor-pointer"
                            title="Edit profile or role"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-[#245D43]" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            disabled={isSelf && accountStatus === 'ACTIVE'}
                            onClick={() => openStatusModal(u)}
                            className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                              accountStatus === 'ACTIVE'
                                ? 'border-red-200 bg-red-50/70 hover:bg-red-100 text-red-700'
                                : 'border-[#C5DBC8] bg-[#EFF5EF] hover:bg-[#E1EDE2] text-[#245D43]'
                            }`}
                            title={
                              isSelf
                                ? 'You cannot deactivate your own active session'
                                : accountStatus === 'ACTIVE'
                                  ? 'Deactivate account'
                                  : 'Reactivate account'
                            }
                          >
                            <Power className="w-3.5 h-3.5" />
                            <span>{accountStatus === 'ACTIVE' ? 'Deactivate' : 'Activate'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* User Account Details Modal */}
      {detailUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
          <div className="bg-white border border-[#E1E8E2] rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-[#E1E8E2] pb-3">
              <div>
                <h3 className="text-lg font-bold text-[#202B25]">User Account Details</h3>
                <p className="text-xs text-[#647067] font-mono-num">Account ID: {detailUser.id}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailUser(null)}
                aria-label="Close user details"
                className="p-1.5 rounded-lg text-[#647067] hover:bg-[#F7F8F5] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
                <span className="text-xs text-[#647067] block">Full Name</span>
                <span className="font-semibold text-[#202B25]">{detailUser.name}</span>
              </div>
              <div className="p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
                <span className="text-xs text-[#647067] block">Account Status</span>
                <div className="mt-0.5">
                  <StatusBadge status={detailUser.status ?? 'ACTIVE'} />
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
                <span className="text-xs text-[#647067] block">Email Address</span>
                <span className="font-medium text-[#202B25]">{detailUser.email}</span>
              </div>
              <div className="p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
                <span className="text-xs text-[#647067] block">Contact Number</span>
                <span className="font-medium text-[#202B25]">{detailUser.phone || 'Not provided'}</span>
              </div>
              <div className="p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
                <span className="text-xs text-[#647067] block">Organization</span>
                <span className="font-medium text-[#202B25]">{detailUser.organization}</span>
              </div>
              <div className="p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
                <span className="text-xs text-[#647067] block">Department / Office</span>
                <span className="font-medium text-[#202B25]">
                  {detailUser.department || 'Not specified'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
                <span className="text-xs text-[#647067] block">Assigned Role</span>
                <span className="font-semibold text-[#245D43]">{roleLabel(detailUser.role)}</span>
              </div>
              <div className="p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
                <span className="text-xs text-[#647067] block">Created &amp; Last Login</span>
                <span className="text-xs text-[#202B25] font-mono-num block">
                  Created {formatDateShort(detailUser.createdAt)}
                </span>
                <span className="text-xs text-[#647067] font-mono-num block">
                  Last Login:{' '}
                  {detailUser.lastLoginAt ? formatDateTime(detailUser.lastLoginAt) : 'Never signed in'}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold text-[#647067]">
                Account Audit History ({detailUserLogs.length})
              </h4>
              {detailUserLogs.length === 0 ? (
                <p className="text-xs text-[#647067] p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
                  No recent audit events recorded for this account.
                </p>
              ) : (
                <ul className="divide-y divide-[#E1E8E2] border border-[#E1E8E2] rounded-xl overflow-hidden">
                  {detailUserLogs.map((ev) => (
                    <li key={ev.id} className="p-3 text-xs space-y-0.5 bg-white">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#245D43]">{ev.action.replace(/_/g, ' ')}</span>
                        <span className="font-mono-num text-[#647067]">
                          {formatDateTime(ev.createdAt)}
                        </span>
                      </div>
                      <p className="text-[#202B25]">{ev.details}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E1E8E2]">
              <button
                type="button"
                onClick={() => {
                  const target = detailUser;
                  setDetailUser(null);
                  openEditModal(target);
                }}
                className="h-10 px-4 rounded-xl border border-[#E1E8E2] text-sm font-semibold text-[#202B25] hover:bg-[#F7F8F5] cursor-pointer"
              >
                Edit Profile / Role
              </button>
              <button
                type="button"
                onClick={() => setDetailUser(null)}
                className="h-10 px-4 rounded-xl bg-[#245D43] text-white text-sm font-semibold hover:bg-[#1D4C37] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add New User Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
          <form
            onSubmit={handleAddUser}
            className="bg-white border border-[#E1E8E2] rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E1E8E2] pb-3">
              <div>
                <h3 className="text-lg font-bold text-[#202B25]">Add New User Account</h3>
                <p className="text-xs text-[#647067]">
                  Assign one of the four approved AgriCycle roles. Passwords are stored securely hashed.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                aria-label="Close add user modal"
                className="p-1.5 rounded-lg text-[#647067] hover:bg-[#F7F8F5] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {addError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{addError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label htmlFor="add-name" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Full Name *
                </label>
                <input
                  id="add-name"
                  type="text"
                  required
                  value={addName}
                  onChange={(e) => setAddName(e.target.value)}
                  placeholder="e.g., Engr. Paolo Navarro"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
                />
              </div>

              <div>
                <label htmlFor="add-email" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Email Address *
                </label>
                <input
                  id="add-email"
                  type="email"
                  required
                  value={addEmail}
                  onChange={(e) => setAddEmail(e.target.value)}
                  placeholder="user@organization.ph"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
                />
              </div>

              <div>
                <label htmlFor="add-phone" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Contact Number
                </label>
                <input
                  id="add-phone"
                  type="tel"
                  value={addPhone}
                  onChange={(e) => setAddPhone(e.target.value)}
                  placeholder="+63 917 555 0199"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
                />
              </div>

              <div>
                <label htmlFor="add-org" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Organization *
                </label>
                <input
                  id="add-org"
                  type="text"
                  required
                  value={addOrg}
                  onChange={(e) => setAddOrg(e.target.value)}
                  placeholder="Organization or LGU office"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
                />
              </div>

              <div>
                <label htmlFor="add-dept" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Department / Office
                </label>
                <input
                  id="add-dept"
                  type="text"
                  value={addDept}
                  onChange={(e) => setAddDept(e.target.value)}
                  placeholder="Optional division or unit"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
                />
              </div>

              <div>
                <label htmlFor="add-role" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Assigned Role *
                </label>
                <select
                  id="add-role"
                  value={addRole}
                  onChange={(e) => setAddRole(e.target.value as UserRole)}
                  className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25] bg-white"
                >
                  {APPROVED_ROLE_OPTIONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="add-status" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Initial Account Status
                </label>
                <select
                  id="add-status"
                  value={addStatus}
                  onChange={(e) => setAddStatus(e.target.value as AccountStatus)}
                  className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25] bg-white"
                >
                  <option value="ACTIVE">Active (Permitted to sign in)</option>
                  <option value="INACTIVE">Inactive (Pending activation)</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="add-password" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Initial Password * (minimum 6 characters)
                </label>
                <input
                  id="add-password"
                  type="password"
                  required
                  minLength={6}
                  value={addPassword}
                  onChange={(e) => setAddPassword(e.target.value)}
                  placeholder="Enter initial password"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E1E8E2]">
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="h-11 px-4 rounded-xl border border-[#E1E8E2] text-sm font-semibold text-[#202B25] hover:bg-[#F7F8F5] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={addSubmitting}
                className="h-11 px-5 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
              >
                {addSubmitting ? 'Creating...' : 'Create User Account'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit User Modal */}
      {editUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
          <form
            onSubmit={handleEditUser}
            className="bg-white border border-[#E1E8E2] rounded-2xl max-w-lg w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#E1E8E2] pb-3">
              <div>
                <h3 className="text-lg font-bold text-[#202B25]">Edit User Profile &amp; Role</h3>
                <p className="text-xs text-[#647067]">{editUser.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditUser(null)}
                aria-label="Close edit user modal"
                className="p-1.5 rounded-lg text-[#647067] hover:bg-[#F7F8F5] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{editError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label htmlFor="edit-name" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Full Name *
                </label>
                <input
                  id="edit-name"
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
                />
              </div>

              <div>
                <label htmlFor="edit-org" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Organization *
                </label>
                <input
                  id="edit-org"
                  type="text"
                  required
                  value={editOrg}
                  onChange={(e) => setEditOrg(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
                />
              </div>

              <div>
                <label htmlFor="edit-dept" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Department / Office
                </label>
                <input
                  id="edit-dept"
                  type="text"
                  value={editDept}
                  onChange={(e) => setEditDept(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
                />
              </div>

              <div>
                <label htmlFor="edit-phone" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Contact Number
                </label>
                <input
                  id="edit-phone"
                  type="tel"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
                />
              </div>

              <div>
                <label htmlFor="edit-role" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Assigned Role
                </label>
                <select
                  id="edit-role"
                  value={editRole}
                  disabled={editUser.id === currentUser.id}
                  onChange={(e) => setEditRole(e.target.value as UserRole)}
                  className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25] bg-white disabled:bg-[#F7F8F5]"
                >
                  {APPROVED_ROLE_OPTIONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
                {editUser.id === currentUser.id && (
                  <p className="text-[11px] text-[#647067] mt-1">
                    Active Administrator self-role cannot be downgraded.
                  </p>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E1E8E2]">
              <button
                type="button"
                onClick={() => setEditUser(null)}
                className="h-11 px-4 rounded-xl border border-[#E1E8E2] text-sm font-semibold text-[#202B25] hover:bg-[#F7F8F5] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={editSubmitting}
                className="h-11 px-5 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
              >
                {editSubmitting ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Activate / Deactivate Confirmation Modal */}
      {statusTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
          <div className="bg-white border border-[#E1E8E2] rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ShieldAlert
                  className={`w-5 h-5 shrink-0 ${
                    (statusTarget.status ?? 'ACTIVE') === 'ACTIVE'
                      ? 'text-red-700'
                      : 'text-[#245D43]'
                  }`}
                />
                <h3 className="text-lg font-bold text-[#202B25]">
                  {(statusTarget.status ?? 'ACTIVE') === 'ACTIVE'
                    ? 'Deactivate User Account?'
                    : 'Activate User Account?'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setStatusTarget(null)}
                aria-label="Close status confirmation"
                className="p-1.5 rounded-lg text-[#647067] hover:bg-[#F7F8F5] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {statusError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                {statusError}
              </div>
            )}

            {(statusTarget.status ?? 'ACTIVE') === 'ACTIVE' ? (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-950 space-y-1.5">
                <p>
                  Deactivating <strong>{statusTarget.name}</strong> ({statusTarget.email}) will immediately revoke their portal sign-in and block all protected actions.
                </p>
                <p>
                  <strong>Historical Records Preserved:</strong> Existing biomass records, inquiries, institutional feedback, and report requests associated with this account will NOT be deleted.
                </p>
              </div>
            ) : (
              <p className="text-sm text-[#647067]">
                Reactivating <strong>{statusTarget.name}</strong> ({roleLabel(statusTarget.role)}) restores their sign-in access under their assigned role.
              </p>
            )}

            <div>
              <label htmlFor="status-reason" className="block text-xs font-semibold text-[#202B25] mb-1">
                Administrative Note (recorded in Audit Logs)
              </label>
              <input
                id="status-reason"
                type="text"
                value={statusReason}
                onChange={(e) => setStatusReason(e.target.value)}
                placeholder="Optional reason for status update..."
                className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStatusTarget(null)}
                className="h-10 px-4 rounded-xl border border-[#E1E8E2] text-sm font-semibold text-[#202B25] hover:bg-[#F7F8F5] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={statusSubmitting}
                onClick={handleConfirmStatusChange}
                className={`h-10 px-4 rounded-xl text-white text-sm font-semibold cursor-pointer disabled:opacity-60 ${
                  (statusTarget.status ?? 'ACTIVE') === 'ACTIVE'
                    ? 'bg-red-700 hover:bg-red-800'
                    : 'bg-[#245D43] hover:bg-[#1D4C37]'
                }`}
              >
                {statusSubmitting
                  ? 'Updating...'
                  : (statusTarget.status ?? 'ACTIVE') === 'ACTIVE'
                    ? 'Confirm Deactivation'
                    : 'Confirm Activation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
