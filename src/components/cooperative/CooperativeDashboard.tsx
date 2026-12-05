import {
  ShieldCheck,
  Database,
  MessageSquare,
  AlertCircle,
  FileBarChart2,
  ArrowRight,
  Truck,
} from 'lucide-react';
import { StatusBadge } from '../StatusBadge';
import { formatDateShort, formatQuantity } from '../../lib/format';
import type {
  BiomassRecord,
  Inquiry,
  ReportRequest,
  ServiceCoordinationRecord,
} from '../../types/agricycle';
import type { CoopNavPage } from './CooperativeShell';

interface CooperativeDashboardProps {
  records: BiomassRecord[];
  inquiries: Inquiry[];
  services: ServiceCoordinationRecord[];
  reports: ReportRequest[];
  onNavigate: (page: CoopNavPage) => void;
  onOpenRecord: (recordId: string) => void;
  onOpenInquiry: (inquiryId: string) => void;
}

function toMT(qty: number, unit: string): number {
  const lower = unit.toLowerCase();
  if (lower.includes('mt') || lower.includes('metric ton')) return qty;
  if (lower.includes('50kg') || lower.includes('bag')) return (qty * 50) / 1000;
  if (lower.includes('kg') || lower.includes('kilogram')) return qty / 1000;
  return qty;
}

