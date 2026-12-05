import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Plus,
  Search,
  ShieldCheck,
  AlertTriangle,
  XCircle,
  Clock,
} from 'lucide-react';
import { StatusBadge } from '../StatusBadge';
import { api } from '../../lib/api';
import {
  formatAvailabilityWindow,
  formatDateShort,
  formatDateTime,
  formatPHP,
  formatQuantity,
  getCatalogPricePerKg,
  getRecordPricePerKg,
} from '../../lib/format';
import type { BiomassRecord, RecordStatus, SafeUser } from '../../types/agricycle';

interface SourcesAndRecordsListProps {
  records: BiomassRecord[];
  onAddNew: () => void;
  onViewRecord: (recordId: string) => void;
}

export function SourcesAndRecordsList({
  records,
  onAddNew,
  onViewRecord,
}: SourcesAndRecordsListProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [contribFilter, setContribFilter] = useState('ALL');
  const [locationFilter, setLocationFilter] = useState('ALL');
  const [availFilter, setAvailFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortOrder, setSortOrder] = useState<'NEWEST' | 'OLDEST'>('NEWEST');

  const baseRecords = useMemo(() => records.filter((r) => !r.isAggregationGroup), [records]);

  const biomassTypes = useMemo(
    () => ['ALL', ...Array.from(new Set(baseRecords.map((r) => r.biomassType))).sort()],
    [baseRecords]
  );
  const contributorTypes = useMemo(
    () => ['ALL', ...Array.from(new Set(baseRecords.map((r) => r.sourceType))).sort()],
    [baseRecords]
  );
  const locations = useMemo(
    () => ['ALL', ...Array.from(new Set(baseRecords.map((r) => r.barangay))).sort()],
    [baseRecords]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return baseRecords
      .filter((r) => {
        if (typeFilter !== 'ALL' && r.biomassType !== typeFilter) return false;
        if (contribFilter !== 'ALL' && r.sourceType !== contribFilter) return false;
        if (locationFilter !== 'ALL' && r.barangay !== locationFilter) return false;
        if (availFilter !== 'ALL' && r.externalAvailability !== availFilter) return false;
        if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
        if (!q) return true;
        return (
          r.id.toLowerCase().includes(q) ||
          r.biomassType.toLowerCase().includes(q) ||
          r.sourceName.toLowerCase().includes(q) ||
          r.barangay.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const diff =
          new Date(b.lastUpdatedAt).getTime() - new Date(a.lastUpdatedAt).getTime();
        return sortOrder === 'NEWEST' ? diff : -diff;
      });
  }, [
    baseRecords,
    search,
    typeFilter,
    contribFilter,
    locationFilter,
    availFilter,
    statusFilter,
    sortOrder,
  ]);

  const resetFilters = () => {
    setSearch('');
    setTypeFilter('ALL');
    setContribFilter('ALL');
    setLocationFilter('ALL');
    setAvailFilter('ALL');
    setStatusFilter('ALL');
    setSortOrder('NEWEST');
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#E1E8E2] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#202B25]">Sources &amp; Biomass Records</h2>
          <p className="text-sm text-[#647067] mt-0.5">
            Manage contributor records, track internal vs available quantities, and review validation status.
          </p>
        </div>
        <button
          type="button"
          onClick={onAddNew}
          className="h-11 px-4 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Biomass Record</span>
        </button>
      </div>

      {/* Multi-Filter Toolbar */}
      <section className="bg-white border border-[#E1E8E2] rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="sm:col-span-2 relative">
            <Search className="w-4 h-4 text-[#647067] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by biomass type, contributor, barangay, or record ID..."
              className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25] focus:outline-none focus:ring-2 focus:ring-[#245D43]/25 focus:border-[#245D43]"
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
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <select
            aria-label="Filter by location"
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            className="h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25]"
          >
            {locations.map((loc) => (
              <option key={loc} value={loc}>
                {loc === 'ALL' ? 'All Locations (Barangay)' : loc}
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
              Not Available to Others (Internal Only)
            </option>
          </select>
          <select
            aria-label="Filter by validation status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25]"
          >
            <option value="ALL">All Validation Statuses</option>
            <option value="VALIDATED">Verified (Validated)</option>
            <option value="SUBMITTED">Submitted (Pending Review)</option>
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="RETURNED">Returned for Correction</option>
            <option value="STALE">Stale</option>
            <option value="REJECTED">Rejected</option>
            <option value="DRAFT">Draft</option>
          </select>
          <select
            aria-label="Sort by last updated date"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as 'NEWEST' | 'OLDEST')}
            className="h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25]"
          >
            <option value="NEWEST">Last Updated: Newest First</option>
            <option value="OLDEST">Last Updated: Oldest First</option>
          </select>
        </div>

        <div className="flex items-center justify-between text-xs text-[#647067] pt-1">
          <span>
            Showing <strong className="text-[#202B25] font-mono-num">{filtered.length}</strong> of{' '}
            <span className="font-mono-num">{baseRecords.length}</span> contributor records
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

      {/* Table */}
      <div className="bg-white border border-[#E1E8E2] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E1E8E2] bg-[#F7F8F5] text-xs font-semibold text-[#647067]">
                <th className="py-3.5 px-4">Biomass Type</th>
                <th className="py-3.5 px-3">Source / Contributor</th>
                <th className="py-3.5 px-3">Location</th>
                <th className="py-3.5 px-3">Reported Qty</th>
                <th className="py-3.5 px-3">Available Qty</th>
                <th className="py-3.5 px-3">Supplier Price</th>
                <th className="py-3.5 px-3">Availability Period</th>
                <th className="py-3.5 px-3">Validation Status</th>
                <th className="py-3.5 px-3">Last Updated</th>
                <th className="py-3.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E1E8E2] text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-[#647067]">
                    No biomass records match your current filters.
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
                      {rec.barangay}, {rec.city}
                    </td>
                    <td className="py-3.5 px-3 align-top font-mono-num text-xs text-[#202B25]">
                      {formatQuantity(rec.reportedQuantity, rec.unit)}
                    </td>
                    <td className="py-3.5 px-3 align-top font-mono-num text-xs font-bold text-[#245D43]">
                      {formatQuantity(rec.availableQuantity, rec.unit)}
                    </td>
                    <td className="py-3.5 px-3 align-top text-xs">
                      <span className="font-mono-num font-semibold text-[#202B25]">
                        {formatPHP(getRecordPricePerKg(rec))}/kg
                      </span>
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

interface CoopRecordDetailsProps {
  user: SafeUser;
  record: BiomassRecord;
  onBack: () => void;
  onRecordUpdated: (updated: BiomassRecord) => void;
}

export function CoopRecordDetails({
  user,
  record,
  onBack,
  onRecordUpdated,
}: CoopRecordDetailsProps) {
  const [basis, setBasis] = useState('Documentary Review (Barangay/Coop records)');
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [priceStatus, setPriceStatus] = useState<'CONFIRMED' | 'AWAITING_CONFIRMATION'>('CONFIRMED');
  const [priceAmount, setPriceAmount] = useState(
    record.supplierPriceAmount && record.supplierPriceAmount > 0
      ? String(record.supplierPriceAmount)
      : String(getCatalogPricePerKg(record.biomassType))
  );
  const [priceUnit, setPriceUnit] = useState<'per kg' | 'per MT' | 'per 50kg bag'>(
    record.supplierPriceAmount && record.supplierPriceAmount > 0
      ? record.supplierPriceUnit || 'per kg'
      : 'per kg'
  );
  const [priceNote, setPriceNote] = useState(record.supplierPriceNote || '');
  const [priceSaving, setPriceSaving] = useState(false);
  const [priceMsg, setPriceMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSavePricing = async (e: FormEvent) => {
    e.preventDefault();
    setPriceMsg(null);
    const num = priceAmount.trim() ? Number(priceAmount) : undefined;
    if (!num || !Number.isFinite(num) || num <= 0) {
      setPriceMsg({
        type: 'err',
        text: 'Enter a valid selling price greater than 0 PHP.',
      });
      return;
    }
    setPriceSaving(true);
    try {
      const { record: updated } = await api.updateBiomassPricing(record.id, {
        actorId: user.id,
        supplierPriceStatus: 'CONFIRMED',
        supplierPriceAmount: num,
        supplierPriceUnit: priceUnit,
        supplierPriceNote: priceNote.trim() || undefined,
      });
      onRecordUpdated(updated);
      setPriceStatus('CONFIRMED');
      setPriceMsg({
        type: 'ok',
        text: 'Supplier selling price updated.',
      });
    } catch (err) {
      setPriceMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save supplier price.',
      });
    } finally {
      setPriceSaving(false);
    }
  };

  const handleDecision = async (decision: RecordStatus, e?: FormEvent) => {
    if (e) e.preventDefault();
    setFeedback(null);

    if ((decision === 'RETURNED' || decision === 'REJECTED') && !remarks.trim()) {
      setFeedback({
        type: 'err',
        text: 'Please provide validation remarks explaining what needs correction or why this record is rejected.',
      });
      return;
    }

    setBusy(true);
    try {
      const { record: updated } = await api.validateBiomassRecord(record.id, {
        actorId: user.id,
        decision,
        basis,
        remarks: remarks.trim() || undefined,
      });
      onRecordUpdated(updated);
      setRemarks('');
      setFeedback({
        type: 'ok',
        text: `Record status updated to ${decision}. Validation history has been recorded.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to update validation status.',
      });
    } finally {
      setBusy(false);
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
            <span>Back to Sources &amp; Records</span>
          </button>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl font-bold text-[#202B25]">
              {record.biomassType} — {record.sourceName}
            </h2>
            <StatusBadge status={record.status} />
          </div>
          <p className="text-sm text-[#647067] mt-1">
            Record <span className="font-mono-num font-semibold text-[#202B25]">{record.id}</span> ·{' '}
            {record.externalAvailability}
          </p>
        </div>
      </div>

      {/* 7 Structured Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 space-y-5">
          {/* 1. Source Information */}
          <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 space-y-3">
            <h3 className="text-base font-bold text-[#202B25] border-b border-[#E1E8E2] pb-2.5">
              1. Source Information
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
                <dt className="text-xs text-[#647067]">Location</dt>
                <dd className="mt-0.5 text-[#202B25]">
                  Barangay {record.barangay}, {record.city}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#647067]">Access Notes</dt>
                <dd className="mt-0.5 text-[#202B25]">{record.accessNotes}</dd>
              </div>
            </dl>
          </section>

          {/* 2. Biomass Information */}
          <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 space-y-3">
            <h3 className="text-base font-bold text-[#202B25] border-b border-[#E1E8E2] pb-2.5">
              2. Biomass Information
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
            </dl>
          </section>

          {/* 3. Quantity and Availability */}
          <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-[#202B25] border-b border-[#E1E8E2] pb-2.5">
              3. Quantity and Availability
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
                <span className="text-xs font-semibold text-[#3F805B] block">Remaining Available</span>
                <span className="text-base font-bold text-[#3F805B] font-mono-num">
                  {formatQuantity(record.availableQuantity, record.unit)}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-[#647067]">Availability Period</dt>
                <dd className="mt-0.5 font-medium text-[#202B25]">
                  {formatAvailabilityWindow(record.availabilityStart, record.availabilityEnd)}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#647067]">Market Listing Eligibility</dt>
                <dd className="mt-0.5 font-medium text-[#202B25]">
                  {record.status === 'VALIDATED' &&
                  record.externalAvailability === 'Available to Others / Market'
                    ? 'Visible to Buyers in Explore Biomass'
                    : `Not publicly listed (${record.status})`}
                </dd>
              </div>
            </div>
          </section>

          {/* 4. Condition and Storage Information */}
          <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 space-y-3">
            <h3 className="text-base font-bold text-[#202B25] border-b border-[#E1E8E2] pb-2.5">
              4. Condition and Storage Information
            </h3>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs text-[#647067]">Condition</dt>
                <dd className="mt-0.5 font-medium text-[#202B25]">{record.condition}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#647067]">Storage Setup</dt>
                <dd className="mt-0.5 font-medium text-[#202B25]">{record.storageSetup}</dd>
              </div>
              {record.conditionNotes && (
                <div className="sm:col-span-2">
                  <dt className="text-xs text-[#647067]">Condition Notes</dt>
                  <dd className="mt-0.5 text-[#202B25]">{record.conditionNotes}</dd>
                </div>
              )}
            </dl>
          </section>

          {/* 5. Present Use and Utilization */}
          <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 space-y-3">
            <h3 className="text-base font-bold text-[#202B25] border-b border-[#E1E8E2] pb-2.5">
              5. Present Use and Utilization
            </h3>
            <p className="text-sm text-[#202B25]">{record.currentUse}</p>
          </section>

          {/* Contributor-Confirmed Supplier Selling Price */}
          <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E1E8E2] pb-2.5">
              <div>
                <h3 className="text-base font-bold text-[#202B25]">
                  Supplier Selling Price (Contributor-Confirmed)
                </h3>
                <p className="text-xs text-[#647067]">
                  Paid directly to the biomass contributor; strictly separate from Cooperative physical service charges.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-[#F7F8F5] border border-[#E1E8E2] text-[#202B25] font-mono-num">
                {formatPHP(getRecordPricePerKg(record))}/kg
              </span>
            </div>

            {priceMsg && (
              <div
                className={`p-3 rounded-xl text-xs font-medium border ${
                  priceMsg.type === 'ok'
                    ? 'bg-[#EFF5EF] border-[#C5DBC8] text-[#245D43]'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                {priceMsg.text}
              </div>
            )}

            <form onSubmit={handleSavePricing} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="price-status" className="block text-xs font-semibold text-[#202B25] mb-1">
                    Price Status
                  </label>
                  <select
                    id="price-status"
                    value={priceStatus}
                    onChange={(e) =>
                      setPriceStatus(e.target.value as 'CONFIRMED' | 'AWAITING_CONFIRMATION')
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] bg-white text-xs text-[#202B25]"
                  >
                    <option value="CONFIRMED">Configured / Confirmed Price</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="price-amt" className="block text-xs font-semibold text-[#202B25] mb-1">
                    Selling Price (PHP)
                  </label>
                  <input
                    id="price-amt"
                    type="number"
                    min="0"
                    step="any"
                    value={priceAmount}
                    onChange={(e) => setPriceAmount(e.target.value)}
                    placeholder="e.g. 2.50"
                    className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] text-xs font-mono-num"
                  />
                </div>
                <div>
                  <label htmlFor="price-unit" className="block text-xs font-semibold text-[#202B25] mb-1">
                    Pricing Unit
                  </label>
                  <select
                    id="price-unit"
                    value={priceUnit}
                    onChange={(e) =>
                      setPriceUnit(e.target.value as 'per kg' | 'per MT' | 'per 50kg bag')
                    }
                    className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] bg-white text-xs text-[#202B25]"
                  >
                    <option value="per kg">per kg</option>
                    <option value="per MT">per MT</option>
                    <option value="per 50kg bag">per 50kg bag</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="price-note" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Supplier Price Note (Optional)
                </label>
                <input
                  id="price-note"
                  type="text"
                  value={priceNote}
                  onChange={(e) => setPriceNote(e.target.value)}
                  placeholder="e.g. Farm-gate price confirmed by coop officer; negotiable for bulk pickup"
                  className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] text-xs text-[#202B25]"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={priceSaving}
                  className="h-9 px-4 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                >
                  {priceSaving ? 'Saving...' : 'Save Supplier Price'}
                </button>
              </div>
            </form>
          </section>
        </div>

        {/* Right Column: Biomass Validation Workflow + Validation History + Update History */}
        <div className="lg:col-span-5 space-y-5">
          {/* Biomass Validation Action Panel */}
          <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E1E8E2] pb-2.5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#245D43]" />
                <h3 className="text-base font-bold text-[#202B25]">Biomass Validation Review</h3>
              </div>
              <StatusBadge status={record.status} />
            </div>

            {feedback && (
              <div
                className={`p-3 rounded-xl text-xs font-medium border ${
                  feedback.type === 'ok'
                    ? 'bg-[#EFF5EF] border-[#C5DBC8] text-[#245D43]'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                {feedback.text}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label htmlFor="val-basis" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Validation Basis
                </label>
                <select
                  id="val-basis"
                  value={basis}
                  onChange={(e) => setBasis(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25]"
                >
                  <option>Documentary Review (Barangay/Coop records)</option>
                  <option>Phone / Officer Verification</option>
                  <option>Field Inspection / Site Visit</option>
                  <option>LGU Farm Registry Cross-Reference</option>
                </select>
              </div>

              <div>
                <label htmlFor="val-remarks" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Validation Remarks / Correction Reason
                </label>
                <textarea
                  id="val-remarks"
                  rows={2}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Required if returning for correction or rejecting..."
                  className="w-full p-3 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDecision('VALIDATED')}
                  className="h-10 px-3 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Mark as Verified</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDecision('RETURNED')}
                  className="h-10 px-3 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <AlertTriangle className="w-4 h-4" />
                  <span>Return for Correction</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDecision('REJECTED')}
                  className="h-10 px-3 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <XCircle className="w-4 h-4" />
                  <span>Reject Record</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDecision('STALE')}
                  className="h-10 px-3 rounded-xl bg-[#F7F8F5] hover:bg-[#ECEFEA] border border-[#E1E8E2] text-[#202B25] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Clock className="w-4 h-4" />
                  <span>Flag as Stale</span>
                </button>
              </div>
              <p className="text-xs text-[#647067]">
                Only records marked <strong>Verified</strong> and set to Available to Others appear in the Buyer portal.
              </p>
            </div>
          </section>

          {/* 6. Validation History */}
          <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 space-y-3">
            <h3 className="text-base font-bold text-[#202B25] border-b border-[#E1E8E2] pb-2.5">
              6. Validation History
            </h3>
            {!record.validationHistory || record.validationHistory.length === 0 ? (
              <p className="text-xs text-[#647067]">
                No validation decisions recorded yet for this record.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {record.validationHistory.map((ev) => (
                  <li key={ev.id} className="p-3 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] text-xs space-y-1">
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
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* 7. Record Update History */}
          <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 space-y-3">
            <h3 className="text-base font-bold text-[#202B25] border-b border-[#E1E8E2] pb-2.5">
              7. Record Update History
            </h3>
            <div className="text-xs text-[#647067] space-y-1">
              <p>
                Submitted by: <strong className="text-[#202B25]">{record.submittedBy || 'Arvin Jimenez'}</strong>
              </p>
              <p>
                Last Updated: <strong className="text-[#202B25]">{formatDateTime(record.lastUpdatedAt)}</strong>
              </p>
            </div>
            {record.updateHistory && record.updateHistory.length > 0 && (
              <ul className="space-y-2 pt-1">
                {record.updateHistory.map((uh) => (
                  <li key={uh.id} className="p-2.5 rounded-lg bg-[#F7F8F5] border border-[#E1E8E2] text-xs">
                    <span className="font-semibold text-[#202B25]">{uh.actorName}:</span>{' '}
                    <span className="text-[#647067]">{uh.summary}</span>
                    <span className="block text-[#647067] font-mono-num mt-0.5">
                      {formatDateTime(uh.createdAt)}
                    </span>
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
