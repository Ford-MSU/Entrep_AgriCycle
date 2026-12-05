import { useMemo, useState } from 'react';
import {
  Database,
  ShieldCheck,
  MessageSquare,
  MapPin,
  Truck,
  FileBarChart2,
  Lock,
  CalendarClock,
} from 'lucide-react';
import type {
  BiomassRecord,
  HistoricalBiomassObservation,
  Inquiry,
  ReportRequest,
  ServiceCoordinationRecord,
} from '../../types/agricycle';

interface ReportsAndMonitoringProps {
  records: BiomassRecord[];
  inquiries: Inquiry[];
  services: ServiceCoordinationRecord[];
  reports: ReportRequest[];
  historicalObservations?: HistoricalBiomassObservation[];
}

function toMT(qty: number, unit: string): number {
  const lower = unit.toLowerCase();
  if (lower.includes('mt') || lower.includes('metric ton')) return qty;
  if (lower.includes('50kg') || lower.includes('bag')) return (qty * 50) / 1000;
  if (lower.includes('kg') || lower.includes('kilogram')) return qty / 1000;
  return qty;
}

function formatPHP(amount: number): string {
  return `₱${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function ReportsAndMonitoring({
  records,
  inquiries,
  services,
  reports,
  historicalObservations = [],
}: ReportsAndMonitoringProps) {
  const [sectionTab, setSectionTab] = useState<'ALL' | 'BIOMASS' | 'GEO_INQUIRY' | 'REVENUE'>('ALL');

  // Exclude aggregation groups and drafts when summing base volumes to prevent double-counting
  const baseRecords = useMemo(
    () => records.filter((r) => !r.isAggregationGroup && r.status !== 'DRAFT'),
    [records]
  );

  const biomassStats = useMemo(() => {
    const reportedMT = baseRecords.reduce((s, r) => s + r.reportedMetricTons, 0);
    const verifiedAvailableMT = baseRecords
      .filter((r) => r.status === 'VALIDATED')
      .reduce((s, r) => s + r.availableMetricTons, 0);
    const reservedMT = baseRecords.reduce(
      (s, r) => s + toMT(r.reservedQuantity, r.unit),
      0
    );
    const internalMT = baseRecords.reduce(
      (s, r) => s + toMT(r.internalUseQuantity, r.unit),
      0
    );
    const remainingMT = Math.max(0, reportedMT - internalMT - reservedMT);

    const statusCounts = {
      VALIDATED: baseRecords.filter((r) => r.status === 'VALIDATED').length,
      PENDING: baseRecords.filter(
        (r) => r.status === 'SUBMITTED' || r.status === 'UNDER_REVIEW'
      ).length,
      RETURNED: baseRecords.filter((r) => r.status === 'RETURNED').length,
      REJECTED: baseRecords.filter((r) => r.status === 'REJECTED').length,
      STALE: baseRecords.filter((r) => r.status === 'STALE').length,
      DRAFT: records.filter((r) => r.status === 'DRAFT').length,
    };

    return {
      reportedMT,
      verifiedAvailableMT,
      reservedMT,
      internalMT,
      remainingMT,
      statusCounts,
    };
  }, [baseRecords, records]);

  const inquiryStats = useMemo(() => {
    return {
      SUBMITTED: inquiries.filter((i) => i.status === 'SUBMITTED').length,
      ACCEPTED: inquiries.filter((i) => i.status === 'ACCEPTED').length,
      RESPONDED: inquiries.filter((i) => i.status === 'RESPONDED').length,
      CLOSED: inquiries.filter((i) => i.status === 'CLOSED').length,
      WITHDRAWN: inquiries.filter((i) => i.status === 'WITHDRAWN').length,
      DECLINED: inquiries.filter((i) => i.status === 'DECLINED').length,
    };
  }, [inquiries]);

  const geoStats = useMemo(() => {
    const byBarangay = new Map<
      string,
      { barangay: string; reportedMT: number; availableMT: number; count: number }
    >();
    const byType = new Map<string, { type: string; availableMT: number; count: number }>();

    baseRecords.forEach((r) => {
      const b = byBarangay.get(r.barangay) ?? {
        barangay: r.barangay,
        reportedMT: 0,
        availableMT: 0,
        count: 0,
      };
      b.reportedMT += r.reportedMetricTons;
      b.availableMT += r.status === 'VALIDATED' ? r.availableMetricTons : 0;
      b.count += 1;
      byBarangay.set(r.barangay, b);

      const t = byType.get(r.biomassType) ?? {
        type: r.biomassType,
        availableMT: 0,
        count: 0,
      };
      t.availableMT += r.status === 'VALIDATED' ? r.availableMetricTons : 0;
      t.count += 1;
      byType.set(r.biomassType, t);
    });

    const barangayList = Array.from(byBarangay.values()).sort(
      (a, b) => b.reportedMT - a.reportedMT
    );
    const typeList = Array.from(byType.values()).sort((a, b) => b.availableMT - a.availableMT);
    const maxBarangayMT = Math.max(1, ...barangayList.map((b) => b.reportedMT));

    return { barangayList, typeList, maxBarangayMT };
  }, [baseRecords]);

  const serviceStats = useMemo(() => {
    const nonCancelled = services.filter((s) => s.status !== 'CANCELLED');
    const byServiceType = {
      aggregation: nonCancelled.filter((s) =>
        s.serviceTypes.includes('Physical Biomass Aggregation')
      ).length,
      handling: nonCancelled.filter((s) => s.serviceTypes.includes('Biomass Handling')).length,
      transport: nonCancelled.filter((s) =>
        s.serviceTypes.includes('Transportation Coordination')
      ).length,
      storage: nonCancelled.filter((s) =>
        s.serviceTypes.includes('Temporary Biomass Storage')
      ).length,
    };
    const completed = services.filter((s) => s.status === 'COMPLETED').length;
    const totalFees = nonCancelled.reduce((sum, s) => sum + s.agreedServiceFee, 0);
    const totalExpenses = nonCancelled.reduce(
      (sum, s) =>
        sum +
        s.warehouseRentalExpense +
        (s.storageCoordinationExpense ?? 0) +
        s.equipmentRentalExpense +
        s.transportationExpense +
        s.laborHandlingExpense +
        s.otherExpenses,
      0
    );
    return {
      byServiceType,
      completed,
      total: services.length,
      totalFees,
      totalExpenses,
      margin: totalFees - totalExpenses,
    };
  }, [services]);

  const reportStats = useMemo(() => {
    const totalAgreedFees = reports.reduce(
      (sum, r) => sum + (r.agreedFeeAmount || 0),
      0
    );
    const totalPrepExpenses = reports.reduce(
      (sum, r) => sum + (r.reportPreparationExpense || 0),
      0
    );
    return {
      submitted: reports.filter((r) => r.status === 'SUBMITTED').length,
      inProgress: reports.filter(
        (r) =>
          r.status === 'UNDER_REVIEW' ||
          r.status === 'NEEDS_CLARIFICATION' ||
          r.status === 'QUOTED' ||
          r.status === 'IN_PREPARATION'
      ).length,
      ready: reports.filter(
        (r) => r.status === 'READY_FOR_RELEASE' || r.status === 'READY'
      ).length,
      released: reports.filter(
        (r) => r.status === 'RELEASED' || r.status === 'CLOSED'
      ).length,
      totalAgreedFees,
      totalPrepExpenses,
      reportMargin: totalAgreedFees - totalPrepExpenses,
    };
  }, [reports]);

  const historicalSummary = useMemo(() => {
    const monthly = new Map<
      string,
      { month: string; label: string; season: string; availableMT: number; reportedMT: number }
    >();
    const byType = new Map<string, number>();
    let dryMT = 0;
    let wetMT = 0;

    historicalObservations.forEach((obs) => {
      const cur = monthly.get(obs.observationMonth) ?? {
        month: obs.observationMonth,
        label: obs.monthLabel,
        season: obs.season,
        availableMT: 0,
        reportedMT: 0,
      };
      cur.availableMT += obs.observedAvailableMT;
      cur.reportedMT += obs.observedReportedMT;
      monthly.set(obs.observationMonth, cur);

      byType.set(obs.biomassType, (byType.get(obs.biomassType) ?? 0) + obs.observedAvailableMT);
      if (obs.season === 'Dry Season') dryMT += obs.observedAvailableMT;
      else wetMT += obs.observedAvailableMT;
    });

    const series = Array.from(monthly.values()).sort((a, b) => a.month.localeCompare(b.month));
    const maxMT = Math.max(1, ...series.map((s) => s.availableMT));
    const topTypes = Array.from(byType.entries())
      .map(([type, mt]) => ({ type, mt }))
      .sort((a, b) => b.mt - a.mt);

    return { series, maxMT, dryMT, wetMT, topTypes };
  }, [historicalObservations]);

  return (
    <div className="space-y-6">
      {/* Section Filter Tabs */}
      <div className="bg-white border border-[#E1E8E2] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['ALL', 'All Monitoring Sections'],
              ['BIOMASS', '1–2. Biomass & Record Validation'],
              ['GEO_INQUIRY', '3–4. Inquiries & Geographic'],
              ['REVENUE', '5–6. Services & Custom Reports'],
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
        <span className="text-xs text-[#647067]">
          All metrics computed live from non-grouped database records
        </span>
      </div>

      {/* 1. Biomass Overview & 2. Record Monitoring */}
      {(sectionTab === 'ALL' || sectionTab === 'BIOMASS') && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="lg:col-span-7 bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2 border-b border-[#E1E8E2] pb-2.5">
              <Database className="w-4 h-4 text-[#245D43]" />
              <h2 className="text-base font-bold text-[#202B25]">1. Biomass Supply Overview</h2>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
                <span className="text-xs text-[#647067] block">Total Reported</span>
                <span className="text-xl font-bold font-mono-num text-[#202B25]">
                  {biomassStats.reportedMT.toFixed(1)} MT
                </span>
              </div>
              <div className="p-3.5 rounded-xl bg-[#EAF2EC] border border-[#C6DDD0]">
                <span className="text-xs font-semibold text-[#3F805B] block">
                  Verified Available
                </span>
                <span className="text-xl font-bold font-mono-num text-[#3F805B]">
                  {biomassStats.verifiedAvailableMT.toFixed(1)} MT
                </span>
              </div>
              <div className="p-3.5 rounded-xl bg-[#FFF3EE] border border-[#F6CCBD]">
                <span className="text-xs font-semibold text-[#C84C22] block">Reserved / Committed</span>
                <span className="text-xl font-bold font-mono-num text-[#C84C22]">
                  {biomassStats.reservedMT.toFixed(1)} MT
                </span>
              </div>
              <div className="p-3.5 rounded-xl bg-[#EAF2EC]/55 border border-[#D4E2D9]">
                <span className="text-xs font-semibold text-[#203B34] block">Internal Use</span>
                <span className="text-xl font-bold font-mono-num text-[#203B34]">
                  {biomassStats.internalMT.toFixed(1)} MT
                </span>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] sm:col-span-2">
                <span className="text-xs text-[#647067] block">
                  Remaining Available (Reported − Internal − Reserved)
                </span>
                <span className="text-xl font-bold font-mono-num text-[#202B25]">
                  {biomassStats.remainingMT.toFixed(1)} MT
                </span>
              </div>
            </div>
          </section>

          <section className="lg:col-span-5 bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2 border-b border-[#E1E8E2] pb-2.5">
              <ShieldCheck className="w-4 h-4 text-[#245D43]" />
              <h2 className="text-base font-bold text-[#202B25]">2. Record Validation Monitoring</h2>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="p-3 rounded-xl bg-[#EFF5EF] border border-[#C5DBC8] flex justify-between items-center">
                <span className="text-xs font-semibold text-[#245D43]">Verified</span>
                <span className="font-mono-num font-bold text-[#245D43]">
                  {biomassStats.statusCounts.VALIDATED}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 flex justify-between items-center">
                <span className="text-xs font-semibold text-blue-800">Pending Validation</span>
                <span className="font-mono-num font-bold text-blue-800">
                  {biomassStats.statusCounts.PENDING}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex justify-between items-center">
                <span className="text-xs font-semibold text-amber-900">Returned</span>
                <span className="font-mono-num font-bold text-amber-900">
                  {biomassStats.statusCounts.RETURNED}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 flex justify-between items-center">
                <span className="text-xs font-semibold text-red-800">Rejected</span>
                <span className="font-mono-num font-bold text-red-800">
                  {biomassStats.statusCounts.REJECTED}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] flex justify-between items-center">
                <span className="text-xs font-semibold text-[#647067]">Stale</span>
                <span className="font-mono-num font-bold text-[#202B25]">
                  {biomassStats.statusCounts.STALE}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] flex justify-between items-center">
                <span className="text-xs font-semibold text-[#647067]">Saved Drafts</span>
                <span className="font-mono-num font-bold text-[#202B25]">
                  {biomassStats.statusCounts.DRAFT}
                </span>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* 3. Buyer Inquiry Monitoring & 4. Geographic Distribution */}
      {(sectionTab === 'ALL' || sectionTab === 'GEO_INQUIRY') && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="lg:col-span-5 bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2 border-b border-[#E1E8E2] pb-2.5">
              <MessageSquare className="w-4 h-4 text-[#245D43]" />
              <h2 className="text-base font-bold text-[#202B25]">3. Buyer Inquiry Monitoring</h2>
            </div>
            <div className="space-y-2.5 text-sm">
              {(
                [
                  ['Submitted (New)', inquiryStats.SUBMITTED, 'text-blue-700'],
                  ['Accepted', inquiryStats.ACCEPTED, 'text-[#245D43]'],
                  ['Responded (Active Discussion)', inquiryStats.RESPONDED, 'text-[#245D43]'],
                  ['Closed', inquiryStats.CLOSED, 'text-[#202B25]'],
                  ['Withdrawn by Buyer', inquiryStats.WITHDRAWN, 'text-[#647067]'],
                  ['Declined', inquiryStats.DECLINED, 'text-red-700'],
                ] as const
              ).map(([label, val, color]) => (
                <div
                  key={label}
                  className="px-3.5 py-2.5 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] flex items-center justify-between"
                >
                  <span className="text-xs font-medium text-[#202B25]">{label}</span>
                  <span className={`font-mono-num font-bold ${color}`}>{val}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="lg:col-span-7 bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E1E8E2] pb-2.5">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#245D43]" />
                <h2 className="text-base font-bold text-[#202B25]">
                  4. Geographic Supply Concentration (Butuan City)
                </h2>
              </div>
              <span className="text-xs text-[#647067]">
                {geoStats.barangayList.length} barangays
              </span>
            </div>

            <div className="space-y-3">
              {geoStats.barangayList.map((b) => {
                const widthPct = Math.max(6, Math.round((b.reportedMT / geoStats.maxBarangayMT) * 100));
                return (
                  <div key={b.barangay} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#202B25]">
                        {b.barangay}{' '}
                        <span className="font-normal text-[#647067]">
                          ({b.count} record{b.count > 1 ? 's' : ''})
                        </span>
                      </span>
                      <span className="font-mono-num font-bold text-[#245D43]">
                        {b.availableMT.toFixed(1)} MT avail / {b.reportedMT.toFixed(1)} MT total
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
            </div>

            <div className="pt-3 border-t border-[#E1E8E2]">
              <h3 className="text-xs font-bold text-[#647067] mb-2">
                Verified Available Supply by Biomass Type
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                {geoStats.typeList.map((t) => (
                  <div
                    key={t.type}
                    className="p-2.5 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]"
                  >
                    <p className="font-semibold text-[#202B25] truncate">{t.type}</p>
                    <p className="font-mono-num font-bold text-[#245D43]">
                      {t.availableMT.toFixed(1)} MT
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* 5. Business Service Monitoring & 6. Premium Report Monitoring */}
      {(sectionTab === 'ALL' || sectionTab === 'REVENUE') && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="lg:col-span-7 bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E1E8E2] pb-2.5">
              <div className="flex items-center gap-2">
                <Truck className="w-4 h-4 text-[#245D43]" />
                <h2 className="text-base font-bold text-[#202B25]">
                  5. Physical Service Monitoring (Revenue Stream #1)
                </h2>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#647067]">
                <Lock className="w-3 h-3 text-[#245D43]" />
                Cooperative Only
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
                <span className="text-[#647067] block">Aggregation</span>
                <span className="text-lg font-bold font-mono-num text-[#202B25]">
                  {serviceStats.byServiceType.aggregation}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
                <span className="text-[#647067] block">Handling</span>
                <span className="text-lg font-bold font-mono-num text-[#202B25]">
                  {serviceStats.byServiceType.handling}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
                <span className="text-[#647067] block">Transport</span>
                <span className="text-lg font-bold font-mono-num text-[#202B25]">
                  {serviceStats.byServiceType.transport}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
                <span className="text-[#647067] block">Temp. Storage</span>
                <span className="text-lg font-bold font-mono-num text-[#202B25]">
                  {serviceStats.byServiceType.storage}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div className="p-3.5 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
                <span className="text-xs text-[#647067] block">Total Agreed Fees</span>
                <span className="text-lg font-bold font-mono-num text-[#202B25]">
                  {formatPHP(serviceStats.totalFees)}
                </span>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
                <span className="text-xs text-[#647067] block">Total Expenses</span>
                <span className="text-lg font-bold font-mono-num text-amber-800">
                  {formatPHP(serviceStats.totalExpenses)}
                </span>
              </div>
              <div className="p-3.5 rounded-xl bg-[#EFF5EF] border border-[#C5DBC8]">
                <span className="text-xs font-semibold text-[#245D43] block">
                  Estimated Service Margin
                </span>
                <span className="text-lg font-bold font-mono-num text-[#245D43]">
                  {formatPHP(serviceStats.margin)}
                </span>
              </div>
            </div>
            <p className="text-xs text-[#647067]">
              Completed service engagements: <strong className="font-mono-num text-[#202B25]">{serviceStats.completed}</strong> of {serviceStats.total} total records.
            </p>
          </section>

          <section className="lg:col-span-5 bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2 border-b border-[#E1E8E2] pb-2.5">
              <FileBarChart2 className="w-4 h-4 text-[#245D43]" />
              <h2 className="text-base font-bold text-[#202B25]">
                6. Custom Report Monitoring (Revenue Stream #2)
              </h2>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 flex justify-between items-center">
                <span className="font-semibold text-blue-800">New Requests</span>
                <span className="font-mono-num font-bold text-blue-800">
                  {reportStats.submitted}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex justify-between items-center">
                <span className="font-semibold text-amber-900">In Review / Prep</span>
                <span className="font-mono-num font-bold text-amber-900">
                  {reportStats.inProgress}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#EFF5EF] border border-[#C5DBC8] flex justify-between items-center">
                <span className="font-semibold text-[#245D43]">Ready for Release</span>
                <span className="font-mono-num font-bold text-[#245D43]">
                  {reportStats.ready}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] flex justify-between items-center">
                <span className="font-semibold text-[#202B25]">Released / Closed</span>
                <span className="font-mono-num font-bold text-[#202B25]">
                  {reportStats.released}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="p-3.5 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
                <span className="text-xs text-[#647067] block">Quoted / Agreed Fees</span>
                <span className="text-lg font-bold font-mono-num text-[#202B25]">
                  {formatPHP(reportStats.totalAgreedFees)}
                </span>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
                <span className="text-xs text-[#647067] block">Internal Prep Costs</span>
                <span className="text-lg font-bold font-mono-num text-amber-800">
                  {formatPHP(reportStats.totalPrepExpenses)}
                </span>
              </div>
              <div className="p-3.5 rounded-xl bg-[#EFF5EF] border border-[#C5DBC8]">
                <span className="text-xs font-semibold text-[#245D43] block">
                  Estimated Margin
                </span>
                <span className="text-lg font-bold font-mono-num text-[#245D43]">
                  {formatPHP(reportStats.reportMargin)}
                </span>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* 7. Separated 12-Month Historical & Seasonal Biomass Trends */}
      {sectionTab === 'ALL' && historicalSummary.series.length > 0 && (
        <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E1E8E2] pb-2.5">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[#245D43]" />
              <h2 className="text-base font-bold text-[#202B25]">
                7. Historical &amp; Seasonal Biomass Observations (12-Month Series)
              </h2>
            </div>
            <span className="text-xs text-[#647067]">
              Stored separately from active current inventory ({historicalObservations.length} observations)
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8 space-y-2">
              {historicalSummary.series.map((m) => {
                const pct = Math.max(5, Math.round((m.availableMT / historicalSummary.maxMT) * 100));
                return (
                  <div key={m.month} className="grid grid-cols-12 items-center gap-3 text-xs">
                    <span className="col-span-3 sm:col-span-2 font-mono-num font-semibold text-[#202B25]">
                      {m.label}
                    </span>
                    <div className="col-span-6 sm:col-span-7 h-3 rounded-full bg-[#F7F8F5] border border-[#E1E8E2] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          m.season === 'Dry Season' ? 'bg-[#F36B3F]' : 'bg-[#3F805B]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="col-span-3 text-right font-mono-num font-bold text-[#202B25]">
                      {m.availableMT.toFixed(1)} MT
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="lg:col-span-4 space-y-3">
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-[#FFF3EE] border border-[#F6CCBD]">
                  <span className="text-[#C84C22] font-semibold block">Dry Season</span>
                  <span className="text-base font-bold font-mono-num text-[#202B25]">
                    {historicalSummary.dryMT.toFixed(1)} MT
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#EAF2EC] border border-[#C6DDD0]">
                  <span className="text-[#245D43] font-semibold block">Wet Season</span>
                  <span className="text-base font-bold font-mono-num text-[#202B25]">
                    {historicalSummary.wetMT.toFixed(1)} MT
                  </span>
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] space-y-1.5 text-xs">
                <p className="font-bold text-[#202B25]">12-Month Top Observed Feedstocks</p>
                {historicalSummary.topTypes.slice(0, 4).map((t) => (
                  <div key={t.type} className="flex justify-between">
                    <span className="text-[#647067]">{t.type}</span>
                    <span className="font-mono-num font-semibold text-[#202B25]">
                      {t.mt.toFixed(1)} MT
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
