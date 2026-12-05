import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  FileBarChart2,
  Info,
  Lock,
  MessageSquare,
  Search,
  Send,
} from 'lucide-react';
import { StatusBadge } from '../StatusBadge';
import { AssessmentReportDocument } from '../reports/AssessmentReportDocument';
import { api } from '../../lib/api';
import {
  formatDateShort,
  formatDateTime,
  formatPHP,
  REPORT_PACKAGES,
} from '../../lib/format';
import {
  computeReportAssessment,
  isLocationMatch,
  matchesBiomassScope,
} from '../../lib/reportAnalytics';
import type {
  BiomassRecord,
  PreparedReportData,
  ReportRequest,
  ReportRequestStatus,
  SafeUser,
} from '../../types/agricycle';

interface CustomReportRequestsProps {
  user: SafeUser;
  reports: ReportRequest[];
  records: BiomassRecord[];
  onReportUpdated: (updated: ReportRequest) => void;
}

function getPackageName(pkg?: ReportRequest['reportPackage']): string {
  if (!pkg) return 'Customized Biomass Assessment';
  if (pkg === 'INSTITUTIONAL_LGU') return 'Institutional LGU Planning Report';
  return REPORT_PACKAGES.find((p) => p.id === pkg)?.name ?? 'Customized Biomass Assessment';
}

function getBasePackagePrice(report: ReportRequest): number {
  if (typeof report.packageBasePrice === 'number') return report.packageBasePrice;
  if (report.reportPackage === 'INSTITUTIONAL_LGU') return 0;
  return REPORT_PACKAGES.find((p) => p.id === report.reportPackage)?.pricePhp ?? 2500;
}

function getDisplayTotalFee(report: ReportRequest): number {
  if (typeof report.agreedFeeAmount === 'number') return report.agreedFeeAmount;
  return getBasePackagePrice(report) + Math.max(0, Number(report.extraScopeFee ?? 0));
}

