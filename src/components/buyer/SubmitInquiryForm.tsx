import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Combine,
  Info,
  MapPin,
  Send,
  Truck,
  Warehouse,
} from 'lucide-react';
import { DEFAULT_BIOMASS_HUBS } from '../../data/seedData';
import { api } from '../../lib/api';
import {
  calculateAggregationHandlingFee,
  calculateStorageCoordinationFee,
  calculateSupplierSubtotal,
  formatAvailabilityWindow,
  formatPHP,
  formatQuantity,
  getReceivingMethodLabel,
  getRecordPricePerKg,
  toKilograms,
} from '../../lib/format';
import type { SupplyMatchResult } from '../../lib/supplyMatching';
import type {
  BiomassHub,
  BiomassRecord,
  Inquiry,
  ReceivingMethod,
  SafeUser,
} from '../../types/agricycle';

interface SubmitInquiryFormProps {
  user: SafeUser;
  record: BiomassRecord;
  hubs?: BiomassHub[];
  combinedDraft?: SupplyMatchResult | null;
  initialQuantity?: string | null;
  onCancel: () => void;
  onSubmitted: (inquiry: Inquiry) => void;
  onGoToInquiries: (inquiryId: string) => void;
  onExploreMore: () => void;
}

export function SubmitInquiryForm({
  user,
  record,
  hubs: hubsProp,
  combinedDraft = null,
  initialQuantity = null,
  onCancel,
  onSubmitted,
  onGoToInquiries,
  onExploreMore,
}: SubmitInquiryFormProps) {
  const availableHubList = useMemo(
    () => (hubsProp && hubsProp.length > 0 ? hubsProp : DEFAULT_BIOMASS_HUBS),
    [hubsProp]
  );

  const isCombinedMode = Boolean(combinedDraft && combinedDraft.allocations.length > 0);
  const [sourceEdits, setSourceEdits] = useState<
    Array<{
      record: BiomassRecord;
      requestedQuantity: string;
      availabilityWindow: string;
    }>
  >(() =>
    combinedDraft && combinedDraft.allocations.length > 0
      ? combinedDraft.allocations.map((a) => ({
          record: a.record,
          requestedQuantity: String(a.allocatedQuantityInRecordUnit),
          availabilityWindow: a.availabilityWindow,
        }))
      : []
  );

  const [requestedQuantity, setRequestedQuantity] = useState(() =>
    initialQuantity
      ? String(initialQuantity)
      : combinedDraft
        ? String(combinedDraft.criteria.requiredQuantity || '')
        : record.id === 'REC-1028'
          ? '10'
          : ''
  );
  const [intendedUse, setIntendedUse] = useState('');

  // Step 2: Hub Preparation and Storage
  const [selectedHubId, setSelectedHubId] = useState<string>(() => {
    const firstAvailable = availableHubList.find((h) => h.availabilityStatus !== 'UNAVAILABLE');
    return firstAvailable?.id || availableHubList[0]?.id || 'HUB-01';
  });
  const [needAggHandling, setNeedAggHandling] = useState(true);
  const [needStorage, setNeedStorage] = useState(false);
  const [storageDays, setStorageDays] = useState('3');

  // Step 3: Receiving Method (Buyer Pickup vs Cooperative-Arranged Delivery)
  const [receivingMethod, setReceivingMethod] = useState<ReceivingMethod>('BUYER_PICKUP');
  const [deliveryBarangayCity, setDeliveryBarangayCity] = useState('');
  const [deliveryDestination, setDeliveryDestination] = useState('');
  const [preferredDeliveryDate, setPreferredDeliveryDate] = useState('');

  // Step 4: Preferences & Additional Requirements
  const [preferredCollectionDate, setPreferredCollectionDate] = useState(
    combinedDraft?.criteria.collectionStart || ''
  );
  const [preferredTimeWindow, setPreferredTimeWindow] = useState('09:00 AM – 12:00 PM');
  const [preferredTimelineNotes, setPreferredTimelineNotes] = useState(
    combinedDraft?.criteria.collectionEnd
      ? `Target completion by ${combinedDraft.criteria.collectionEnd}`
      : ''
  );
  const [conditionRequirements, setConditionRequirements] = useState(
    combinedDraft?.criteria.conditionRequirement &&
      combinedDraft.criteria.conditionRequirement !== 'ANY'
      ? combinedDraft.criteria.conditionRequirement
      : ''
  );
  const [additionalNotes, setAdditionalNotes] = useState(combinedDraft?.criteria.notes || '');

  // Step 5: Expandable Transportation Cost explanation
  const [showTransportBreakdown, setShowTransportBreakdown] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedInquiry, setSubmittedInquiry] = useState<Inquiry | null>(null);

  const selectedHub = useMemo(
    () => availableHubList.find((h) => h.id === selectedHubId) ?? availableHubList[0],
    [availableHubList, selectedHubId]
  );

  const activeUnit = isCombinedMode
    ? combinedDraft?.criteria.requiredUnit || sourceEdits[0]?.record.unit || 'Metric Tons (MT)'
    : record.unit;

  const computedCombinedKg = useMemo(() => {
    if (!isCombinedMode) return 0;
    return sourceEdits.reduce((sum, s) => {
      const q = Math.max(0, Number(s.requestedQuantity) || 0);
      return sum + toKilograms(q, s.record.unit);
    }, 0);
  }, [isCombinedMode, sourceEdits]);

  const parsedQty = useMemo(() => {
    if (!isCombinedMode) return Number(requestedQuantity);
    const kgPerTargetUnit = toKilograms(1, activeUnit) || 1;
    return Number((computedCombinedKg / kgPerTargetUnit).toFixed(3));
  }, [isCombinedMode, requestedQuantity, computedCombinedKg, activeUnit]);

  const exceedsAvailable =
    !isCombinedMode && Number.isFinite(parsedQty) && parsedQty > record.availableQuantity;

  const isMultiSource = isCombinedMode
    ? sourceEdits.filter((s) => Number(s.requestedQuantity) > 0).length > 1
    : Boolean(record.isAggregationGroup && (record.memberSources?.length ?? 0) > 1);

  const pricingSummary = useMemo(() => {
    const qtyForServices = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 0;
    const { quantityKg, fee: handlingFee } = needAggHandling
      ? calculateAggregationHandlingFee(qtyForServices, activeUnit)
      : { quantityKg: toKilograms(qtyForServices, activeUnit), fee: 0 };

    const hubRate = selectedHub?.storageRatePerMtPerDay ?? 20;
    const cleanDays = needStorage ? Math.max(0, Math.round(Number(storageDays) || 0)) : 0;
    const { quantityMt, fee: storageFee } = needStorage
      ? calculateStorageCoordinationFee(qtyForServices, activeUnit, cleanDays, hubRate)
      : { quantityMt: Number((quantityKg / 1000).toFixed(4)), fee: 0 };

    let confirmedBiomassSubtotal = 0;

    if (isCombinedMode) {
      for (const s of sourceEdits) {
        const q = Math.max(0, Number(s.requestedQuantity) || 0);
        const sub = calculateSupplierSubtotal(
          q,
          s.record.unit,
          s.record.supplierPriceAmount,
          s.record.supplierPriceUnit,
          s.record.biomassType
        );
        confirmedBiomassSubtotal = Number((confirmedBiomassSubtotal + sub).toFixed(2));
      }
    } else {
      confirmedBiomassSubtotal = calculateSupplierSubtotal(
        qtyForServices,
        record.unit,
        record.supplierPriceAmount,
        record.supplierPriceUnit,
        record.biomassType
      );
    }

    const serviceSubtotal = Number((handlingFee + storageFee).toFixed(2));
    const biomassSubtotalConfirmed = confirmedBiomassSubtotal;
    const estimatedConfirmedTotal = Number((biomassSubtotalConfirmed + serviceSubtotal).toFixed(2));

    const transportationNote =
      receivingMethod === 'BUYER_PICKUP'
        ? isMultiSource
          ? 'Buyer Pickup at hub (₱0 final delivery). Collection transport to hub quoted upon confirmation.'
          : 'Buyer Pickup at selected hub (₱0 final delivery).'
        : 'Quoted from confirmed partner transport provider rate (collection to hub + final delivery).';

    return {
      quantityKg,
      quantityMt,
      hubRate,
      handlingFee,
      storageFee,
      cleanDays,
      serviceSubtotal,
      biomassSubtotalConfirmed,
      awaitingCount: 0,
      estimatedConfirmedTotal,
      transportationNote,
    };
  }, [
    isCombinedMode,
    sourceEdits,
    parsedQty,
    activeUnit,
    record,
    selectedHub,
    needAggHandling,
    needStorage,
    storageDays,
    receivingMethod,
    isMultiSource,
  ]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!Number.isFinite(parsedQty) || parsedQty <= 0) {
      setError('Please enter a valid requested quantity greater than 0.');
      return;
    }

    if (isCombinedMode) {
      const validRows = sourceEdits.filter((s) => Number(s.requestedQuantity) > 0);
      if (validRows.length === 0) {
        setError('Please enter a positive quantity for at least one matched source.');
        return;
      }
    }

    if (!selectedHub || selectedHub.availabilityStatus === 'UNAVAILABLE') {
      setError('Please select an available biomass hub for preparation and staging.');
      return;
    }

    if (receivingMethod === 'COOPERATIVE_DELIVERY' && !deliveryDestination.trim()) {
      setError('Please enter your complete delivery destination address for Cooperative-Arranged Delivery.');
      return;
    }

    setSubmitting(true);
    try {
      const sourceAllocations = isCombinedMode
        ? sourceEdits
            .filter((s) => Number(s.requestedQuantity) > 0)
            .map((s) => ({
              recordId: s.record.id,
              sourceName: s.record.sourceName,
              barangay: s.record.barangay,
              availableQuantity: s.record.availableQuantity,
              requestedQuantity: Number(s.requestedQuantity),
              unit: s.record.unit,
              availabilityWindow: s.availabilityWindow,
              supplierPriceAmount: getRecordPricePerKg(s.record),
              supplierPriceUnit: 'per kg' as const,
              supplierPriceStatus: 'CONFIRMED' as const,
            }))
        : undefined;

      const { inquiry } = await api.submitInquiry({
        recordId: isCombinedMode ? sourceAllocations?.[0]?.recordId : record.id,
        buyerId: user.id,
        requestedQuantity: parsedQty,
        requestedUnit: activeUnit,
        intendedUse: intendedUse.trim() || undefined,
        preferredCollectionDate: preferredCollectionDate || undefined,
        preferredTimeWindow: preferredTimeWindow || undefined,
        preferredTimelineNotes: preferredTimelineNotes.trim() || undefined,
        conditionRequirements: conditionRequirements.trim() || undefined,
        additionalNotes: additionalNotes.trim() || undefined,
        isCombinedInquiry: isCombinedMode && (sourceAllocations?.length ?? 0) > 1,
        sourceAllocations,
        requestedServices: {
          selectedHubId: selectedHub.id,
          selectedHubName: selectedHub.name,
          selectedHubAddress: selectedHub.address,
          hubStorageRatePerMtPerDay: selectedHub.storageRatePerMtPerDay,
          physicalAggregationHandling: needAggHandling,
          temporaryStorage: needStorage,
          storageDays: needStorage ? pricingSummary.cleanDays : undefined,
          receivingMethod,
          transportationCoordination: receivingMethod === 'COOPERATIVE_DELIVERY' || isMultiSource,
          deliveryBarangayCity:
            receivingMethod === 'COOPERATIVE_DELIVERY'
              ? deliveryBarangayCity.trim() || undefined
              : undefined,
          deliveryDestination:
            receivingMethod === 'COOPERATIVE_DELIVERY'
              ? deliveryDestination.trim() || undefined
              : undefined,
          preferredDeliveryDate:
            receivingMethod === 'COOPERATIVE_DELIVERY'
              ? preferredDeliveryDate || undefined
              : undefined,
        },
        pricingEstimate: {
          biomassSubtotalConfirmed: pricingSummary.biomassSubtotalConfirmed,
          awaitingSupplierPriceCount: pricingSummary.awaitingCount,
          aggregationHandlingFee: pricingSummary.handlingFee,
          storageCoordinationFee: pricingSummary.storageFee,
          storageRatePerMtPerDay: pricingSummary.hubRate,
          finalDeliveryEstimate: receivingMethod === 'BUYER_PICKUP' ? 0 : null,
          collectionTransportEstimate: null,
          transportationNote: pricingSummary.transportationNote,
          estimatedConfirmedTotal: pricingSummary.estimatedConfirmedTotal,
        },
      });
      setSubmittedInquiry(inquiry);
      onSubmitted(inquiry);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit inquiry.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedInquiry) {
    return (
      <div className="max-w-3xl mx-auto bg-white border border-[#E1E8E2] rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#EFF5EF] border border-[#C5DBC8] text-[#245D43] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[#245D43]">
              Inquiry Submitted Successfully (₱0 Free Submission)
            </p>
            <h2 className="text-2xl font-bold text-[#202B25]">
              Reference Number:{' '}
              <span className="font-mono-num text-[#245D43]">{submittedInquiry.id}</span>
            </h2>
            <p className="text-sm text-[#647067]">
              Your coordination request has been sent to the Cooperative Coordinator for source verification and service order preparation.
            </p>
          </div>
        </div>

        <div className="bg-[#F7F8F5] border border-[#E1E8E2] rounded-xl p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-xs text-[#647067] block">Biomass Type &amp; Sources</span>
            <span className="font-semibold text-[#202B25]">
              {submittedInquiry.biomassType} · {submittedInquiry.sourceName}
            </span>
          </div>
          <div>
            <span className="text-xs text-[#647067] block">Requested Quantity</span>
            <span className="font-bold text-[#245D43] font-mono-num">
              {formatQuantity(submittedInquiry.requestedQuantity, submittedInquiry.requestedUnit)}
            </span>
          </div>
          <div>
            <span className="text-xs text-[#647067] block">Selected Biomass Hub</span>
            <span className="font-semibold text-[#202B25]">
              {submittedInquiry.requestedServices?.selectedHubName || selectedHub?.name}
            </span>
          </div>
          <div>
            <span className="text-xs text-[#647067] block">Receiving Method</span>
            <span className="font-semibold text-[#202B25]">
              {getReceivingMethodLabel(submittedInquiry.requestedServices?.receivingMethod)}
            </span>
          </div>
        </div>

        <div className="bg-[#EFF5EF] border border-[#C5DBC8] rounded-xl p-4 space-y-1.5">
          <h3 className="text-sm font-bold text-[#202B25]">Next Step</h3>
          <p className="text-sm text-[#202B25]/85 leading-relaxed">
            No biomass inventory has been deducted yet. The coordinator will confirm contributor availability, confirm any partner transportation quotes, and issue a shared Service Order for your review and approval.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => onGoToInquiries(submittedInquiry.id)}
            className="h-11 px-5 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            Track Inquiry in My Inquiries
          </button>
          <button
            type="button"
            onClick={onExploreMore}
            className="h-11 px-5 rounded-xl border border-[#E1E8E2] bg-white hover:bg-[#F7F8F5] text-[#202B25] text-sm font-semibold transition-colors cursor-pointer"
          >
            Explore More Biomass
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div>
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#245D43] hover:underline mb-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{isCombinedMode ? 'Back to Find Combined Supply' : 'Back to Listing Details'}</span>
        </button>
        <h2 className="text-2xl font-bold text-[#202B25]">
          {isCombinedMode ? 'Submit Combined Biomass Inquiry' : 'Submit Biomass Inquiry'}
        </h2>
        <p className="text-sm text-[#647067] mt-1">
          Follow the steps below to select your biomass sources, preferred preparation hub, and receiving method. Submitting is free (₱0).
        </p>
      </div>

      {/* Selected Biomass Context Summary */}
      {isCombinedMode ? (
        <div className="bg-white border border-[#E1E8E2] rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Combine className="w-4 h-4 text-[#245D43]" />
              <span className="text-base font-bold text-[#202B25]">
                Selected Sources: {combinedDraft?.criteria.biomassType}
              </span>
            </div>
            <span className="text-sm font-bold font-mono-num text-[#245D43]">
              Total: {formatQuantity(parsedQty, activeUnit)} ({sourceEdits.length} sources)
            </span>
          </div>

          <div className="overflow-x-auto border border-[#E1E8E2] rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F7F8F5] border-b border-[#E1E8E2] text-[#647067]">
                  <th className="py-2.5 px-3">Source &amp; Record</th>
                  <th className="py-2.5 px-3">Location</th>
                  <th className="py-2.5 px-3">Available</th>
                  <th className="py-2.5 px-3">Price per kg</th>
                  <th className="py-2.5 px-3">Requested Qty</th>
                  <th className="py-2.5 px-3">Biomass Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E1E8E2]">
                {sourceEdits.map((row, idx) => {
                  const rowPrice = getRecordPricePerKg(row.record);
                  const rowQty = Math.max(0, Number(row.requestedQuantity) || 0);
                  const rowSubtotal = calculateSupplierSubtotal(
                    rowQty,
                    row.record.unit,
                    rowPrice,
                    'per kg',
                    row.record.biomassType
                  );
                  return (
                    <tr key={row.record.id}>
                      <td className="py-2.5 px-3">
                        <span className="font-semibold text-[#202B25] block">{row.record.sourceName}</span>
                        <span className="font-mono-num text-[#647067]">{row.record.id}</span>
                      </td>
                      <td className="py-2.5 px-3 text-[#202B25]">{row.record.barangay}</td>
                      <td className="py-2.5 px-3 font-mono-num text-[#647067]">
                        {formatQuantity(row.record.availableQuantity, row.record.unit)}
                      </td>
                      <td className="py-2.5 px-3 font-mono-num font-semibold text-[#202B25]">
                        {formatPHP(rowPrice)}/kg
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min="0"
                            max={row.record.availableQuantity}
                            step="any"
                            value={row.requestedQuantity}
                            onChange={(e) => {
                              const val = e.target.value;
                              setSourceEdits((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, requestedQuantity: val } : item
                                )
                              );
                            }}
                            className="w-24 h-8 px-2 rounded-lg border border-[#E1E8E2] font-mono-num text-xs"
                          />
                          <span className="text-[#647067]">{row.record.unit}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono-num font-bold text-[#203B34]">
                        {formatPHP(rowSubtotal)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#E1E8E2] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-base font-bold text-[#202B25]">{record.biomassType}</span>
              <span className="font-mono-num text-xs text-[#647067]">{record.id}</span>
            </div>
            <p className="text-xs sm:text-sm text-[#647067] mt-0.5">
              {record.sourceName} · {record.barangay}, {record.city} · Available Window:{' '}
              {formatAvailabilityWindow(record.availabilityStart, record.availabilityEnd)}
            </p>
            <p className="text-xs text-[#202B25] mt-1">
              Price per kg:{' '}
              <strong className="font-mono-num">{formatPHP(getRecordPricePerKg(record))}/kg</strong>
            </p>
          </div>
          <div className="sm:text-right shrink-0">
            <span className="text-xs text-[#647067] block">Listed Remaining Available</span>
            <span className="text-lg font-bold text-[#245D43] font-mono-num">
              {formatQuantity(record.availableQuantity, record.unit)}
            </span>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        {/* Step 1: Biomass Quantity & Application */}
        <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="border-b border-[#E1E8E2] pb-3">
            <h3 className="text-base font-bold text-[#202B25]">
              1. Biomass Requirement &amp; Quantity
            </h3>
            <p className="text-xs text-[#647067] mt-0.5">
              Confirm the quantity you need and how the biomass will be used.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {!isCombinedMode && (
              <div>
                <label htmlFor="req-qty" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                  Requested Quantity ({record.unit}) <span className="text-red-600">*</span>
                </label>
                <input
                  id="req-qty"
                  type="number"
                  min="0.1"
                  step="any"
                  value={requestedQuantity}
                  onChange={(e) => setRequestedQuantity(e.target.value)}
                  placeholder={`e.g. 10 (${record.unit})`}
                  className="w-full h-12 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25] font-mono-num focus:outline-none focus:ring-2 focus:ring-[#245D43]/25 focus:border-[#245D43]"
                />
                {exceedsAvailable && (
                  <p className="mt-1.5 text-xs text-amber-700 font-medium">
                    Note: Requested quantity exceeds current listed remaining quantity (
                    {formatQuantity(record.availableQuantity, record.unit)}). The cooperative will advise on partial or aggregated availability.
                  </p>
                )}
              </div>
            )}

            <div className={isCombinedMode ? 'sm:col-span-2' : ''}>
              <label htmlFor="intended-use" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                Intended Use <span className="text-xs font-normal text-[#647067]">(Optional)</span>
              </label>
              <input
                id="intended-use"
                type="text"
                value={intendedUse}
                onChange={(e) => setIntendedUse(e.target.value)}
                placeholder="e.g. Boiler fuel, Biomass briquettes, Biochar"
                className="w-full h-12 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25] focus:outline-none focus:ring-2 focus:ring-[#245D43]/25 focus:border-[#245D43]"
              />
            </div>
          </div>
        </section>

        {/* Step 2: Hub Preparation and Storage */}
        <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="border-b border-[#E1E8E2] pb-3">
            <h3 className="text-base font-bold text-[#202B25]">
              2. Hub Preparation and Storage
            </h3>
            <p className="text-xs text-[#647067] mt-0.5">
              Select your preferred available biomass hub where the cooperative will consolidate, weigh, sort, load, and optionally store your biomass.
            </p>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#647067]">
              Select Available Biomass Hub
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {availableHubList.map((hub) => {
                const isSelected = hub.id === selectedHub?.id;
                const isUnavailable = hub.availabilityStatus === 'UNAVAILABLE';
                return (
                  <label
                    key={hub.id}
                    className={`p-4 rounded-xl border transition-colors flex flex-col justify-between gap-2.5 ${
                      isUnavailable
                        ? 'bg-gray-50 border-gray-200 opacity-60 cursor-not-allowed'
                        : isSelected
                          ? 'bg-[#EAF2EC]/70 border-[#245D43] ring-1 ring-[#245D43] cursor-pointer'
                          : 'bg-white border-[#E1E8E2] hover:bg-[#F7F8F5] cursor-pointer'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        type="radio"
                        name="preferred-hub"
                        value={hub.id}
                        disabled={isUnavailable}
                        checked={isSelected}
                        onChange={() => setSelectedHubId(hub.id)}
                        className="mt-1 accent-[#245D43]"
                      />
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="font-bold text-sm text-[#202B25]">{hub.name}</span>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                              hub.availabilityStatus === 'AVAILABLE'
                                ? 'bg-[#EAF2EC] text-[#203B34] border-[#C6DDD0]'
                                : hub.availabilityStatus === 'LIMITED'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-gray-100 text-gray-600 border-gray-200'
                            }`}
                          >
                            {hub.availabilityStatus === 'AVAILABLE'
                              ? 'Available'
                              : hub.availabilityStatus === 'LIMITED'
                                ? 'Limited Capacity'
                                : 'Unavailable'}
                          </span>
                        </div>
                        <p className="text-xs text-[#3F805B] font-medium">
                          {hub.ownershipType === 'COOPERATIVE_OWNED'
                            ? 'Cooperative Biomass Hub'
                            : hub.partnerOrFacilityNote || 'Partner / Rented Facility'}
                        </p>
                        <p className="text-xs text-[#647067]">
                          Brgy. {hub.barangay}, {hub.city} — {hub.address}
                        </p>
                        <p className="text-xs text-[#202B25]">
                          Services: {hub.availableServices.join(' · ')}
                        </p>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#E1E8E2]/80 flex flex-wrap items-center justify-between gap-2 text-xs pl-6">
                      <span className="font-mono-num font-bold text-[#203B34]">
                        Storage Rate: ₱{hub.storageRatePerMtPerDay.toFixed(0)} / MT / day
                      </span>
                      {hub.capacityMt !== undefined && (
                        <span className="font-mono-num text-[#647067]">
                          {hub.availableCapacityMt ?? hub.capacityMt} / {hub.capacityMt} MT free
                        </span>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="space-y-3 pt-1">
            <label className="flex items-start gap-3 p-3.5 rounded-xl border border-[#E1E8E2] hover:bg-[#F7F8F5] cursor-pointer">
              <input
                type="checkbox"
                checked={needAggHandling}
                onChange={(e) => setNeedAggHandling(e.target.checked)}
                className="mt-1 rounded border-[#E1E8E2] accent-[#245D43]"
              />
              <div className="flex-1 text-xs sm:text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#202B25]">
                    Physical Aggregation and Handling at Hub
                  </span>
                  <span className="font-mono-num font-bold text-[#203B34]">
                    ₱1 per 5 kg (₱0.20/kg · ₱200/MT)
                  </span>
                </div>
                <p className="text-xs text-[#647067] mt-0.5">
                  Includes source collection coordination, physical consolidation at {selectedHub?.name}, weighing, sorting, and loading preparation.
                </p>
              </div>
            </label>

            <div className="p-3.5 rounded-xl border border-[#E1E8E2] space-y-3">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={needStorage}
                  onChange={(e) => setNeedStorage(e.target.checked)}
                  className="mt-1 rounded border-[#E1E8E2] accent-[#245D43]"
                />
                <div className="flex-1 text-xs sm:text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[#202B25]">
                      Temporary Storage at Selected Hub
                    </span>
                    <span className="font-mono-num font-bold text-[#203B34]">
                      ₱{pricingSummary.hubRate.toFixed(0)} / MT / day (All-in Hub Rate)
                    </span>
                  </div>
                  <p className="text-xs text-[#647067] mt-0.5">
                    Only charged when temporary hub storage is requested (₱0.00 otherwise). Calculated as stored metric tons × days × selected hub rate.
                  </p>
                </div>
              </label>

              {needStorage && (
                <div className="pl-7 flex flex-wrap items-center gap-3 text-xs">
                  <label htmlFor="inq-storage-days" className="font-semibold text-[#202B25]">
                    Storage Duration (Days):
                  </label>
                  <input
                    id="inq-storage-days"
                    type="number"
                    min="1"
                    max="60"
                    value={storageDays}
                    onChange={(e) => setStorageDays(e.target.value)}
                    className="w-20 h-9 px-2.5 rounded-lg border border-[#E1E8E2] font-mono-num"
                  />
                  <span className="text-[#647067] font-mono-num">
                    {pricingSummary.quantityMt} MT × {pricingSummary.cleanDays} days × ₱
                    {pricingSummary.hubRate.toFixed(0)} ={' '}
                    <strong className="text-[#203B34]">{formatPHP(pricingSummary.storageFee)}</strong>
                  </span>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Step 3: Receiving Method */}
        <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="border-b border-[#E1E8E2] pb-3">
            <h3 className="text-base font-bold text-[#202B25]">
              3. Receiving Method — How would you like to receive your biomass?
            </h3>
            <p className="text-xs text-[#647067] mt-0.5">
              Choose whether you will pick up the prepared biomass from the selected hub or ask the cooperative to arrange final delivery.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <label
              className={`p-4 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                receivingMethod === 'BUYER_PICKUP'
                  ? 'bg-[#EAF2EC]/70 border-[#245D43] ring-1 ring-[#245D43]'
                  : 'bg-white border-[#E1E8E2] hover:bg-[#F7F8F5]'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <input
                  type="radio"
                  name="receiving-method"
                  value="BUYER_PICKUP"
                  checked={receivingMethod === 'BUYER_PICKUP'}
                  onChange={() => setReceivingMethod('BUYER_PICKUP')}
                  className="mt-1 accent-[#245D43]"
                />
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-[#245D43]" />
                    <span className="font-bold text-sm text-[#202B25]">
                      Option A — Buyer Pickup
                    </span>
                  </div>
                  <p className="text-xs text-[#3F805B] font-semibold">
                    Zero final delivery charge (₱0.00)
                  </p>
                  <p className="text-xs text-[#647067]">
                    Send your own truck to collect the prepared biomass directly at{' '}
                    <strong>{selectedHub?.name}</strong>.
                  </p>
                </div>
              </div>
            </label>

            <label
              className={`p-4 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                receivingMethod === 'COOPERATIVE_DELIVERY'
                  ? 'bg-[#EAF2EC]/70 border-[#245D43] ring-1 ring-[#245D43]'
                  : 'bg-white border-[#E1E8E2] hover:bg-[#F7F8F5]'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <input
                  type="radio"
                  name="receiving-method"
                  value="COOPERATIVE_DELIVERY"
                  checked={receivingMethod === 'COOPERATIVE_DELIVERY'}
                  onChange={() => setReceivingMethod('COOPERATIVE_DELIVERY')}
                  className="mt-1 accent-[#245D43]"
                />
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-[#245D43]" />
                    <span className="font-bold text-sm text-[#202B25]">
                      Option B — Cooperative-Arranged Delivery
                    </span>
                  </div>
                  <p className="text-xs text-[#986415] font-semibold">
                    Quoted from confirmed transport provider rate
                  </p>
                  <p className="text-xs text-[#647067]">
                    The cooperative coordinates partner hauling from {selectedHub?.name} to your facility address.
                  </p>
                </div>
              </div>
            </label>
          </div>

          {receivingMethod === 'BUYER_PICKUP' && selectedHub && (
            <div className="rounded-xl bg-[#F7F5EF] border border-[#E8E4DC] p-4 space-y-2 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-[#203B34]">
                <Warehouse className="w-4 h-4 text-[#3F805B]" />
                <span>Buyer Pickup Summary at {selectedHub.name}</span>
              </div>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <dt className="text-[#647067]">Hub Pickup Address</dt>
                  <dd className="font-semibold text-[#202B25] mt-0.5">{selectedHub.address}</dd>
                </div>
                <div>
                  <dt className="text-[#647067]">Standard Pickup Window</dt>
                  <dd className="font-semibold text-[#202B25] mt-0.5">
                    {selectedHub.pickupScheduleWindow || 'Monday – Saturday, 7:00 AM – 4:30 PM'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#647067]">Biomass Quantity Prepared</dt>
                  <dd className="font-mono-num font-semibold text-[#203B34] mt-0.5">
                    {formatQuantity(Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 0, activeUnit)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#647067]">Final Delivery Charge</dt>
                  <dd className="font-mono-num font-bold text-[#3F805B] mt-0.5">
                    ₱0.00 (Buyer Pickup)
                  </dd>
                </div>
                {selectedHub.pickupInstructions && (
                  <div className="sm:col-span-2">
                    <dt className="text-[#647067]">Pickup Instructions</dt>
                    <dd className="text-[#202B25] mt-0.5">{selectedHub.pickupInstructions}</dd>
                  </div>
                )}
              </dl>
              {isMultiSource && (
                <p className="text-xs text-[#986415] pt-1 border-t border-[#E8E4DC]">
                  Note: Because your supply comes from multiple contributor sources, collection transport from those sources to {selectedHub.name} will still be quoted separately before confirmation.
                </p>
              )}
            </div>
          )}

          {receivingMethod === 'COOPERATIVE_DELIVERY' && (
            <div className="rounded-xl bg-[#F7F5EF] border border-[#E8E4DC] p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="del-area" className="block text-xs font-semibold text-[#202B25] mb-1">
                    Delivery Barangay / City <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="del-area"
                    type="text"
                    value={deliveryBarangayCity}
                    onChange={(e) => setDeliveryBarangayCity(e.target.value)}
                    placeholder="e.g. Brgy. Bancasi, Butuan City"
                    className="w-full h-10 px-3 rounded-lg border border-[#E1E8E2] bg-white text-xs text-[#202B25]"
                  />
                </div>
                <div>
                  <label htmlFor="del-date" className="block text-xs font-semibold text-[#202B25] mb-1">
                    Preferred Delivery Date <span className="text-xs font-normal text-[#647067]">(Optional)</span>
                  </label>
                  <input
                    id="del-date"
                    type="date"
                    value={preferredDeliveryDate}
                    onChange={(e) => setPreferredDeliveryDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#E1E8E2] bg-white text-xs text-[#202B25]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="del-addr" className="block text-xs font-semibold text-[#202B25] mb-1">
                    Complete Destination Address <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="del-addr"
                    type="text"
                    value={deliveryDestination}
                    onChange={(e) => setDeliveryDestination(e.target.value)}
                    placeholder="e.g. Caraga BioEnergy Receiving Gate, Brgy. Bancasi, Butuan City"
                    className="w-full h-10 px-3 rounded-lg border border-[#E1E8E2] bg-white text-xs text-[#202B25]"
                  />
                </div>
              </div>
              <p className="text-xs text-[#647067]">
                Final delivery charges are not guessed upfront; the cooperative will quote delivery based on {selectedHub?.name}, your destination address, biomass quantity, vehicle capacity, trips needed, and transport provider quotation.
              </p>
            </div>
          )}
        </section>

        {/* Step 4: Availability Preferences & Additional Requirements */}
        <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="border-b border-[#E1E8E2] pb-3">
            <h3 className="text-base font-bold text-[#202B25]">
              4. Schedule Preferences &amp; Additional Requirements
            </h3>
            <p className="text-xs text-[#647067] mt-0.5">
              Share your target hub preparation date, condition expectations, or loading notes.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pref-date" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                Preferred Preparation / Collection Date{' '}
                <span className="text-xs font-normal text-[#647067]">(Optional)</span>
              </label>
              <input
                id="pref-date"
                type="date"
                value={preferredCollectionDate}
                onChange={(e) => setPreferredCollectionDate(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25] bg-white"
              />
            </div>

            <div>
              <label htmlFor="pref-window" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                Preferred Time Window <span className="text-xs font-normal text-[#647067]">(Optional)</span>
              </label>
              <select
                id="pref-window"
                value={preferredTimeWindow}
                onChange={(e) => setPreferredTimeWindow(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25] bg-white"
              >
                <option value="08:00 AM – 10:00 AM">08:00 AM – 10:00 AM</option>
                <option value="09:00 AM – 12:00 PM">09:00 AM – 12:00 PM</option>
                <option value="01:00 PM – 04:00 PM">01:00 PM – 04:00 PM</option>
                <option value="Flexible / Any Daytime Window">Flexible / Any Daytime Window</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pref-timeline" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                Timeline Notes <span className="text-xs font-normal text-[#647067]">(Optional)</span>
              </label>
              <input
                id="pref-timeline"
                type="text"
                value={preferredTimelineNotes}
                onChange={(e) => setPreferredTimelineNotes(e.target.value)}
                placeholder="e.g. Within 2 weeks, phased across two 5 MT pickups"
                className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
              />
            </div>

            <div>
              <label htmlFor="cond-req" className="block text-sm font-semibold text-[#202B25] mb-1.5">
                Condition / Quality Requirements{' '}
                <span className="text-xs font-normal text-[#647067]">(Optional)</span>
              </label>
              <input
                id="cond-req"
                type="text"
                value={conditionRequirements}
                onChange={(e) => setConditionRequirements(e.target.value)}
                placeholder="e.g. Dry (<14% moisture), packed in 50kg sacks"
                className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="add-notes" className="block text-sm font-semibold text-[#202B25] mb-1.5">
              Other Relevant Notes <span className="text-xs font-normal text-[#647067]">(Optional)</span>
            </label>
            <textarea
              id="add-notes"
              rows={2}
              value={additionalNotes}
              onChange={(e) => setAdditionalNotes(e.target.value)}
              placeholder="Any truck access notes, bagging preference, or coordination remarks..."
              className="w-full p-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
            />
          </div>
        </section>

        {/* Step 5: Complete Price Breakdown */}
        <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="border-b border-[#E1E8E2] pb-3">
            <h3 className="text-base font-bold text-[#202B25]">
              5. Price Summary Breakdown
            </h3>
            <p className="text-xs text-[#647067] mt-0.5">
              Clear separation between raw biomass value (paid to contributors) and AgriCycle physical hub services.
            </p>
          </div>

          <div className="rounded-xl border border-[#E8E4DC] overflow-hidden text-xs sm:text-sm">
            <div className="divide-y divide-[#E8E4DC]">
              <div className="px-4 py-3 flex items-center justify-between gap-4 bg-white">
                <div>
                  <span className="font-medium text-[#203B34] block">Biomass Purchase Price</span>
                  <span className="text-xs text-[#647067]">
                    Paid directly to contributor ({formatQuantity(Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 0, activeUnit)})
                  </span>
                </div>
                <span className="font-mono-num font-semibold text-[#203B34] shrink-0">
                  {formatPHP(pricingSummary.biomassSubtotalConfirmed)}
                </span>
              </div>

              <div className="px-4 py-3 flex items-center justify-between gap-4 bg-white">
                <div>
                  <span className="text-[#26352F] block">Physical Aggregation and Handling Fee</span>
                  <span className="text-xs text-[#647067]">
                    {needAggHandling
                      ? `${pricingSummary.quantityKg.toLocaleString('en-US')} kg × ₱0.20 (₱1 per 5 kg)`
                      : 'Not requested'}
                  </span>
                </div>
                <span className="font-mono-num font-semibold text-[#203B34] shrink-0">
                  {formatPHP(pricingSummary.handlingFee)}
                </span>
              </div>

              {needStorage && (
                <div className="px-4 py-3 flex items-center justify-between gap-4 bg-white">
                  <div>
                    <span className="text-[#26352F] block">Temporary Storage Fee</span>
                    <span className="text-xs text-[#647067]">
                      {pricingSummary.quantityMt} MT × {pricingSummary.cleanDays} days × ₱
                      {pricingSummary.hubRate.toFixed(0)}/MT/day ({selectedHub?.name})
                    </span>
                  </div>
                  <span className="font-mono-num font-semibold text-[#203B34] shrink-0">
                    {formatPHP(pricingSummary.storageFee)}
                  </span>
                </div>
              )}

              {(receivingMethod === 'COOPERATIVE_DELIVERY' || isMultiSource) && (
                <div className="px-4 py-3 bg-white space-y-2">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[#26352F] font-medium">Transportation Cost</span>
                        <button
                          type="button"
                          onClick={() => setShowTransportBreakdown((v) => !v)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#3F805B] hover:underline cursor-pointer"
                        >
                          <span>{showTransportBreakdown ? 'Hide legs' : 'View legs'}</span>
                          {showTransportBreakdown ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                      <span className="text-xs text-[#647067]">
                        {pricingSummary.transportationNote}
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-[#986415] shrink-0">
                      Awaiting transport quote
                    </span>
                  </div>

                  {showTransportBreakdown && (
                    <div className="rounded-lg bg-[#F7F5EF] border border-[#E8E4DC] p-3 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[#69756F]">
                          Collection transport (suppliers → {selectedHub?.name})
                        </span>
                        <span className="font-medium text-[#986415]">
                          {isMultiSource
                            ? 'Quoted upon confirmation'
                            : 'Coordinated if remote pickup required'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[#69756F]">
                          Final delivery ({selectedHub?.name} → buyer destination)
                        </span>
                        <span className="font-mono-num font-semibold text-[#203B34]">
                          {receivingMethod === 'BUYER_PICKUP'
                            ? '₱0.00 (Buyer Pickup)'
                            : 'Quoted upon transport provider rate'}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="px-4 py-3.5 bg-[#EAF2EC] flex items-center justify-between gap-4">
                <div>
                  <span className="font-bold text-[#203B34] block">Total Estimated Amount</span>
                  <span className="text-xs text-[#3F805B]">
                    Selected hub: {selectedHub?.name} · {getReceivingMethodLabel(receivingMethod)}
                    {receivingMethod === 'COOPERATIVE_DELIVERY'
                      ? ' (plus confirmed transport quote)'
                      : ''}
                  </span>
                </div>
                <span className="text-lg font-extrabold font-mono-num text-[#203B34] shrink-0">
                  {formatPHP(pricingSummary.estimatedConfirmedTotal)}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Step 6: Non-binding Notice & Submit */}
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
          <Info className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm text-amber-900 leading-relaxed">
            <strong>6. Review &amp; Submit:</strong> Submitting an inquiry is free (₱0) and non-binding. The coordinator will confirm contributor availability, finalize any partner transport quotation, and issue a shared Service Order for your final confirmation.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="h-12 px-5 rounded-xl border border-[#E1E8E2] bg-white hover:bg-[#F7F8F5] text-sm font-semibold text-[#202B25] transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="h-12 px-6 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>{submitting ? 'Submitting Inquiry...' : 'Submit Inquiry'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