export function CooperativeDashboard({
  records,
  inquiries,
  services,
  reports,
  onNavigate,
  onOpenRecord,
  onOpenInquiry,
}: CooperativeDashboardProps) {
  // Exclude digital aggregation groups from base totals to prevent double-counting member records
  const baseRecords = records.filter((r) => !r.isAggregationGroup && r.status !== 'DRAFT');
  const validatedBase = baseRecords.filter((r) => r.status === 'VALIDATED');

  const verifiedAvailableMT = validatedBase.reduce((s, r) => s + r.availableMetricTons, 0);
  const totalReportedMT = baseRecords.reduce((s, r) => s + r.reportedMetricTons, 0);
  const totalInternalMT = baseRecords.reduce(
    (s, r) => s + toMT(r.internalUseQuantity, r.unit),
    0
  );
  const totalReservedMT = baseRecords.reduce(
    (s, r) => s + toMT(r.reservedQuantity, r.unit),
    0
  );
  const totalRemainingMT = Math.max(0, totalReportedMT - totalInternalMT - totalReservedMT);

  const pendingValidationRecords = records.filter(
    (r) => r.status === 'SUBMITTED' || r.status === 'UNDER_REVIEW'
  );
  const needsUpdateRecords = records.filter(
    (r) => r.status === 'RETURNED' || r.status === 'STALE'
  );
  const newInquiries = inquiries.filter((i) => i.status === 'SUBMITTED');
  const pendingReports = reports.filter(
    (r) => r.status === 'SUBMITTED' || r.status === 'UNDER_REVIEW' || r.status === 'IN_PREPARATION'
  );
  const activeServices = services.filter(
    (s) =>
      s.status === 'AWAITING_BUYER_APPROVAL' ||
      s.status === 'FOR_COORDINATION' ||
      s.status === 'CONFIRMED' ||
      s.status === 'SCHEDULED' ||
      s.status === 'IN_PROGRESS'
  );

  // Top sources aggregated across base records
  const sourceTotalsMap = new Map<
    string,
    { sourceName: string; sourceType: string; barangay: string; reportedMT: number; availableMT: number; count: number }
  >();
  baseRecords.forEach((r) => {
    const existing = sourceTotalsMap.get(r.sourceName) ?? {
      sourceName: r.sourceName,
      sourceType: r.sourceType,
      barangay: r.barangay,
      reportedMT: 0,
      availableMT: 0,
      count: 0,
    };
    existing.reportedMT += r.reportedMetricTons;
    existing.availableMT += r.status === 'VALIDATED' ? r.availableMetricTons : 0;
    existing.count += 1;
    sourceTotalsMap.set(r.sourceName, existing);
  });

  const topSources = Array.from(sourceTotalsMap.values())
    .sort((a, b) => b.reportedMT - a.reportedMT)
    .slice(0, 5);

  const availPct = totalReportedMT > 0 ? Math.round((totalRemainingMT / totalReportedMT) * 100) : 0;
  const internalPct = totalReportedMT > 0 ? Math.round((totalInternalMT / totalReportedMT) * 100) : 0;
  const reservedPct = totalReportedMT > 0 ? Math.max(0, 100 - availPct - internalPct) : 0;

  return (
    <div className="space-y-6">
      {/* 5 Focused Summary Cards */}
      <section aria-label="Cooperative key metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="bg-white border border-[#E1E8E2] rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#647067]">Verified Available Biomass</span>
            <ShieldCheck className="w-4 h-4 text-[#245D43] shrink-0" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-[#245D43] font-mono-num">
            {verifiedAvailableMT.toFixed(1)} MT
          </p>
          <p className="mt-1 text-xs text-[#647067]">
            Net available across {validatedBase.length} verified records
          </p>
        </div>

        <div className="bg-white border border-[#E1E8E2] rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#647067]">Total Reported Volume</span>
            <Database className="w-4 h-4 text-[#245D43] shrink-0" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-[#202B25] font-mono-num">
            {totalReportedMT.toFixed(1)} MT
          </p>
          <p className="mt-1 text-xs text-[#647067]">
            Gross contributor volume ({baseRecords.length} records)
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('inquiries')}
          className="bg-white border border-[#E1E8E2] hover:border-[#245D43] rounded-2xl p-5 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#647067]">New / Pending Inquiries</span>
            <MessageSquare className="w-4 h-4 text-blue-700 shrink-0" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-[#202B25] font-mono-num">
            {newInquiries.length}
          </p>
          <p className="mt-1 text-xs text-[#647067]">
            Awaiting hub review ({inquiries.length} total)
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('records')}
          className="bg-white border border-[#E1E8E2] hover:border-[#245D43] rounded-2xl p-5 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#647067]">Pending Validation</span>
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-[#202B25] font-mono-num">
            {pendingValidationRecords.length}
          </p>
          <p className="mt-1 text-xs text-[#647067]">
            +{needsUpdateRecords.length} returned or stale
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('custom-reports')}
          className="bg-white border border-[#E1E8E2] hover:border-[#245D43] rounded-2xl p-5 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#647067]">Custom Report Requests</span>
            <FileBarChart2 className="w-4 h-4 text-[#245D43] shrink-0" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-[#202B25] font-mono-num">
            {reports.length}
          </p>
          <p className="mt-1 text-xs text-[#647067]">
            {pendingReports.length} active assessment requests
          </p>
        </button>
      </section>

      {/* Biomass Availability Summary & Clear Definitions */}
      <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[#202B25]">Biomass Availability Summary</h2>
            <p className="text-xs text-[#647067]">
              Distribution across remaining available supply, internal producer use, and reserved commitments
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#69756F]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#3F805B]" />
              Available for Inquiries ({availPct}%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#203B34]" />
              Internal Use ({internalPct}%)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#F36B3F]" />
              Reserved / Committed ({reservedPct}%)
            </span>
          </div>
        </div>

        {/* Stacked Progress Bar */}
        <div className="h-3.5 w-full rounded-full bg-[#F7F5EF] overflow-hidden flex border border-[#E8E4DC]">
          <div
            style={{ width: `${availPct}%` }}
            className="bg-[#3F805B] h-full"
            title={`Available for Inquiries: ${totalRemainingMT.toFixed(1)} MT`}
          />
          <div
            style={{ width: `${internalPct}%` }}
            className="bg-[#203B34] h-full"
            title={`Internal Use: ${totalInternalMT.toFixed(1)} MT`}
          />
          <div
            style={{ width: `${reservedPct}%` }}
            className="bg-[#F36B3F] h-full"
            title={`Reserved / Committed: ${totalReservedMT.toFixed(1)} MT`}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="p-3.5 rounded-xl bg-[#F7F5EF] border border-[#E8E4DC]">
            <span className="text-xs font-semibold text-[#69756F] block">Total Reported Volume</span>
            <span className="text-lg font-bold text-[#26352F] font-mono-num">
              {totalReportedMT.toFixed(1)} MT
            </span>
            <span className="block text-xs text-[#69756F] mt-0.5">
              Gross quantity reported by contributors
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-[#EAF2EC] border border-[#C6DDD0]">
            <span className="text-xs font-semibold text-[#3F805B] block">Verified Available Biomass</span>
            <span className="text-lg font-bold text-[#3F805B] font-mono-num">
              {verifiedAvailableMT.toFixed(1)} MT
            </span>
            <span className="block text-xs text-[#69756F] mt-0.5">
              Available quantity from verified records
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-[#FFF3EE] border border-[#F6CCBD]">
            <span className="text-xs font-semibold text-[#C84C22] block">Reserved / Committed</span>
            <span className="text-lg font-bold text-[#C84C22] font-mono-num">
              {totalReservedMT.toFixed(1)} MT
            </span>
            <span className="block text-xs text-[#69756F] mt-0.5">
              Already earmarked or committed
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
            <span className="text-xs font-semibold text-[#647067] block">Remaining Quantity</span>
            <span className="text-lg font-bold text-[#202B25] font-mono-num">
              {totalRemainingMT.toFixed(1)} MT
            </span>
            <span className="block text-xs text-[#647067] mt-0.5">
              After internal use &amp; reservations
            </span>
          </div>
        </div>
      </section>

      {/* Pending Actions + Top Biomass Sources */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Pending Operational Actions */}
        <section className="lg:col-span-6 bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#202B25]">Pending Actions</h2>
              <p className="text-xs text-[#647067]">
                Priority items requiring cooperative coordinator attention
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {pendingValidationRecords.map((rec) => (
              <div
                key={rec.id}
                className="p-3.5 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={rec.status} />
                    <span className="text-sm font-semibold text-[#202B25] truncate">
                      Verify {rec.biomassType} ({rec.id})
                    </span>
                  </div>
                  <p className="text-xs text-[#647067] mt-0.5 truncate">
                    {rec.sourceName} · {formatQuantity(rec.availableQuantity, rec.unit)} available
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenRecord(rec.id)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-[#E1E8E2] hover:border-[#245D43] text-xs font-semibold text-[#245D43] whitespace-nowrap cursor-pointer"
                >
                  Review →
                </button>
              </div>
            ))}

            {needsUpdateRecords.map((rec) => (
              <div
                key={rec.id}
                className="p-3.5 rounded-xl bg-amber-50/50 border border-amber-200 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={rec.status} />
                    <span className="text-sm font-semibold text-[#202B25] truncate">
                      Update needed: {rec.biomassType} ({rec.id})
                    </span>
                  </div>
                  <p className="text-xs text-[#647067] mt-0.5 truncate">
                    {rec.sourceName} · {rec.barangay}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenRecord(rec.id)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-xs font-semibold text-amber-900 whitespace-nowrap cursor-pointer"
                >
                  Inspect →
                </button>
              </div>
            ))}

            {newInquiries.map((inq) => (
              <div
                key={inq.id}
                className="p-3.5 rounded-xl bg-blue-50/40 border border-blue-200 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={inq.status} />
                    <span className="text-sm font-semibold text-[#202B25] truncate">
                      New Inquiry {inq.id} · {inq.biomassType}
                    </span>
                  </div>
                  <p className="text-xs text-[#647067] mt-0.5 truncate">
                    {inq.buyerOrganization} · Req {formatQuantity(inq.requestedQuantity, inq.requestedUnit)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenInquiry(inq.id)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-blue-300 text-xs font-semibold text-blue-800 whitespace-nowrap cursor-pointer"
                >
                  Respond →
                </button>
              </div>
            ))}

            {pendingReports.length > 0 && (
              <div className="p-3.5 rounded-xl bg-[#EFF5EF] border border-[#C5DBC8] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#202B25]">
                    {pendingReports.length} Customized Report Request{pendingReports.length > 1 ? 's' : ''} awaiting review/preparation
                  </p>
                  <p className="text-xs text-[#647067]">
                    Review scope, quote fee arrangement, and export report PDF
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('custom-reports')}
                  className="px-3 py-1.5 rounded-lg bg-[#245D43] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  Open Reports →
                </button>
              </div>
            )}

            {activeServices.length > 0 && (
              <div className="p-3.5 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] flex items-center justify-between gap-3">
                <div className="min-w-0 flex items-center gap-2.5">
                  <Truck className="w-4 h-4 text-[#245D43] shrink-0" />
                  <div>
                    <p className="text-sm font-semibold text-[#202B25]">
                      {activeServices.length} Biomass Service Order{activeServices.length > 1 ? 's' : ''} active
                    </p>
                    <p className="text-xs text-[#647067]">
                      Manage service schedules, customer pricing, and cooperative hub costs
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('services')}
                  className="px-3 py-1.5 rounded-lg bg-white border border-[#E1E8E2] text-xs font-semibold text-[#245D43] whitespace-nowrap cursor-pointer"
                >
                  Coordinate →
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Top Biomass Sources */}
        <section className="lg:col-span-6 bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#202B25]">Top Biomass Sources</h2>
              <p className="text-xs text-[#647067]">
                Contributors with highest recorded biomass volumes in Butuan City
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('map')}
              className="text-xs font-semibold text-[#245D43] hover:underline cursor-pointer"
            >
              View on Map →
            </button>
          </div>

          <div className="divide-y divide-[#E1E8E2]">
            {topSources.map((src, idx) => (
              <div key={src.sourceName} className="py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-6 h-6 rounded-lg bg-[#EFF5EF] text-[#245D43] text-xs font-bold font-mono-num flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#202B25] truncate">{src.sourceName}</p>
                    <p className="text-xs text-[#647067] truncate">
                      {src.sourceType} · {src.barangay} · {src.count} record{src.count > 1 ? 's' : ''}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold text-[#202B25] font-mono-num">
                    {src.reportedMT.toFixed(1)} MT
                  </p>
                  <p className="text-xs text-[#245D43] font-mono-num">
                    {src.availableMT.toFixed(1)} MT avail.
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Recent Biomass Records & Recent Buyer Inquiries */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#202B25]">Recent Biomass Records</h2>
            <button
              type="button"
              onClick={() => onNavigate('records')}
              className="text-xs font-semibold text-[#245D43] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>All Records</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E1E8E2] text-xs text-[#647067]">
                  <th className="py-2.5 pr-3">Biomass &amp; Source</th>
                  <th className="py-2.5 px-3">Available</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 pl-3 text-right">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E1E8E2]">
                {baseRecords.slice(0, 5).map((rec) => (
                  <tr
                    key={rec.id}
                    onClick={() => onOpenRecord(rec.id)}
                    className="hover:bg-[#F7F8F5] cursor-pointer"
                  >
                    <td className="py-3 pr-3">
                      <div className="font-semibold text-[#202B25]">{rec.biomassType}</div>
                      <div className="text-xs text-[#647067]">
                        <span className="font-mono-num">{rec.id}</span> · {rec.sourceName}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono-num text-xs font-semibold text-[#245D43]">
                      {formatQuantity(rec.availableQuantity, rec.unit)}
                    </td>
                    <td className="py-3 px-3">
                      <StatusBadge status={rec.status} />
                    </td>
                    <td className="py-3 pl-3 text-right text-xs text-[#647067] whitespace-nowrap">
                      {formatDateShort(rec.lastUpdatedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#202B25]">Recent Buyer Inquiries</h2>
            <button
              type="button"
              onClick={() => onNavigate('inquiries')}
              className="text-xs font-semibold text-[#245D43] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Manage All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-[#E1E8E2]">
            {inquiries.slice(0, 5).map((inq) => (
              <div
                key={inq.id}
                onClick={() => onOpenInquiry(inq.id)}
                className="py-3 flex items-center justify-between gap-3 hover:bg-[#F7F8F5] px-2 -mx-2 rounded-lg cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num text-xs font-bold text-[#245D43]">{inq.id}</span>
                    <StatusBadge status={inq.status} rawLabel />
                  </div>
                  <p className="text-sm font-semibold text-[#202B25] truncate mt-0.5">
                    {inq.biomassType} · {inq.buyerOrganization}
                  </p>
                  <p className="text-xs text-[#647067] font-mono-num">
                    Req: {formatQuantity(inq.requestedQuantity, inq.requestedUnit)}
                  </p>
                </div>
                <span className="text-xs text-[#647067] shrink-0">
                  {formatDateShort(inq.updatedAt)}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