export function CustomReportRequests({
  user,
  reports,
  records,
  onReportUpdated,
}: CustomReportRequestsProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showPrintModal, setShowPrintModal] = useState(false);

  // Simplified preparation form state
  const [status, setStatus] = useState<ReportRequestStatus>('UNDER_REVIEW');
  const [extraScopeFee, setExtraScopeFee] = useState('0');
  const [agreedFeeAmount, setAgreedFeeAmount] = useState('4000');
  const [coordinatorNote, setCoordinatorNote] = useState('');
  const [reportPreparationExpense, setReportPreparationExpense] = useState('0');
  const [showInternalCost, setShowInternalCost] = useState(false);
  const [includedRecordIds, setIncludedRecordIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Separate conversation composer state
  const [messageInput, setMessageInput] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);

  const baseRecords = useMemo(
    () => records.filter((r) => !r.isAggregationGroup && r.status !== 'DRAFT'),
    [records]
  );

  const filteredReports = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reports.filter((r) => {
      if (statusFilter !== 'ALL') {
        if (statusFilter === 'UNDER_REVIEW') {
          if (r.status !== 'UNDER_REVIEW' && r.status !== 'NEEDS_CLARIFICATION') return false;
        } else if (statusFilter === 'READY_FOR_RELEASE') {
          if (r.status !== 'READY_FOR_RELEASE' && r.status !== 'READY') return false;
        } else if (r.status !== statusFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.organizationName.toLowerCase().includes(q) ||
        r.preferredLocation.toLowerCase().includes(q) ||
        r.biomassTypes.join(' ').toLowerCase().includes(q)
      );
    });
  }, [reports, search, statusFilter]);

  const activeReport = selectedId ? reports.find((r) => r.id === selectedId) ?? null : null;

  const autoMatchRecords = (req: ReportRequest): string[] => {
    const exactMatches = baseRecords.filter(
      (rec) =>
        rec.status === 'VALIDATED' &&
        matchesBiomassScope(req.biomassTypes, rec.biomassType) &&
        isLocationMatch(req.preferredLocation, rec.barangay)
    );
    if (exactMatches.length > 0) return exactMatches.map((r) => r.id);

    return baseRecords
      .filter(
        (rec) =>
          rec.status === 'VALIDATED' && matchesBiomassScope(req.biomassTypes, rec.biomassType)
      )
      .map((r) => r.id);
  };

  useEffect(() => {
    if (!activeReport) return;
    const basePrice = getBasePackagePrice(activeReport);
    const extraFee = Math.max(0, Number(activeReport.extraScopeFee ?? 0));

    setStatus(activeReport.status);
    setExtraScopeFee(String(extraFee));
    setAgreedFeeAmount(
      activeReport.agreedFeeAmount !== undefined
        ? String(activeReport.agreedFeeAmount)
        : String(basePrice + extraFee)
    );
    setReportPreparationExpense(
      activeReport.reportPreparationExpense !== undefined
        ? String(activeReport.reportPreparationExpense)
        : '0'
    );
    setCoordinatorNote(
      activeReport.preparedReport?.executiveSummary || activeReport.cooperativeNotes || ''
    );
    setIncludedRecordIds(
      activeReport.preparedReport?.includedRecordIds &&
        activeReport.preparedReport.includedRecordIds.length > 0
        ? activeReport.preparedReport.includedRecordIds
        : autoMatchRecords(activeReport)
    );
    setShowInternalCost(false);
    setFeedback(null);
    setMessageInput('');
  }, [activeReport?.id]);

  const liveAnalytics = useMemo(() => {
    if (!activeReport) return null;
    return computeReportAssessment(activeReport, records, includedRecordIds);
  }, [activeReport, records, includedRecordIds]);

  const draftPreparedReport: PreparedReportData | undefined = useMemo(() => {
    if (!activeReport) return undefined;
    return {
      title:
        activeReport.preparedReport?.title ||
        `Biomass Availability & Supply Assessment — ${activeReport.organizationName}`,
      executiveSummary: coordinatorNote.trim(),
      assessmentSummary: undefined,
      seasonalNote: activeReport.preparedReport?.seasonalNote,
      assumptionsNote:
        activeReport.preparedReport?.assumptionsNote ||
        'Quantities reflect net available supply after deducting internal use and existing reservations (1.0 MT = 1,000 kg = 20 × 50kg bags).',
      includeGisMap: true,
      includeSeasonalAnalysis: true,
      includeSupplyMatching: true,
      includeConcentrationAnalysis: true,
      includedSections: [
        '1. Report Overview',
        '2. Biomass Availability Summary',
        '3. Source Locations and GIS Map',
        '4. Project Supply Matching and Gap Analysis',
        '5. Seasonal and Historical Information',
        '6. Report Limitations',
      ],
      includedRecordIds,
      limitationsNote:
        activeReport.preparedReport?.limitationsNote ||
        'This report summarizes verified agricultural biomass supply recorded in AgriCycle at the time of preparation. It supports preliminary project planning and does not replace a full feasibility study or guarantee future supply availability.',
      generatedAt: new Date().toISOString(),
      preparedBy: user.name,
    };
  }, [activeReport, coordinatorNote, includedRecordIds, user.name]);

  const handleSave = async (e: FormEvent, nextStatus?: ReportRequestStatus) => {
    e.preventDefault();
    if (!activeReport || !draftPreparedReport) return;
    setSaving(true);
    setFeedback(null);

    const finalStatus = nextStatus ?? status;
    const totalFee = Math.max(0, Number(agreedFeeAmount) || 0);
    const extraFee = Math.max(0, Number(extraScopeFee) || 0);

    try {
      const { report } = await api.updateReportRequest(activeReport.id, {
        actorId: user.id,
        status: finalStatus,
        cooperativeNotes: coordinatorNote.trim(),
        pricingBasis: `${getPackageName(activeReport.reportPackage)} · ${activeReport.preferredLocation}`,
        proposedFeeNote:
          totalFee === 0
            ? 'Institutional LGU Planning Report — ₱0.00'
            : `Report Fee: ${formatPHP(totalFee)}`,
        agreedFeeAmount: totalFee,
        extraScopeFee: extraFee,
        reportPreparationExpense: Math.max(0, Number(reportPreparationExpense) || 0),
        preparedReport: draftPreparedReport,
      });
      onReportUpdated(report);
      setStatus(report.status);
      setFeedback(
        finalStatus === 'QUOTED'
          ? `Price sent to ${report.organizationName} for approval.`
          : finalStatus === 'RELEASED'
          ? `Report ${report.id} has been released to ${report.organizationName}.`
          : `Saved updates for ${report.id}.`
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to save report updates.');
    } finally {
      setSaving(false);
    }
  };

  const handleSendMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeReport || !messageInput.trim()) return;
    setSendingMessage(true);
    setFeedback(null);
    try {
      const { report } = await api.sendReportMessage(activeReport.id, {
        senderId: user.id,
        note: messageInput.trim(),
      });
      onReportUpdated(report);
      setMessageInput('');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSendingMessage(false);
    }
  };

  const basePrice = activeReport ? getBasePackagePrice(activeReport) : 0;
  const computedExtra = Math.max(0, Number(extraScopeFee) || 0);
  const computedTotal = Math.max(0, Number(agreedFeeAmount) || 0);
  const internalExpense = Math.max(0, Number(reportPreparationExpense) || 0);

  return (
    <div className="space-y-4">
      {!activeReport ? (
        <>
          {/* Clean Search & 7-Status Filter */}
          <div className="bg-white border border-[#E8E4DC] rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 no-print">
            <div className="flex flex-col sm:flex-row gap-3 flex-1">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-[#69756F] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search request number, organization, biomass, or location..."
                  className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#E8E4DC] text-sm"
                />
              </div>
              <select
                aria-label="Filter report requests by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-11 px-3.5 rounded-xl border border-[#E8E4DC] bg-white text-sm text-[#203B34]"
              >
                <option value="ALL">All Report Requests ({reports.length})</option>
                <option value="SUBMITTED">Submitted</option>
                <option value="UNDER_REVIEW">Under Review</option>
                <option value="QUOTED">Awaiting Customer Approval</option>
                <option value="IN_PREPARATION">In Preparation</option>
                <option value="READY_FOR_RELEASE">Ready for Release</option>
                <option value="RELEASED">Released</option>
                <option value="CLOSED">Closed</option>
              </select>
            </div>
            <span className="text-xs font-medium text-[#69756F]">
              Showing <strong className="text-[#203B34] font-mono-num">{filteredReports.length}</strong>{' '}
              report request(s)
            </span>
          </div>

          {/* Clean Scannable Custom Report Request List Table */}
          <section className="bg-white border border-[#E8E4DC] rounded-2xl overflow-hidden no-print">
            <div className="px-5 py-4 border-b border-[#E8E4DC] bg-[#F7F5EF] flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-[#203B34]">Custom Report Request List</h2>
                <p className="text-xs text-[#69756F]">
                  Select any request to review details, prepare the 6-section report, or message the customer.
                </p>
              </div>
            </div>

            {filteredReports.length === 0 ? (
              <div className="p-10 text-center text-sm text-[#69756F]">
                No customized report requests match your search or status filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-[#F7F5EF]/70 border-b border-[#E8E4DC] text-xs text-[#69756F]">
                      <th className="py-3 px-4 font-semibold">Request Number</th>
                      <th className="py-3 px-4 font-semibold">Customer / Organization</th>
                      <th className="py-3 px-4 font-semibold">Report Type</th>
                      <th className="py-3 px-4 font-semibold">Biomass Type</th>
                      <th className="py-3 px-4 font-semibold">Requested Location</th>
                      <th className="py-3 px-4 font-semibold">Date Requested</th>
                      <th className="py-3 px-4 font-semibold text-right">Report Price</th>
                      <th className="py-3 px-4 font-semibold">Current Status</th>
                      <th className="py-3 px-4 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8E4DC]">
                    {filteredReports.map((rep) => (
                      <tr
                        key={rep.id}
                        onClick={() => setSelectedId(rep.id)}
                        className="hover:bg-[#F7F5EF] transition-colors cursor-pointer"
                      >
                        <td className="py-3.5 px-4 font-mono-num text-xs font-bold text-[#3F805B] whitespace-nowrap">
                          {rep.id}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="font-semibold text-[#203B34] block">
                            {rep.organizationName}
                          </span>
                          <span className="text-xs text-[#69756F]">{rep.contactPerson}</span>
                        </td>
                        <td className="py-3.5 px-4 text-xs font-medium text-[#26352F]">
                          {getPackageName(rep.reportPackage)}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#26352F]">
                          {rep.biomassTypes.join(', ')}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#69756F] max-w-[180px] truncate">
                          {rep.preferredLocation}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-mono-num text-[#69756F] whitespace-nowrap">
                          {formatDateShort(rep.createdAt)}
                        </td>
                        <td className="py-3.5 px-4 text-right text-xs font-mono-num font-bold text-[#203B34] whitespace-nowrap">
                          {formatPHP(getDisplayTotalFee(rep))}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <StatusBadge status={rep.status} />
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedId(rep.id);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#EAF2EC] hover:bg-[#3F805B] text-[#203B34] hover:text-white text-xs font-semibold transition-colors cursor-pointer"
                          >
                            Open
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : (
        <div className="space-y-5 no-print">
          {/* Detail Top Header */}
          <div className="bg-white border border-[#E8E4DC] rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E8E4DC] pb-4">
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3F805B] hover:underline cursor-pointer mb-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Report Request List</span>
                </button>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-mono-num text-xs font-bold text-[#3F805B] inline-flex items-center gap-1">
                    <FileBarChart2 className="w-3.5 h-3.5" />
                    {activeReport.id}
                  </span>
                  <StatusBadge status={activeReport.status} />
                </div>
                <h2 className="text-xl font-bold text-[#203B34]">{activeReport.organizationName}</h2>
                <p className="text-xs text-[#69756F]">
                  Requested {formatDateShort(activeReport.createdAt)} · {activeReport.purpose}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowPrintModal(true)}
                className="h-10 px-4 rounded-xl border border-[#3F805B] bg-[#EAF2EC] hover:bg-[#3F805B] text-[#203B34] hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Eye className="w-4 h-4" />
                <span>Preview Report</span>
              </button>
            </div>

            {feedback && (
              <div className="p-3.5 rounded-xl bg-[#EAF2EC] border border-[#C6DDD0] text-xs font-medium text-[#203B34]">
                {feedback}
              </div>
            )}

            {/* 3 Clean Report Request Detail Blocks */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Block 1: Customer Information */}
              <div className="p-4 rounded-xl bg-[#F7F5EF] border border-[#E8E4DC] space-y-2.5 text-xs">
                <h3 className="font-bold uppercase tracking-wide text-[#69756F]">
                  1. Customer Information
                </h3>
                <div>
                  <span className="text-[#69756F] block">Organization</span>
                  <span className="font-bold text-[#203B34] text-sm">
                    {activeReport.organizationName}
                  </span>
                </div>
                <div>
                  <span className="text-[#69756F] block">Contact Person</span>
                  <span className="font-semibold text-[#26352F]">{activeReport.contactPerson}</span>
                </div>
                <div>
                  <span className="text-[#69756F] block">Contact Email</span>
                  <span className="text-[#26352F]">{activeReport.contactEmail}</span>
                </div>
                <div>
                  <span className="text-[#69756F] block">Customer Profile</span>
                  <span className="text-[#26352F]">{activeReport.customerProfile}</span>
                </div>
              </div>

              {/* Block 2: Report Requirements */}
              <div className="p-4 rounded-xl bg-[#F7F5EF] border border-[#E8E4DC] space-y-2.5 text-xs">
                <h3 className="font-bold uppercase tracking-wide text-[#69756F]">
                  2. Report Requirements
                </h3>
                <div>
                  <span className="text-[#69756F] block">Biomass Type(s)</span>
                  <span className="font-bold text-[#203B34]">
                    {activeReport.biomassTypes.join(', ')}
                  </span>
                </div>
                <div>
                  <span className="text-[#69756F] block">Requested Location</span>
                  <span className="font-semibold text-[#26352F]">
                    {activeReport.preferredLocation}
                  </span>
                </div>
                <div>
                  <span className="text-[#69756F] block">Reporting Period &amp; Target</span>
                  <span className="text-[#26352F] font-mono-num">
                    {activeReport.reportingPeriod}
                    {activeReport.requiredQuantity
                      ? ` · ${activeReport.requiredQuantity.toLocaleString('en-US')} ${
                          activeReport.requiredUnit || 'MT'
                        }`
                      : ' · Area overview'}
                  </span>
                </div>
                {activeReport.additionalInstructions && (
                  <div>
                    <span className="text-[#69756F] block">Customer Notes</span>
                    <span className="text-[#26352F]">{activeReport.additionalInstructions}</span>
                  </div>
                )}
              </div>

              {/* Block 3: Pricing */}
              <div className="p-4 rounded-xl bg-[#EAF2EC]/65 border border-[#C6DDD0] space-y-2.5 text-xs">
                <h3 className="font-bold uppercase tracking-wide text-[#203B34]">3. Pricing</h3>
                <div className="flex justify-between gap-2">
                  <span className="text-[#69756F]">Selected package</span>
                  <span className="font-semibold text-[#203B34] text-right">
                    {getPackageName(activeReport.reportPackage)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#69756F]">Price</span>
                  <span className="font-mono-num font-semibold text-[#203B34]">
                    {formatPHP(basePrice)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#69756F]">Additional charges</span>
                  <span className="font-mono-num font-semibold text-[#203B34]">
                    {formatPHP(computedExtra)}
                  </span>
                </div>
                <div className="flex justify-between gap-2 pt-2 border-t border-[#C6DDD0] text-sm font-bold text-[#203B34]">
                  <span>Total report fee</span>
                  <span className="font-mono-num text-[#3F805B]">{formatPHP(computedTotal)}</span>
                </div>
              </div>
            </div>

            {/* Simplified Report Preparation Form */}
            {liveAnalytics && (
              <form onSubmit={(e) => handleSave(e)} className="space-y-4 pt-2 border-t border-[#E8E4DC]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#203B34]">Report Preparation</h3>
                    <p className="text-xs text-[#69756F]">
                      Standard 6-section assessment report auto-compiled from verified AgriCycle supply records.
                    </p>
                  </div>
                </div>

                {/* Concise Compiled Summary Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-[#F7F5EF] border border-[#E8E4DC]">
                    <span className="text-[#69756F] block">Verified Sources Included</span>
                    <span className="text-base font-bold font-mono-num text-[#203B34]">
                      {liveAnalytics.verifiedIncludedRecords.length}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#EAF2EC] border border-[#C6DDD0]">
                    <span className="font-semibold text-[#3F805B] block">Available Volume</span>
                    <span className="text-base font-bold font-mono-num text-[#3F805B]">
                      {liveAnalytics.verifiedAvailableMT.toFixed(1)} MT
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F7F5EF] border border-[#E8E4DC]">
                    <span className="text-[#69756F] block">
                      {liveAnalytics.hasTargetQuantity
                        ? liveAnalytics.supplyGapMT > 0
                          ? 'Supply Gap'
                          : 'Supply Surplus'
                        : 'Barangays Covered'}
                    </span>
                    <span className="text-base font-bold font-mono-num text-[#203B34]">
                      {liveAnalytics.hasTargetQuantity
                        ? liveAnalytics.supplyGapMT > 0
                          ? `-${liveAnalytics.supplyGapMT.toFixed(1)} MT`
                          : `+${liveAnalytics.supplySurplusMT.toFixed(1)} MT`
                        : liveAnalytics.barangayBreakdown.length}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F7F5EF] border border-[#E8E4DC]">
                    <span className="text-[#69756F] block">Report Sections</span>
                    <span className="text-base font-bold font-mono-num text-[#203B34]">
                      6 Ready
                    </span>
                  </div>
                </div>

                {liveAnalytics.recordsRequiringConfirmation.length > 0 && (
                  <div className="p-3 rounded-xl bg-[#FFF3EE] border border-[#F6CCBD] flex items-center gap-2 text-xs text-[#26352F]">
                    <Info className="w-4 h-4 text-[#F36B3F] shrink-0" />
                    <span>
                      Some biomass records were excluded because they require verification or updated information.
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="rpt-status" className="block text-xs font-semibold text-[#203B34] mb-1">
                      Current Status
                    </label>
                    <select
                      id="rpt-status"
                      value={status}
                      onChange={(e) => setStatus(e.target.value as ReportRequestStatus)}
                      className="w-full h-11 px-3 rounded-xl border border-[#E8E4DC] bg-white text-sm"
                    >
                      <option value="SUBMITTED">Submitted</option>
                      <option value="UNDER_REVIEW">Under Review</option>
                      <option value="QUOTED">Awaiting Customer Approval</option>
                      <option value="IN_PREPARATION">In Preparation</option>
                      <option value="READY_FOR_RELEASE">Ready for Release</option>
                      <option value="RELEASED">Released</option>
                      <option value="CLOSED">Closed</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="rpt-extra-fee" className="block text-xs font-semibold text-[#203B34] mb-1">
                      Additional Charges (PHP)
                    </label>
                    <input
                      id="rpt-extra-fee"
                      type="number"
                      min="0"
                      step="any"
                      value={extraScopeFee}
                      onChange={(e) => {
                        const nextExtra = e.target.value;
                        setExtraScopeFee(nextExtra);
                        setAgreedFeeAmount(
                          String(Math.max(0, basePrice + (Number(nextExtra) || 0)))
                        );
                      }}
                      className="w-full h-11 px-3 rounded-xl border border-[#E8E4DC] bg-white text-sm font-mono-num"
                    />
                  </div>

                  <div>
                    <label htmlFor="rpt-fee" className="block text-xs font-semibold text-[#3F805B] mb-1">
                      Total Report Fee (PHP)
                    </label>
                    <input
                      id="rpt-fee"
                      type="number"
                      min="0"
                      step="any"
                      value={agreedFeeAmount}
                      onChange={(e) => setAgreedFeeAmount(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl border border-[#C6DDD0] bg-[#EAF2EC]/40 text-sm font-mono-num font-bold text-[#203B34]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="rpt-coord-note" className="block text-xs font-semibold text-[#203B34] mb-1">
                    Coordinator Note <span className="font-normal text-[#69756F]">(Optional summary note included in report)</span>
                  </label>
                  <textarea
                    id="rpt-coord-note"
                    rows={2}
                    value={coordinatorNote}
                    onChange={(e) => setCoordinatorNote(e.target.value)}
                    placeholder="Add a brief summary or planning note for the customer..."
                    className="w-full p-3 rounded-xl border border-[#E8E4DC] text-xs leading-relaxed"
                  />
                </div>

                {/* Collapsed-by-default Internal Preparation Cost */}
                <div className="border border-[#E8E4DC] rounded-xl overflow-hidden bg-[#F7F5EF]">
                  <button
                    type="button"
                    onClick={() => setShowInternalCost((v) => !v)}
                    className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold text-[#203B34] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-[#3F805B]" />
                      <span>Internal Preparation Cost – Cooperative Only</span>
                    </span>
                    <span className="inline-flex items-center gap-2 font-mono-num text-[#69756F]">
                      <span>{formatPHP(internalExpense)}</span>
                      {showInternalCost ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </span>
                  </button>

                  {showInternalCost && (
                    <div className="p-4 border-t border-[#E8E4DC] bg-white grid grid-cols-1 sm:grid-cols-3 gap-3 items-center text-xs">
                      <div>
                        <label htmlFor="rpt-prep-exp" className="block font-semibold text-[#203B34] mb-1">
                          Internal Preparation Expense (PHP)
                        </label>
                        <input
                          id="rpt-prep-exp"
                          type="number"
                          min="0"
                          step="any"
                          value={reportPreparationExpense}
                          onChange={(e) => setReportPreparationExpense(e.target.value)}
                          className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] bg-white text-sm font-mono-num"
                        />
                      </div>
                      <div>
                        <span className="text-[#69756F] block">Estimated Net Margin</span>
                        <span className="text-base font-bold font-mono-num text-[#3F805B]">
                          {formatPHP(computedTotal - internalExpense)}
                        </span>
                      </div>
                      <p className="text-[#69756F]">
                        Excluded from customer views and released PDF reports.
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#E8E4DC]">
                  {(activeReport.status === 'SUBMITTED' || activeReport.status === 'UNDER_REVIEW') && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={(e) => handleSave(e, 'QUOTED')}
                      className="h-10 px-4 rounded-xl bg-[#F36B3F] hover:bg-[#DF592D] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                    >
                      Send Price for Approval
                    </button>
                  )}

                  <button
                    type="submit"
                    disabled={saving}
                    className="h-10 px-4 rounded-xl border border-[#3F805B] bg-white hover:bg-[#EAF2EC] text-[#203B34] text-xs font-semibold cursor-pointer"
                  >
                    {saving ? 'Saving...' : 'Save Updates'}
                  </button>

                  {activeReport.status !== 'RELEASED' && activeReport.status !== 'CLOSED' && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={(e) => handleSave(e, 'RELEASED')}
                      className="h-10 px-4 rounded-xl bg-[#3F805B] hover:bg-[#2F6647] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Release Report</span>
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>

          {/* Separate Compact Conversation Card */}
          <section className="bg-white border border-[#E8E4DC] rounded-2xl p-5 sm:p-6 space-y-4">
            <h3 className="text-sm font-bold text-[#203B34] inline-flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#3F805B]" />
              <span>Conversation</span>
            </h3>

            {activeReport.communicationLog && activeReport.communicationLog.length > 0 ? (
              <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                {activeReport.communicationLog.map((entry) => {
                  const isCoordinator = entry.actorRole === 'COORDINATOR';
                  return (
                    <div
                      key={entry.id}
                      className={`p-3 rounded-xl border text-xs ${
                        isCoordinator
                          ? 'bg-[#EAF2EC]/70 border-[#C6DDD0]'
                          : 'bg-[#F7F5EF] border-[#E8E4DC]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                        <span className="font-bold text-[#203B34]">
                          {entry.actorName}{' '}
                          <span className="font-normal text-[#69756F]">
                            ({isCoordinator ? 'Cooperative' : 'Customer'})
                          </span>
                        </span>
                        <span className="font-mono-num text-[11px] text-[#69756F]">
                          {formatDateTime(entry.createdAt)}
                        </span>
                      </div>
                      <p className="text-[#26352F] leading-relaxed">{entry.note}</p>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-[#69756F]">No messages recorded yet.</p>
            )}

            <form onSubmit={handleSendMessage} className="flex items-center gap-2 pt-2 border-t border-[#E8E4DC]">
              <input
                type="text"
                value={messageInput}
                onChange={(e) => setMessageInput(e.target.value)}
                placeholder="Write a message to the customer..."
                className="flex-1 h-10 px-3.5 rounded-xl border border-[#E8E4DC] text-xs text-[#203B34]"
              />
              <button
                type="submit"
                disabled={sendingMessage || !messageInput.trim()}
                className="h-10 px-4 rounded-xl bg-[#3F805B] hover:bg-[#2F6647] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </form>
          </section>
        </div>
      )}

      {showPrintModal && activeReport && draftPreparedReport && (
        <AssessmentReportDocument
          report={activeReport}
          records={records}
          overridePreparedReport={draftPreparedReport}
          overrideIncludedIds={includedRecordIds}
          modalTitle={`Report Preview — ${activeReport.id}`}
          onClose={() => setShowPrintModal(false)}
        />
      )}
    </div>
  );
}
