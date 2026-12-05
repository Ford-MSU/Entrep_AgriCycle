import { ArrowRight, FileBarChart2, Layers, MessageSquare, ShieldCheck, Sprout } from 'lucide-react';
import { StatusBadge } from '../StatusBadge';
import { formatDateShort, formatQuantity } from '../../lib/format';
import type { BiomassRecord, Inquiry, ReportRequest, SafeUser } from '../../types/agricycle';
import type { BuyerNavPage } from '../BuyerShell';

interface BuyerDashboardProps {
  user: SafeUser;
  records: BiomassRecord[];
  inquiries: Inquiry[];
  reports: ReportRequest[];
  onNavigate: (page: BuyerNavPage) => void;
  onSelectInquiry: (inquiryId: string) => void;
}

export function BuyerDashboard({
  user,
  records,
  inquiries,
  reports,
  onNavigate,
  onSelectInquiry,
}: BuyerDashboardProps) {
  const totalAvailableMT = records.reduce((sum, r) => sum + r.availableMetricTons, 0);
  const totalListedMT = records.reduce((sum, r) => sum + r.reportedMetricTons, 0);
  const activeInquiries = inquiries.filter(
    (inq) => inq.status === 'SUBMITTED' || inq.status === 'ACCEPTED' || inq.status === 'RESPONDED'
  );

  const recentInquiries = inquiries.slice(0, 4);

  return (
    <div className="space-y-6">
      {/* Primary Buyer Welcome & Action Banner */}
      <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-semibold text-[#245D43]">
            Buyer Portal · {user.organization}
          </p>
          <h2 className="text-2xl font-bold text-[#202B25] tracking-tight">
            Discover Verified Agricultural Biomass Supply
          </h2>
          <p className="text-sm sm:text-base text-[#647067] leading-relaxed">
            Browse LGU-validated biomass availability from local farming cooperatives, submit coordination inquiries directly to the hub, and track responses in real time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('explore')}
            className="h-11 px-5 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <span>Explore Available Biomass</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('map')}
            className="h-11 px-4 rounded-xl border border-[#E1E8E2] bg-[#F7F8F5] hover:bg-[#EFF5EF] text-[#202B25] text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer"
          >
            Open Biomass Map
          </button>
        </div>
      </section>

      {/* 3 Focused Summary Cards (Strictly Scoped to Logged-In Buyer) */}
      <section aria-label="Biomass and inquiry summary" className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-[#647067]">Verified Biomass Available</span>
            <div className="w-9 h-9 rounded-xl bg-[#EFF5EF] text-[#245D43] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
          </div>
          <p className="mt-3 text-2xl sm:text-3xl font-bold text-[#202B25] font-mono-num">
            {totalAvailableMT.toFixed(1)} MT
          </p>
          <p className="mt-1.5 text-xs text-[#647067]">
            Across {records.length} validated listings open for buyer inquiry
          </p>
        </div>

        <div className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-[#647067]">Total Listed Biomass Volume</span>
            <div className="w-9 h-9 rounded-xl bg-[#EFF5EF] text-[#245D43] flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" />
            </div>
          </div>
          <p className="mt-3 text-2xl sm:text-3xl font-bold text-[#202B25] font-mono-num">
            {totalListedMT.toFixed(1)} MT
          </p>
          <p className="mt-1.5 text-xs text-[#647067]">
            Includes internal farm use &amp; reserved portions before net availability
          </p>
        </div>

        <div className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-[#647067]">My Active Inquiries</span>
            <div className="w-9 h-9 rounded-xl bg-[#EFF5EF] text-[#245D43] flex items-center justify-center shrink-0">
              <MessageSquare className="w-5 h-5" />
            </div>
          </div>
          <p className="mt-3 text-2xl sm:text-3xl font-bold text-[#202B25] font-mono-num">
            {activeInquiries.length}
          </p>
          <p className="mt-1.5 text-xs text-[#647067]">
            Your open coordination requests ({inquiries.length} total submitted by you)
          </p>
        </div>
      </section>

      {/* How AgriCycle Works (3-Step Buyer Journey) */}
      <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-5">
          <div>
            <h3 className="text-lg font-bold text-[#202B25]">How AgriCycle Works</h3>
            <p className="text-sm text-[#647067]">
              Three simple steps from discovery to cooperative supply coordination
            </p>
          </div>
          <span className="text-xs text-[#647067]">
            Basic listings &amp; inquiries are free · No automatic purchase obligation
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] space-y-1.5">
            <span className="text-xs font-bold text-[#245D43] font-mono-num">Step 01</span>
            <h4 className="text-base font-semibold text-[#202B25]">Explore available biomass</h4>
            <p className="text-sm text-[#647067]">
              Search validated biomass listings by feedstock type, quantity, condition, and source barangay.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] space-y-1.5">
            <span className="text-xs font-bold text-[#245D43] font-mono-num">Step 02</span>
            <h4 className="text-base font-semibold text-[#202B25]">Send an inquiry to the cooperative</h4>
            <p className="text-sm text-[#647067]">
              Specify your requested volume, intended use, and preferred collection timeline.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] space-y-1.5">
            <span className="text-xs font-bold text-[#245D43] font-mono-num">Step 03</span>
            <h4 className="text-base font-semibold text-[#202B25]">Communicate and track the inquiry</h4>
            <p className="text-sm text-[#647067]">
              Message the cooperative coordinator once accepted and track every status update.
            </p>
          </div>
        </div>
      </section>

      {/* Recent Inquiry Activity + Customized Report Service Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-lg font-bold text-[#202B25]">My Recent Inquiry Activity</h3>
              <p className="text-xs text-[#647067]">
                Latest updates on inquiries submitted under your account
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('inquiries')}
              className="text-sm font-semibold text-[#245D43] hover:underline whitespace-nowrap cursor-pointer"
            >
              View All ({inquiries.length})
            </button>
          </div>

          {recentInquiries.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-10 text-center space-y-3">
              <Sprout className="w-8 h-8 text-[#79A982]" />
              <div>
                <p className="text-sm font-semibold text-[#202B25]">No inquiries submitted yet</p>
                <p className="text-xs text-[#647067] mt-0.5">
                  Explore verified biomass listings to submit your first inquiry.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('explore')}
                className="px-4 py-2 rounded-xl bg-[#245D43] text-white text-xs font-semibold cursor-pointer"
              >
                Explore Available Biomass
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#E1E8E2]">
              {recentInquiries.map((inq) => (
                <div
                  key={inq.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num text-xs font-semibold text-[#245D43]">
                        {inq.id}
                      </span>
                      <StatusBadge status={inq.status} />
                      <span className="text-sm font-semibold text-[#202B25] truncate">
                        {inq.biomassType} — {inq.sourceName}
                      </span>
                    </div>
                    <p className="text-xs text-[#647067]">
                      Requested: <span className="font-semibold text-[#202B25] font-mono-num">{formatQuantity(inq.requestedQuantity, inq.requestedUnit)}</span>
                      <span aria-hidden="true"> · </span>
                      Updated {formatDateShort(inq.updatedAt)}
                      {inq.messages.length > 0 && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span>{inq.messages.length} message{inq.messages.length > 1 ? 's' : ''}</span>
                        </>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectInquiry(inq.id)}
                    className="self-start sm:self-center px-3 py-1.5 rounded-lg border border-[#E1E8E2] hover:bg-[#EFF5EF] hover:border-[#C5DBC8] text-xs font-semibold text-[#245D43] whitespace-nowrap transition-colors cursor-pointer"
                  >
                    Open Inquiry →
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Value-Added Service: Customized Biomass Report */}
        <section className="lg:col-span-5 bg-[#EFF5EF] border border-[#C5DBC8] rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="w-10 h-10 rounded-xl bg-[#245D43] text-white flex items-center justify-center">
              <FileBarChart2 className="w-5 h-5" />
            </div>
            <h3 className="text-lg font-bold text-[#202B25]">
              Need a Customized Biomass Supply Assessment?
            </h3>
            <p className="text-sm text-[#202B25]/85 leading-relaxed">
              Designed for renewable energy developers, processors, investors, and feasibility consultants. Request tailored availability breakdowns, GIS source distribution maps, and data validation assessments prepared by the cooperative.
            </p>
            <p className="text-xs text-[#647067]">
              You currently have <span className="font-semibold text-[#202B25] font-mono-num">{reports.length}</span> report request{reports.length === 1 ? '' : 's'}. Service fees are reviewed and quoted directly by the cooperative.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('request-report')}
              className="h-11 px-4 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer"
            >
              Request a Customized Report
            </button>
            <button
              type="button"
              onClick={() => onNavigate('my-reports')}
              className="h-11 px-4 rounded-xl bg-white border border-[#C5DBC8] hover:bg-white/80 text-[#245D43] text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer"
            >
              View My Reports
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
