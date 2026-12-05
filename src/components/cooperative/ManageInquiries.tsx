import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  XCircle,
  Send,
  Truck,
  Info,
  Search,
  Database,
  Archive,
  Clock,
  Receipt,
  X,
  AlertCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import { StatusBadge } from '../StatusBadge';
import { api } from '../../lib/api';
import { DEFAULT_BIOMASS_HUBS } from '../../data/seedData';
import {
  AGGREGATION_HANDLING_RATE_PER_KG,
  STORAGE_COORDINATION_RATE_PER_MT_PER_DAY,
  calculateAggregationHandlingFee,
  calculateStorageCoordinationFee,
  calculateSupplierSubtotal,
  computeCombinedTransportationTotal,
  formatDateShort,
  formatDateTime,
  formatPHP,
  formatQuantity,
  getCatalogPricePerKg,
  getReceivingMethodLabel,
  getRecordPricePerKg,
  toKilograms,
} from '../../lib/format';
import type {
  BiomassHub,
  BiomassRecord,
  Inquiry,
  InquiryStatus,
  ReceivingMethod,
  SafeUser,
  ServiceQuotation,
} from '../../types/agricycle';

interface ManageInquiriesProps {
  user: SafeUser;
  inquiries: Inquiry[];
  quotations: ServiceQuotation[];
  records: BiomassRecord[];
  hubs?: BiomassHub[];
  initialSelectedId?: string | null;
  onInquiryUpdated: (updated: Inquiry) => void;
  onRecordsUpdated?: (updatedRecords: BiomassRecord[]) => void;
  onQuotationCreated: (quotation: ServiceQuotation) => void;
  onQuotationUpdated: (quotation: ServiceQuotation) => void;
  onCreateServiceFromInquiry: (inquiry: Inquiry) => void;
  onCreateServiceFromQuotation: (quotation: ServiceQuotation) => void;
}

