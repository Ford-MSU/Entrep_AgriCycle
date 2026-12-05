import { useMemo, useState, type FormEvent } from 'react';
import {
  Info,
  Search,
  SlidersHorizontal,
  ArrowRight,
  Layers,
  AlertTriangle,
  CheckCircle2,
  Combine,
  Calendar,
  MapPin,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { StatusBadge } from '../StatusBadge';
import {
  formatAvailabilityWindow,
  formatDateShort,
  formatPHP,
  formatQuantity,
  getRecordPricePerKg,
} from '../../lib/format';
import {
  findCombinedSupplyMatches,
  type SupplyMatchResult,
  type SupplySearchCriteria,
} from '../../lib/supplyMatching';
import type { BiomassRecord } from '../../types/agricycle';

interface ExploreBiomassProps {
  records: BiomassRecord[];
  onViewDetails: (record: BiomassRecord) => void;
  onStartCombinedInquiry?: (matchResult: SupplyMatchResult) => void;
  onSendSourcingAssistance?: (criteria: SupplySearchCriteria, fallbackRecord?: BiomassRecord) => void;
}

export function ExploreBiomass({
  records,
  onViewDetails,
  onStartCombinedInquiry,
  onSendSourcingAssistance,
}: ExploreBiomassProps) {
  const [mode, setMode] = useState<'BROWSE' | 'COMBINED'>('BROWSE');

  // Browse state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState('ALL');
  const [selectedLocation, setSelectedLocation] = useState('ALL');
  const [listingScope, setListingScope] = useState<'ALL' | 'INDIVIDUAL' | 'GROUP'>('ALL');

  // Find Combined Supply state
  const availableTypes = useMemo(() => {
    const s = new Set(records.map((r) => r.biomassType));
    return Array.from(s).sort();
  }, [records]);

  const availableLocations = useMemo(() => {
    const s = new Set(records.filter((r) => !r.isAggregationGroup).map((r) => r.barangay));
    return ['ALL', ...Array.from(s).sort()];
  }, [records]);

  const [combType, setCombType] = useState(availableTypes[0] || 'Rice Husk');
  const [combQty, setCombQty] = useState('15');
  const [combUnit, setCombUnit] = useState('Metric Tons (MT)');
  const [combArea, setCombArea] = useState('ALL');
  const [combRestrictArea, setCombRestrictArea] = useState(true);
  const [combStart, setCombStart] = useState('');
  const [combEnd, setCombEnd] = useState('');
  const [combCondition, setCombCondition] = useState('ANY');
  const [combNotes, setCombNotes] = useState('');
  const [hasSearchedCombined, setHasSearchedCombined] = useState(false);
  const [showExcluded, setShowExcluded] = useState(false);

  const biomassTypes = useMemo(() => {
    const set = new Set(records.map((r) => r.biomassType));
    return ['ALL', ...Array.from(set).sort()];
  }, [records]);

  const locations = useMemo(() => {
    const set = new Set(records.map((r) => r.barangay));
    return ['ALL', ...Array.from(set).sort()];
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((r) => {
      if (selectedType !== 'ALL' && r.biomassType !== selectedType) return false;
      if (selectedLocation !== 'ALL' && r.barangay !== selectedLocation) return false;
      if (listingScope === 'INDIVIDUAL' && r.isAggregationGroup) return false;
      if (listingScope === 'GROUP' && !r.isAggregationGroup) return false;

      if (!q) return true;
      return (
        r.biomassType.toLowerCase().includes(q) ||
        r.sourceName.toLowerCase().includes(q) ||
        r.barangay.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q)
      );
    });
  }, [records, searchQuery, selectedType, selectedLocation, listingScope]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedType !== 'ALL' ||
    selectedLocation !== 'ALL' ||
    listingScope !== 'ALL';

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedType('ALL');
    setSelectedLocation('ALL');
    setListingScope('ALL');
  };

  const currentCriteria: SupplySearchCriteria = useMemo(
    () => ({
      biomassType: combType,
      requiredQuantity: Math.max(0, Number(combQty) || 0),
      requiredUnit: combUnit,
      preferredArea: combArea,
      restrictToArea: combArea !== 'ALL' && combRestrictArea,
      collectionStart: combStart || undefined,
      collectionEnd: combEnd || undefined,
      conditionRequirement: combCondition,
      notes: combNotes.trim() || undefined,
    }),
    [combType, combQty, combUnit, combArea, combRestrictArea, combStart, combEnd, combCondition, combNotes]
  );

  const matchResult = useMemo(() => {
    if (!hasSearchedCombined || currentCriteria.requiredQuantity <= 0) return null;
    return findCombinedSupplyMatches(records, currentCriteria);
  }, [hasSearchedCombined, records, currentCriteria]);

  const handleRunMatch = (e: FormEvent) => {
    e.preventDefault();
    setHasSearchedCombined(true);
  };

  const handleReduceQuantity = () => {
    if (!matchResult || matchResult.totalCompatibleAvailableKg <= 0) return;
    if (combUnit.toLowerCase().includes('mt')) {
      setCombQty(String(matchResult.totalCompatibleAvailableMt));
    } else if (combUnit.toLowerCase().includes('50kg')) {
      setCombQty(String(Math.floor(matchResult.totalCompatibleAvailableKg / 50)));
    } else {
      setCombQty(String(matchResult.totalCompatibleAvailableKg));
    }
  };

  const handleWidenPeriod = () => {
    setCombStart('');
    setCombEnd('');
  };

  const handleExpandArea = () => {
    setCombArea('ALL');
    setCombRestrictArea(false);
  };

  const fallbackRecordForType = useMemo(
    () =>
      records.find(
        (r) => !r.isAggregationGroup && r.biomassType.toLowerCase() === combType.toLowerCase()
      ) ?? records[0],
    [records, combType]
  );

  return (
    <div className="space-y-5">
      {/* Mode Switcher: Browse Individual/Hub Listings vs Find Combined Supply */}
      <div className="bg-white border border-[#E1E8E2] rounded-2xl p-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="grid grid-cols-2 gap-2 sm:w-auto">
          <button
            type="button"
            onClick={() => setMode('BROWSE')}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              mode === 'BROWSE'
                ? 'bg-[#203B34] text-white'
                : 'bg-[#F7F8F5] text-[#647067] hover:text-[#202B25]'
            }`}
          >
            <Search className="w-4 h-4" />
            <span>Browse Listings</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('COMBINED')}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              mode === 'COMBINED'
                ? 'bg-[#203B34] text-white'
                : 'bg-[#F7F8F5] text-[#647067] hover:text-[#202B25]'
            }`}
          >
            <Combine className="w-4 h-4" />
            <span>Find Combined Supply</span>
          </button>
        </div>
        <span className="px-3 text-xs font-medium text-[#3F805B]">
          Digital discovery &amp; combined supply matching are free (₱0)
        </span>
      </div>

      {/* Compact Information Purpose Notice */}
      <div className="bg-[#EFF5EF] border border-[#C5DBC8] rounded-xl px-4 py-3 flex items-start gap-3">
        <Info className="w-4 h-4 text-[#245D43] shrink-0 mt-0.5" />
        <p className="text-xs sm:text-sm text-[#202B25] leading-relaxed">
          Biomass information is based on verified cooperative records. Remaining available quantities already exclude internal producer use and existing commitments. Submitting an inquiry is free and subject to cooperative &amp; contributor confirmation.
        </p>
      </div>

      {mode === 'COMBINED' ? (
        <div className="space-y-5">
          {/* Find Combined Supply Form */}
          <form
            onSubmit={handleRunMatch}
            className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <div className="border-b border-[#E1E8E2] pb-3">
              <h2 className="text-lg font-bold text-[#202B25]">
                Find Combined Supply Across Verified Sources
              </h2>
              <p className="text-xs text-[#647067] mt-0.5">
                Match your required biomass quantity across multiple verified contributors without double-counting internal use or reserved stock.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label htmlFor="comb-type" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Biomass Type <span className="text-red-600">*</span>
                </label>
                <select
                  id="comb-type"
                  value={combType}
                  onChange={(e) => setCombType(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25]"
                >
                  {availableTypes.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="comb-qty" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Required Quantity <span className="text-red-600">*</span>
                </label>
                <input
                  id="comb-qty"
                  type="number"
                  min="0.1"
                  step="any"
                  value={combQty}
                  onChange={(e) => setCombQty(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] text-sm font-mono-num"
                />
              </div>

              <div>
                <label htmlFor="comb-unit" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Unit
                </label>
                <select
                  id="comb-unit"
                  value={combUnit}
                  onChange={(e) => setCombUnit(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25]"
                >
                  <option value="Metric Tons (MT)">Metric Tons (MT)</option>
                  <option value="Kilograms (kg)">Kilograms (kg)</option>
                  <option value="Bags (50kg)">Bags (50kg)</option>
                </select>
              </div>

              <div>
                <label htmlFor="comb-area" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Preferred Area / Barangay
                </label>
                <select
                  id="comb-area"
                  value={combArea}
                  onChange={(e) => setCombArea(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25]"
                >
                  {availableLocations.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc === 'ALL' ? 'All Butuan City Barangays' : `Barangay ${loc}`}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="comb-start" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Required Collection From <span className="font-normal text-[#647067]">(Optional)</span>
                </label>
                <input
                  id="comb-start"
                  type="date"
                  value={combStart}
                  onChange={(e) => setCombStart(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] text-sm"
                />
              </div>

              <div>
                <label htmlFor="comb-end" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Required Collection Until <span className="font-normal text-[#647067]">(Optional)</span>
                </label>
                <input
                  id="comb-end"
                  type="date"
                  value={combEnd}
                  onChange={(e) => setCombEnd(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] text-sm"
                />
              </div>

              <div>
                <label htmlFor="comb-cond" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Condition / Quality Requirement
                </label>
                <select
                  id="comb-cond"
                  value={combCondition}
                  onChange={(e) => setCombCondition(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25]"
                >
                  <option value="ANY">Any Compatible Condition</option>
                  <option value="Dry (<14% moisture)">Dry (&lt;14% moisture)</option>
                  <option value="Semi-Dry (15–25% moisture)">Semi-Dry or Dry</option>
                  <option value="Baled / Compacted">Baled / Compacted</option>
                </select>
              </div>

              <div>
                <label htmlFor="comb-notes" className="block text-xs font-semibold text-[#202B25] mb-1">
                  Other Notes <span className="font-normal text-[#647067]">(Optional)</span>
                </label>
                <input
                  id="comb-notes"
                  type="text"
                  value={combNotes}
                  onChange={(e) => setCombNotes(e.target.value)}
                  placeholder="e.g. Clean sacks, 6-wheeler accessible"
                  className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] text-sm"
                />
              </div>
            </div>

            {combArea !== 'ALL' && (
              <label className="inline-flex items-center gap-2 text-xs text-[#202B25] cursor-pointer">
                <input
                  type="checkbox"
                  checked={combRestrictArea}
                  onChange={(e) => setCombRestrictArea(e.target.checked)}
                  className="rounded border-[#E1E8E2] text-[#245D43]"
                />
                <span>Only match sources inside Barangay {combArea} (uncheck to include nearby barangays)</span>
              </label>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-xs text-[#647067]">
                Digital matching evaluates only validated, market-available individual records.
              </span>
              <button
                type="submit"
                className="h-11 px-5 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Combine className="w-4 h-4" />
                <span>Find Verified Supply Match</span>
              </button>
            </div>
          </form>

          {/* Match Results */}
          {matchResult && (
            <div className="space-y-4">
              {/* Summary Status Banner */}
              {matchResult.isSufficient ? (
                <div className="bg-[#EAF2EC] border border-[#C6DDD0] rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-2 text-xs font-bold text-[#203B34] uppercase tracking-wide">
                      <CheckCircle2 className="w-4 h-4 text-[#3F805B]" />
                      <span>Potential Combined Supply Match (Subject to Cooperative Verification)</span>
                    </div>
                    <h3 className="text-xl font-bold text-[#202B25]">
                      {formatQuantity(matchResult.criteria.requiredQuantity, matchResult.criteria.requiredUnit)} of{' '}
                      {matchResult.criteria.biomassType} matched across{' '}
                      <span className="font-mono-num">{matchResult.allocations.length}</span> verified{' '}
                      {matchResult.allocations.length === 1 ? 'source' : 'sources'}
                    </h3>
                    <p className="text-xs text-[#202B25]/80">
                      Compatible verified supply available:{' '}
                      <strong className="font-mono-num">{matchResult.totalCompatibleAvailableMt} MT</strong> ·
                      Submitting a combined inquiry is free and does not reserve stock until contributors confirm.
                    </p>
                  </div>
                  {onStartCombinedInquiry && (
                    <button
                      type="button"
                      onClick={() => onStartCombinedInquiry(matchResult)}
                      className="h-11 px-5 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      <span>Proceed to Combined Inquiry</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="bg-[#FFF3EE] border border-[#F6CCBD] rounded-2xl p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-2 text-xs font-bold text-[#C84C22] uppercase tracking-wide">
                        <AlertTriangle className="w-4 h-4" />
                        <span>Insufficient Verified Supply for Current Criteria</span>
                      </div>
                      <h3 className="text-lg font-bold text-[#202B25]">
                        Available compatible supply is below your required volume
                      </h3>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                    <div className="bg-white border border-[#F6CCBD] rounded-xl p-3.5">
                      <span className="text-xs text-[#647067] block">Requested Quantity</span>
                      <span className="text-lg font-bold font-mono-num text-[#202B25]">
                        {formatQuantity(matchResult.criteria.requiredQuantity, matchResult.criteria.requiredUnit)}
                      </span>
                      <span className="block text-xs text-[#647067] font-mono-num">
                        ({matchResult.requestedMt} MT)
                      </span>
                    </div>
                    <div className="bg-white border border-[#C6DDD0] rounded-xl p-3.5">
                      <span className="text-xs text-[#647067] block">Compatible Available Supply</span>
                      <span className="text-lg font-bold font-mono-num text-[#3F805B]">
                        {matchResult.totalCompatibleAvailableMt} MT
                      </span>
                      <span className="block text-xs text-[#647067] font-mono-num">
                        ({matchResult.totalCompatibleAvailableKg.toLocaleString('en-US')} kg across{' '}
                        {matchResult.allocations.length} sources)
                      </span>
                    </div>
                    <div className="bg-white border border-[#F6CCBD] rounded-xl p-3.5">
                      <span className="text-xs text-[#647067] block">Supply Gap</span>
                      <span className="text-lg font-bold font-mono-num text-[#C84C22]">
                        {matchResult.gapMt} MT
                      </span>
                      <span className="block text-xs text-[#647067] font-mono-num">
                        ({matchResult.gapKg.toLocaleString('en-US')} kg short)
                      </span>
                    </div>
                  </div>

                  {/* Quick Buyer Adjustments */}
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    {matchResult.totalCompatibleAvailableKg > 0 && (
                      <button
                        type="button"
                        onClick={handleReduceQuantity}
                        className="h-9 px-3.5 rounded-xl bg-white border border-[#E1E8E2] hover:bg-[#F7F8F5] text-xs font-semibold text-[#202B25] cursor-pointer"
                      >
                        Reduce Quantity to {matchResult.totalCompatibleAvailableMt} MT
                      </button>
                    )}
                    {(combStart || combEnd) && (
                      <button
                        type="button"
                        onClick={handleWidenPeriod}
                        className="h-9 px-3.5 rounded-xl bg-white border border-[#E1E8E2] hover:bg-[#F7F8F5] text-xs font-semibold text-[#202B25] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Widen Availability Period</span>
                      </button>
                    )}
                    {combArea !== 'ALL' && (
                      <button
                        type="button"
                        onClick={handleExpandArea}
                        className="h-9 px-3.5 rounded-xl bg-white border border-[#E1E8E2] hover:bg-[#F7F8F5] text-xs font-semibold text-[#202B25] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        <span>Expand to All Butuan Barangays</span>
                      </button>
                    )}
                    {matchResult.allocations.length > 0 && onStartCombinedInquiry && (
                      <button
                        type="button"
                        onClick={() => onStartCombinedInquiry(matchResult)}
                        className="h-9 px-4 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Inquire for Partial Supply ({matchResult.totalCompatibleAvailableMt} MT)</span>
                      </button>
                    )}
                    {onSendSourcingAssistance && (
                      <button
                        type="button"
                        onClick={() => onSendSourcingAssistance(currentCriteria, fallbackRecordForType)}
                        className="h-9 px-4 rounded-xl bg-[#F36B3F] hover:bg-[#DF592D] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Submit Inquiry for Cooperative Sourcing Assistance</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Matched Source Breakdown Table */}
              {matchResult.allocations.length > 0 && (
                <div className="bg-white border border-[#E1E8E2] rounded-2xl overflow-hidden">
                  <div className="px-5 py-3.5 bg-[#F7F8F5] border-b border-[#E1E8E2] flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-[#202B25]">
                        Matched Verified Sources ({matchResult.allocations.length})
                      </h4>
                      <p className="text-xs text-[#647067]">
                        Informational digital match only — physical aggregation &amp; contributor confirmations occur after inquiry submission.
                      </p>
                    </div>
                    <div className="text-right text-xs">
                      <span className="text-[#647067] block">Est. Physical Handling (if hub-handled)</span>
                      <span className="font-mono-num font-bold text-[#203B34]">
                        {formatPHP(matchResult.estimatedHandlingFee)} (₱0.20/kg)
                      </span>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b border-[#E1E8E2] text-xs font-semibold text-[#647067] bg-white">
                          <th className="py-3 px-4">Source / Record</th>
                          <th className="py-3 px-3">Location</th>
                          <th className="py-3 px-3">Condition</th>
                          <th className="py-3 px-3">Available</th>
                          <th className="py-3 px-3">Matched Share</th>
                          <th className="py-3 px-3">Price per kg</th>
                          <th className="py-3 px-3">Biomass Subtotal</th>
                          <th className="py-3 px-4">Availability Window</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E1E8E2]">
                        {matchResult.allocations.map((alloc) => (
                          <tr key={alloc.record.id} className="hover:bg-[#F7F8F5]/70">
                            <td className="py-3 px-4">
                              <div className="font-semibold text-[#202B25]">{alloc.record.sourceName}</div>
                              <div className="text-xs text-[#647067] font-mono-num">{alloc.record.id}</div>
                            </td>
                            <td className="py-3 px-3 text-xs text-[#202B25]">
                              {alloc.record.barangay}, {alloc.record.city}
                            </td>
                            <td className="py-3 px-3 text-xs text-[#202B25]">{alloc.record.condition}</td>
                            <td className="py-3 px-3 font-mono-num text-xs text-[#647067]">
                              {formatQuantity(alloc.record.availableQuantity, alloc.record.unit)}
                            </td>
                            <td className="py-3 px-3 font-mono-num font-bold text-[#245D43]">
                              {formatQuantity(alloc.allocatedQuantityInRecordUnit, alloc.record.unit)}
                            </td>
                            <td className="py-3 px-3 text-xs font-mono-num font-semibold text-[#202B25]">
                              {formatPHP(alloc.pricePerKg)}/kg
                            </td>
                            <td className="py-3 px-3 text-xs font-mono-num font-bold text-[#203B34]">
                              {formatPHP(alloc.supplierSubtotal)}
                            </td>
                            <td className="py-3 px-4 text-xs text-[#202B25] whitespace-nowrap">
                              {alloc.availabilityWindow}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="px-5 py-3.5 bg-[#F7F5EF] border-t border-[#E1E8E2] grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <span className="text-[#647067] block">Combined Matched Quantity</span>
                      <strong className="font-mono-num text-[#245D43] text-sm">
                        {matchResult.totalCompatibleAvailableMt} MT ({matchResult.totalCompatibleAvailableKg.toLocaleString('en-US')} kg)
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#647067] block">Combined Biomass Subtotal</span>
                      <strong className="font-mono-num text-[#202B25] text-sm">
                        {formatPHP(matchResult.confirmedPriceSubtotal ?? 0)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#647067] block">Handling (only if requested)</span>
                      <strong className="font-mono-num text-[#203B34] text-sm">
                        {formatPHP(matchResult.estimatedHandlingFee)} <span className="font-normal text-[11px] text-[#647067]">(₱0.20/kg)</span>
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#647067] block">Est. Total (incl. Handling)</span>
                      <strong className="font-mono-num text-[#203B34] text-sm">
                        {formatPHP((matchResult.confirmedPriceSubtotal ?? 0) + matchResult.estimatedHandlingFee)}
                      </strong>
                      <span className="block text-[11px] text-[#647067]">
                        Storage &amp; transport added only if selected
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Excluded Records Audit Explanation */}
              {matchResult.excludedRecords.length > 0 && (
                <div className="bg-white border border-[#E1E8E2] rounded-2xl p-4 space-y-2">
                  <button
                    type="button"
                    onClick={() => setShowExcluded((v) => !v)}
                    className="w-full flex items-center justify-between text-xs font-semibold text-[#647067] hover:text-[#202B25] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 text-[#647067]" />
                      <span>
                        {matchResult.excludedRecords.length} {matchResult.criteria.biomassType} record(s) excluded by verification &amp; compatibility rules
                      </span>
                    </span>
                    <span className="text-[#245D43]">{showExcluded ? 'Hide details' : 'View exclusion reasons'}</span>
                  </button>
                  {showExcluded && (
                    <ul className="pt-2 border-t border-[#E1E8E2] space-y-1.5 text-xs text-[#647067]">
                      {matchResult.excludedRecords.map((ex) => (
                        <li key={ex.recordId}>
                          <strong className="font-mono-num text-[#202B25]">{ex.recordId}</strong> ({ex.sourceName}, {ex.barangay}): {ex.reason}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Search and Filter Controls */}
          <section className="bg-white border border-[#E1E8E2] rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-5 relative">
                <label htmlFor="biomass-search" className="sr-only">
                  Search biomass listings
                </label>
                <Search className="w-4 h-4 text-[#647067] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="biomass-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search biomass type (e.g. rice husk), source, or barangay..."
                  className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25] placeholder:text-[#98A39B] focus:outline-none focus:ring-2 focus:ring-[#245D43]/25 focus:border-[#245D43]"
                />
              </div>

              <div className="md:col-span-3">
                <label htmlFor="filter-type" className="sr-only">
                  Filter by biomass type
                </label>
                <select
                  id="filter-type"
                  value={selectedType}
                  onChange={(e) => setSelectedType(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25] focus:outline-none focus:ring-2 focus:ring-[#245D43]/25 focus:border-[#245D43]"
                >
                  {biomassTypes.map((type) => (
                    <option key={type} value={type}>
                      {type === 'ALL' ? 'All Biomass Types' : type}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label htmlFor="filter-location" className="sr-only">
                  Filter by location
                </label>
                <select
                  id="filter-location"
                  value={selectedLocation}
                  onChange={(e) => setSelectedLocation(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25] focus:outline-none focus:ring-2 focus:ring-[#245D43]/25 focus:border-[#245D43]"
                >
                  {locations.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc === 'ALL' ? 'All Locations' : loc}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label htmlFor="filter-scope" className="sr-only">
                  Filter by source scope
                </label>
                <select
                  id="filter-scope"
                  value={listingScope}
                  onChange={(e) => setListingScope(e.target.value as 'ALL' | 'INDIVIDUAL' | 'GROUP')}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25] focus:outline-none focus:ring-2 focus:ring-[#245D43]/25 focus:border-[#245D43]"
                >
                  <option value="ALL">All Sources</option>
                  <option value="INDIVIDUAL">Individual Sources</option>
                  <option value="GROUP">Aggregation Hubs</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#647067]">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#245D43]" />
                <span>
                  Showing <span className="font-semibold text-[#202B25] font-mono-num">{filteredRecords.length}</span> of{' '}
                  <span className="font-mono-num">{records.length}</span> validated buyer-eligible listings
                </span>
              </div>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="font-semibold text-[#245D43] hover:underline cursor-pointer"
                >
                  Clear filters
                </button>
              )}
            </div>
          </section>

          {/* Empty State */}
          {filteredRecords.length === 0 ? (
            <div className="bg-white border border-[#E1E8E2] rounded-2xl p-10 text-center space-y-3">
              <p className="text-base font-semibold text-[#202B25]">
                No validated biomass listings match your filters
              </p>
              <p className="text-sm text-[#647067]">
                Try clearing your search term, selecting a broader barangay location, or using Find Combined Supply.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="px-4 py-2 rounded-xl bg-[#245D43] text-white text-sm font-semibold cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <>
              {/* Desktop Structured Table */}
              <div className="hidden lg:block bg-white border border-[#E1E8E2] rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#E1E8E2] bg-[#F7F8F5] text-xs font-semibold text-[#647067]">
                        <th className="py-3.5 px-5">Biomass Type</th>
                        <th className="py-3.5 px-4">General Source / Location</th>
                        <th className="py-3.5 px-4">Available Quantity</th>
                        <th className="py-3.5 px-4">Price per kg</th>
                        <th className="py-3.5 px-4">Availability Period</th>
                        <th className="py-3.5 px-4">Last Updated</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E1E8E2] text-sm">
                      {filteredRecords.map((record) => {
                        const pricePerKg = getRecordPricePerKg(record);
                        return (
                        <tr key={record.id} className="hover:bg-[#F7F8F5]/70 transition-colors">
                          <td className="py-4 px-5 align-top">
                            <div className="font-semibold text-[#202B25]">{record.biomassType}</div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[#647067]">
                              <span className="font-mono-num">{record.id}</span>
                              {record.isAggregationGroup && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="inline-flex items-center gap-1 text-[#245D43] font-medium">
                                    <Layers className="w-3 h-3" />
                                    Hub Group
                                  </span>
                                </>
                              )}
                            </div>
                          </td>

                          <td className="py-4 px-4 align-top">
                            <div className="font-medium text-[#202B25]">{record.sourceName}</div>
                            <div className="text-xs text-[#647067] mt-0.5">
                              {record.barangay}, {record.city}
                            </div>
                            <div className="text-xs text-[#647067] mt-0.5">{record.condition}</div>
                          </td>

                          <td className="py-4 px-4 align-top">
                            <div className="font-bold text-[#245D43] font-mono-num">
                              {formatQuantity(record.availableQuantity, record.unit)}
                            </div>
                            <div className="text-xs text-[#647067] mt-0.5 font-mono-num">
                              Reported total: {formatQuantity(record.reportedQuantity, record.unit)}
                            </div>
                          </td>

                          <td className="py-4 px-4 align-top text-xs">
                            <span className="font-mono-num font-bold text-[#202B25]">
                              {formatPHP(pricePerKg)}
                              <span className="font-normal text-[#647067]">/kg</span>
                            </span>
                          </td>

                          <td className="py-4 px-4 align-top text-sm text-[#202B25] whitespace-nowrap">
                            {formatAvailabilityWindow(record.availabilityStart, record.availabilityEnd)}
                          </td>

                          <td className="py-4 px-4 align-top text-sm text-[#647067] whitespace-nowrap">
                            {formatDateShort(record.lastUpdatedAt)}
                          </td>

                          <td className="py-4 px-4 align-top">
                            <StatusBadge status={record.status} />
                          </td>

                          <td className="py-4 px-5 align-top text-right">
                            <button
                              type="button"
                              onClick={() => onViewDetails(record)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EFF5EF] hover:bg-[#245D43] text-[#245D43] hover:text-white border border-[#C5DBC8] hover:border-[#245D43] text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer"
                            >
                              <span>View Details</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobile & Tablet Clean Card List */}
              <div className="lg:hidden space-y-3">
                {filteredRecords.map((record) => {
                  const pricePerKg = getRecordPricePerKg(record);
                  return (
                  <article
                    key={record.id}
                    className="bg-white border border-[#E1E8E2] rounded-2xl p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-base font-bold text-[#202B25]">{record.biomassType}</h3>
                        <p className="text-xs text-[#647067] mt-0.5">
                          <span className="font-mono-num">{record.id}</span> · {record.sourceName}
                        </p>
                      </div>
                      <StatusBadge status={record.status} />
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#E1E8E2] text-xs">
                      <div>
                        <span className="text-[#647067] block">Available Quantity</span>
                        <span className="text-sm font-bold text-[#245D43] font-mono-num">
                          {formatQuantity(record.availableQuantity, record.unit)}
                        </span>
                        <span className="block text-[#647067] font-mono-num">
                          Reported: {formatQuantity(record.reportedQuantity, record.unit)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#647067] block">Price per kg</span>
                        <span className="text-sm font-bold text-[#202B25] font-mono-num">
                          {formatPHP(pricePerKg)}/kg
                        </span>
                        <span className="block text-[#647067]">
                          {record.condition}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#647067] block">General Location</span>
                        <span className="text-sm font-medium text-[#202B25]">
                          {record.barangay}, {record.city}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#647067] block">Availability &amp; Updated</span>
                        <span className="text-[#202B25] block">
                          {formatAvailabilityWindow(record.availabilityStart, record.availabilityEnd)}
                        </span>
                        <span className="text-[#647067] block">
                          Updated {formatDateShort(record.lastUpdatedAt)}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onViewDetails(record)}
                      className="w-full h-11 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <span>View Details</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </article>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
