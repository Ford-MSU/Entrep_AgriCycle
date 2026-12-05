import { useMemo, useState } from 'react';
import {
  BarChart3,
  Printer,
  Database,
  MapPin,
  ShieldCheck,
  CalendarClock,
  AlertTriangle,
  Info,
  X,
  ArrowRight,
} from 'lucide-react';
import { BrandLogo } from '../BrandLogo';
import { StatusBadge } from '../StatusBadge';
import { formatDateShort, formatQuantity } from '../../lib/format';
import type {
  BiomassRecord,
  HistoricalBiomassObservation,
  SafeUser,
} from '../../types/agricycle';

interface LguReportsAnalyticsProps {
  user: SafeUser;
  records: BiomassRecord[];
  historicalObservations?: HistoricalBiomassObservation[];
  onOpenRecord: (recordId: string) => void;
}

function toMT(qty: number, unit: string): number {
  const lower = unit.toLowerCase();
  if (lower.includes('mt') || lower.includes('metric ton')) return qty;
  if (lower.includes('50kg') || lower.includes('bag')) return (qty * 50) / 1000;
  if (lower.includes('kg') || lower.includes('kilogram')) return qty / 1000;
  return qty;
}

export function LguReportsAnalytics({
  user,
  records,
  historicalObservations = [],
  onOpenRecord,
}: LguReportsAnalyticsProps) {
  const [sectionTab, setSectionTab] = useState<'ALL' | 'AVAILABILITY' | 'DISTRIBUTION' | 'QUALITY'>(
    'ALL'
  );
  const [selectedPeriodFilter, setSelectedPeriodFilter] = useState('ALL');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState('ALL');
  const [showPrintModal, setShowPrintModal] = useState(false);

  // Exclude aggregation groups and drafts from base calculations to avoid double-counting
  const baseRecords = useMemo(
    () => records.filter((r) => !r.isAggregationGroup && r.status !== 'DRAFT'),
    [records]
  );

  const biomassTypes = useMemo(
    () => ['ALL', ...Array.from(new Set(baseRecords.map((r) => r.biomassType))).sort()],
    [baseRecords]
  );

  const filteredRecords = useMemo(() => {
    const nowMs = Date.now();
    return baseRecords.filter((r) => {
      if (selectedTypeFilter !== 'ALL' && r.biomassType !== selectedTypeFilter) return false;
      if (selectedPeriodFilter === '7D') {
        if (nowMs - new Date(r.lastUpdatedAt).getTime() > 7 * 86400000) return false;
      } else if (selectedPeriodFilter === '30D') {
        if (nowMs - new Date(r.lastUpdatedAt).getTime() > 30 * 86400000) return false;
      }
      return true;
    });
  }, [baseRecords, selectedTypeFilter, selectedPeriodFilter]);

  // A. Biomass Availability Summary
  const availabilitySummary = useMemo(() => {
    const reportedMT = filteredRecords.reduce((s, r) => s + r.reportedMetricTons, 0);
    const verifiedAvailableMT = filteredRecords
      .filter((r) => r.status === 'VALIDATED')
      .reduce((s, r) => s + r.availableMetricTons, 0);
    const reservedMT = filteredRecords.reduce(
      (s, r) => s + toMT(r.reservedQuantity, r.unit),
      0
    );
    const internalUseMT = filteredRecords.reduce(
      (s, r) => s + toMT(r.internalUseQuantity, r.unit),
      0
    );
    const remainingAvailableMT = Math.max(0, reportedMT - internalUseMT - reservedMT);

    return {
      reportedMT,
      verifiedAvailableMT,
      reservedMT,
      internalUseMT,
      remainingAvailableMT,
    };
  }, [filteredRecords]);

  // B. Biomass Distribution Analysis
  const distributionStats = useMemo(() => {
    const byType = new Map<
      string,
      { type: string; reportedMT: number; availableMT: number; records: number; sources: Set<string> }
    >();
    const byBarangay = new Map<
      string,
      { barangay: string; reportedMT: number; availableMT: number; records: number; sources: Set<string> }
    >();

    filteredRecords.forEach((r) => {
      const t = byType.get(r.biomassType) ?? {
        type: r.biomassType,
        reportedMT: 0,
        availableMT: 0,
        records: 0,
        sources: new Set<string>(),
      };
      t.reportedMT += r.reportedMetricTons;
      t.availableMT += r.status === 'VALIDATED' ? r.availableMetricTons : 0;
      t.records += 1;
      t.sources.add(r.sourceName);
      byType.set(r.biomassType, t);

      const b = byBarangay.get(r.barangay) ?? {
        barangay: r.barangay,
        reportedMT: 0,
        availableMT: 0,
        records: 0,
        sources: new Set<string>(),
      };
      b.reportedMT += r.reportedMetricTons;
      b.availableMT += r.status === 'VALIDATED' ? r.availableMetricTons : 0;
      b.records += 1;
      b.sources.add(r.sourceName);
      byBarangay.set(r.barangay, b);
    });

    const bySourceType = new Map<
      string,
      { sourceType: string; records: number; sources: Set<string>; availableMT: number }
    >();
    filteredRecords.forEach((r) => {
      const s = bySourceType.get(r.sourceType) ?? {
        sourceType: r.sourceType,
        records: 0,
        sources: new Set<string>(),
        availableMT: 0,
      };
      s.records += 1;
      s.sources.add(r.sourceName);
      s.availableMT += r.status === 'VALIDATED' ? r.availableMetricTons : 0;
      bySourceType.set(r.sourceType, s);
    });
    const sourceTypeRows = Array.from(bySourceType.values()).sort(
      (a, b) => b.availableMT - a.availableMT
    );

    const typeRows = Array.from(byType.values()).sort((a, b) => b.availableMT - a.availableMT);
    const barangayRows = Array.from(byBarangay.values()).sort((a, b) => b.reportedMT - a.reportedMT);
    const maxBarangayMT = Math.max(1, ...barangayRows.map((b) => b.reportedMT));
    const maxTypeMT = Math.max(1, ...typeRows.map((t) => t.reportedMT));

    return { typeRows, barangayRows, sourceTypeRows, maxBarangayMT, maxTypeMT };
  }, [filteredRecords]);

  // C. Biomass Record Status
  const statusCounts = useMemo(
    () => ({
      verified: filteredRecords.filter((r) => r.status === 'VALIDATED').length,
      pending: filteredRecords.filter(
        (r) => r.status === 'SUBMITTED' || r.status === 'UNDER_REVIEW'
      ).length,
      returned: filteredRecords.filter((r) => r.status === 'RETURNED').length,
      rejected: filteredRecords.filter((r) => r.status === 'REJECTED').length,
      stale: filteredRecords.filter((r) => r.status === 'STALE' || r.status === 'UNAVAILABLE').length,
    }),
    [filteredRecords]
  );

  // D. Historical & Seasonal Availability (separated 12-month observations + current windows)
  const seasonalCoverage = useMemo(() => {
    const windowGroups = new Map<string, { window: string; count: number; mt: number }>();
    filteredRecords.forEach((r) => {
      const label = `${r.availabilityStart || 'Unspecified'} to ${r.availabilityEnd || 'Ongoing'}`;
      const cur = windowGroups.get(label) ?? { window: label, count: 0, mt: 0 };
      cur.count += 1;
      cur.mt += r.availableMetricTons;
      windowGroups.set(label, cur);
    });

    const filteredHist = historicalObservations.filter(
      (h) => selectedTypeFilter === 'ALL' || h.biomassType === selectedTypeFilter
    );

    const monthlyMap = new Map<
      string,
      { month: string; label: string; season: string; availableMT: number; reportedMT: number; count: number }
    >();
    let dryMT = 0;
    let wetMT = 0;
    let dryMonths = new Set<string>();
    let wetMonths = new Set<string>();

    filteredHist.forEach((h) => {
      const cur = monthlyMap.get(h.observationMonth) ?? {
        month: h.observationMonth,
        label: h.monthLabel,
        season: h.season,
        availableMT: 0,
        reportedMT: 0,
        count: 0,
      };
      cur.availableMT += h.observedAvailableMT;
      cur.reportedMT += h.observedReportedMT;
      cur.count += 1;
      monthlyMap.set(h.observationMonth, cur);

      if (h.season === 'Dry Season') {
        dryMT += h.observedAvailableMT;
        dryMonths.add(h.observationMonth);
      } else {
        wetMT += h.observedAvailableMT;
        wetMonths.add(h.observationMonth);
      }
    });

    const monthlySeries = Array.from(monthlyMap.values()).sort((a, b) =>
      a.month.localeCompare(b.month)
    );
    const maxMonthlyHistMT = Math.max(1, ...monthlySeries.map((m) => m.availableMT));

    return {
      windows: Array.from(windowGroups.values()).slice(0, 6),
      monthlySeries,
      maxMonthlyHistMT,
      drySeasonMT: dryMT,
      wetSeasonMT: wetMT,
      dryMonthlyAvgMT: dryMonths.size > 0 ? dryMT / dryMonths.size : 0,
      wetMonthlyAvgMT: wetMonths.size > 0 ? wetMT / wetMonths.size : 0,
      hasSufficientSeasonalHistory: monthlySeries.length >= 6,
      observationCount: filteredHist.length,
    };
  }, [filteredRecords, historicalObservations, selectedTypeFilter]);

  // E. Data Freshness (Stale, Returned, or >14 days old)
  const freshnessRecords = useMemo(() => {
    const nowMs = Date.now();
    return filteredRecords
      .map((r) => {
        const ageDays = Math.max(
          0,
          Math.floor((nowMs - new Date(r.lastUpdatedAt).getTime()) / 86400000)
        );
        const needsReview = r.status === 'STALE' || r.status === 'RETURNED' || ageDays > 14;
        return { record: r, ageDays, needsReview };
      })
      .sort((a, b) => Number(b.needsReview) - Number(a.needsReview) || b.ageDays - a.ageDays);
  }, [filteredRecords]);

  const latestUpdateIso = useMemo(() => {
    if (filteredRecords.length === 0) return new Date().toISOString();
    return [...filteredRecords].sort(
      (a, b) => new Date(b.lastUpdatedAt).getTime() - new Date(a.lastUpdatedAt).getTime()
    )[0].lastUpdatedAt;
  }, [filteredRecords]);

  const includedTypesSummary =
    selectedTypeFilter === 'ALL'
      ? distributionStats.typeRows.map((t) => t.type).join(', ') || 'All Biomass Types'
      : selectedTypeFilter;

  const reportingPeriodLabel =
    selectedPeriodFilter === '7D'
      ? 'Updated in Last 7 Days'
      : selectedPeriodFilter === '30D'
        ? 'Updated in Last 30 Days'
        : 'Current Active Cycle (All Authorized Records)';

  return (
    <div className="space-y-6">
      {/* Top Filter & PDF Export Bar */}
      <section className="bg-white border border-[#E1E8E2] rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['ALL', 'All Sections'],
              ['AVAILABILITY', 'A. Availability Summary'],
              ['DISTRIBUTION', 'B. Geographic & Type Distribution'],
              ['QUALITY', 'C–E. Record Status & Freshness'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSectionTab(id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                sectionTab === id
                  ? 'bg-[#245D43] text-white'
                  : 'bg-[#F7F8F5] text-[#647067] hover:text-[#202B25]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter analytics by biomass type"
            value={selectedTypeFilter}
            onChange={(e) => setSelectedTypeFilter(e.target.value)}
            className="h-10 px-3 rounded-xl border border-[#E1E8E2] bg-white text-xs sm:text-sm text-[#202B25]"
          >
            {biomassTypes.map((t) => (
              <option key={t} value={t}>
                {t === 'ALL' ? 'All Biomass Types' : t}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter analytics by update period"
            value={selectedPeriodFilter}
            onChange={(e) => setSelectedPeriodFilter(e.target.value)}
            className="h-10 px-3 rounded-xl border border-[#E1E8E2] bg-white text-xs sm:text-sm text-[#202B25]"
          >
            <option value="ALL">Current Reporting Cycle</option>
            <option value="30D">Updated Last 30 Days</option>
            <option value="7D">Updated Last 7 Days</option>
          </select>

          <button
            type="button"
            onClick={() => setShowPrintModal(true)}
            className="h-10 px-4 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Export Institutional Summary (PDF)</span>
          </button>
        </div>
      </section>

      {/* Scope Governance Banner */}
      <div className="bg-[#EFF5EF] border border-[#C5DBC8] rounded-xl p-4 flex items-start gap-3 no-print">
        <Info className="w-4 h-4 text-[#245D43] shrink-0 mt-0.5" />
        <p className="text-xs sm:text-sm text-[#202B25]">
          <strong>Institutional Planning Scope:</strong> Analytics are derived strictly from individual authorized records (excluding grouped hub entries to avoid double-counting). Private buyer inquiries, buyer identities, and cooperative internal financial expenses are omitted.
        </p>
      </div>

      {/* A. Biomass Availability Summary */}
      {(sectionTab === 'ALL' || sectionTab === 'AVAILABILITY') && (
        <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4 no-print">
          <div className="flex items-center justify-between gap-2 border-b border-[#E1E8E2] pb-3">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-[#245D43]" />
              <h2 className="text-base font-bold text-[#202B25]">
                A. Biomass Availability Summary
              </h2>
            </div>
            <span className="text-xs text-[#647067] font-mono-num">
              {filteredRecords.length} Authorized Records
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="p-4 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
              <p className="text-xs text-[#647067]">Gross Reported</p>
              <p className="text-2xl font-bold font-mono-num text-[#202B25] mt-1">
                {availabilitySummary.reportedMT.toFixed(1)} MT
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#EAF2EC] border border-[#C6DDD0]">
              <p className="text-xs font-semibold text-[#3F805B]">Verified Available</p>
              <p className="text-2xl font-bold font-mono-num text-[#3F805B] mt-1">
                {availabilitySummary.verifiedAvailableMT.toFixed(1)} MT
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#FFF3EE] border border-[#F6CCBD]">
              <p className="text-xs font-semibold text-[#C84C22]">Reserved / Committed</p>
              <p className="text-2xl font-bold font-mono-num text-[#C84C22] mt-1">
                {availabilitySummary.reservedMT.toFixed(1)} MT
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#EAF2EC]/55 border border-[#D4E2D9]">
              <p className="text-xs font-semibold text-[#203B34]">Internally Used</p>
              <p className="text-2xl font-bold font-mono-num text-[#203B34] mt-1">
                {availabilitySummary.internalUseMT.toFixed(1)} MT
              </p>
            </div>
            <div className="p-4 rounded-xl bg-white border border-[#3F805B]/40">
              <p className="text-xs font-semibold text-[#26352F]">Remaining Available</p>
              <p className="text-2xl font-bold font-mono-num text-[#3F805B] mt-1">
                {availabilitySummary.remainingAvailableMT.toFixed(1)} MT
              </p>
            </div>
          </div>
        </section>
      )}

      {/* B. Biomass Distribution Analysis */}
      {(sectionTab === 'ALL' || sectionTab === 'DISTRIBUTION') && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 no-print">
          {/* Distribution by Barangay */}
          <section className="lg:col-span-7 bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2 border-b border-[#E1E8E2] pb-3">
              <MapPin className="w-4 h-4 text-[#245D43]" />
              <h2 className="text-base font-bold text-[#202B25]">
                B1. Geographic Concentration &amp; Availability by Barangay
              </h2>
            </div>

            {distributionStats.barangayRows.length === 0 ? (
              <p className="text-sm text-[#647067] py-4">No records match the selected filters.</p>
            ) : (
              <div className="space-y-3.5">
                {distributionStats.barangayRows.map((row) => {
                  const widthPct = Math.max(
                    6,
                    Math.round((row.reportedMT / distributionStats.maxBarangayMT) * 100)
                  );
                  return (
                    <div key={row.barangay} className="space-y-1.5">
                      <div className="flex items-center justify-between text-sm">
                        <div>
                          <span className="font-semibold text-[#202B25]">
                            Barangay {row.barangay}
                          </span>
                          <span className="text-xs text-[#647067] ml-2">
                            {row.sources.size} source{row.sources.size > 1 ? 's' : ''} · {row.records}{' '}
                            record{row.records > 1 ? 's' : ''}
                          </span>
                        </div>
                        <span className="font-mono-num text-xs sm:text-sm font-bold text-[#245D43]">
                          {row.availableMT.toFixed(1)} / {row.reportedMT.toFixed(1)} MT
                        </span>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-[#EFF5EF] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#245D43]"
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Breakdown by Biomass Type */}
          <section className="lg:col-span-5 bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2 border-b border-[#E1E8E2] pb-3">
              <BarChart3 className="w-4 h-4 text-[#245D43]" />
              <h2 className="text-base font-bold text-[#202B25]">
                B2. Breakdown by Biomass Type
              </h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="border-b border-[#E1E8E2] text-xs text-[#647067]">
                    <th className="py-2 pr-2 font-semibold">Biomass Type</th>
                    <th className="py-2 px-2 font-semibold text-right">Sources</th>
                    <th className="py-2 pl-2 font-semibold text-right">Verified Avail.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E1E8E2]">
                  {distributionStats.typeRows.map((row) => (
                    <tr key={row.type}>
                      <td className="py-2.5 pr-2 font-semibold text-[#202B25]">{row.type}</td>
                      <td className="py-2.5 px-2 text-right font-mono-num text-[#647067]">
                        {row.sources.size}
                      </td>
                      <td className="py-2.5 pl-2 text-right font-mono-num font-bold text-[#245D43]">
                        {row.availableMT.toFixed(1)} MT
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {distributionStats.sourceTypeRows.length > 0 && (
              <div className="pt-3 border-t border-[#E1E8E2] space-y-2">
                <p className="text-xs font-semibold text-[#647067]">
                  Biomass Source Distribution by Contributor Category
                </p>
                <div className="space-y-1.5">
                  {distributionStats.sourceTypeRows.map((s) => (
                    <div
                      key={s.sourceType}
                      className="flex items-center justify-between text-xs px-3 py-2 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]"
                    >
                      <span className="font-medium text-[#202B25]">
                        {s.sourceType}{' '}
                        <span className="text-[#647067]">
                          ({s.sources.size} source{s.sources.size !== 1 ? 's' : ''})
                        </span>
                      </span>
                      <span className="font-mono-num font-bold text-[#245D43]">
                        {s.availableMT.toFixed(1)} MT
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* C. Record Status, D. Historical & Seasonal Information, E. Data Freshness */}
      {(sectionTab === 'ALL' || sectionTab === 'QUALITY') && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 no-print">
          {/* C & D Left Column */}
          <div className="lg:col-span-5 space-y-5">
            <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2 border-b border-[#E1E8E2] pb-3">
                <ShieldCheck className="w-4 h-4 text-[#245D43]" />
                <h2 className="text-base font-bold text-[#202B25]">
                  C. Biomass Record Validation Status
                </h2>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="p-3 rounded-xl bg-[#EFF5EF] border border-[#C5DBC8]">
                  <span className="text-xs text-[#245D43] font-semibold block">Verified</span>
                  <span className="text-xl font-bold font-mono-num text-[#245D43]">
                    {statusCounts.verified}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                  <span className="text-xs text-blue-700 font-semibold block">Pending Review</span>
                  <span className="text-xl font-bold font-mono-num text-blue-700">
                    {statusCounts.pending}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <span className="text-xs text-amber-800 font-semibold block">
                    Returned for Correction
                  </span>
                  <span className="text-xl font-bold font-mono-num text-amber-800">
                    {statusCounts.returned}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
                  <span className="text-xs text-[#647067] font-semibold block">
                    Rejected / Stale
                  </span>
                  <span className="text-xl font-bold font-mono-num text-[#202B25]">
                    {statusCounts.rejected + statusCounts.stale}
                  </span>
                </div>
              </div>
            </section>

            {/* D. Historical & Seasonal Information */}
            <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[#E1E8E2] pb-3">
                <div className="flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-[#245D43]" />
                  <h2 className="text-base font-bold text-[#202B25]">
                    D. Historical &amp; Seasonal Coverage
                  </h2>
                </div>
                {seasonalCoverage.observationCount > 0 && (
                  <span className="text-[11px] font-mono-num text-[#647067]">
                    {seasonalCoverage.observationCount} historical logs
                  </span>
                )}
              </div>

              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
                {seasonalCoverage.hasSufficientSeasonalHistory ? (
                  <>
                    <strong>12-Month Separated Historical Series:</strong> Monthly observations below are stored independently from current active inventory and are never double-counted into current available MT.
                  </>
                ) : (
                  <>
                    <strong>Insufficient Multi-Period Historical Data:</strong> Current records cover active short-term reporting windows only. Multi-year seasonal trend curves are omitted until sufficient multi-cycle historical records are accumulated.
                  </>
                )}
              </div>

              {seasonalCoverage.monthlySeries.length > 0 && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2.5 text-xs">
                    <div className="p-3 rounded-xl bg-[#FFF3EE] border border-[#F6CCBD]">
                      <span className="text-[#C84C22] font-semibold block">Dry Season (Dec–May)</span>
                      <span className="text-base font-bold font-mono-num text-[#202B25]">
                        {seasonalCoverage.drySeasonMT.toFixed(1)} MT
                      </span>
                      <span className="block text-[11px] text-[#647067] font-mono-num">
                        Avg {seasonalCoverage.dryMonthlyAvgMT.toFixed(1)} MT/mo
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-[#EAF2EC] border border-[#C6DDD0]">
                      <span className="text-[#245D43] font-semibold block">Wet Season (Jun–Nov)</span>
                      <span className="text-base font-bold font-mono-num text-[#202B25]">
                        {seasonalCoverage.wetSeasonMT.toFixed(1)} MT
                      </span>
                      <span className="block text-[11px] text-[#647067] font-mono-num">
                        Avg {seasonalCoverage.wetMonthlyAvgMT.toFixed(1)} MT/mo
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-[#647067]">
                      Monthly Observed Available Supply (Dec 2025 – Nov 2026)
                    </p>
                    {seasonalCoverage.monthlySeries.map((m) => {
                      const pct = Math.max(
                        6,
                        Math.round((m.availableMT / seasonalCoverage.maxMonthlyHistMT) * 100)
                      );
                      return (
                        <div key={m.month} className="grid grid-cols-12 items-center gap-2 text-[11px]">
                          <span className="col-span-3 font-mono-num font-semibold text-[#202B25]">
                            {m.label}
                          </span>
                          <div className="col-span-6 h-2.5 rounded-full bg-[#F7F8F5] overflow-hidden border border-[#E1E8E2]">
                            <div
                              className={`h-full rounded-full ${
                                m.season === 'Dry Season' ? 'bg-[#F36B3F]' : 'bg-[#3F805B]'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="col-span-3 text-right font-mono-num font-bold text-[#202B25]">
                            {m.availableMT.toFixed(0)} MT
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#647067]">
                  Active Inventory Availability Windows:
                </p>
                {seasonalCoverage.windows.map((item) => (
                  <div
                    key={item.window}
                    className="flex items-center justify-between gap-2 text-xs p-2.5 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]"
                  >
                    <span className="text-[#202B25] font-medium truncate">{item.window}</span>
                    <span className="font-mono-num font-bold text-[#245D43] shrink-0">
                      {item.count} rec · {item.mt.toFixed(1)} MT
                    </span>
                  </div>
                ))}
              </div>

              <div className="p-3.5 rounded-xl bg-[#EFF5EF] border border-[#C5DBC8] text-xs space-y-1.5">
                <p className="font-bold text-[#203B34]">Planning Insights (Data-Derived)</p>
                <ul className="list-disc pl-4 space-y-1 text-[#202B25]">
                  {distributionStats.barangayRows[0] && (
                    <li>
                      Highest recorded barangay supply:{' '}
                      <strong>Barangay {distributionStats.barangayRows[0].barangay}</strong> (
                      {distributionStats.barangayRows[0].availableMT.toFixed(1)} MT verified avail.).
                    </li>
                  )}
                  {distributionStats.typeRows[0] && (
                    <li>
                      Leading feedstock category:{' '}
                      <strong>{distributionStats.typeRows[0].type}</strong> across{' '}
                      {distributionStats.typeRows[0].sources.size} source(s).
                    </li>
                  )}
                  <li>
                    Validation &amp; freshness:{' '}
                    <strong>
                      {statusCounts.verified}/{filteredRecords.length}
                    </strong>{' '}
                    verified records;{' '}
                    <strong>{freshnessRecords.filter((f) => f.needsReview).length}</strong> flagged
                    for cooperative review.
                  </li>
                </ul>
              </div>
            </section>
          </div>

          {/* E. Data Freshness */}
          <section className="lg:col-span-7 bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[#E1E8E2] pb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700" />
                <h2 className="text-base font-bold text-[#202B25]">
                  E. Data Freshness &amp; Review Priority
                </h2>
              </div>
              <span className="text-xs text-[#647067]">
                Latest Update: {formatDateShort(latestUpdateIso)}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[#E1E8E2] text-xs text-[#647067]">
                    <th className="py-2 pr-2 font-semibold">Record</th>
                    <th className="py-2 px-2 font-semibold">Biomass &amp; Area</th>
                    <th className="py-2 px-2 font-semibold">Status</th>
                    <th className="py-2 px-2 font-semibold text-right">Last Updated</th>
                    <th className="py-2 pl-2 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E1E8E2]">
                  {freshnessRecords.map(({ record, ageDays, needsReview }) => (
                    <tr key={record.id} className="hover:bg-[#F7F8F5]/70">
                      <td className="py-2.5 pr-2 font-mono-num font-bold text-[#245D43]">
                        {record.id}
                      </td>
                      <td className="py-2.5 px-2">
                        <p className="font-semibold text-[#202B25]">{record.biomassType}</p>
                        <p className="text-xs text-[#647067]">
                          {record.sourceName} · {record.barangay}
                        </p>
                      </td>
                      <td className="py-2.5 px-2">
                        <StatusBadge status={record.status} />
                      </td>
                      <td className="py-2.5 px-2 text-right">
                        <p className="font-mono-num text-[#202B25]">
                          {formatDateShort(record.lastUpdatedAt)}
                        </p>
                        {needsReview && (
                          <p className="text-xs text-amber-800 font-semibold">
                            {ageDays}d old · Coordinate check
                          </p>
                        )}
                      </td>
                      <td className="py-2.5 pl-2 text-right">
                        <button
                          type="button"
                          onClick={() => onOpenRecord(record.id)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#245D43] hover:underline cursor-pointer"
                        >
                          <span>Inspect / Flag</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* F. Institutional Summary PDF Print Preview Modal */}
      {showPrintModal && (
        <div className="fixed inset-0 z-50 bg-black/45 flex items-start justify-center p-4 overflow-y-auto print:static print:bg-white print:p-0">
          <div className="bg-white rounded-2xl max-w-4xl w-full border border-[#E1E8E2] overflow-hidden print-only-sheet my-4 print:my-0">
            <div className="px-6 py-4 border-b border-[#E1E8E2] bg-[#F7F8F5] flex items-center justify-between no-print">
              <div>
                <h3 className="text-base font-bold text-[#202B25]">
                  Institutional Biomass Planning Summary — Print / PDF Export
                </h3>
                <p className="text-xs text-[#647067]">
                  Excludes private buyer data and cooperative internal expenses or fees.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="h-9 px-4 rounded-xl bg-[#245D43] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print / Save as PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrintModal(false)}
                  aria-label="Close PDF preview"
                  className="p-2 rounded-lg text-[#647067] hover:bg-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-8 space-y-6 text-[#202B25]">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#245D43] pb-5">
                <BrandLogo variant="compact" />
                <div className="text-right text-xs">
                  <p className="font-bold text-[#245D43]">INSTITUTIONAL PLANNING SUMMARY</p>
                  <p className="text-[#647067]">Prepared for: {user.organization}</p>
                  <p className="text-[#647067]">Exported: {formatDateShort(new Date().toISOString())}</p>
                </div>
              </div>

              <div>
                <h1 className="text-2xl font-bold text-[#202B25]">
                  Butuan City Agricultural Biomass Availability &amp; Distribution Summary
                </h1>
                <p className="text-xs text-[#647067] mt-1">
                  Institutional Planning Brief · Official Cooperative Biomass Hub Records
                </p>
              </div>

              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] text-xs">
                <div>
                  <dt className="text-[#647067]">Reporting Period</dt>
                  <dd className="font-semibold mt-0.5">{reportingPeriodLabel}</dd>
                </div>
                <div>
                  <dt className="text-[#647067]">Included Biomass Types</dt>
                  <dd className="font-semibold mt-0.5">{includedTypesSummary}</dd>
                </div>
                <div>
                  <dt className="text-[#647067]">Geographic Coverage</dt>
                  <dd className="font-semibold mt-0.5">
                    Butuan City ({distributionStats.barangayRows.length} Barangays)
                  </dd>
                </div>
                <div>
                  <dt className="text-[#647067]">Data Update Date</dt>
                  <dd className="font-semibold font-mono-num mt-0.5">
                    {formatDateShort(latestUpdateIso)}
                  </dd>
                </div>
              </dl>

              <section className="space-y-3">
                <h2 className="text-sm font-bold text-[#245D43] border-b border-[#E1E8E2] pb-1">
                  1. Biomass Availability &amp; Validation Overview
                </h2>
                <div className="grid grid-cols-5 gap-2.5 text-xs">
                  <div className="p-3 rounded-lg border border-[#E1E8E2]">
                    <span className="text-[#647067] block">Gross Reported</span>
                    <span className="text-base font-bold font-mono-num">
                      {availabilitySummary.reportedMT.toFixed(1)} MT
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-[#EFF5EF] border border-[#C5DBC8]">
                    <span className="text-[#245D43] font-semibold block">Verified Avail.</span>
                    <span className="text-base font-bold font-mono-num text-[#245D43]">
                      {availabilitySummary.verifiedAvailableMT.toFixed(1)} MT
                    </span>
                  </div>
                  <div className="p-3 rounded-lg border border-[#E1E8E2]">
                    <span className="text-[#647067] block">Reserved</span>
                    <span className="text-base font-bold font-mono-num">
                      {availabilitySummary.reservedMT.toFixed(1)} MT
                    </span>
                  </div>
                  <div className="p-3 rounded-lg border border-[#E1E8E2]">
                    <span className="text-[#647067] block">Internal Use</span>
                    <span className="text-base font-bold font-mono-num">
                      {availabilitySummary.internalUseMT.toFixed(1)} MT
                    </span>
                  </div>
                  <div className="p-3 rounded-lg border border-[#E1E8E2]">
                    <span className="text-[#647067] block">Remaining</span>
                    <span className="text-base font-bold font-mono-num">
                      {availabilitySummary.remainingAvailableMT.toFixed(1)} MT
                    </span>
                  </div>
                </div>
                <p className="text-xs text-[#647067]">
                  Validation Status Breakdown: {statusCounts.verified} Verified ·{' '}
                  {statusCounts.pending} Pending Review · {statusCounts.returned} Returned for
                  Correction · {statusCounts.stale + statusCounts.rejected} Stale/Rejected
                </p>
              </section>

              <section className="space-y-2">
                <h2 className="text-sm font-bold text-[#245D43] border-b border-[#E1E8E2] pb-1">
                  2. Geographic Distribution Summary (By Barangay)
                </h2>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E1E8E2] bg-[#F7F8F5] text-[#647067]">
                      <th className="py-2 px-2.5">Barangay</th>
                      <th className="py-2 px-2.5 text-right">Sources</th>
                      <th className="py-2 px-2.5 text-right">Reported (MT)</th>
                      <th className="py-2 px-2.5 text-right">Verified Available (MT)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E1E8E2]">
                    {distributionStats.barangayRows.map((row) => (
                      <tr key={row.barangay}>
                        <td className="py-2 px-2.5 font-semibold">Barangay {row.barangay}</td>
                        <td className="py-2 px-2.5 text-right font-mono-num">{row.sources.size}</td>
                        <td className="py-2 px-2.5 text-right font-mono-num">
                          {row.reportedMT.toFixed(1)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono-num font-bold text-[#245D43]">
                          {row.availableMT.toFixed(1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>

              <section className="space-y-2">
                <h2 className="text-sm font-bold text-[#245D43] border-b border-[#E1E8E2] pb-1">
                  3. Record Inventory Snapshot
                </h2>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E1E8E2] bg-[#F7F8F5] text-[#647067]">
                      <th className="py-2 px-2.5">Record</th>
                      <th className="py-2 px-2.5">Biomass</th>
                      <th className="py-2 px-2.5">Contributor &amp; Barangay</th>
                      <th className="py-2 px-2.5">Validation</th>
                      <th className="py-2 px-2.5 text-right">Available</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E1E8E2]">
                    {filteredRecords.map((r) => (
                      <tr key={r.id}>
                        <td className="py-2 px-2.5 font-mono-num font-bold text-[#245D43]">
                          {r.id}
                        </td>
                        <td className="py-2 px-2.5 font-semibold">{r.biomassType}</td>
                        <td className="py-2 px-2.5">
                          {r.sourceName} ({r.barangay})
                        </td>
                        <td className="py-2 px-2.5">{r.status}</td>
                        <td className="py-2 px-2.5 text-right font-mono-num font-bold">
                          {formatQuantity(r.availableQuantity, r.unit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>

              <section className="p-4 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] text-xs space-y-1">
                <p className="font-bold text-[#202B25]">
                  Data Source &amp; Institutional Limitations Statement
                </p>
                <p className="text-[#647067] leading-relaxed">
                  Figures are compiled strictly from Cooperative Biomass Hub contributor submissions and validation records. This summary contains planning metrics only and omits private buyer inquiries, commercial terms, and cooperative operational finances. Seasonal projections are not extrapolated beyond verified active-cycle records.
                </p>
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