export function ManageInquiries({
  user,
  inquiries,
  quotations,
  records,
  hubs,
  initialSelectedId,
  onInquiryUpdated,
  onRecordsUpdated,
  onQuotationCreated,
  onQuotationUpdated,
  onCreateServiceFromInquiry,
  onCreateServiceFromQuotation,
}: ManageInquiriesProps) {
  const availableHubs = hubs && hubs.length > 0 ? hubs : DEFAULT_BIOMASS_HUBS;
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(
    initialSelectedId ?? inquiries[0]?.id ?? null
  );
  const [replyText, setReplyText] = useState('');
  const [declineNote, setDeclineNote] = useState('');
  const [showDeclineBox, setShowDeclineBox] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmingSources, setConfirmingSources] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [sourceEdits, setSourceEdits] = useState<
    Array<{
      recordId: string;
      sourceName: string;
      barangay: string;
      unit: string;
      requestedQuantity: number;
      contributorConfirmed: boolean;
      confirmedQuantity: string;
      confirmedSupplierPriceAmount: string;
      confirmedSupplierPriceUnit: 'per kg' | 'per MT' | 'per 50kg bag';
      contributorNote: string;
    }>
  >([]);

  // Service Quotation Modal State
  const [showQuoteModal, setShowQuoteModal] = useState(false);
  const [editingQuotationId, setEditingQuotationId] = useState<string | null>(null);
  const [qAgreedQty, setQAgreedQty] = useState('0');
  const [qUnit, setQUnit] = useState('Kilograms (kg)');
  const [qSources, setQSources] = useState('');
  const [qSelectedHubId, setQSelectedHubId] = useState(availableHubs[0]?.id || 'HUB-01');
  const [qSelectedHubName, setQSelectedHubName] = useState(
    availableHubs[0]?.name || 'Butuan Central Biomass Hub'
  );
  const [qSelectedHubAddress, setQSelectedHubAddress] = useState(
    availableHubs[0]?.address || 'Purok 4, Brgy. Libertad, Butuan City'
  );
  const [qStorageRate, setQStorageRate] = useState(
    String(availableHubs[0]?.storageRatePerMtPerDay ?? STORAGE_COORDINATION_RATE_PER_MT_PER_DAY)
  );
  const [qReceivingMethod, setQReceivingMethod] = useState<ReceivingMethod>('BUYER_PICKUP');
  const [qDeliveryBarangayCity, setQDeliveryBarangayCity] = useState('');
  const [qDeliveryDestination, setQDeliveryDestination] = useState('');
  const [qPreferredDeliveryDate, setQPreferredDeliveryDate] = useState('');
  const [qPickupInstructions, setQPickupInstructions] = useState('');
  const [qIncludeAgg, setQIncludeAgg] = useState(true);
  const [qIncludeStorage, setQIncludeStorage] = useState(false);
  const [qStorageDays, setQStorageDays] = useState('3');
  const [qStorageLocation, setQStorageLocation] = useState('Butuan Central Biomass Hub');
  const [qStorageFee, setQStorageFee] = useState('0');
  const [qIncludeTransport, setQIncludeTransport] = useState(false);
  const [qTransportArrangement, setQTransportArrangement] = useState('');
  const [qCollectionTransportCost, setQCollectionTransportCost] = useState('0');
  const [qCollectionTransportNote, setQCollectionTransportNote] = useState('');
  const [qFinalDeliveryCost, setQFinalDeliveryCost] = useState('0');
  const [qFinalDeliveryNote, setQFinalDeliveryNote] = useState('');
  const [qAdditionalServices, setQAdditionalServices] = useState<
    Array<{
      id: string;
      serviceName: string;
      justification: string;
      quantity: string;
      calculationBasis: string;
      unitPrice: string;
    }>
  >([]);
  const [qQuotationDate, setQQuotationDate] = useState('');
  const [qValidUntil, setQValidUntil] = useState('');
  const [qSchedule, setQSchedule] = useState('');
  const [qTerms, setQTerms] = useState('');
  const [qError, setQError] = useState<string | null>(null);
  const [qSaving, setQSaving] = useState(false);

  useEffect(() => {
    if (initialSelectedId) {
      setSelectedId(initialSelectedId);
    }
  }, [initialSelectedId]);

  const filteredInquiries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inquiries.filter((inq) => {
      if (statusFilter !== 'ALL' && inq.status !== statusFilter) return false;
      if (!q) return true;
      return (
        inq.id.toLowerCase().includes(q) ||
        inq.buyerOrganization.toLowerCase().includes(q) ||
        inq.buyerName.toLowerCase().includes(q) ||
        inq.biomassType.toLowerCase().includes(q) ||
        inq.sourceName.toLowerCase().includes(q)
      );
    });
  }, [inquiries, search, statusFilter]);

  const activeInquiry =
    filteredInquiries.find((i) => i.id === selectedId) ?? filteredInquiries[0] ?? null;

  useEffect(() => {
    if (!activeInquiry) {
      setSourceEdits([]);
      return;
    }
    if (activeInquiry.sourceAllocations && activeInquiry.sourceAllocations.length > 0) {
      setSourceEdits(
        activeInquiry.sourceAllocations.map((s) => {
          const liveRec = records.find((r) => r.id === s.recordId);
          const priceAmt =
            s.confirmedSupplierPriceAmount && s.confirmedSupplierPriceAmount > 0
              ? s.confirmedSupplierPriceAmount
              : s.supplierPriceAmount && s.supplierPriceAmount > 0
                ? s.supplierPriceAmount
                : liveRec
                  ? getRecordPricePerKg(liveRec)
                  : getCatalogPricePerKg(activeInquiry.biomassType);
          const priceUnit =
            s.confirmedSupplierPriceAmount && s.confirmedSupplierPriceAmount > 0
              ? s.confirmedSupplierPriceUnit || s.supplierPriceUnit || 'per kg'
              : s.supplierPriceAmount && s.supplierPriceAmount > 0
                ? s.supplierPriceUnit || 'per kg'
                : 'per kg';
          return {
            recordId: s.recordId,
            sourceName: s.sourceName,
            barangay: s.barangay,
            unit: s.unit,
            requestedQuantity: s.requestedQuantity,
            contributorConfirmed: Boolean(s.contributorConfirmed),
            confirmedQuantity: String(s.confirmedQuantity ?? s.requestedQuantity),
            confirmedSupplierPriceAmount: String(priceAmt),
            confirmedSupplierPriceUnit: priceUnit,
            contributorNote: s.contributorNote || '',
          };
        })
      );
    } else {
      const liveRec = records.find((r) => r.id === activeInquiry.recordId);
      const fallbackPrice = liveRec
        ? getRecordPricePerKg(liveRec)
        : getCatalogPricePerKg(activeInquiry.biomassType);
      setSourceEdits([
        {
          recordId: activeInquiry.recordId,
          sourceName: activeInquiry.sourceName,
          barangay: liveRec?.barangay || activeInquiry.sourceLocation,
          unit: activeInquiry.requestedUnit,
          requestedQuantity: activeInquiry.requestedQuantity,
          contributorConfirmed: false,
          confirmedQuantity: String(activeInquiry.requestedQuantity),
          confirmedSupplierPriceAmount: String(
            liveRec?.supplierPriceAmount && liveRec.supplierPriceAmount > 0
              ? liveRec.supplierPriceAmount
              : fallbackPrice
          ),
          confirmedSupplierPriceUnit:
            liveRec?.supplierPriceAmount && liveRec.supplierPriceAmount > 0
              ? liveRec.supplierPriceUnit || 'per kg'
              : 'per kg',
          contributorNote: '',
        },
      ]);
    }
  }, [activeInquiry, records]);

  const livePricingSummary = useMemo(() => {
    if (!activeInquiry) return null;
    const rows = sourceEdits;
    let totalKg = 0;
    let biomassSubtotal = 0;

    if (rows.length > 0) {
      for (const row of rows) {
        const qtyNum = Number(row.confirmedQuantity);
        const effQty =
          row.confirmedQuantity.trim() !== '' && Number.isFinite(qtyNum) && qtyNum >= 0
            ? qtyNum
            : row.requestedQuantity;
        const priceNum = Number(row.confirmedSupplierPriceAmount);
        const effPrice =
          Number.isFinite(priceNum) && priceNum > 0
            ? priceNum
            : getCatalogPricePerKg(activeInquiry.biomassType);
        biomassSubtotal = Number(
          (
            biomassSubtotal +
            calculateSupplierSubtotal(
              effQty,
              row.unit,
              effPrice,
              row.confirmedSupplierPriceUnit,
              activeInquiry.biomassType
            )
          ).toFixed(2)
        );
        totalKg += toKilograms(effQty, row.unit);
      }
    } else {
      totalKg = toKilograms(activeInquiry.requestedQuantity, activeInquiry.requestedUnit);
      biomassSubtotal = Number(
        (totalKg * getCatalogPricePerKg(activeInquiry.biomassType)).toFixed(2)
      );
    }

    const totalMt = Number((totalKg / 1000).toFixed(4));
    const handlingFee = activeInquiry.requestedServices?.physicalAggregationHandling
      ? Number((totalKg * AGGREGATION_HANDLING_RATE_PER_KG).toFixed(2))
      : 0;
    const storageDays = activeInquiry.requestedServices?.temporaryStorage
      ? Math.max(0, Math.round(Number(activeInquiry.requestedServices?.storageDays ?? 0)))
      : 0;
    const matchedHub = availableHubs.find(
      (h) =>
        h.id === activeInquiry.requestedServices?.selectedHubId ||
        h.name === activeInquiry.requestedServices?.selectedHubName
    );
    const storageRate =
      activeInquiry.pricingEstimate?.storageRatePerMtPerDay ??
      activeInquiry.requestedServices?.hubStorageRatePerMtPerDay ??
      matchedHub?.storageRatePerMtPerDay ??
      STORAGE_COORDINATION_RATE_PER_MT_PER_DAY;
    const storageFee = activeInquiry.requestedServices?.temporaryStorage
      ? Number((totalMt * storageDays * storageRate).toFixed(2))
      : 0;
    const receivingMethod: ReceivingMethod =
      activeInquiry.requestedServices?.receivingMethod ??
      (activeInquiry.requestedServices?.transportationCoordination
        ? 'COOPERATIVE_DELIVERY'
        : 'BUYER_PICKUP');
    const selectedHubName =
      activeInquiry.requestedServices?.selectedHubName ||
      matchedHub?.name ||
      'Butuan Central Biomass Hub';
    const selectedHubAddress =
      activeInquiry.requestedServices?.selectedHubAddress ||
      matchedHub?.address ||
      'Purok 4, Brgy. Libertad, Butuan City';
    const transportationNote =
      activeInquiry.pricingEstimate?.transportationNote ||
      (receivingMethod === 'COOPERATIVE_DELIVERY'
        ? 'Quoted separately based on confirmed transport provider rate'
        : 'Buyer pickup at selected hub (₱0.00 final delivery charge)');

    return {
      totalKg,
      totalMt,
      biomassSubtotal,
      handlingFee,
      storageDays,
      storageRate,
      storageFee,
      receivingMethod,
      selectedHubName,
      selectedHubAddress,
      transportationNote,
      estimatedTotal: Number((biomassSubtotal + handlingFee + storageFee).toFixed(2)),
    };
  }, [activeInquiry, sourceEdits, availableHubs]);

  const quotationByInquiry = useMemo(() => {
    const map = new Map<string, ServiceQuotation>();
    quotations.forEach((q) => {
      if (!map.has(q.inquiryId)) {
        map.set(q.inquiryId, q);
      }
    });
    return map;
  }, [quotations]);

  const activeQuotation = activeInquiry
    ? quotationByInquiry.get(activeInquiry.id) ?? null
    : null;

  // Lookup matching validated biomass records so coordinator can verify supply & contributors
  const matchingSupplyRecords = useMemo(() => {
    if (!activeInquiry) return [];
    return records.filter(
      (r) =>
        r.status === 'VALIDATED' &&
        (r.id === activeInquiry.recordId ||
          r.biomassType.toLowerCase() === activeInquiry.biomassType.toLowerCase())
    );
  }, [records, activeInquiry]);

  const handleStatusTransition = async (
    inquiryId: string,
    status: InquiryStatus,
    note?: string
  ) => {
    setBusy(true);
    setFeedback(null);
    try {
      const { inquiry } = await api.updateInquiryStatus(inquiryId, {
        actorId: user.id,
        status,
        note,
      });
      onInquiryUpdated(inquiry);
      setShowDeclineBox(false);
      setDeclineNote('');
      setFeedback(`Inquiry ${inquiry.id} updated to ${status}.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to update inquiry status.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeInquiry || !replyText.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const { inquiry } = await api.sendMessage(activeInquiry.id, user.id, replyText.trim());
      onInquiryUpdated(inquiry);
      setReplyText('');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to send reply.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSourceConfirmations = async (applyReservation: boolean) => {
    if (!activeInquiry) return;
    setConfirmingSources(true);
    setFeedback(null);
    try {
      const res = await api.confirmInquirySources(activeInquiry.id, {
        actorId: user.id,
        applyReservation,
        sourceUpdates: sourceEdits.map((row) => ({
          recordId: row.recordId,
          contributorConfirmed: row.contributorConfirmed,
          confirmedQuantity: Number(row.confirmedQuantity) || 0,
          confirmedSupplierPriceAmount:
            row.confirmedSupplierPriceAmount && Number(row.confirmedSupplierPriceAmount) > 0
              ? Number(row.confirmedSupplierPriceAmount)
              : undefined,
          confirmedSupplierPriceUnit: row.confirmedSupplierPriceUnit,
          contributorNote: row.contributorNote.trim() || undefined,
        })),
      });
      onInquiryUpdated(res.inquiry);
      if (res.updatedRecords && res.updatedRecords.length > 0 && onRecordsUpdated) {
        onRecordsUpdated(res.updatedRecords);
      }
      setFeedback(
        applyReservation
          ? `Contributor confirmations saved and confirmed supply committed to inventory for ${activeInquiry.id}.`
          : `Contributor confirmations and confirmed supplier prices saved for ${activeInquiry.id}.`
      );
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Unable to save contributor confirmations.'
      );
    } finally {
      setConfirmingSources(false);
    }
  };

  const handleSelectHubInModal = (hubId: string) => {
    const hub = availableHubs.find((h) => h.id === hubId) ?? availableHubs[0];
    if (!hub) return;
    setQSelectedHubId(hub.id);
    setQSelectedHubName(hub.name);
    setQSelectedHubAddress(hub.address);
    setQStorageLocation(hub.name);
    setQStorageRate(String(hub.storageRatePerMtPerDay));
    setQPickupInstructions(hub.pickupInstructions || '');
    if (qIncludeStorage) {
      const nextCalc = calculateStorageCoordinationFee(
        Number(qAgreedQty) || 0,
        qUnit,
        Number(qStorageDays) || 0,
        hub.storageRatePerMtPerDay
      );
      setQStorageFee(String(nextCalc.fee));
    }
  };

  const openQuoteModal = (inq: Inquiry, existing?: ServiceQuotation | null) => {
    setQError(null);
    const today = new Date().toISOString().slice(0, 10);
    const plus7 = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

    const matchedHub =
      availableHubs.find(
        (h) =>
          h.id === (existing?.selectedHubId || inq.requestedServices?.selectedHubId) ||
          h.name === (existing?.selectedHubName || inq.requestedServices?.selectedHubName)
      ) ?? availableHubs[0];

    if (existing) {
      const recMethod: ReceivingMethod =
        existing.receivingMethod ||
        inq.requestedServices?.receivingMethod ||
        (existing.includeTransportation ? 'COOPERATIVE_DELIVERY' : 'BUYER_PICKUP');
      const hubRate =
        existing.storageRatePerMtPerDay ??
        matchedHub?.storageRatePerMtPerDay ??
        STORAGE_COORDINATION_RATE_PER_MT_PER_DAY;
      const collectionLeg =
        existing.collectionTransportCost ??
        (recMethod === 'BUYER_PICKUP' ? existing.transportationCost : 0);
      const deliveryLeg =
        recMethod === 'BUYER_PICKUP'
          ? 0
          : (existing.finalDeliveryCost ?? existing.transportationCost ?? 0);

      setEditingQuotationId(existing.id);
      setQAgreedQty(String(existing.agreedQuantity));
      setQUnit(existing.unit);
      setQSources(existing.biomassSources);
      setQSelectedHubId(existing.selectedHubId || matchedHub?.id || 'HUB-01');
      setQSelectedHubName(
        existing.selectedHubName ||
          existing.storageLocation ||
          matchedHub?.name ||
          'Butuan Central Biomass Hub'
      );
      setQSelectedHubAddress(
        existing.selectedHubAddress || matchedHub?.address || 'Purok 4, Brgy. Libertad, Butuan City'
      );
      setQStorageRate(String(hubRate));
      setQReceivingMethod(recMethod);
      setQDeliveryBarangayCity(
        existing.deliveryBarangayCity || inq.requestedServices?.deliveryBarangayCity || ''
      );
      setQDeliveryDestination(
        existing.deliveryDestination || inq.requestedServices?.deliveryDestination || ''
      );
      setQPreferredDeliveryDate(
        existing.preferredDeliveryDate || inq.requestedServices?.preferredDeliveryDate || ''
      );
      setQPickupInstructions(
        existing.pickupInstructions || matchedHub?.pickupInstructions || ''
      );
      setQIncludeAgg(existing.includeAggregationHandling);
      setQIncludeStorage(existing.includeStorage);
      setQStorageDays(String(existing.storageDays ?? 3));
      setQStorageLocation(
        existing.storageLocation || existing.selectedHubName || matchedHub?.name || 'Butuan Central Biomass Hub'
      );
      setQStorageFee(
        String(Number((existing.storageServiceFee + existing.warehouseRentalPassThrough).toFixed(2)))
      );
      setQIncludeTransport(
        existing.includeTransportation ||
          recMethod === 'COOPERATIVE_DELIVERY' ||
          collectionLeg > 0
      );
      setQTransportArrangement(existing.transportationArrangement || '');
      setQCollectionTransportCost(String(collectionLeg));
      setQCollectionTransportNote(existing.collectionTransportNote || '');
      setQFinalDeliveryCost(String(deliveryLeg));
      setQFinalDeliveryNote(existing.finalDeliveryNote || '');
      setQAdditionalServices(
        Array.isArray(existing.additionalServices)
          ? existing.additionalServices.map((item) => ({
              id: item.id,
              serviceName: item.serviceName,
              justification: item.justification,
              quantity: String(item.quantity),
              calculationBasis: item.calculationBasis,
              unitPrice: String(item.unitPrice),
            }))
          : []
      );
      setQQuotationDate(existing.quotationDate || today);
      setQValidUntil(existing.validUntil || plus7);
      setQSchedule(existing.serviceSchedule || '');
      setQTerms(existing.termsAndNotes || '');
    } else {
      const wantAgg = inq.requestedServices ? inq.requestedServices.physicalAggregationHandling : true;
      const wantStorage = inq.requestedServices ? inq.requestedServices.temporaryStorage : false;
      const wantDays = inq.requestedServices?.storageDays ?? 3;
      const recMethod: ReceivingMethod =
        inq.requestedServices?.receivingMethod ??
        (inq.requestedServices?.transportationCoordination
          ? 'COOPERATIVE_DELIVERY'
          : 'BUYER_PICKUP');
      const isMultiSource = (inq.sourceAllocations?.length ?? 0) > 1 || Boolean(inq.isCombinedInquiry);
      const wantTransport = recMethod === 'COOPERATIVE_DELIVERY' || isMultiSource;
      const hubRate =
        inq.requestedServices?.hubStorageRatePerMtPerDay ??
        matchedHub?.storageRatePerMtPerDay ??
        STORAGE_COORDINATION_RATE_PER_MT_PER_DAY;
      const defaultStorageCalc = calculateStorageCoordinationFee(
        inq.requestedQuantity,
        inq.requestedUnit,
        wantDays,
        hubRate
      );
      const sourceText =
        inq.sourceAllocations && inq.sourceAllocations.length > 0
          ? inq.sourceAllocations
              .map(
                (s) =>
                  `${s.sourceName} (${s.barangay}): ${s.confirmedQuantity ?? s.requestedQuantity} ${s.unit}`
              )
              .join(' + ')
          : `${inq.sourceName} (${inq.sourceLocation})`;

      setEditingQuotationId(null);
      setQAgreedQty(String(inq.requestedQuantity));
      setQUnit(inq.requestedUnit);
      setQSources(sourceText);
      setQSelectedHubId(inq.requestedServices?.selectedHubId || matchedHub?.id || 'HUB-01');
      setQSelectedHubName(
        inq.requestedServices?.selectedHubName || matchedHub?.name || 'Butuan Central Biomass Hub'
      );
      setQSelectedHubAddress(
        inq.requestedServices?.selectedHubAddress ||
          matchedHub?.address ||
          'Purok 4, Brgy. Libertad, Butuan City'
      );
      setQStorageRate(String(hubRate));
      setQReceivingMethod(recMethod);
      setQDeliveryBarangayCity(inq.requestedServices?.deliveryBarangayCity || '');
      setQDeliveryDestination(inq.requestedServices?.deliveryDestination || '');
      setQPreferredDeliveryDate(inq.requestedServices?.preferredDeliveryDate || '');
      setQPickupInstructions(matchedHub?.pickupInstructions || '');
      setQIncludeAgg(wantAgg);
      setQIncludeStorage(wantStorage);
      setQStorageDays(String(wantDays));
      setQStorageLocation(
        inq.requestedServices?.selectedHubName || matchedHub?.name || 'Butuan Central Biomass Hub'
      );
      setQStorageFee(wantStorage ? String(defaultStorageCalc.fee) : '0');
      setQIncludeTransport(wantTransport);
      setQTransportArrangement(
        recMethod === 'COOPERATIVE_DELIVERY'
          ? `Partner hauling to ${inq.requestedServices?.deliveryDestination || 'buyer destination'} (actual provider quote)`
          : isMultiSource
            ? `Collection transport from ${inq.sourceAllocations?.length || 'multiple'} suppliers to ${matchedHub?.name || 'Selected Hub'}`
            : 'Buyer pickup at selected hub (₱0.00 final delivery charge)'
      );
      setQCollectionTransportCost('0');
      setQCollectionTransportNote(
        isMultiSource
          ? `Multi-source collection route to ${matchedHub?.name || 'Selected Hub'}`
          : ''
      );
      setQFinalDeliveryCost('0');
      setQFinalDeliveryNote(
        recMethod === 'COOPERATIVE_DELIVERY' && inq.requestedServices?.deliveryDestination
          ? `Delivery to ${inq.requestedServices.deliveryDestination}`
          : ''
      );
      setQAdditionalServices([]);
      setQQuotationDate(today);
      setQValidUntil(plus7);
      setQSchedule(
        inq.preferredCollectionDate
          ? `${formatDateShort(inq.preferredCollectionDate)}${
              inq.preferredTimeWindow ? ` · ${inq.preferredTimeWindow}` : ''
            }`
          : matchedHub?.pickupScheduleWindow || 'Upon buyer quotation acceptance'
      );
      setQTerms(
        'Service fee covers cooperative physical biomass services only. Raw biomass purchase price with the farmer/mill contributor is arranged separately; AgriCycle does not buy or sell biomass. Browsing listings and submitting inquiries remain free.'
      );
    }
    setShowQuoteModal(true);
  };

  const liveAggCalc = useMemo(
    () => calculateAggregationHandlingFee(Number(qAgreedQty) || 0, qUnit),
    [qAgreedQty, qUnit]
  );

  const liveStorageCalc = useMemo(
    () =>
      calculateStorageCoordinationFee(
        Number(qAgreedQty) || 0,
        qUnit,
        Number(qStorageDays) || 0,
        Number(qStorageRate) || STORAGE_COORDINATION_RATE_PER_MT_PER_DAY
      ),
    [qAgreedQty, qUnit, qStorageDays, qStorageRate]
  );

  const liveCombinedTransport = useMemo(() => {
    if (!qIncludeTransport && qReceivingMethod === 'BUYER_PICKUP') {
      return Math.max(0, Number(qCollectionTransportCost) || 0);
    }
    return computeCombinedTransportationTotal({
      receivingMethod: qReceivingMethod,
      collectionTransportCost: Number(qCollectionTransportCost) || 0,
      finalDeliveryCost: Number(qFinalDeliveryCost) || 0,
    });
  }, [qIncludeTransport, qReceivingMethod, qCollectionTransportCost, qFinalDeliveryCost]);

  const liveAdditionalTotal = useMemo(
    () =>
      Number(
        qAdditionalServices
          .reduce((sum, item) => {
            const qty = Math.max(0, Number(item.quantity) || 0);
            const price = Math.max(0, Number(item.unitPrice) || 0);
            return sum + qty * price;
          }, 0)
          .toFixed(2)
      ),
    [qAdditionalServices]
  );

  const liveTotalCharges = useMemo(() => {
    const aggFee = qIncludeAgg ? liveAggCalc.fee : 0;
    const stFee = qIncludeStorage ? Math.max(0, Number(qStorageFee) || 0) : 0;
    const trFee =
      qIncludeTransport || liveCombinedTransport > 0 ? liveCombinedTransport : 0;
    return Number((aggFee + stFee + trFee + liveAdditionalTotal).toFixed(2));
  }, [
    qIncludeAgg,
    liveAggCalc.fee,
    qIncludeStorage,
    qStorageFee,
    qIncludeTransport,
    liveCombinedTransport,
    liveAdditionalTotal,
  ]);

  const handleAddAdditionalService = () => {
    setQAdditionalServices((prev) => [
      ...prev,
      {
        id: `add-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        serviceName: '',
        justification: '',
        quantity: '1',
        calculationBasis: '',
        unitPrice: '',
      },
    ]);
  };

  const handleSaveQuotation = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeInquiry) return;
    setQError(null);

    const qty = Number(qAgreedQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      setQError('Agreed quantity must be greater than zero.');
      return;
    }
    const collectionCost = Math.max(0, Number(qCollectionTransportCost) || 0);
    const deliveryCost =
      qReceivingMethod === 'BUYER_PICKUP' ? 0 : Math.max(0, Number(qFinalDeliveryCost) || 0);
    const effectiveIncludeTransport =
      qIncludeTransport || qReceivingMethod === 'COOPERATIVE_DELIVERY' || collectionCost > 0;
    const totalTransportCost = Number((collectionCost + deliveryCost).toFixed(2));

    const parsedAdditional: Array<{
      id: string;
      serviceName: string;
      justification: string;
      quantity: number;
      calculationBasis: string;
      unitPrice: number;
    }> = [];

    for (let i = 0; i < qAdditionalServices.length; i++) {
      const row = qAdditionalServices[i];
      const serviceName = row.serviceName.trim();
      const justification = row.justification.trim();
      const calculationBasis = row.calculationBasis.trim();
      const itemQty = Number(row.quantity);
      const itemUnitPrice = Number(row.unitPrice);

      if (!serviceName) {
        setQError(`Additional Service #${i + 1} requires a specific service name.`);
        return;
      }
      if (!justification) {
        setQError(`Explain why "${serviceName}" is necessary before quoting this additional charge.`);
        return;
      }
      if (!calculationBasis) {
        setQError(`Enter a calculation basis or unit for "${serviceName}" (e.g. sacks, trips, tests).`);
        return;
      }
      if (!Number.isFinite(itemQty) || itemQty <= 0) {
        setQError(`Enter a quantity greater than zero for "${serviceName}".`);
        return;
      }
      if (!Number.isFinite(itemUnitPrice) || itemUnitPrice <= 0) {
        setQError(`Enter a unit price greater than zero for "${serviceName}".`);
        return;
      }

      parsedAdditional.push({
        id: row.id,
        serviceName,
        justification,
        quantity: itemQty,
        calculationBasis,
        unitPrice: Number(itemUnitPrice.toFixed(2)),
      });
    }

    if (
      !qIncludeAgg &&
      !qIncludeStorage &&
      !effectiveIncludeTransport &&
      parsedAdditional.length === 0
    ) {
      setQError('Select at least one physical service or add a documented additional service.');
      return;
    }

    setQSaving(true);
    try {
      const commonPayload = {
        actorId: user.id,
        agreedQuantity: qty,
        unit: qUnit,
        biomassSources: qSources.trim(),
        selectedHubId: qSelectedHubId,
        selectedHubName: qSelectedHubName.trim(),
        selectedHubAddress: qSelectedHubAddress.trim(),
        receivingMethod: qReceivingMethod,
        deliveryBarangayCity:
          qReceivingMethod === 'COOPERATIVE_DELIVERY'
            ? qDeliveryBarangayCity.trim() || undefined
            : undefined,
        deliveryDestination:
          qReceivingMethod === 'COOPERATIVE_DELIVERY'
            ? qDeliveryDestination.trim() || undefined
            : undefined,
        preferredDeliveryDate:
          qReceivingMethod === 'COOPERATIVE_DELIVERY'
            ? qPreferredDeliveryDate || undefined
            : undefined,
        pickupInstructions:
          qReceivingMethod === 'BUYER_PICKUP' ? qPickupInstructions.trim() || undefined : undefined,
        includeAggregationHandling: qIncludeAgg,
        includeStorage: qIncludeStorage,
        storageDays: qIncludeStorage ? Math.max(1, Number(qStorageDays) || 1) : 0,
        storageRatePerMtPerDay:
          Number(qStorageRate) || STORAGE_COORDINATION_RATE_PER_MT_PER_DAY,
        storageLocation: qSelectedHubName.trim() || qStorageLocation.trim(),
        storageServiceFee: qIncludeStorage ? Math.max(0, Number(qStorageFee) || 0) : 0,
        warehouseRentalPassThrough: 0,
        includeTransportation: effectiveIncludeTransport,
        transportationArrangement: effectiveIncludeTransport
          ? qTransportArrangement.trim() || undefined
          : undefined,
        collectionTransportCost: collectionCost,
        collectionTransportNote: qCollectionTransportNote.trim() || undefined,
        finalDeliveryCost: deliveryCost,
        finalDeliveryNote:
          qReceivingMethod === 'COOPERATIVE_DELIVERY'
            ? qFinalDeliveryNote.trim() || undefined
            : undefined,
        transportationCost: totalTransportCost,
        additionalServices: parsedAdditional,
        validUntil: qValidUntil,
        serviceSchedule: qSchedule.trim(),
        termsAndNotes: qTerms.trim(),
      };

      if (editingQuotationId) {
        const res = await api.updateServiceQuotation(editingQuotationId, commonPayload);
        onQuotationUpdated(res.quotation);
        if (res.inquiry) onInquiryUpdated(res.inquiry);
        setFeedback(`Revised quotation ${res.quotation.id} sent to ${activeInquiry.buyerOrganization}.`);
      } else {
        const res = await api.createServiceQuotation({
          ...commonPayload,
          inquiryId: activeInquiry.id,
          quotationDate: qQuotationDate,
        });
        onQuotationCreated(res.quotation);
        onInquiryUpdated(res.inquiry);
        setFeedback(`Service quotation ${res.quotation.id} sent to ${activeInquiry.buyerOrganization}.`);
      }
      setShowQuoteModal(false);
    } catch (err) {
      setQError(err instanceof Error ? err.message : 'Unable to save service quotation.');
    } finally {
      setQSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Filter & Coordination Notice */}
      <div className="bg-white border border-[#E1E8E2] rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#647067] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search inquiry ID, buyer organization, or biomass..."
              className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#E1E8E2] text-sm"
            />
          </div>
          <select
            aria-label="Filter inquiries by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-11 px-3.5 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25]"
          >
            <option value="ALL">All Statuses ({inquiries.length})</option>
            <option value="SUBMITTED">Submitted (Pending Review)</option>
            <option value="ACCEPTED">Accepted</option>
            <option value="RESPONDED">Responded</option>
            <option value="CLOSED">Closed</option>
            <option value="DECLINED">Declined</option>
            <option value="WITHDRAWN">Withdrawn by Buyer</option>
          </select>
        </div>

        <p className="text-xs text-[#647067]">
          Showing <strong className="text-[#202B25] font-mono-num">{filteredInquiries.length}</strong>{' '}
          inquiries
        </p>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Inquiry List */}
        <section className="lg:col-span-5 bg-white border border-[#E1E8E2] rounded-2xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-[#E1E8E2] bg-[#F7F8F5] flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#202B25]">Buyer Inquiries Queue</h2>
            <span className="text-xs text-[#647067] font-mono-num">{filteredInquiries.length}</span>
          </div>

          {filteredInquiries.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#647067]">
              No inquiries match your filter criteria.
            </div>
          ) : (
            <div className="divide-y divide-[#E1E8E2] max-h-[680px] overflow-y-auto">
              {filteredInquiries.map((inq) => {
                const isSelected = activeInquiry?.id === inq.id;
                const linkedQuote = quotationByInquiry.get(inq.id);
                const lastMsg =
                  inq.messages.length > 0 ? inq.messages[inq.messages.length - 1] : null;
                return (
                  <button
                    key={inq.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(inq.id);
                      setShowDeclineBox(false);
                      setFeedback(null);
                    }}
                    className={`w-full text-left p-4 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#EFF5EF]' : 'hover:bg-[#F7F8F5]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-mono-num text-xs font-bold text-[#245D43]">
                        {inq.id}
                      </span>
                      <StatusBadge status={inq.status} rawLabel />
                    </div>
                    <p className="text-sm font-bold text-[#202B25] truncate">
                      {inq.buyerOrganization}
                    </p>
                    <p className="text-xs text-[#647067] truncate">
                      {inq.biomassType} · {inq.sourceName}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between text-xs text-[#647067]">
                      <span className="font-mono-num font-semibold text-[#202B25]">
                        Req: {formatQuantity(inq.requestedQuantity, inq.requestedUnit)}
                      </span>
                      <span>{formatDateShort(inq.createdAt)}</span>
                    </div>
                    {linkedQuote && (
                      <div className="mt-1.5 flex items-center justify-between gap-2 pt-1.5 border-t border-[#E1E8E2]/70 text-xs">
                        <span className="font-mono-num font-semibold text-[#C84C22]">
                          {linkedQuote.id} · {formatPHP(linkedQuote.totalServiceCharges)}
                        </span>
                        <StatusBadge status={linkedQuote.status} />
                      </div>
                    )}
                    {lastMsg && (
                      <p className="mt-1.5 text-xs text-[#647067] truncate border-t border-[#E1E8E2]/70 pt-1.5">
                        <strong className="text-[#202B25]">{lastMsg.senderName}:</strong>{' '}
                        {lastMsg.body}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Selected Inquiry Detail, Supply Lookup & Conversation */}
        <section className="lg:col-span-7 bg-white border border-[#E1E8E2] rounded-2xl overflow-hidden flex flex-col">
          {!activeInquiry ? (
            <div className="p-10 text-center text-sm text-[#647067]">
              Select an inquiry from the queue to inspect requirements and respond.
            </div>
          ) : (
            <>
              {/* Header & Actions */}
              <div className="p-5 border-b border-[#E1E8E2] space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num text-xs font-bold text-[#245D43]">
                        {activeInquiry.id}
                      </span>
                      <StatusBadge status={activeInquiry.status} rawLabel />
                      {activeInquiry.isCombinedInquiry && (
                        <span className="px-2 py-0.5 rounded-md bg-[#EAF2EC] text-[#203B34] text-xs font-semibold">
                          Combined Multi-Source
                        </span>
                      )}
                      <span className="text-xs text-[#647067]">
                        Target Record: <strong className="font-mono-num">{activeInquiry.recordId}</strong>
                      </span>
                    </div>
                    <h2 className="text-xl font-bold text-[#202B25] mt-1">
                      {activeInquiry.biomassType} —{' '}
                      <span className="font-mono-num text-[#245D43]">
                        {formatQuantity(activeInquiry.requestedQuantity, activeInquiry.requestedUnit)}
                      </span>
                    </h2>
                    <p className="text-sm text-[#647067] mt-0.5">
                      Buyer: <strong className="text-[#202B25]">{activeInquiry.buyerName}</strong> (
                      {activeInquiry.buyerOrganization})
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {activeInquiry.status === 'SUBMITTED' && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleStatusTransition(activeInquiry.id, 'ACCEPTED')}
                          className="h-9 px-3.5 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Accept Inquiry</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setShowDeclineBox((v) => !v)}
                          className="h-9 px-3.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Decline</span>
                        </button>
                      </>
                    )}

                    {(activeInquiry.status === 'ACCEPTED' ||
                      activeInquiry.status === 'RESPONDED') && (
                      <>
                        {(!activeQuotation || !activeQuotation.linkedServiceId) && (
                          <button
                            type="button"
                            onClick={() => openQuoteModal(activeInquiry, activeQuotation)}
                            className="h-9 px-3.5 rounded-xl bg-[#F36B3F] hover:bg-[#DF592D] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Receipt className="w-3.5 h-3.5" />
                            <span>
                              {activeQuotation ? 'Revise Service Quotation' : 'Prepare Service Quotation'}
                            </span>
                          </button>
                        )}

                        {activeQuotation &&
                        activeQuotation.status === 'ACCEPTED' &&
                        !activeQuotation.linkedServiceId ? (
                          <button
                            type="button"
                            onClick={() => onCreateServiceFromQuotation(activeQuotation)}
                            className="h-9 px-3.5 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            <span>Create Service from Quote</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onCreateServiceFromInquiry(activeInquiry)}
                            className="h-9 px-3.5 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            <span>Create Service Coordination</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleStatusTransition(activeInquiry.id, 'CLOSED')}
                          className="h-9 px-3 rounded-xl border border-[#E1E8E2] bg-white hover:bg-[#F7F8F5] text-xs font-semibold text-[#202B25] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Archive className="w-3.5 h-3.5" />
                          <span>Close Inquiry</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {showDeclineBox && activeInquiry.status === 'SUBMITTED' && (
                  <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 space-y-2">
                    <label
                      htmlFor="decline-note"
                      className="block text-xs font-semibold text-red-900"
                    >
                      Reason for declining inquiry (shared with buyer)
                    </label>
                    <input
                      id="decline-note"
                      type="text"
                      value={declineNote}
                      onChange={(e) => setDeclineNote(e.target.value)}
                      placeholder="e.g. Current supply temporarily committed to existing schedule."
                      className="w-full h-10 px-3 rounded-lg border border-red-200 bg-white text-xs"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowDeclineBox(false)}
                        className="px-3 py-1.5 rounded-lg text-xs text-[#647067] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          handleStatusTransition(activeInquiry.id, 'DECLINED', declineNote)
                        }
                        className="px-3 py-1.5 rounded-lg bg-red-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        Confirm Decline
                      </button>
                    </div>
                  </div>
                )}

                {feedback && (
                  <div className="p-3 rounded-xl bg-[#EFF5EF] border border-[#C5DBC8] text-xs font-medium text-[#245D43]">
                    {feedback}
                  </div>
                )}

                <div className="rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] p-3 flex items-start gap-2.5 text-xs text-[#647067]">
                  <Info className="w-4 h-4 text-[#245D43] shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-[#202B25]">Coordination Stage Notice:</strong> Accepting an inquiry enables direct discussion and supply verification. It does not confirm a binding sale or dispatch physical delivery until recorded in <strong>Service Coordination</strong>.
                  </span>
                </div>

                {/* Request Requirements Summary */}
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[#F7F8F5]/70 border border-[#E1E8E2] rounded-xl p-3.5">
                  <div>
                    <dt className="text-[#647067]">Source Listed</dt>
                    <dd className="font-semibold text-[#202B25]">
                      {activeInquiry.sourceName} ({activeInquiry.sourceLocation})
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#647067]">Preferred Schedule</dt>
                    <dd className="font-semibold text-[#202B25]">
                      {activeInquiry.preferredCollectionDate
                        ? formatDateShort(activeInquiry.preferredCollectionDate)
                        : 'Flexible'}{' '}
                      {activeInquiry.preferredTimeWindow
                        ? `· ${activeInquiry.preferredTimeWindow}`
                        : ''}
                    </dd>
                  </div>
                  {activeInquiry.intendedUse && (
                    <div>
                      <dt className="text-[#647067]">Intended Use</dt>
                      <dd className="font-medium text-[#202B25]">{activeInquiry.intendedUse}</dd>
                    </div>
                  )}
                  {activeInquiry.conditionRequirements && (
                    <div>
                      <dt className="text-[#647067]">Condition Requirements</dt>
                      <dd className="font-medium text-[#202B25]">
                        {activeInquiry.conditionRequirements}
                      </dd>
                    </div>
                  )}
                  {activeInquiry.additionalNotes && (
                    <div className="sm:col-span-2">
                      <dt className="text-[#647067]">Buyer Notes</dt>
                      <dd className="font-medium text-[#202B25]">{activeInquiry.additionalNotes}</dd>
                    </div>
                  )}
                </dl>

                {/* Buyer Requested Services & Synchronized Itemized Pricing Breakdown */}
                {livePricingSummary && (
                  <div className="rounded-xl border border-[#E1E8E2] bg-[#F7F5EF] p-4 text-xs space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#203B34]">
                        Hub Preparation, Receiving &amp; Price Summary
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        <span className="px-2 py-0.5 rounded-md bg-[#EAF2EC] text-[#203B34] font-semibold">
                          {livePricingSummary.selectedHubName}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-white border border-[#E1E8E2] text-[#203B34] font-semibold">
                          {getReceivingMethodLabel(livePricingSummary.receivingMethod)}
                        </span>
                        {activeInquiry.requestedServices?.temporaryStorage && (
                          <span className="px-2 py-0.5 rounded-md bg-[#EAF2EC] text-[#203B34] font-semibold">
                            Storage ({livePricingSummary.storageDays}d)
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-[#647067]">
                      <span>Hub Address: {livePricingSummary.selectedHubAddress}</span>
                      {livePricingSummary.receivingMethod === 'COOPERATIVE_DELIVERY' &&
                        activeInquiry.requestedServices?.deliveryDestination && (
                          <span className="block text-[#202B25] mt-0.5">
                            Delivery Destination:{' '}
                            {activeInquiry.requestedServices.deliveryBarangayCity
                              ? `${activeInquiry.requestedServices.deliveryBarangayCity} — `
                              : ''}
                            {activeInquiry.requestedServices.deliveryDestination}
                          </span>
                        )}
                    </div>
                    <div className="space-y-1.5 pt-1.5 border-t border-[#E1E8E2]">
                      <div className="flex justify-between">
                        <span className="text-[#647067]">Effective Quantity:</span>
                        <span className="font-mono-num font-semibold text-[#202B25]">
                          {livePricingSummary.totalKg.toLocaleString('en-US')} kg ({livePricingSummary.totalMt} MT)
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#647067]">Biomass Purchase Price (paid to contributor):</span>
                        <span className="font-mono-num font-semibold text-[#202B25]">
                          {formatPHP(livePricingSummary.biomassSubtotal)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#647067]">
                          Physical Aggregation and Handling Fee{' '}
                          {activeInquiry.requestedServices?.physicalAggregationHandling
                            ? '(₱0.20/kg)'
                            : '(Not requested)'}
                          :
                        </span>
                        <span className="font-mono-num font-semibold text-[#203B34]">
                          {formatPHP(livePricingSummary.handlingFee)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#647067]">
                          Temporary Storage Fee{' '}
                          {activeInquiry.requestedServices?.temporaryStorage
                            ? `(${livePricingSummary.storageDays}d × ₱${livePricingSummary.storageRate}/MT/day)`
                            : '(Not requested)'}
                          :
                        </span>
                        <span className="font-mono-num font-semibold text-[#203B34]">
                          {formatPHP(livePricingSummary.storageFee)}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-[#647067]">Transportation Cost:</span>
                        <span className="text-[#202B25] text-right">{livePricingSummary.transportationNote}</span>
                      </div>
                      <div className="flex justify-between pt-2 border-t border-[#E1E8E2] font-bold text-sm text-[#203B34]">
                        <span>Total Estimated Amount:</span>
                        <span className="font-mono-num">{formatPHP(livePricingSummary.estimatedTotal)}</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Contributor Confirmation & Inventory Commit */}
                {sourceEdits.length > 0 && activeInquiry.status !== 'WITHDRAWN' && activeInquiry.status !== 'DECLINED' && (
                  <div className="rounded-xl border border-[#C6DDD0] bg-[#EFF5EF]/70 p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-[#203B34] block">
                          Contributor Confirmation &amp; Confirmed Supplier Pricing
                        </span>
                        <span className="text-[#647067]">
                          Verify contributor stock readiness before reserving inventory or issuing a quotation.
                        </span>
                      </div>
                      <span className="font-mono-num font-semibold text-[#245D43]">
                        {sourceEdits.filter((s) => s.contributorConfirmed).length}/{sourceEdits.length} confirmed
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {sourceEdits.map((row, idx) => (
                        <div
                          key={row.recordId}
                          className="p-3 rounded-xl bg-white border border-[#E1E8E2] space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="inline-flex items-center gap-2 font-semibold text-[#202B25] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={row.contributorConfirmed}
                                onChange={(e) =>
                                  setSourceEdits((prev) =>
                                    prev.map((item, i) =>
                                      i === idx
                                        ? { ...item, contributorConfirmed: e.target.checked }
                                        : item
                                    )
                                  )
                                }
                                className="accent-[#245D43] w-4 h-4"
                              />
                              <span>
                                {row.sourceName}{' '}
                                <span className="font-mono-num text-[#647067]">({row.recordId})</span>
                              </span>
                            </label>
                            <span className="text-[#647067]">
                              {row.barangay} · Req:{' '}
                              <strong className="font-mono-num text-[#202B25]">
                                {formatQuantity(row.requestedQuantity, row.unit)}
                              </strong>
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                            <div>
                              <label className="block text-[11px] font-semibold text-[#647067] mb-0.5">
                                Confirmed Qty ({row.unit})
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={row.confirmedQuantity}
                                onChange={(e) =>
                                  setSourceEdits((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, confirmedQuantity: e.target.value } : item
                                    )
                                  )
                                }
                                className="w-full h-9 px-2.5 rounded-lg border border-[#E1E8E2] font-mono-num text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-[#647067] mb-0.5">
                                Supplier Price (PHP)
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                placeholder="e.g. 2.50"
                                value={row.confirmedSupplierPriceAmount}
                                onChange={(e) =>
                                  setSourceEdits((prev) =>
                                    prev.map((item, i) =>
                                      i === idx
                                        ? { ...item, confirmedSupplierPriceAmount: e.target.value }
                                        : item
                                    )
                                  )
                                }
                                className="w-full h-9 px-2.5 rounded-lg border border-[#E1E8E2] font-mono-num text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-[#647067] mb-0.5">
                                Price Unit
                              </label>
                              <select
                                value={row.confirmedSupplierPriceUnit}
                                onChange={(e) =>
                                  setSourceEdits((prev) =>
                                    prev.map((item, i) =>
                                      i === idx
                                        ? {
                                            ...item,
                                            confirmedSupplierPriceUnit: e.target.value as
                                              | 'per kg'
                                              | 'per MT'
                                              | 'per 50kg bag',
                                          }
                                        : item
                                    )
                                  )
                                }
                                className="w-full h-9 px-2 rounded-lg border border-[#E1E8E2] bg-white text-xs"
                              >
                                <option value="per kg">per kg</option>
                                <option value="per MT">per MT</option>
                                <option value="per 50kg bag">per 50kg bag</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-[#647067] mb-0.5">
                                Contributor Remark
                              </label>
                              <input
                                type="text"
                                placeholder="Pickup readiness note"
                                value={row.contributorNote}
                                onChange={(e) =>
                                  setSourceEdits((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, contributorNote: e.target.value } : item
                                    )
                                  )
                                }
                                className="w-full h-9 px-2.5 rounded-lg border border-[#E1E8E2] text-xs"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        disabled={confirmingSources}
                        onClick={() => handleSaveSourceConfirmations(false)}
                        className="h-9 px-3.5 rounded-xl border border-[#245D43] bg-white hover:bg-[#EAF2EC] text-[#245D43] font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {confirmingSources ? 'Saving...' : 'Save Contributor Confirmations'}
                      </button>
                      <button
                        type="button"
                        disabled={confirmingSources || sourceEdits.every((s) => !s.contributorConfirmed)}
                        onClick={() => handleSaveSourceConfirmations(true)}
                        className="h-9 px-3.5 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Commit Confirmed Stock Reservation
                      </button>
                    </div>
                  </div>
                )}

                {/* Active Service Quotation Summary */}
                {activeQuotation && (
                  <div className="rounded-xl border border-[#C6DDD0] bg-[#F7F5EF] p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Receipt className="w-4 h-4 text-[#203B34]" />
                        <span className="font-mono-num font-bold text-[#203B34]">
                          {activeQuotation.id}
                        </span>
                        <StatusBadge status={activeQuotation.status} />
                        <span className="text-[11px] font-semibold text-[#647067]">
                          Service Quotation · Unpaid (Not a Payment Receipt)
                        </span>
                        {activeQuotation.linkedServiceId && (
                          <span className="px-2 py-0.5 rounded-md bg-[#EAF2EC] text-[#203B34] font-mono-num font-semibold">
                            Service: {activeQuotation.linkedServiceId}
                          </span>
                        )}
                      </div>
                      <span className="font-mono-num text-sm font-bold text-[#203B34]">
                        Total: {formatPHP(activeQuotation.totalServiceCharges)}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[#647067]">
                      <div>
                        Quantity:{' '}
                        <strong className="text-[#202B25] font-mono-num">
                          {formatQuantity(activeQuotation.agreedQuantity, activeQuotation.unit)} (
                          {activeQuotation.quantityKg.toLocaleString('en-US')} kg)
                        </strong>
                      </div>
                      <div>
                        Valid Until:{' '}
                        <strong className="text-[#202B25]">
                          {formatDateShort(activeQuotation.validUntil)}
                        </strong>
                      </div>
                      <div>
                        Selected Hub:{' '}
                        <strong className="text-[#202B25]">
                          {activeQuotation.selectedHubName ||
                            activeQuotation.storageLocation ||
                            'Butuan Central Biomass Hub'}
                        </strong>
                      </div>
                      <div>
                        Receiving Method:{' '}
                        <strong className="text-[#203B34]">
                          {getReceivingMethodLabel(activeQuotation.receivingMethod)}
                        </strong>
                      </div>
                      {activeQuotation.includeAggregationHandling &&
                        activeQuotation.aggregationHandlingFee > 0 && (
                          <div>
                            Aggregation and Handling Fee (₱0.20/kg):{' '}
                            <strong className="text-[#203B34] font-mono-num">
                              {formatPHP(activeQuotation.aggregationHandlingFee)}
                            </strong>
                          </div>
                        )}
                      {activeQuotation.includeStorage && activeQuotation.storageServiceFee > 0 && (
                        <div>
                          Storage Fee ({activeQuotation.storageDays ?? 0}d × ₱
                          {activeQuotation.storageRatePerMtPerDay ??
                            STORAGE_COORDINATION_RATE_PER_MT_PER_DAY}
                          /MT/day):{' '}
                          <strong className="text-[#203B34] font-mono-num">
                            {formatPHP(activeQuotation.storageServiceFee)}
                          </strong>
                        </div>
                      )}
                      {(() => {
                        const isPickup =
                          (activeQuotation.receivingMethod || 'BUYER_PICKUP') === 'BUYER_PICKUP';
                        const colCost = Math.max(0, activeQuotation.collectionTransportCost ?? 0);
                        const delCost = isPickup
                          ? 0
                          : Math.max(
                              0,
                              activeQuotation.finalDeliveryCost ??
                                (colCost === 0 ? activeQuotation.transportationCost : 0)
                            );
                        return (
                          <>
                            {colCost > 0 && (
                              <div>
                                Collection Transportation Cost:{' '}
                                <strong className="text-[#203B34] font-mono-num">
                                  {formatPHP(colCost)}
                                </strong>
                              </div>
                            )}
                            {!isPickup && delCost > 0 && (
                              <div>
                                Final Delivery Transportation Cost:{' '}
                                <strong className="text-[#203B34] font-mono-num">
                                  {formatPHP(delCost)}
                                </strong>
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </div>

                    {Array.isArray(activeQuotation.additionalServices) &&
                      activeQuotation.additionalServices.length > 0 && (
                        <div className="pt-2 border-t border-[#E1E8E2] space-y-1.5">
                          <p className="font-semibold text-[#203B34]">
                            Itemized Additional Services
                          </p>
                          {activeQuotation.additionalServices.map((extra) => (
                            <div
                              key={extra.id}
                              className="flex flex-wrap items-start justify-between gap-2 p-2.5 rounded-lg bg-white border border-[#E1E8E2]"
                            >
                              <div>
                                <span className="font-semibold text-[#202B25]">
                                  {extra.serviceName}
                                </span>
                                <span
                                  className={`ml-2 text-[11px] font-semibold ${
                                    extra.buyerApproved ? 'text-[#3F805B]' : 'text-[#C84C22]'
                                  }`}
                                >
                                  ·{' '}
                                  {extra.buyerApproved
                                    ? 'Approved by Buyer'
                                    : 'Pending Buyer Approval'}
                                </span>
                                <p className="text-[11px] text-[#647067]">
                                  {extra.justification} · {extra.quantity} {extra.calculationBasis}{' '}
                                  × {formatPHP(extra.unitPrice)}
                                </p>
                              </div>
                              <span className="font-mono-num font-bold text-[#203B34]">
                                {formatPHP(extra.totalAmount)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                    {activeQuotation.buyerResponseNote && (
                      <div className="p-2.5 rounded-lg bg-white border border-[#E1E8E2] text-[#202B25]">
                        <strong>Buyer Response Note:</strong> {activeQuotation.buyerResponseNote}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Supply Verification Lookup */}
              <div className="px-5 py-3.5 bg-[#EFF5EF]/60 border-b border-[#E1E8E2] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#245D43] inline-flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5" />
                    Matching Verified {activeInquiry.biomassType} Supply ({matchingSupplyRecords.length})
                  </span>
                  <span className="text-[#647067]">Check stock before confirming pickup</span>
                </div>
                {matchingSupplyRecords.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {matchingSupplyRecords.slice(0, 4).map((rec) => (
                      <div
                        key={rec.id}
                        className={`p-2.5 rounded-xl border text-xs bg-white ${
                          rec.id === activeInquiry.recordId
                            ? 'border-[#245D43]'
                            : 'border-[#E1E8E2]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-num font-bold text-[#245D43]">{rec.id}</span>
                          <span className="font-mono-num font-bold text-[#202B25]">
                            {formatQuantity(rec.availableQuantity, rec.unit)} avail.
                          </span>
                        </div>
                        <p className="text-[#202B25] font-medium truncate mt-0.5">
                          {rec.sourceName}
                        </p>
                        <p className="text-[#647067] truncate">
                          {rec.barangay} · {rec.condition}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-amber-800">
                    No active validated supply currently matches this biomass type.
                  </p>
                )}
              </div>

              {/* Messages Thread */}
              <div className="p-5 space-y-3 min-h-[240px] max-h-[340px] overflow-y-auto">
                {activeInquiry.status === 'SUBMITTED' && activeInquiry.messages.length === 0 ? (
                  <div className="py-8 text-center space-y-2 text-sm text-[#647067]">
                    <Clock className="w-7 h-7 mx-auto text-blue-700" />
                    <p className="font-semibold text-[#202B25]">
                      Inquiry awaiting coordinator review
                    </p>
                    <p className="text-xs max-w-md mx-auto">
                      Click <strong>Accept Inquiry</strong> above to unlock direct messaging with{' '}
                      {activeInquiry.buyerOrganization}.
                    </p>
                  </div>
                ) : activeInquiry.messages.length === 0 ? (
                  <p className="text-xs text-[#647067] text-center py-6">
                    Inquiry accepted. Send the first message below to coordinate handling, staging, or schedule with the buyer.
                  </p>
                ) : (
                  activeInquiry.messages.map((msg) => {
                    const isCoord = msg.senderRole === 'COORDINATOR';
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isCoord ? 'items-end' : 'items-start'}`}
                      >
                        <span className="text-xs text-[#647067] mb-1">
                          {msg.senderName} ({isCoord ? 'Coordinator' : 'Buyer'}) ·{' '}
                          {formatDateTime(msg.createdAt)}
                        </span>
                        <div
                          className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-sm ${
                            isCoord
                              ? 'bg-[#245D43] text-white'
                              : 'bg-[#F7F8F5] border border-[#E1E8E2] text-[#202B25]'
                          }`}
                        >
                          {msg.body}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Reply Input */}
              {(activeInquiry.status === 'ACCEPTED' ||
                activeInquiry.status === 'RESPONDED') && (
                <form
                  onSubmit={handleSendReply}
                  className="p-4 border-t border-[#E1E8E2] bg-[#F7F8F5] flex items-center gap-2.5"
                >
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Reply with verified volume confirmation, hub staging options, or handling fee schedule..."
                    className="flex-1 h-11 px-3.5 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25]"
                  />
                  <button
                    type="submit"
                    disabled={busy || !replyText.trim()}
                    className="h-11 px-4 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>Send Reply</span>
                  </button>
                </form>
              )}
            </>
          )}
        </section>
      </div>

      {/* Service Quotation Modal */}
      {showQuoteModal && activeInquiry && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="quote-modal-title"
          className="fixed inset-0 z-50 bg-black/45 flex items-start justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white border border-[#E1E8E2] rounded-2xl max-w-3xl w-full my-6 overflow-hidden shadow-xl">
            <div className="px-6 py-4 bg-[#203B34] text-white flex items-center justify-between">
              <div>
                <p className="text-xs text-[#C6DDD0] font-semibold">
                  Service Quotation · Unpaid (Not a Payment Receipt)
                </p>
                <h3 id="quote-modal-title" className="text-lg font-bold">
                  {editingQuotationId
                    ? `Revise Quotation ${editingQuotationId}`
                    : `Prepare Service Quotation for ${activeInquiry.id}`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowQuoteModal(false)}
                aria-label="Close quotation modal"
                className="p-2 rounded-lg text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveQuotation} className="p-6 space-y-5 text-sm">
              {qError && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{qError}</span>
                </div>
              )}

              {/* Biomass & Quantity Info */}
              <div className="p-4 rounded-xl bg-[#F7F5EF] border border-[#E1E8E2] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-[#203B34]">
                    1. Biomass &amp; Quantity Information
                  </span>
                  <span className="text-xs text-[#647067]">
                    Buyer: <strong className="text-[#202B25]">{activeInquiry.buyerOrganization}</strong>
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#202B25] mb-1">
                      Agreed Quantity
                    </label>
                    <input
                      type="number"
                      min="0.01"
                      step="any"
                      value={qAgreedQty}
                      onChange={(e) => setQAgreedQty(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] bg-white font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#202B25] mb-1">Unit</label>
                    <select
                      value={qUnit}
                      onChange={(e) => setQUnit(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] bg-white"
                    >
                      <option>Kilograms (kg)</option>
                      <option>Metric Tons (MT)</option>
                      <option>50kg Bags</option>
                    </select>
                  </div>
                  <div className="flex flex-col justify-end">
                    <div className="h-10 px-3 rounded-xl bg-[#EAF2EC] border border-[#C6DDD0] flex items-center justify-between text-xs">
                      <span className="text-[#203B34] font-semibold">Weight Equivalent</span>
                      <span className="font-mono-num font-bold text-[#203B34]">
                        {liveAggCalc.quantityKg.toLocaleString('en-US')} kg
                      </span>
                    </div>
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-xs font-semibold text-[#202B25] mb-1">
                      Biomass Source(s)
                    </label>
                    <input
                      type="text"
                      value={qSources}
                      onChange={(e) => setQSources(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] bg-white text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Hub Preparation and Storage */}
              <div className="space-y-3">
                <span className="block text-xs font-bold uppercase tracking-wide text-[#203B34]">
                  2. Hub Preparation and Storage
                </span>

                <div className="p-4 rounded-xl border border-[#E1E8E2] bg-[#F7F5EF]/50 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#202B25] mb-1">
                        Selected Biomass Hub
                      </label>
                      <select
                        value={qSelectedHubId}
                        onChange={(e) => handleSelectHubInModal(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] bg-white text-xs"
                      >
                        {availableHubs.map((hub) => (
                          <option key={hub.id} value={hub.id}>
                            {hub.name} — ₱{hub.storageRatePerMtPerDay}/MT/day ({hub.availabilityStatus})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#202B25] mb-1">
                        Hub Address
                      </label>
                      <input
                        type="text"
                        value={qSelectedHubAddress}
                        onChange={(e) => setQSelectedHubAddress(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] bg-white text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Aggregation & Handling */}
                <div className="p-4 rounded-xl border border-[#E1E8E2] space-y-2">
                  <label className="flex items-start justify-between gap-3 cursor-pointer">
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={qIncludeAgg}
                        onChange={(e) => setQIncludeAgg(e.target.checked)}
                        className="accent-[#3F805B] w-4 h-4 mt-0.5"
                      />
                      <div>
                        <span className="font-bold text-[#202B25] block">
                          Physical Aggregation and Handling Service
                        </span>
                        <span className="text-xs text-[#647067]">
                          Starting rate: ₱1 per 5 kg (₱{AGGREGATION_HANDLING_RATE_PER_KG.toFixed(2)} / kg · ₱200 / MT).
                        </span>
                      </div>
                    </div>
                    <span className="font-mono-num font-bold text-[#3F805B] shrink-0">
                      {qIncludeAgg ? formatPHP(liveAggCalc.fee) : '₱0.00'}
                    </span>
                  </label>
                  {qIncludeAgg && (
                    <p className="text-xs font-mono-num text-[#203B34] bg-[#EAF2EC] px-3 py-1.5 rounded-lg">
                      Formula: {liveAggCalc.quantityKg.toLocaleString('en-US')} kg × ₱0.20/kg ={' '}
                      {formatPHP(liveAggCalc.fee)}
                    </p>
                  )}
                </div>

                {/* Temporary Storage */}
                <div className="p-4 rounded-xl border border-[#E1E8E2] space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={qIncludeStorage}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setQIncludeStorage(checked);
                          if (checked) {
                            const nextCalc = calculateStorageCoordinationFee(
                              Number(qAgreedQty) || 0,
                              qUnit,
                              Number(qStorageDays) || 1,
                              Number(qStorageRate) || STORAGE_COORDINATION_RATE_PER_MT_PER_DAY
                            );
                            setQStorageFee(String(nextCalc.fee));
                          }
                        }}
                        className="accent-[#3F805B] w-4 h-4 mt-0.5"
                      />
                      <div>
                        <span className="font-bold text-[#202B25] block">
                          Temporary Biomass Storage at Selected Hub
                        </span>
                        <span className="text-xs text-[#647067]">
                          All-in hub storage rate: ₱{Number(qStorageRate) || 20} / MT / day at {qSelectedHubName}.
                        </span>
                      </div>
                    </label>
                    <span className="font-mono-num font-bold text-[#3F805B] shrink-0">
                      {qIncludeStorage ? formatPHP(Number(qStorageFee) || 0) : '₱0.00'}
                    </span>
                  </div>
                  {qIncludeStorage && (
                    <div className="space-y-2.5 pt-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num text-[#203B34] bg-[#EAF2EC] px-3 py-1.5 rounded-lg">
                        <span>
                          Formula: {liveStorageCalc.quantityMt.toFixed(2)} MT × {liveStorageCalc.days} days × ₱
                          {liveStorageCalc.ratePerMtPerDay}/MT/day = {formatPHP(liveStorageCalc.fee)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setQStorageFee(String(liveStorageCalc.fee))}
                          className="font-sans font-semibold underline text-[#245D43] cursor-pointer"
                        >
                          Apply Formula
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-[#202B25] mb-1">
                            Storage Days
                          </label>
                          <input
                            type="number"
                            min="1"
                            value={qStorageDays}
                            onChange={(e) => {
                              const nextDays = e.target.value;
                              setQStorageDays(nextDays);
                              const nextCalc = calculateStorageCoordinationFee(
                                Number(qAgreedQty) || 0,
                                qUnit,
                                Number(nextDays) || 0,
                                Number(qStorageRate) || STORAGE_COORDINATION_RATE_PER_MT_PER_DAY
                              );
                              setQStorageFee(String(nextCalc.fee));
                            }}
                            className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] font-mono-num text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#202B25] mb-1">
                            Hub Rate (₱/MT/day)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={qStorageRate}
                            onChange={(e) => {
                              const nextRate = e.target.value;
                              setQStorageRate(nextRate);
                              const nextCalc = calculateStorageCoordinationFee(
                                Number(qAgreedQty) || 0,
                                qUnit,
                                Number(qStorageDays) || 0,
                                Number(nextRate) || 0
                              );
                              setQStorageFee(String(nextCalc.fee));
                            }}
                            className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] font-mono-num text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#202B25] mb-1">
                            Temporary Storage Fee (PHP)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={qStorageFee}
                            onChange={(e) => setQStorageFee(e.target.value)}
                            className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] font-mono-num text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Receiving Method & Two-Leg Transportation */}
                <div className="p-4 rounded-xl border border-[#E1E8E2] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-[#202B25] block">
                        Receiving Method &amp; Transportation Cost
                      </span>
                      <span className="text-xs text-[#647067]">
                        Separate collection transport (suppliers → hub) from final delivery (hub → buyer).
                      </span>
                    </div>
                    <span className="font-mono-num font-bold text-[#3F805B]">
                      {formatPHP(liveCombinedTransport)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setQReceivingMethod('BUYER_PICKUP');
                        setQFinalDeliveryCost('0');
                      }}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        qReceivingMethod === 'BUYER_PICKUP'
                          ? 'bg-[#EAF2EC] border-[#3F805B] text-[#203B34]'
                          : 'bg-white border-[#E1E8E2] text-[#647067]'
                      }`}
                    >
                      <span className="font-bold block">Option A — Buyer Pickup</span>
                      <span className="text-[11px]">
                        Buyer collects prepared biomass at {qSelectedHubName} (₱0.00 final delivery)
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setQReceivingMethod('COOPERATIVE_DELIVERY');
                        setQIncludeTransport(true);
                      }}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        qReceivingMethod === 'COOPERATIVE_DELIVERY'
                          ? 'bg-[#EAF2EC] border-[#3F805B] text-[#203B34]'
                          : 'bg-white border-[#E1E8E2] text-[#647067]'
                      }`}
                    >
                      <span className="font-bold block">Option B — Cooperative-Arranged Delivery</span>
                      <span className="text-[11px]">
                        Deliver prepared biomass from hub to buyer destination
                      </span>
                    </button>
                  </div>

                  {qReceivingMethod === 'BUYER_PICKUP' ? (
                    <div>
                      <label className="block text-xs font-semibold text-[#202B25] mb-1">
                        Hub Pickup Instructions
                      </label>
                      <input
                        type="text"
                        value={qPickupInstructions}
                        onChange={(e) => setQPickupInstructions(e.target.value)}
                        placeholder="e.g. Gate 2 weighing bay; coordinate pickup vehicle plate 24 hours ahead"
                        className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] text-xs"
                      />
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#202B25] mb-1">
                          Delivery Barangay / City
                        </label>
                        <input
                          type="text"
                          value={qDeliveryBarangayCity}
                          onChange={(e) => setQDeliveryBarangayCity(e.target.value)}
                          placeholder="e.g. Brgy. Ampayon, Butuan City"
                          className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#202B25] mb-1">
                          Delivery Destination Address
                        </label>
                        <input
                          type="text"
                          value={qDeliveryDestination}
                          onChange={(e) => setQDeliveryDestination(e.target.value)}
                          placeholder="e.g. Buyer Boiler Plant Gate"
                          className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#202B25] mb-1">
                          Preferred Delivery Date
                        </label>
                        <input
                          type="date"
                          value={qPreferredDeliveryDate}
                          onChange={(e) => setQPreferredDeliveryDate(e.target.value)}
                          className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] text-xs"
                        />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-[#E1E8E2]">
                    <div>
                      <label className="block text-xs font-semibold text-[#202B25] mb-1">
                        Collection Transport Cost (Suppliers → Hub, PHP)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={qCollectionTransportCost}
                        onChange={(e) => {
                          setQCollectionTransportCost(e.target.value);
                          if ((Number(e.target.value) || 0) > 0) setQIncludeTransport(true);
                        }}
                        className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] font-mono-num text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#202B25] mb-1">
                        Final Delivery Cost (Hub → Buyer, PHP)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        disabled={qReceivingMethod === 'BUYER_PICKUP'}
                        value={qReceivingMethod === 'BUYER_PICKUP' ? '0' : qFinalDeliveryCost}
                        onChange={(e) => {
                          setQFinalDeliveryCost(e.target.value);
                          if ((Number(e.target.value) || 0) > 0) setQIncludeTransport(true);
                        }}
                        className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] font-mono-num text-xs disabled:bg-[#F7F8F5]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-[#202B25] mb-1">
                        Transportation Arrangement Summary
                      </label>
                      <input
                        type="text"
                        value={qTransportArrangement}
                        onChange={(e) => setQTransportArrangement(e.target.value)}
                        placeholder="e.g. 6-Wheeler partner hauling from suppliers to hub and buyer facility"
                        className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Buyer-Approved Additional Service Exception Flow */}
                <div className="p-4 rounded-xl border border-[#E1E8E2] bg-[#F7F5EF]/50 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-[#202B25] block">
                        Additional Required Services (Optional)
                      </span>
                      <span className="text-xs text-[#647067]">
                        Only add an itemized charge when genuinely required outside standard handling, storage, and transport. Buyer approval is required before confirmation.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddAdditionalService}
                      className="h-9 px-3 rounded-xl border border-[#245D43] bg-white hover:bg-[#EAF2EC] text-[#245D43] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Additional Service</span>
                    </button>
                  </div>

                  {qAdditionalServices.length > 0 && (
                    <div className="space-y-3">
                      {qAdditionalServices.map((item, idx) => {
                        const rowTotal = Number(
                          (
                            (Math.max(0, Number(item.quantity) || 0) *
                              Math.max(0, Number(item.unitPrice) || 0))
                          ).toFixed(2)
                        );
                        return (
                          <div
                            key={item.id}
                            className="p-3.5 rounded-xl border border-[#E1E8E2] bg-white space-y-2.5 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-[#203B34]">
                                Additional Service #{idx + 1} · Pending Buyer Approval
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setQAdditionalServices((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="inline-flex items-center gap-1 text-red-700 hover:underline cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Remove</span>
                              </button>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <div>
                                <label className="block font-semibold text-[#202B25] mb-1">
                                  Specific Service Name <span className="text-red-600">*</span>
                                </label>
                                <input
                                  type="text"
                                  value={item.serviceName}
                                  onChange={(e) =>
                                    setQAdditionalServices((prev) =>
                                      prev.map((row, i) =>
                                        i === idx ? { ...row, serviceName: e.target.value } : row
                                      )
                                    )
                                  }
                                  placeholder="e.g. Heavy-duty jute sack re-bagging"
                                  className="w-full h-9 px-3 rounded-lg border border-[#E1E8E2]"
                                />
                              </div>
                              <div>
                                <label className="block font-semibold text-[#202B25] mb-1">
                                  Why It Is Necessary <span className="text-red-600">*</span>
                                </label>
                                <input
                                  type="text"
                                  value={item.justification}
                                  onChange={(e) =>
                                    setQAdditionalServices((prev) =>
                                      prev.map((row, i) =>
                                        i === idx ? { ...row, justification: e.target.value } : row
                                      )
                                    )
                                  }
                                  placeholder="e.g. Required by buyer for moisture-safe pallet loading"
                                  className="w-full h-9 px-3 rounded-lg border border-[#E1E8E2]"
                                />
                              </div>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                              <div>
                                <label className="block font-semibold text-[#202B25] mb-1">
                                  Quantity <span className="text-red-600">*</span>
                                </label>
                                <input
                                  type="number"
                                  min="0.01"
                                  step="any"
                                  value={item.quantity}
                                  onChange={(e) =>
                                    setQAdditionalServices((prev) =>
                                      prev.map((row, i) =>
                                        i === idx ? { ...row, quantity: e.target.value } : row
                                      )
                                    )
                                  }
                                  className="w-full h-9 px-3 rounded-lg border border-[#E1E8E2] font-mono-num"
                                />
                              </div>
                              <div>
                                <label className="block font-semibold text-[#202B25] mb-1">
                                  Calculation Basis <span className="text-red-600">*</span>
                                </label>
                                <input
                                  type="text"
                                  value={item.calculationBasis}
                                  onChange={(e) =>
                                    setQAdditionalServices((prev) =>
                                      prev.map((row, i) =>
                                        i === idx ? { ...row, calculationBasis: e.target.value } : row
                                      )
                                    )
                                  }
                                  placeholder="e.g. sacks, tests, trips"
                                  className="w-full h-9 px-3 rounded-lg border border-[#E1E8E2]"
                                />
                              </div>
                              <div>
                                <label className="block font-semibold text-[#202B25] mb-1">
                                  Unit Price (₱) <span className="text-red-600">*</span>
                                </label>
                                <input
                                  type="number"
                                  min="0.01"
                                  step="any"
                                  value={item.unitPrice}
                                  onChange={(e) =>
                                    setQAdditionalServices((prev) =>
                                      prev.map((row, i) =>
                                        i === idx ? { ...row, unitPrice: e.target.value } : row
                                      )
                                    )
                                  }
                                  placeholder="0.00"
                                  className="w-full h-9 px-3 rounded-lg border border-[#E1E8E2] font-mono-num"
                                />
                              </div>
                              <div>
                                <label className="block font-semibold text-[#202B25] mb-1">
                                  Calculated Total
                                </label>
                                <div className="h-9 px-3 rounded-lg bg-[#EAF2EC] border border-[#C6DDD0] flex items-center justify-end font-mono-num font-bold text-[#203B34]">
                                  {formatPHP(rowTotal)}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Schedule & Validity */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#202B25] mb-1">
                    Quotation Date
                  </label>
                  <input
                    type="date"
                    value={qQuotationDate}
                    onChange={(e) => setQQuotationDate(e.target.value)}
                    disabled={Boolean(editingQuotationId)}
                    className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] text-xs disabled:bg-[#F7F8F5]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#202B25] mb-1">
                    Valid Until
                  </label>
                  <input
                    type="date"
                    value={qValidUntil}
                    onChange={(e) => setQValidUntil(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#202B25] mb-1">
                    Scheduled Service Window
                  </label>
                  <input
                    type="text"
                    value={qSchedule}
                    onChange={(e) => setQSchedule(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] text-xs"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-[#202B25] mb-1">
                    Terms &amp; Payment Separation Notes
                  </label>
                  <textarea
                    rows={2}
                    value={qTerms}
                    onChange={(e) => setQTerms(e.target.value)}
                    className="w-full p-3 rounded-xl border border-[#E1E8E2] text-xs"
                  />
                </div>
              </div>

              {/* Live Total Banner */}
              <div className="p-4 rounded-xl bg-[#EAF2EC] border border-[#C6DDD0] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-xs font-semibold text-[#203B34] block">
                    Total Agreed Service Charges (Buyer Quotation)
                  </span>
                  <span className="text-xs text-[#647067]">
                    Internal cooperative expenses are never exposed to the buyer.
                  </span>
                </div>
                <span className="text-2xl font-bold font-mono-num text-[#203B34]">
                  {formatPHP(liveTotalCharges)}
                </span>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowQuoteModal(false)}
                  className="h-10 px-4 rounded-xl border border-[#E1E8E2] bg-white text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={qSaving}
                  className="h-10 px-5 rounded-xl bg-[#F36B3F] hover:bg-[#DF592D] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  {qSaving
                    ? 'Sending Quotation...'
                    : editingQuotationId
                    ? 'Send Revised Quotation'
                    : 'Send Quotation to Buyer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
