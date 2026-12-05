import { ShieldCheck, Info, ArrowRight } from 'lucide-react';
import type { AdminOverviewData } from '../../types/agricycle';
import type { AdminNavPage } from './AdminShell';

interface AdminRoleAccessProps {
  overview: AdminOverviewData;
  onNavigateUsers: (page: AdminNavPage) => void;
}

const ROLE_DEFINITIONS = [
  {
    role: 'ADMIN' as const,
    name: 'Administrator',
    scope: 'Platform Governance & Access Control',
    permissions: [
      'Manage user accounts (create, edit, activate, deactivate)',
      'Assign one of the four approved platform roles',
      'Manage standardized Reference Data values',
      'View system-wide Audit Logs & administrative notifications',
      'Monitor high-level platform usage summaries',
    ],
    restrictions:
      'Does not manage daily biomass inventory, validate records, read private buyer chats, or record cooperative service fees/expenses.',
  },
  {
    role: 'COORDINATOR' as const,
    name: 'Cooperative / Biomass Hub Coordinator',
    scope: 'Primary Business & Biomass Hub Operator',
    permissions: [
      'Register contributor sources & add biomass records',
      'Validate, return, reject, or update biomass availability',
      'Create information-level aggregation groups',
      'Respond to buyer inquiries & coordinate physical biomass services',
      'Prepare customized biomass reports & review LGU feedback',
    ],
    restrictions:
      'Cannot alter system-wide user roles, deactivate accounts, or modify global Reference Data.',
  },
  {
    role: 'LGU' as const,
    name: 'LGU / Institutional User',
    scope: 'Institutional Viewer & Planning Partner',
    permissions: [
      'View authorized non-draft biomass records & record details',
      'View read-only aggregation hubs & GIS biomass maps',
      'View institutional planning reports & export PDF summaries',
      'Submit institutional observations & data feedback to Cooperative',
      'Request customized biomass planning reports',
    ],
    restrictions:
      'Read-only on official records; cannot edit/validate records or view private buyer inquiries and cooperative internal expenses.',
  },
  {
    role: 'BUYER' as const,
    name: 'Buyer / Institutional Inquirer',
    scope: 'Platform Customer & Feedstock Seeker',
    permissions: [
      'View approved (Verified + Market-available) biomass listings',
      'Explore authorized GIS biomass locations across Butuan City',
      'Submit and withdraw biomass coordination inquiries',
      'Communicate directly with the Cooperative Coordinator',
      'Request and track customized supply assessment reports',
    ],
    restrictions:
      'Cannot view internal-only/unverified records, other buyers’ inquiries, or administrative logs.',
  },
];

export function AdminRoleAccess({ overview, onNavigateUsers }: AdminRoleAccessProps) {
  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#202B25]">Role &amp; Access Overview</h2>
          <p className="text-sm text-[#647067] mt-0.5">
            AgriCycle enforces exactly four approved roles on both the server API and user interface.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigateUsers('users')}
          className="h-11 px-4 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-sm font-semibold inline-flex items-center gap-2 shrink-0 cursor-pointer"
        >
          <span>Assign Roles in User Management</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      <div className="bg-[#EFF5EF] border border-[#C5DBC8] rounded-xl p-4 flex items-start gap-3">
        <Info className="w-4 h-4 text-[#245D43] shrink-0 mt-0.5" />
        <p className="text-xs sm:text-sm text-[#202B25]">
          <strong>Separation of Responsibilities:</strong> Ordinary users cannot change their own roles, and deactivated accounts are blocked at login and across protected endpoints. Administrators govern platform access without taking over Cooperative business operations.
        </p>
      </div>

      {/* Role Permissions Matrix */}
      <section className="bg-white border border-[#E1E8E2] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E1E8E2] bg-[#F7F8F5] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#245D43]" />
          <h3 className="text-sm font-bold text-[#202B25]">
            Approved Platform Roles &amp; Permission Matrix
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E1E8E2] text-xs font-semibold text-[#647067] bg-[#F7F8F5]/60">
                <th className="py-3 px-4 w-56">Approved Role</th>
                <th className="py-3 px-4 w-36 text-center">Registered Users</th>
                <th className="py-3 px-4">Authorized Permissions</th>
                <th className="py-3 px-4 w-72">Access Boundaries</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E1E8E2]">
              {ROLE_DEFINITIONS.map((def) => {
                const counts = overview.usersByRole.find((r) => r.role === def.role);
                return (
                  <tr key={def.role} className="align-top hover:bg-[#F7F8F5]/50">
                    <td className="py-4 px-4">
                      <p className="font-bold text-[#202B25]">{def.name}</p>
                      <p className="text-xs text-[#245D43] font-medium mt-0.5">{def.scope}</p>
                    </td>
                    <td className="py-4 px-4 text-center">
                      <span className="font-mono-num text-base font-bold text-[#202B25] block">
                        {counts?.total ?? 0}
                      </span>
                      <span className="font-mono-num text-xs text-[#647067]">
                        {counts?.active ?? 0} active
                      </span>
                    </td>
                    <td className="py-4 px-4">
                      <ul className="space-y-1 text-xs sm:text-sm text-[#202B25] list-disc list-inside">
                        {def.permissions.map((perm) => (
                          <li key={perm}>{perm}</li>
                        ))}
                      </ul>
                    </td>
                    <td className="py-4 px-4 text-xs text-[#647067] leading-relaxed">
                      {def.restrictions}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
