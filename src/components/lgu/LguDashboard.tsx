import { useMemo, useState } from 'react';
import {
  Database,
  ShieldCheck,
  Building2,
  Layers,
  AlertCircle,
  ArrowRight,
  Info,
} from 'lucide-react';
import { StatusBadge } from '../StatusBadge';
import { formatDateShort, formatQuantity } from '../../lib/format';
import type { BiomassRecord } from '../../types/agricycle';
import type { LguNavPage } from './LguShell';

interface LguDashboardProps {
  records: BiomassRecord[];
  onNavigate: (page: LguNavPage) => void;
  onOpenRecord: (recordId: string) => void;
}

function toMT(qty: number, unit: string): number {
  const lower = unit.toLowerCase();
  if (lower.includes('mt') || lower.includes('metric ton')) return qty;
  if (lower.includes('50kg') || lower.includes('bag')) return (qty * 50) / 1000;
  if (lower.includes('kg') || lower.includes('kilogram')) return qty / 1000;
  return qty;
}

export function LguDashboard({ records, onNavigate, onOpenRecord }: LguDashboardProps) {
  const [areaTypeFilter, setAreaTypeFilter] = useState<string>('ALL');

  // Exclude aggregation groups from base totals to prevent double-counting member records
  const baseRecords = useMemo(
    () => records.filter((r) => !r.isAggregationGroup && r.status !== 'DRAFT'),
    [records]
  );

  const validatedBase = useMemo(
    () => baseRecords.filter((r) => r.status === 'VALIDATED'),
    [baseRecords]
  );

  const totalReportedMT = baseRecords.reduce((s, r) => s + r.reportedMetricTons, 0);
  const verifiedAvailableMT = validatedBase.reduce((s, r) => s + r.availableMetricTons, 0);
  const totalInternalMT = baseRecords.reduce(
    (s, r) => s + toMT(r.internalUseQuantity, r.unit),
    0
  );
  const totalReservedMT = baseRecords.reduce(
    (s, r) => s + toMT(r.reservedQuantity, r.unit),
    0
  );
  const remainingAvailableMT = Math.max(0, totalReportedMT - totalInternalMT - totalReservedMT);

  const uniqueSourcesCount = useMemo(
    () => new Set(baseRecords.map((r) => r.sourceName)).size,
    [baseRecords]
  );

  const biomassTypesList = useMemo(
    () => Array.from(new Set(baseRecords.map((r) => r.biomassType))).sort(),
    [baseRecords]
  );

  const validationCounts = useMemo(
    () => ({
      validated: baseRecords.filter((r) => r.status === 'VALIDATED').length,
      pending: baseRecords.filter(
        (r) => r.status === 'SUBMITTED' || r.status === 'UNDER_REVIEW'
      ).length,
      returned: baseRecords.filter((r) => r.status === 'RETURNED').length,
      rejected: baseRecords.filter((r) => r.status === 'REJECTED').length,
      stale: baseRecords.filter((r) => r.status === 'STALE' || r.status === 'UNAVAILABLE').length,
    }),
    [baseRecords]
  );

  const recordsNeedingAttention =
    validationCounts.pending + validationCounts.returned + validationCounts.stale;

  // B. Biomass Distribution by Area (filtered by optional biomass type)
  const areaDistribution = useMemo(() => {
    const filtered =
      areaTypeFilter === 'ALL'
        ? baseRecords
        : baseRecords.filter((r) => r.biomassType === areaTypeFilter);

    const map = new Map<
      string,
      { barangay: string; availableMT: number; reportedMT: number; count: number }
    >();
    filtered.forEach((r) => {
      const cur = map.get(r.barangay) ?? {
        barangay: r.barangay,
        availableMT: 0,
        reportedMT: 0,
        count: 0,
      };
      cur.reportedMT += r.reportedMetricTons;
      cur.availableMT += r.status === 'VALIDATED' ? r.availableMetricTons : 0;
      cur.count += 1;
      map.set(r.barangay, cur);
    });

    return Array.from(map.values()).sort((a, b) => b.availableMT - a.availableMT);
  }, [baseRecords, areaTypeFilter]);

  const maxAreaAvail = Math.max(1, ...areaDistribution.map((a) => a.availableMT));

  // C. Biomass Types Overview (actual database categories)
  const typeDistribution = useMemo(() => {
    const map = new Map<
      string,
      { type: string; reportedMT: number; availableMT: number; count: number }
    >();
    baseRecords.forEach((r) => {
      const cur = map.get(r.biomassType) ?? {
        type: r.biomassType,
        reportedMT: 0,
        availableMT: 0,
        count: 0,
      };
      cur.reportedMT += r.reportedMetricTons;
      cur.availableMT += r.status === 'VALIDATED' ? r.availableMetricTons : 0;
      cur.count += 1;
      map.set(r.biomassType, cur);
    });
    return Array.from(map.values()).sort((a, b) => b.availableMT - a.availableMT);
  }, [baseRecords]);

  // D. Recent Biomass Updates
  const recentUpdates = useMemo(
    () =>
      [...baseRecords]
        .sort(
          (a, b) =>
            new Date(b.lastUpdatedAt).getTime() - new Date(a.lastUpdatedAt).getTime()
        )
        .slice(0, 5),
    [baseRecords]
  );

  const availPct = totalReportedMT > 0 ? Math.round((remainingAvailableMT / totalReportedMT) * 100) : 0;
  const internalPct = totalReportedMT > 0 ? Math.round((totalInternalMT / totalReportedMT) * 100) : 0;
  const reservedPct = totalReportedMT > 0 ? Math.max(0, 100 - availPct - internalPct) : 0;

  return (
    <div className="space-y-6">
      {/* Institutional Viewer Notice */}
      <div className="bg-[#EFF5EF] border border-[#C5DBC8] rounded-xl px-4 py-3 flex items-start gap-3 text-xs sm:text-sm text-[#202B25]">
        <Info className="w-4 h-4 text-[#245D43] shrink-0 mt-0.5" />
        <span>
          <strong>Institutional Planning View:</strong> Official biomass records are maintained and validated by the Cooperative Biomass Hub. LGU offices use these authorized summaries for agricultural and environmental planning, GIS visualization, and data observation feedback.
        </span>
      </div>

      {/* 5 Institutional Summary Cards (No Buyer Inquiry KPIs) */}
      <section aria-label="Institutional biomass metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        <div className="bg-white border border-[#E1E8E2] rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#647067]">Total Recorded Biomass</span>
            <Database className="w-4 h-4 text-[#245D43] shrink-0" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-[#202B25] font-mono-num">
            {totalReportedMT.toFixed(1)} MT
          </p>
          <p className="mt-1 text-xs text-[#647067]">
            Gross volume reported across {baseRecords.length} records
          </p>
        </div>

        <div className="bg-white border border-[#E1E8E2] rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#647067]">Verified Available Biomass</span>
            <ShieldCheck className="w-4 h-4 text-[#245D43] shrink-0" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-[#245D43] font-mono-num">
            {verifiedAvailableMT.toFixed(1)} MT
          </p>
          <p className="mt-1 text-xs text-[#647067]">
            From {validationCounts.validated} verified records
          </p>
        </div>

        <div className="bg-white border border-[#E1E8E2] rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#647067]">Recorded Biomass Sources</span>
            <Building2 className="w-4 h-4 text-[#245D43] shrink-0" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-[#202B25] font-mono-num">
            {uniqueSourcesCount}
          </p>
          <p className="mt-1 text-xs text-[#647067]">
            Coops, mills, and farm contributors
          </p>
        </div>

        <div className="bg-white border border-[#E1E8E2] rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#647067]">Biomass Types Tracked</span>
            <Layers className="w-4 h-4 text-[#245D43] shrink-0" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-[#202B25] font-mono-num">
            {biomassTypesList.length}
          </p>
          <p className="mt-1 text-xs text-[#647067]">
            Active feedstock categories in Butuan
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('records')}
          className="bg-white border border-[#E1E8E2] hover:border-[#245D43] rounded-2xl p-5 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#647067]">Records Needing Attention</span>
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
          </div>
          <p className="mt-2.5 text-2xl font-bold text-amber-800 font-mono-num">
            {recordsNeedingAttention}
          </p>
          <p className="mt-1 text-xs text-[#647067]">
            Pending, returned, or stale updates
          </p>
        </button>
      </section>

      {/* A. Biomass Availability Overview */}
      <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[#202B25]">A. Biomass Availability Overview</h2>
            <p className="text-xs text-[#647067]">
              Distinguishing total reported volume from internal producer use, reserved commitments, and net available biomass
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

        <div className="h-3.5 w-full rounded-full bg-[#F7F5EF] overflow-hidden flex border border-[#E8E4DC]">
          <div
            style={{ width: `${availPct}%` }}
            className="bg-[#3F805B] h-full"
            title={`Available for Inquiries: ${remainingAvailableMT.toFixed(1)} MT`}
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="p-3.5 rounded-xl bg-[#F7F5EF] border border-[#E8E4DC]">
            <span className="text-xs font-semibold text-[#69756F] block">Total Reported</span>
            <span className="text-lg font-bold text-[#26352F] font-mono-num">
              {totalReportedMT.toFixed(1)} MT
            </span>
            <span className="block text-xs text-[#69756F] mt-0.5">
              Gross biomass logged by sources (not all marketable)
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-[#EAF2EC]/55 border border-[#D4E2D9]">
            <span className="text-xs font-semibold text-[#203B34] block">Internally Used</span>
            <span className="text-lg font-bold text-[#203B34] font-mono-num">
              {totalInternalMT.toFixed(1)} MT
            </span>
            <span className="block text-xs text-[#69756F] mt-0.5">
              Retained by farms or mills for drying, feed, or fuel
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-[#FFF3EE] border border-[#F6CCBD]">
            <span className="text-xs font-semibold text-[#C84C22] block">Reserved / Committed</span>
            <span className="text-lg font-bold text-[#C84C22] font-mono-num">
              {totalReservedMT.toFixed(1)} MT
            </span>
            <span className="block text-xs text-[#69756F] mt-0.5">
              Already earmarked for existing local buyers
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-[#EAF2EC] border border-[#C6DDD0]">
            <span className="text-xs font-semibold text-[#3F805B] block">Verified Available</span>
            <span className="text-lg font-bold text-[#3F805B] font-mono-num">
              {verifiedAvailableMT.toFixed(1)} MT
            </span>
            <span className="block text-xs text-[#69756F] mt-0.5">
              Net available volume from verified records
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
            <span className="text-xs font-semibold text-[#647067] block">Remaining Available</span>
            <span className="text-lg font-bold text-[#202B25] font-mono-num">
              {remainingAvailableMT.toFixed(1)} MT
            </span>
            <span className="block text-xs text-[#647067] mt-0.5">
              Reported minus internal use &amp; reservations
            </span>
          </div>
        </div>
      </section>

      {/* B. Biomass Distribution by Area & C. Biomass Types Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#202B25]">
                B. Biomass Distribution by Area
              </h2>
              <p className="text-xs text-[#647067]">
                Areas ranked by highest recorded biomass availability (verified net supply)
              </p>
            </div>
            <select
              aria-label="Filter area distribution by biomass type"
              value={areaTypeFilter}
              onChange={(e) => setAreaTypeFilter(e.target.value)}
              className="h-10 px-3 rounded-xl border border-[#E1E8E2] bg-white text-xs font-semibold text-[#202B25]"
            >
              <option value="ALL">All Biomass Types</option>
              {biomassTypesList.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          {areaDistribution.length === 0 ? (
            <p className="text-sm text-[#647067] py-4">
              No area records match the selected biomass type.
            </p>
          ) : (
            <div className="space-y-3">
              {areaDistribution.map((area, idx) => {
                const widthPct = Math.max(
                  area.availableMT > 0 ? 8 : 2,
                  Math.round((area.availableMT / maxAreaAvail) * 100)
                );
                return (
                  <div key={area.barangay} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#202B25]">
                        {idx === 0 && area.availableMT > 0 ? '★ ' : ''}
                        Barangay {area.barangay}{' '}
                        <span className="font-normal text-[#647067]">
                          ({area.count} record{area.count > 1 ? 's' : ''})
                        </span>
                      </span>
                      <span className="font-mono-num text-[#245D43] font-bold">
                        {area.availableMT.toFixed(1)} MT verified avail.{' '}
                        <span className="font-normal text-[#647067]">
                          / {area.reportedMT.toFixed(1)} MT reported
                        </span>
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[#F7F8F5] border border-[#E1E8E2] overflow-hidden">
                      <div
                        style={{ width: `${widthPct}%` }}
                        className="h-full bg-[#245D43] rounded-full"
                      />
                    </div>
                  </div>
                );
              })}
              {areaDistribution[0] && areaDistribution[0].availableMT > 0 && (
                <p className="text-xs text-[#647067] pt-1">
                  <strong>Highest Recorded Biomass Availability:</strong> Barangay{' '}
                  {areaDistribution[0].barangay} ({areaDistribution[0].availableMT.toFixed(1)} MT).
                </p>
              )}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#202B25]">C. Biomass Types Overview</h2>
              <p className="text-xs text-[#647067]">
                Active feedstock categories stored in the database
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('map')}
              className="text-xs font-semibold text-[#245D43] hover:underline cursor-pointer"
            >
              Open GIS Map →
            </button>
          </div>

          <div className="divide-y divide-[#E1E8E2]">
            {typeDistribution.map((item) => (
              <div key={item.type} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#202B25] truncate">{item.type}</p>
                  <p className="text-xs text-[#647067]">
                    {item.count} contributor record{item.count > 1 ? 's' : ''}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold text-[#245D43] font-mono-num">
                    {item.availableMT.toFixed(1)} MT avail.
                  </p>
                  <p className="text-xs text-[#647067] font-mono-num">
                    {item.reportedMT.toFixed(1)} MT reported
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* D. Recent Biomass Updates & E. Data Freshness and Validation Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#202B25]">D. Recent Biomass Updates</h2>
              <p className="text-xs text-[#647067]">
                Latest authorized biomass submissions and updates
              </p>
            </div>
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
                  <th className="py-2.5 px-3">Reported Qty</th>
                  <th className="py-2.5 px-3">Validation</th>
                  <th className="py-2.5 pl-3 text-right">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E1E8E2]">
                {recentUpdates.map((rec) => (
                  <tr
                    key={rec.id}
                    onClick={() => onOpenRecord(rec.id)}
                    className="hover:bg-[#F7F8F5] cursor-pointer"
                  >
                    <td className="py-3 pr-3">
                      <div className="font-semibold text-[#202B25]">{rec.biomassType}</div>
                      <div className="text-xs text-[#647067]">
                        {rec.sourceName} · Brgy. {rec.barangay}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono-num text-xs text-[#202B25]">
                      {formatQuantity(rec.reportedQuantity, rec.unit)}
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
          <div>
            <h2 className="text-lg font-bold text-[#202B25]">
              E. Data Freshness &amp; Validation Overview
            </h2>
            <p className="text-xs text-[#647067]">
              Summary of cooperative validation status (read-only institutional visibility)
            </p>
          </div>

          <div className="space-y-2.5">
            <div className="px-3.5 py-2.5 rounded-xl bg-[#EFF5EF] border border-[#C5DBC8] flex items-center justify-between text-xs">
              <span className="font-semibold text-[#245D43]">Verified Records</span>
              <span className="font-mono-num font-bold text-[#245D43]">
                {validationCounts.validated}
              </span>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-blue-50/70 border border-blue-200 flex items-center justify-between text-xs">
              <span className="font-semibold text-blue-800">Pending Validation</span>
              <span className="font-mono-num font-bold text-blue-800">
                {validationCounts.pending}
              </span>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between text-xs">
              <span className="font-semibold text-amber-900">Returned for Correction</span>
              <span className="font-mono-num font-bold text-amber-900">
                {validationCounts.returned}
              </span>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 flex items-center justify-between text-xs">
              <span className="font-semibold text-red-800">Rejected</span>
              <span className="font-mono-num font-bold text-red-800">
                {validationCounts.rejected}
              </span>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] flex items-center justify-between text-xs">
              <span className="font-semibold text-[#647067]">Stale / Updates Needed</span>
              <span className="font-mono-num font-bold text-[#202B25]">
                {validationCounts.stale}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('feedback')}
            className="w-full h-10 px-4 rounded-xl border border-[#C5DBC8] bg-[#EFF5EF] hover:bg-[#E1EEE2] text-xs font-semibold text-[#245D43] cursor-pointer"
          >
            Submit Data Observation to Cooperative →
          </button>
        </section>
      </div>
    </div>
  );
}
