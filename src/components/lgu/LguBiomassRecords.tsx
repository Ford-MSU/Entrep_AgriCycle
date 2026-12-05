import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  Info,
  MessageSquarePlus,
  Search,
  Send,
} from 'lucide-react';
import { StatusBadge } from '../StatusBadge';
import { api } from '../../lib/api';
import {
  formatAvailabilityWindow,
  formatDateShort,
  formatDateTime,
  formatQuantity,
} from '../../lib/format';
import type {
  BiomassRecord,
  FeedbackCategory,
  InstitutionalFeedback,
  SafeUser,
} from '../../types/agricycle';

interface LguBiomassRecordsListProps {
  records: BiomassRecord[];
  onViewRecord: (recordId: string) => void;
}

export function LguBiomassRecordsList({
  records,
  onViewRecord,
}: LguBiomassRecordsListProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [locationFilter, setLocationFilter] = useState('ALL');
  const [contribFilter, setContribFilter] = useState('ALL');
  const [availFilter, setAvailFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [periodFilter, setPeriodFilter] = useState<'ALL' | '7D' | '30D'>('ALL');

  const baseRecords = useMemo(
    () => records.filter((r) => !r.isAggregationGroup && r.status !== 'DRAFT'),
    [records]
  );

  const biomassTypes = useMemo(
    () => ['ALL', ...Array.from(new Set(baseRecords.map((r) => r.biomassType))).sort()],
    [baseRecords]
  );
  const locations = useMemo(
    () => ['ALL', ...Array.from(new Set(baseRecords.map((r) => r.barangay))).sort()],
    [baseRecords]
  );
  const contributorTypes = useMemo(
    () => ['ALL', ...Array.from(new Set(baseRecords.map((r) => r.sourceType))).sort()],
    [baseRecords]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const nowMs = Date.now();
    return baseRecords
      .filter((r) => {
        if (typeFilter !== 'ALL' && r.biomassType !== typeFilter) return false;
        if (locationFilter !== 'ALL' && r.barangay !== locationFilter) return false;
        if (contribFilter !== 'ALL' && r.sourceType !== contribFilter) return false;
        if (availFilter !== 'ALL' && r.externalAvailability !== availFilter) return false;
        if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
        if (periodFilter !== 'ALL') {
          const days = periodFilter === '7D' ? 7 : 30;
          const ageMs = nowMs - new Date(r.lastUpdatedAt).getTime();
          if (ageMs > days * 86400000) return false;
        }
        if (!q) return true;
        return (
          r.id.toLowerCase().includes(q) ||
          r.biomassType.toLowerCase().includes(q) ||
          r.sourceName.toLowerCase().includes(q) ||
          r.barangay.toLowerCase().includes(q)
        );
      })
      .sort(
        (a, b) =>
          new Date(b.lastUpdatedAt).getTime() - new Date(a.lastUpdatedAt).getTime()
      );
  }, [
    baseRecords,
    search,
    typeFilter,
    locationFilter,
    contribFilter,
    availFilter,
    statusFilter,
    periodFilter,
  ]);

  const resetFilters = () => {
    setSearch('');
    setTypeFilter('ALL');
    setLocationFilter('ALL');
    setContribFilter('ALL');
    setAvailFilter('ALL');
    setStatusFilter('ALL');
    setPeriodFilter('ALL');
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#E1E8E2] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#202B25]">Authorized Biomass Records</h2>
          <p className="text-sm text-[#647067] mt-0.5">
            Read-only institutional view of official biomass records maintained by the Cooperative Biomass Hub.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#EFF5EF] border border-[#C5DBC8] text-xs font-semibold text-[#245D43] shrink-0">
          <Eye className="w-3.5 h-3.5" />
          <span>Read-Only Access</span>
        </span>
      </div>

      {/* Filters */}
      <section className="bg-white border border-[#E1E8E2] rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="sm:col-span-2 relative">
            <Search className="w-4 h-4 text-[#647067] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by biomass type, general source, barangay, or record ID..."
              className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
            />
          </div>
          <select
            aria-label="Filter by biomass type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25]"
          >
            {biomassTypes.map((t) => (
              <option key={t} value={t}>
                {t === 'ALL' ? 'All Biomass Types' : t}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by barangay"
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            className="h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25]"
          >
            {locations.map((loc) => (
              <option key={loc} value={loc}>
                {loc === 'ALL' ? 'All Barangays' : loc}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <select
            aria-label="Filter by contributor type"
            value={contribFilter}
            onChange={(e) => setContribFilter(e.target.value)}
            className="h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25]"
          >
            {contributorTypes.map((c) => (
              <option key={c} value={c}>
                {c === 'ALL' ? 'All Contributor Types' : c}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by availability classification"
            value={availFilter}
            onChange={(e) => setAvailFilter(e.target.value)}
            className="h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25]"
          >
            <option value="ALL">All Availability Classifications</option>
            <option value="Available to Others / Market">Available to Others / Market</option>
            <option value="Not Available to Others (Internal Only)">
              Internal Use Only
            </option>
          </select>
          <select
            aria-label="Filter by validation status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25]"
          >
            <option value="ALL">All Validation Statuses</option>
            <option value="VALIDATED">Verified</option>
            <option value="SUBMITTED">Submitted (Pending)</option>
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="RETURNED">Returned</option>
            <option value="STALE">Stale</option>
            <option value="REJECTED">Rejected</option>
          </select>
          <select
            aria-label="Filter by reporting or update period"
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value as 'ALL' | '7D' | '30D')}
            className="h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25]"
          >
            <option value="ALL">All Update Periods</option>
            <option value="7D">Updated in Last 7 Days</option>
            <option value="30D">Updated in Last 30 Days</option>
          </select>
        </div>

        <div className="flex items-center justify-between text-xs text-[#647067] pt-1">
          <span>
            Showing <strong className="text-[#202B25] font-mono-num">{filtered.length}</strong> of{' '}
            <span className="font-mono-num">{baseRecords.length}</span> official records
          </span>
          <button
            type="button"
            onClick={resetFilters}
            className="font-semibold text-[#245D43] hover:underline cursor-pointer"
          >
            Reset all filters
          </button>
        </div>
      </section>

      {/* Read-Only Table */}
      <div className="bg-white border border-[#E1E8E2] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E1E8E2] bg-[#F7F8F5] text-xs font-semibold text-[#647067]">
                <th className="py-3.5 px-4">Biomass Type</th>
                <th className="py-3.5 px-3">General Source / Contributor Type</th>
                <th className="py-3.5 px-3">Location</th>
                <th className="py-3.5 px-3">Reported Qty</th>
                <th className="py-3.5 px-3">Available Qty</th>
                <th className="py-3.5 px-3">Availability Period</th>
                <th className="py-3.5 px-3">Validation Status</th>
                <th className="py-3.5 px-3">Last Updated</th>
                <th className="py-3.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E1E8E2] text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-[#647067]">
                    No biomass records match your selected filters.
                  </td>
                </tr>
              ) : (
                filtered.map((rec) => (
                  <tr key={rec.id} className="hover:bg-[#F7F8F5]/70 transition-colors">
                    <td className="py-3.5 px-4 align-top">
                      <div className="font-semibold text-[#202B25]">{rec.biomassType}</div>
                      <div className="text-xs text-[#647067] font-mono-num">
                        {rec.id}
                      </div>
                    </td>
                    <td className="py-3.5 px-3 align-top">
                      <div className="font-medium text-[#202B25]">{rec.sourceName}</div>
                      <div className="text-xs text-[#647067]">{rec.sourceType}</div>
                    </td>
                    <td className="py-3.5 px-3 align-top text-xs text-[#202B25]">
                      Brgy. {rec.barangay}, {rec.city}
                    </td>
                    <td className="py-3.5 px-3 align-top font-mono-num text-xs text-[#202B25]">
                      {formatQuantity(rec.reportedQuantity, rec.unit)}
                    </td>
                    <td className="py-3.5 px-3 align-top font-mono-num text-xs font-bold text-[#245D43]">
                      {formatQuantity(rec.availableQuantity, rec.unit)}
                    </td>
                    <td className="py-3.5 px-3 align-top text-xs text-[#202B25] whitespace-nowrap">
                      {formatAvailabilityWindow(rec.availabilityStart, rec.availabilityEnd)}
                    </td>
                    <td className="py-3.5 px-3 align-top">
                      <StatusBadge status={rec.status} />
                    </td>
                    <td className="py-3.5 px-3 align-top text-xs text-[#647067] whitespace-nowrap">
                      {formatDateShort(rec.lastUpdatedAt)}
                    </td>
                    <td className="py-3.5 px-4 align-top text-right">
                      <button
                        type="button"
                        onClick={() => onViewRecord(rec.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#C5DBC8] bg-[#EFF5EF] hover:bg-[#245D43] text-[#245D43] hover:text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <span>View</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

interface LguRecordDetailsProps {
  user: SafeUser;
  record: BiomassRecord;
  relatedFeedbacks: InstitutionalFeedback[];
  onBack: () => void;
  onFeedbackSubmitted: (feedback: InstitutionalFeedback) => void;
}

const FEEDBACK_CATEGORIES: FeedbackCategory[] = [
  'Possible Incorrect Information',
  'Outdated Biomass Availability',
  'Missing Biomass Source',
  'Location Information Concern',
  'Other Institutional Observation',
];

export function LguRecordDetails({
  user,
  record,
  relatedFeedbacks,
  onBack,
  onFeedbackSubmitted,
}: LguRecordDetailsProps) {
  const [category, setCategory] = useState<FeedbackCategory>('Outdated Biomass Availability');
  const [subject, setSubject] = useState(
    `Institutional observation on ${record.id} (${record.biomassType})`
  );
  const [observation, setObservation] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedConfirmation, setSubmittedConfirmation] = useState<InstitutionalFeedback | null>(
    null
  );

  const handleSubmitObservation = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmittedConfirmation(null);

    if (!subject.trim() || !observation.trim()) {
      setError('Please enter a brief subject and your observation note.');
      return;
    }

    setSubmitting(true);
    try {
      const { feedback } = await api.submitFeedback({
        actorId: user.id,
        relatedRecordId: record.id,
        category,
        subject: subject.trim(),
        observation: observation.trim(),
      });
      onFeedbackSubmitted(feedback);
      setSubmittedConfirmation(feedback);
      setObservation('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit observation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#245D43] hover:underline mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Biomass Records</span>
          </button>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl font-bold text-[#202B25]">
              {record.biomassType} — {record.sourceName}
            </h2>
            <StatusBadge status={record.status} />
          </div>
          <p className="text-sm text-[#647067] mt-1">
            Record <span className="font-mono-num font-semibold text-[#202B25]">{record.id}</span> ·{' '}
            Read-only authorized institutional view
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left 8 Sections (Sections 1–8) */}
        <div className="lg:col-span-7 space-y-5">
          {/* 1. Biomass Overview */}
          <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 space-y-3">
            <h3 className="text-base font-bold text-[#202B25] border-b border-[#E1E8E2] pb-2.5">
              1. Biomass Overview
            </h3>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-[#647067]">Biomass Type</dt>
                <dd className="mt-0.5 font-semibold text-[#202B25]">{record.biomassType}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#647067]">Unit of Measure</dt>
                <dd className="mt-0.5 text-[#202B25]">{record.unit}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#647067]">Availability Classification</dt>
                <dd className="mt-0.5 text-[#202B25]">{record.externalAvailability}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#647067]">Present Utilization</dt>
                <dd className="mt-0.5 text-[#202B25]">{record.currentUse}</dd>
              </div>
            </dl>
          </section>

          {/* 2. Source and Location */}
          <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 space-y-3">
            <h3 className="text-base font-bold text-[#202B25] border-b border-[#E1E8E2] pb-2.5">
              2. Source and General Location
            </h3>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-[#647067]">Source / Contributor</dt>
                <dd className="mt-0.5 font-semibold text-[#202B25]">{record.sourceName}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#647067]">Contributor Type</dt>
                <dd className="mt-0.5 text-[#202B25]">{record.sourceType}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#647067]">General Location</dt>
                <dd className="mt-0.5 text-[#202B25]">
                  Barangay {record.barangay}, {record.city}
                </dd>
                <dd className="text-xs text-[#647067] font-mono-num">
                  {record.coordinates.lat.toFixed(4)}, {record.coordinates.lng.toFixed(4)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#647067]">Access Notes</dt>
                <dd className="mt-0.5 text-[#202B25]">{record.accessNotes}</dd>
              </div>
            </dl>
            <p className="text-xs text-[#647067]">
              Private contributor contact phone numbers are restricted to Cooperative Hub coordination.
            </p>
          </section>

          {/* 3 & 4. Reported, Available, Utilization & Reserved Quantities */}
          <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-[#202B25] border-b border-[#E1E8E2] pb-2.5">
              3–4. Reported, Utilization, Reserved &amp; Available Quantities
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2]">
                <span className="text-xs text-[#647067] block">Reported Total</span>
                <span className="text-base font-bold text-[#202B25] font-mono-num">
                  {formatQuantity(record.reportedQuantity, record.unit)}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#EAF2EC]/55 border border-[#D4E2D9]">
                <span className="text-xs font-semibold text-[#203B34] block">Internal Use</span>
                <span className="text-base font-semibold text-[#203B34] font-mono-num">
                  {formatQuantity(record.internalUseQuantity, record.unit)}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#FFF3EE] border border-[#F6CCBD]">
                <span className="text-xs font-semibold text-[#C84C22] block">Reserved</span>
                <span className="text-base font-semibold text-[#C84C22] font-mono-num">
                  {formatQuantity(record.reservedQuantity, record.unit)}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-[#EAF2EC] border border-[#C6DDD0]">
                <span className="text-xs font-semibold text-[#3F805B] block">
                  Remaining Available
                </span>
                <span className="text-base font-bold text-[#3F805B] font-mono-num">
                  {formatQuantity(record.availableQuantity, record.unit)}
                </span>
              </div>
            </div>
          </section>

          {/* 5 & 6. Availability Period & Condition / Storage */}
          <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 space-y-3">
            <h3 className="text-base font-bold text-[#202B25] border-b border-[#E1E8E2] pb-2.5">
              5–6. Availability Period, Condition &amp; Storage
            </h3>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-[#647067]">Availability Period</dt>
                <dd className="mt-0.5 font-medium text-[#202B25]">
                  {formatAvailabilityWindow(record.availabilityStart, record.availabilityEnd)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#647067]">Biomass Condition</dt>
                <dd className="mt-0.5 font-medium text-[#202B25]">{record.condition}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#647067]">Storage Setup</dt>
                <dd className="mt-0.5 font-medium text-[#202B25]">{record.storageSetup}</dd>
              </div>
              {record.conditionNotes && (
                <div>
                  <dt className="text-xs text-[#647067]">Condition Notes</dt>
                  <dd className="mt-0.5 text-[#202B25]">{record.conditionNotes}</dd>
                </div>
              )}
            </dl>
          </section>

          {/* 7 & 8. Validation Status & Record History */}
          <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-[#202B25] border-b border-[#E1E8E2] pb-2.5">
              7–8. Official Validation Status &amp; Record History
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[#647067] block">Validation Basis</span>
                <span className="font-semibold text-[#202B25]">{record.validationBasis}</span>
              </div>
              <div>
                <span className="text-[#647067] block">Last Updated</span>
                <span className="font-semibold text-[#202B25]">
                  {formatDateTime(record.lastUpdatedAt)}
                </span>
              </div>
            </div>

            {record.validationHistory && record.validationHistory.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[#E1E8E2]">
                <p className="text-xs font-bold text-[#647067]">Cooperative Validation History</p>
                {record.validationHistory.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge status={ev.decision} />
                      <span className="text-[#647067] font-mono-num">
                        {formatDateTime(ev.createdAt)}
                      </span>
                    </div>
                    <p className="font-semibold text-[#202B25]">
                      {ev.basis} · {ev.validatorName}
                    </p>
                    <p className="text-[#647067]">{ev.remarks}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Institutional Review and Data Feedback (Section 6) */}
        <div className="lg:col-span-5 space-y-5">
          <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 space-y-4">
            <div className="flex items-center gap-2 border-b border-[#E1E8E2] pb-2.5">
              <MessageSquarePlus className="w-4 h-4 text-[#245D43]" />
              <h3 className="text-base font-bold text-[#202B25]">
                Institutional Review and Data Feedback
              </h3>
            </div>

            <div className="p-3.5 rounded-xl bg-[#EFF5EF] border border-[#C5DBC8] flex items-start gap-2.5 text-xs text-[#202B25]">
              <Info className="w-4 h-4 text-[#245D43] shrink-0 mt-0.5" />
              <span>
                The Cooperative Biomass Hub manages and validates official records. Use this form to submit observations or flag outdated/incorrect details without altering the official record or its validation history.
              </span>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
                {error}
              </div>
            )}

            {submittedConfirmation && (
              <div className="p-3.5 rounded-xl bg-[#EFF5EF] border border-[#C5DBC8] text-xs text-[#245D43] space-y-1">
                <p className="font-bold inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  Observation forwarded to Cooperative ({submittedConfirmation.id})
                </p>
                <p className="text-[#202B25]">
                  The cooperative coordinator will review your observation and decide whether the official record requires revalidation.
                </p>
              </div>
            )}

            <form onSubmit={handleSubmitObservation} className="space-y-3.5">
              <div>
                <label htmlFor="lgu-fb-cat" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Feedback Category
                </label>
                <select
                  id="lgu-fb-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as FeedbackCategory)}
                  className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25]"
                >
                  {FEEDBACK_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="lgu-fb-subj" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Observation Subject
                </label>
                <input
                  id="lgu-fb-subj"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
                />
              </div>

              <div>
                <label htmlFor="lgu-fb-obs" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Institutional Observation / Note to Cooperative
                </label>
                <textarea
                  id="lgu-fb-obs"
                  rows={4}
                  value={observation}
                  onChange={(e) => setObservation(e.target.value)}
                  placeholder="Describe potentially incorrect quantities, outdated harvest window, or location notes..."
                  className="w-full p-3 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 px-4 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'Forwarding to Cooperative...' : 'Send Observation to Cooperative'}</span>
              </button>
            </form>
          </section>

          {/* Existing observations linked to this record */}
          <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#202B25] border-b border-[#E1E8E2] pb-2">
              Your Observations on {record.id} ({relatedFeedbacks.length})
            </h3>
            {relatedFeedbacks.length === 0 ? (
              <p className="text-xs text-[#647067]">
                No institutional observations have been submitted for this record yet.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {relatedFeedbacks.map((fb) => (
                  <li
                    key={fb.id}
                    className="p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-num font-bold text-[#245D43]">{fb.id}</span>
                      <StatusBadge status={fb.status} />
                    </div>
                    <p className="font-semibold text-[#202B25]">{fb.category}</p>
                    <p className="text-[#647067]">{fb.observation}</p>
                    {fb.cooperativeResponse && (
                      <p className="text-[#245D43] font-medium pt-1">
                        Cooperative Reply: {fb.cooperativeResponse}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
