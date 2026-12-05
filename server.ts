import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { DEFAULT_BIOMASS_HUBS, INITIAL_STORE_STATE } from './src/data/seedData.ts';
import {
  applySyntheticDataset,
  BUTUAN_BARANGAY_CENTROIDS,
} from './src/data/syntheticDataset.ts';
import {
  calculateSupplierSubtotal,
  computeCombinedTransportationTotal,
  getCatalogPricePerKg,
  getRecordPricePerKg,
  STORAGE_COORDINATION_RATE_PER_MT_PER_DAY,
} from './src/lib/format.ts';
import type {
  AccountStatus,
  AdditionalServiceCharge,
  AdminNotification,
  AdminOverviewData,
  AuditActionType,
  AuditLogEntry,
  BiomassHub,
  BiomassRecord,
  ContributorSource,
  FeedbackCategory,
  FeedbackStatus,
  HubAvailabilityStatus,
  HubOwnershipType,
  Inquiry,
  InquiryStatus,
  InstitutionalFeedback,
  QuotationStatus,
  ReceivingMethod,
  RecordStatus,
  ReferenceCategory,
  ReferenceDataItem,
  ReportRequest,
  ReportRequestStatus,
  SafeUser,
  ServiceCoordinationRecord,
  ServiceCoordinationStatus,
  ServiceQuotation,
  StoreState,
  UserAccount,
  UserRole,
} from './src/types/agricycle.ts';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.join(DATA_DIR, 'agricycle-store.json');

export function hashPasswordDeterministic(plain: string, saltSeed: string): string {
  const salt = crypto.createHash('sha256').update(`agricycle:${saltSeed}`).digest('hex').slice(0, 32);
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function recomputeInquiryPricing(
  inquiry: Inquiry,
  records: BiomassRecord[],
  hubs?: BiomassHub[]
): NonNullable<Inquiry['pricingEstimate']> {
  const allocations =
    inquiry.sourceAllocations && inquiry.sourceAllocations.length > 0
      ? inquiry.sourceAllocations
      : [
          {
            recordId: inquiry.recordId,
            sourceName: inquiry.sourceName,
            barangay: inquiry.sourceLocation,
            availableQuantity: inquiry.requestedQuantity,
            requestedQuantity: inquiry.requestedQuantity,
            unit: inquiry.requestedUnit,
            availabilityWindow: 'Flexible',
          },
        ];

  let totalKg = 0;
  let biomassSubtotal = 0;

  for (const alloc of allocations) {
    const rec = records.find((r) => r.id === alloc.recordId);
    const activeQty =
      alloc.confirmedQuantity !== undefined && Number.isFinite(alloc.confirmedQuantity)
        ? Number(alloc.confirmedQuantity)
        : Number(alloc.requestedQuantity || 0);
    const priceAmt =
      alloc.confirmedSupplierPriceAmount && alloc.confirmedSupplierPriceAmount > 0
        ? alloc.confirmedSupplierPriceAmount
        : alloc.supplierPriceAmount && alloc.supplierPriceAmount > 0
          ? alloc.supplierPriceAmount
          : rec
            ? getRecordPricePerKg(rec)
            : getCatalogPricePerKg(inquiry.biomassType);
    const priceUnit =
      alloc.confirmedSupplierPriceAmount && alloc.confirmedSupplierPriceAmount > 0
        ? alloc.confirmedSupplierPriceUnit || alloc.supplierPriceUnit || 'per kg'
        : alloc.supplierPriceAmount && alloc.supplierPriceAmount > 0
          ? alloc.supplierPriceUnit || 'per kg'
          : 'per kg';

    const sub = calculateSupplierSubtotal(
      activeQty,
      alloc.unit,
      priceAmt,
      priceUnit,
      rec?.biomassType || inquiry.biomassType
    );
    biomassSubtotal = Number((biomassSubtotal + sub).toFixed(2));
    totalKg += toKilograms(activeQty, alloc.unit);
  }

  const matchedHub = inquiry.requestedServices?.selectedHubId
    ? hubs?.find((h) => h.id === inquiry.requestedServices?.selectedHubId)
    : undefined;
  const hubRate =
    inquiry.requestedServices?.hubStorageRatePerMtPerDay !== undefined &&
    Number.isFinite(Number(inquiry.requestedServices.hubStorageRatePerMtPerDay))
      ? Number(inquiry.requestedServices.hubStorageRatePerMtPerDay)
      : matchedHub?.storageRatePerMtPerDay ?? STORAGE_COORDINATION_RATE_PER_MT_PER_DAY;

  const totalMt = Number((totalKg / 1000).toFixed(4));
  const handlingFee = inquiry.requestedServices?.physicalAggregationHandling
    ? Number((totalKg * 0.2).toFixed(2))
    : 0;
  const storageDays = inquiry.requestedServices?.temporaryStorage
    ? Math.max(0, Math.round(Number(inquiry.requestedServices?.storageDays || 0)))
    : 0;
  const storageFee = inquiry.requestedServices?.temporaryStorage
    ? Number((totalMt * storageDays * hubRate).toFixed(2))
    : 0;

  const receivingMethod = inquiry.requestedServices?.receivingMethod;
  const hasMultipleSources = allocations.length > 1;
  const transportationNote =
    receivingMethod === 'BUYER_PICKUP'
      ? hasMultipleSources || inquiry.requestedServices?.transportationCoordination
        ? 'Buyer Pickup at selected hub (₱0 final delivery). Collection transport to hub quoted from confirmed transport rate if needed.'
        : 'Buyer Pickup at selected hub (₱0 final delivery).'
      : receivingMethod === 'COOPERATIVE_DELIVERY'
        ? 'Cooperative-Arranged Delivery (collection to hub + final delivery quoted from confirmed transport provider rate).'
        : inquiry.pricingEstimate?.transportationNote ||
          (inquiry.requestedServices?.transportationCoordination
            ? 'Quoted separately based on confirmed transport provider rate'
            : 'Buyer Pickup at selected hub (₱0 final delivery).');

  return {
    biomassSubtotalConfirmed: biomassSubtotal,
    awaitingSupplierPriceCount: 0,
    aggregationHandlingFee: handlingFee,
    storageCoordinationFee: storageFee,
    storageRatePerMtPerDay: hubRate,
    finalDeliveryEstimate: receivingMethod === 'BUYER_PICKUP' ? 0 : inquiry.pricingEstimate?.finalDeliveryEstimate ?? null,
    collectionTransportEstimate: inquiry.pricingEstimate?.collectionTransportEstimate ?? null,
    transportationNote,
    estimatedConfirmedTotal: Number((biomassSubtotal + handlingFee + storageFee).toFixed(2)),
  };
}

function ensureRecordAndInquiryPrices(state: StoreState): boolean {
  let changed = false;

  for (const r of state.records) {
    if (r.isAggregationGroup) continue;
    if (!r.supplierPriceAmount || r.supplierPriceAmount <= 0) {
      const catalogPrice = getCatalogPricePerKg(r.biomassType);
      r.supplierPriceAmount = catalogPrice;
      r.supplierPriceUnit = 'per kg';
      r.supplierPriceStatus = 'CONFIRMED';
      r.supplierPriceNote =
        r.supplierPriceNote ||
        `AgriCycle standard configured price (₱${catalogPrice.toFixed(2)}/kg), paid directly to contributor.`;
      changed = true;
    } else if (r.supplierPriceStatus !== 'CONFIRMED') {
      r.supplierPriceStatus = 'CONFIRMED';
      if (!r.supplierPriceUnit) r.supplierPriceUnit = 'per kg';
      changed = true;
    }
  }

  for (const r of state.records) {
    if (!r.isAggregationGroup) continue;
    if (!r.supplierPriceAmount || r.supplierPriceAmount <= 0 || r.supplierPriceStatus !== 'CONFIRMED') {
      const members = (r.memberRecordIds || [])
        .map((id) => state.records.find((m) => m.id === id))
        .filter((m): m is BiomassRecord => Boolean(m));
      if (!r.supplierPriceAmount || r.supplierPriceAmount <= 0) {
        if (members.length > 0) {
          let weightedSum = 0;
          let totalKg = 0;
          for (const m of members) {
            const kg = toKilograms(m.availableQuantity, m.unit);
            weightedSum += kg * getRecordPricePerKg(m);
            totalKg += kg;
          }
          r.supplierPriceAmount =
            totalKg > 0 ? Number((weightedSum / totalKg).toFixed(2)) : getCatalogPricePerKg(r.biomassType);
        } else {
          r.supplierPriceAmount = getCatalogPricePerKg(r.biomassType);
        }
        r.supplierPriceUnit = 'per kg';
      }
      r.supplierPriceStatus = 'CONFIRMED';
      r.supplierPriceNote =
        r.supplierPriceNote ||
        'Weighted member supplier rate across participating contributors, paid directly to contributors.';
      changed = true;
    }
  }

  for (const inq of state.inquiries) {
    let inqChanged = false;
    if (inq.sourceAllocations && inq.sourceAllocations.length > 0) {
      for (const alloc of inq.sourceAllocations) {
        if (!alloc.supplierPriceAmount || alloc.supplierPriceAmount <= 0 || alloc.supplierPriceStatus !== 'CONFIRMED') {
          const rec = state.records.find((r) => r.id === alloc.recordId);
          const price = rec ? getRecordPricePerKg(rec) : getCatalogPricePerKg(inq.biomassType);
          if (!alloc.supplierPriceAmount || alloc.supplierPriceAmount <= 0) {
            alloc.supplierPriceAmount = price;
            alloc.supplierPriceUnit = 'per kg';
          }
          alloc.supplierPriceStatus = 'CONFIRMED';
          inqChanged = true;
        }
        if (
          alloc.contributorConfirmed &&
          (!alloc.confirmedSupplierPriceAmount || alloc.confirmedSupplierPriceAmount <= 0)
        ) {
          alloc.confirmedSupplierPriceAmount = alloc.supplierPriceAmount;
          alloc.confirmedSupplierPriceUnit = alloc.supplierPriceUnit || 'per kg';
          inqChanged = true;
        }
      }
    }
    if (
      inqChanged ||
      !inq.pricingEstimate ||
      inq.pricingEstimate.biomassSubtotalConfirmed === null ||
      inq.pricingEstimate.awaitingSupplierPriceCount > 0
    ) {
      inq.pricingEstimate = recomputeInquiryPricing(inq, state.records, state.hubs);
      changed = true;
    }
  }

  return changed;
}

const REPORT_PACKAGE_PRICES: Record<string, number> = {
  BIOMASS_AVAILABILITY_PROFILE: 1500,
  SEASONAL_SUPPLY_ANALYSIS: 2500,
  PROJECT_AREA_ASSESSMENT: 4000,
  INSTITUTIONAL_LGU: 0,
};

function validateAdditionalServicesInput(
  rawItems: unknown,
  existingApproved: AdditionalServiceCharge[] = []
): { ok: true; items: AdditionalServiceCharge[]; total: number } | { ok: false; error: string } {
  if (rawItems === undefined || rawItems === null) {
    return { ok: true, items: [], total: 0 };
  }
  if (!Array.isArray(rawItems)) {
    return { ok: false, error: 'Additional services must be provided as a structured list.' };
  }

  const parsed: AdditionalServiceCharge[] = [];
  for (let i = 0; i < rawItems.length; i++) {
    const raw = rawItems[i] as Record<string, unknown> | null;
    if (!raw || typeof raw !== 'object') {
      return { ok: false, error: `Additional service #${i + 1} is invalid.` };
    }
    const serviceName = String(raw.serviceName ?? '').trim();
    const justification = String(raw.justification ?? '').trim();
    const calculationBasis = String(raw.calculationBasis ?? '').trim();
    const quantity = Number(raw.quantity);
    const unitPrice = Number(raw.unitPrice);

    if (!serviceName) {
      return { ok: false, error: `Additional service #${i + 1} requires a specific service name.` };
    }
    if (!justification) {
      return {
        ok: false,
        error: `Explain why "${serviceName}" is necessary before quoting this additional charge.`,
      };
    }
    if (!calculationBasis) {
      return {
        ok: false,
        error: `Enter a calculation basis or unit for "${serviceName}" (e.g., per sack, per trip, per test).`,
      };
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return {
        ok: false,
        error: `Enter a quantity greater than zero for "${serviceName}".`,
      };
    }
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      return {
        ok: false,
        error: `Enter a unit price greater than zero for "${serviceName}".`,
      };
    }

    const totalAmount = Number((quantity * unitPrice).toFixed(2));
    const prior = existingApproved.find(
      (item) =>
        item.buyerApproved &&
        item.serviceName.trim().toLowerCase() === serviceName.toLowerCase() &&
        item.justification.trim() === justification &&
        item.calculationBasis.trim() === calculationBasis &&
        Math.abs(item.quantity - quantity) < 0.0001 &&
        Math.abs(item.unitPrice - unitPrice) < 0.01
    );

    parsed.push({
      id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `add-${Date.now()}-${i + 1}`,
      serviceName,
      justification,
      quantity,
      calculationBasis,
      unitPrice: Number(unitPrice.toFixed(2)),
      totalAmount,
      buyerApproved: Boolean(prior?.buyerApproved),
      approvedAt: prior?.approvedAt,
    });
  }

  const total = Number(parsed.reduce((sum, item) => sum + item.totalAmount, 0).toFixed(2));
  return { ok: true, items: parsed, total };
}

function normalizeServiceOrdersAndReports(state: StoreState): boolean {
  let changed = false;

  if (!Array.isArray(state.hubs) || state.hubs.length === 0) {
    state.hubs = JSON.parse(JSON.stringify(DEFAULT_BIOMASS_HUBS)) as BiomassHub[];
    changed = true;
  }
  if (state.nextHubNumber === undefined) {
    state.nextHubNumber = state.hubs.length + 1;
    changed = true;
  }

  const findMatchingHub = (idOrName?: string): BiomassHub | undefined => {
    const hubs = state.hubs || [];
    if (!idOrName) return hubs[0];
    const q = idOrName.trim().toLowerCase();
    return (
      hubs.find((h) => h.id.toLowerCase() === q) ||
      hubs.find((h) => h.name.toLowerCase() === q) ||
      hubs.find((h) => q.includes(h.barangay.toLowerCase())) ||
      hubs[0]
    );
  };

  for (const inq of state.inquiries) {
    if (inq.requestedServices && !inq.requestedServices.selectedHubId) {
      const hub = findMatchingHub(inq.sourceLocation);
      if (hub) {
        inq.requestedServices.selectedHubId = hub.id;
        inq.requestedServices.selectedHubName = hub.name;
        inq.requestedServices.selectedHubAddress = hub.address;
        inq.requestedServices.hubStorageRatePerMtPerDay = hub.storageRatePerMtPerDay;
      }
      if (!inq.requestedServices.receivingMethod) {
        inq.requestedServices.receivingMethod = inq.requestedServices.deliveryDestination
          ? 'COOPERATIVE_DELIVERY'
          : 'BUYER_PICKUP';
      }
      changed = true;
    }
  }

  for (const q of state.quotations) {
    const linkedInq = state.inquiries.find((i) => i.id === q.inquiryId);
    const hub = findMatchingHub(q.selectedHubId || q.selectedHubName || q.storageLocation || linkedInq?.requestedServices?.selectedHubId);
    if (!q.selectedHubId && hub) {
      q.selectedHubId = hub.id;
      q.selectedHubName = q.selectedHubName || hub.name;
      q.selectedHubAddress = q.selectedHubAddress || hub.address;
      q.pickupInstructions = q.pickupInstructions || hub.pickupInstructions;
      changed = true;
    }
    if (!q.receivingMethod) {
      q.receivingMethod =
        linkedInq?.requestedServices?.receivingMethod ||
        (q.includeTransportation && q.transportationCost > 0 ? 'COOPERATIVE_DELIVERY' : 'BUYER_PICKUP');
      changed = true;
    }
    if (q.receivingMethod === 'COOPERATIVE_DELIVERY' && !q.deliveryDestination && linkedInq?.requestedServices?.deliveryDestination) {
      q.deliveryDestination = linkedInq.requestedServices.deliveryDestination;
      q.deliveryBarangayCity = linkedInq.requestedServices.deliveryBarangayCity;
      q.preferredDeliveryDate = linkedInq.requestedServices.preferredDeliveryDate;
      changed = true;
    }
  }

  for (const srv of state.services) {
    const linkedQ = srv.linkedQuotationId
      ? state.quotations.find((q) => q.id === srv.linkedQuotationId)
      : undefined;
    const linkedInq = srv.relatedInquiryId
      ? state.inquiries.find((i) => i.id === srv.relatedInquiryId)
      : undefined;

    if (srv.status === 'FOR_COORDINATION') {
      srv.status = linkedQ?.status === 'ACCEPTED' ? 'CONFIRMED' : 'AWAITING_BUYER_APPROVAL';
      changed = true;
    }

    const matchedHub = findMatchingHub(
      srv.selectedHubId || srv.selectedHubName || srv.hubUsed || linkedQ?.selectedHubId
    );
    if (!srv.selectedHubId && matchedHub) {
      srv.selectedHubId = matchedHub.id;
      srv.selectedHubName = srv.selectedHubName || matchedHub.name;
      srv.selectedHubAddress = srv.selectedHubAddress || matchedHub.address;
      srv.hubOwnershipType = srv.hubOwnershipType || matchedHub.ownershipType;
      srv.hubStorageRatePerMtPerDay = srv.hubStorageRatePerMtPerDay ?? matchedHub.storageRatePerMtPerDay;
      srv.pickupInstructions = srv.pickupInstructions || matchedHub.pickupInstructions;
      changed = true;
    }

    if (!srv.receivingMethod) {
      const destLower = (srv.deliveryDestination || '').toLowerCase();
      if (linkedQ?.receivingMethod) {
        srv.receivingMethod = linkedQ.receivingMethod;
      } else if (linkedInq?.requestedServices?.receivingMethod) {
        srv.receivingMethod = linkedInq.requestedServices.receivingMethod;
      } else if (destLower.includes('buyer pickup') || (!srv.deliveryDestination && (srv.transportationQuotation ?? 0) === 0)) {
        srv.receivingMethod = 'BUYER_PICKUP';
      } else {
        srv.receivingMethod = (srv.transportationQuotation ?? 0) > 0 || srv.deliveryDestination
          ? 'COOPERATIVE_DELIVERY'
          : 'BUYER_PICKUP';
      }
      changed = true;
    }

    if (linkedQ) {
      if (srv.collectionTransportCost === undefined && linkedQ.collectionTransportCost !== undefined) {
        srv.collectionTransportCost = linkedQ.collectionTransportCost;
        changed = true;
      }
      if (srv.finalDeliveryCost === undefined && linkedQ.finalDeliveryCost !== undefined) {
        srv.finalDeliveryCost = srv.receivingMethod === 'BUYER_PICKUP' ? 0 : linkedQ.finalDeliveryCost;
        changed = true;
      }
    }

    if (srv.receivingMethod === 'BUYER_PICKUP' && srv.finalDeliveryCost !== 0 && srv.finalDeliveryCost !== undefined) {
      srv.finalDeliveryCost = 0;
      changed = true;
    }

    if (srv.biomassPurchasePrice === undefined) {
      if (typeof linkedInq?.pricingEstimate?.biomassSubtotalConfirmed === 'number') {
        srv.biomassPurchasePrice = linkedInq.pricingEstimate.biomassSubtotalConfirmed;
      } else if (srv.id === 'SRV-301') {
        srv.biomassPurchasePrice = 1500;
      } else {
        srv.biomassPurchasePrice = 0;
      }
      changed = true;
    }

    if (srv.id === 'SRV-301' && srv.aggregationHandlingFee === undefined) {
      srv.aggregationHandlingFee = 100;
      srv.storageServiceFee = 50;
      srv.transportationQuotation = 0;
      srv.additionalServices = [];
      srv.otherAgreedCharges = 0;
      srv.agreedServiceFee = 150;
      srv.storageDays = srv.storageDays ?? 5;
      srv.pickupLocations = srv.pickupLocations || 'Libertad Coconut Growers Hub, Brgy. Libertad, Butuan City';
      srv.deliveryDestination = srv.deliveryDestination || 'Libertad Staging Shed, Butuan City (Buyer Pickup)';
      srv.pickupPointCount = srv.pickupPointCount ?? 1;
      srv.collectionScheduleDetails = srv.collectionScheduleDetails || 'Nov 29, 2026 · 08:30 AM – 11:30 AM staging window';
      srv.sourceCollectionBreakdown = srv.sourceCollectionBreakdown ?? [
        {
          sourceName: 'Libertad Coconut Growers Hub',
          location: 'Libertad',
          quantityCollected: 500,
          unit: 'Kilograms (kg)',
        },
      ];
      changed = true;
    }

    if (
      srv.id === 'SRV-301' &&
      (srv.otherAgreedCharges ?? 0) === 1700 &&
      (!srv.additionalServices || srv.additionalServices.length === 0)
    ) {
      srv.otherAgreedCharges = 0;
      srv.additionalServices = [];
      srv.agreedServiceFee = Number(
        (
          (srv.aggregationHandlingFee ?? 100) +
          (srv.storageServiceFee ?? 50) +
          (srv.transportationQuotation ?? 0)
        ).toFixed(2)
      );
      changed = true;
    }

    if (
      linkedQ &&
      linkedQ.warehouseRentalPassThrough > 0 &&
      srv.storageServiceFee === linkedQ.storageServiceFee &&
      (srv.otherAgreedCharges ?? 0) === 0
    ) {
      srv.storageServiceFee = Number(
        (linkedQ.storageServiceFee + linkedQ.warehouseRentalPassThrough).toFixed(2)
      );
      changed = true;
    }

    if (srv.otherAgreedCharges === undefined) {
      srv.otherAgreedCharges = 0;
      changed = true;
    }

    if (srv.additionalServices === undefined) {
      srv.additionalServices = [];
      changed = true;
    }

    if (srv.paymentStatus === undefined) {
      srv.paymentStatus = 'UNPAID';
      changed = true;
    }

    if (srv.pickupPointCount === undefined && srv.sourceCollectionBreakdown?.length) {
      srv.pickupPointCount = srv.sourceCollectionBreakdown.length;
      changed = true;
    }
  }

  for (const q of state.quotations) {
    if (q.additionalServices === undefined) {
      q.additionalServices = [];
      changed = true;
    }
  }

  for (const rpt of state.reportRequests) {
    if (rpt.id === 'RPT-201' && (!rpt.reportPackage || rpt.agreedFeeAmount === 3500)) {
      rpt.reportPackage = 'PROJECT_AREA_ASSESSMENT';
      rpt.packageBasePrice = 4000;
      rpt.extraScopeFee = 0;
      rpt.agreedFeeAmount = 4000;
      rpt.pricingBasis =
        'Project Area Supply Assessment Package covering 3 target barangays, 2 biomass types, GIS source map, and 80 MT supply gap analysis.';
      rpt.proposedFeeNote =
        'Standard Package Fee: ₱4,000.00 (Project Area Supply Assessment). Turnaround: 5 business days upon confirmation.';
      rpt.cooperativeNotes =
        'Verified records are available for Libertad and Bit-os. Seasonal comparisons will include data coverage notes based on recorded harvest observations.';
      if (rpt.communicationLog) {
        rpt.communicationLog = rpt.communicationLog.map((entry) =>
          entry.id === 'rpt-log-201-2'
            ? {
                ...entry,
                note: 'Reviewed area coverage and sent standard Project Area Supply Assessment quote (₱4,000.00).',
              }
            : entry
        );
      }
      changed = true;
    }

    if (
      rpt.reportPackage &&
      rpt.packageBasePrice === undefined &&
      rpt.reportPackage in REPORT_PACKAGE_PRICES
    ) {
      rpt.packageBasePrice = REPORT_PACKAGE_PRICES[rpt.reportPackage];
      changed = true;
    }
  }

  return changed;
}

function cloneInitial(): StoreState {
  const base = JSON.parse(JSON.stringify(INITIAL_STORE_STATE)) as StoreState;
  const enriched = applySyntheticDataset(base, hashPasswordDeterministic);
  ensureRecordAndInquiryPrices(enriched);
  normalizeServiceOrdersAndReports(enriched);
  return enriched;
}

function loadStore(): StoreState {
  let cachedFallback: StoreState | null = null;
  const getFallback = (): StoreState => {
    if (!cachedFallback) {
      cachedFallback = cloneInitial();
    }
    return cachedFallback;
  };

  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<StoreState>;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.records)) {
        const hasAllArrays =
          Array.isArray(parsed.sources) &&
          Array.isArray(parsed.hubs) &&
          parsed.hubs.length > 0 &&
          Array.isArray(parsed.inquiries) &&
          Array.isArray(parsed.quotations) &&
          Array.isArray(parsed.services) &&
          Array.isArray(parsed.reportRequests) &&
          Array.isArray(parsed.feedbacks) &&
          Array.isArray(parsed.referenceData) &&
          Array.isArray(parsed.auditLogs) &&
          Array.isArray(parsed.adminNotifications) &&
          Array.isArray(parsed.historicalObservations);

        const mergedUsers: UserAccount[] = parsed.users.map((u) => ({
          ...u,
          status: u.status ?? ('ACTIVE' as AccountStatus),
        }));

        // Only compute full synthetic fallback if arrays are missing or core seed accounts are absent
        const coreSeedIds = INITIAL_STORE_STATE.users.map((u) => u.id);
        const missingCoreUser = coreSeedIds.some((id) => !mergedUsers.some((u) => u.id === id));
        if (!hasAllArrays || missingCoreUser) {
          const fallback = getFallback();
          fallback.users.forEach((seedUser) => {
            if (!mergedUsers.some((u) => u.id === seedUser.id)) {
              mergedUsers.push({
                ...seedUser,
                status: seedUser.status ?? ('ACTIVE' as AccountStatus),
              });
            }
          });
        }

        const loaded: StoreState = {
          users: mergedUsers,
          sources: Array.isArray(parsed.sources) ? parsed.sources : getFallback().sources,
          hubs: Array.isArray(parsed.hubs) && parsed.hubs.length > 0 ? parsed.hubs : getFallback().hubs,
          records: parsed.records,
          inquiries: Array.isArray(parsed.inquiries) ? parsed.inquiries : getFallback().inquiries,
          quotations: Array.isArray(parsed.quotations) ? parsed.quotations : getFallback().quotations,
          services: Array.isArray(parsed.services) ? parsed.services : getFallback().services,
          reportRequests: Array.isArray(parsed.reportRequests)
            ? parsed.reportRequests
            : getFallback().reportRequests,
          feedbacks: Array.isArray(parsed.feedbacks) ? parsed.feedbacks : getFallback().feedbacks,
          referenceData: Array.isArray(parsed.referenceData)
            ? parsed.referenceData
            : getFallback().referenceData,
          auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : getFallback().auditLogs,
          adminNotifications: Array.isArray(parsed.adminNotifications)
            ? parsed.adminNotifications
            : getFallback().adminNotifications,
          historicalObservations: Array.isArray(parsed.historicalObservations)
            ? parsed.historicalObservations
            : getFallback().historicalObservations ?? [],
          nextRecordNumber: parsed.nextRecordNumber ?? getFallback().nextRecordNumber,
          nextGroupNumber: parsed.nextGroupNumber ?? getFallback().nextGroupNumber,
          nextHubNumber: parsed.nextHubNumber ?? getFallback().nextHubNumber,
          nextInquiryNumber: parsed.nextInquiryNumber ?? getFallback().nextInquiryNumber,
          nextQuotationNumber: parsed.nextQuotationNumber ?? getFallback().nextQuotationNumber,
          nextServiceNumber: parsed.nextServiceNumber ?? getFallback().nextServiceNumber,
          nextReportNumber: parsed.nextReportNumber ?? getFallback().nextReportNumber,
          nextFeedbackNumber: parsed.nextFeedbackNumber ?? getFallback().nextFeedbackNumber,
          nextRefNumber: parsed.nextRefNumber ?? getFallback().nextRefNumber,
          nextAuditNumber: parsed.nextAuditNumber ?? getFallback().nextAuditNumber,
          nextNotificationNumber: parsed.nextNotificationNumber ?? getFallback().nextNotificationNumber,
        };
        const pricesChanged = ensureRecordAndInquiryPrices(loaded);
        const normalizedChanged = normalizeServiceOrdersAndReports(loaded);
        if (pricesChanged || normalizedChanged) {
          saveStore(loaded);
        }
        return loaded;
      }
    }
  } catch (err) {
    console.warn('Failed to load store file, using seed data:', err);
  }
  const initial = getFallback();
  saveStore(initial);
  return initial;
}

function saveStore(state: StoreState): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(state, null, 2), 'utf-8');
  } catch (err) {
    console.warn('Could not persist store to disk:', err);
  }
}

function toSafeUser(user: UserAccount): SafeUser {
  const { password: _password, ...safe } = user;
  return {
    ...safe,
    status: safe.status ?? 'ACTIVE',
  };
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifyPassword(plain: string, stored: string): boolean {
  if (stored.startsWith('scrypt:')) {
    const [, salt, expectedHex] = stored.split(':');
    if (!salt || !expectedHex) return false;
    const derived = crypto.scryptSync(plain, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  }
  return plain === stored;
}

function toMetricTons(qty: number, unit: string): number {
  const lower = unit.toLowerCase();
  if (lower.includes('mt') || lower.includes('metric ton')) return qty;
  if (lower.includes('50kg') || lower.includes('bag')) return (qty * 50) / 1000;
  if (lower.includes('kg') || lower.includes('kilogram')) return qty / 1000;
  return qty;
}

function toKilograms(qty: number, unit: string): number {
  if (!Number.isFinite(qty) || qty <= 0) return 0;
  const lower = unit.toLowerCase();
  if (lower.includes('mt') || lower.includes('metric ton')) return Number((qty * 1000).toFixed(2));
  if (lower.includes('50kg') || lower.includes('bag')) return Number((qty * 50).toFixed(2));
  return Number(qty.toFixed(2));
}

function sanitizeServiceForBuyer(service: ServiceCoordinationRecord): ServiceCoordinationRecord {
  const {
    warehouseRentalExpense: _w,
    storageCoordinationExpense: _sc,
    equipmentRentalExpense: _e,
    transportationExpense: _t,
    laborHandlingExpense: _l,
    otherExpenses: _o,
    paymentArrangementNote: _p,
    ...safeService
  } = service;
  return safeService as ServiceCoordinationRecord;
}

function sanitizeReportForRequester(report: ReportRequest): ReportRequest {
  const { reportPreparationExpense: _internalExpense, preparedReport, ...safeReport } = report;
  const isReleased = report.status === 'RELEASED' || report.status === 'CLOSED';
  return isReleased && preparedReport ? { ...safeReport, preparedReport } : safeReport;
}

function enrichReportWithSnapshotRecords(
  report: ReportRequest,
  allRecords: BiomassRecord[]
): ReportRequest {
  if (!report.preparedReport) return report;
  const includedSet = new Set(report.preparedReport.includedRecordIds || []);
  const requestedTypes = (report.biomassTypes || []).map((t) => t.toLowerCase());
  const snapshotRecords = allRecords.filter((r) => {
    if (r.isAggregationGroup || r.status === 'DRAFT') return false;
    if (includedSet.has(r.id)) return true;
    const typeMatch =
      requestedTypes.length === 0 || requestedTypes.includes(r.biomassType.toLowerCase());
    if (!typeMatch) return false;
    return (
      r.status === 'VALIDATED' ||
      r.status === 'SUBMITTED' ||
      r.status === 'UNDER_REVIEW' ||
      r.status === 'RETURNED' ||
      r.status === 'STALE'
    );
  });
  return {
    ...report,
    preparedReport: {
      ...report.preparedReport,
      snapshotRecords,
    },
  };
}

const APPROVED_ROLES: UserRole[] = ['BUYER', 'COORDINATOR', 'LGU', 'ADMIN'];

function roleDisplayName(role: UserRole): string {
  if (role === 'ADMIN') return 'Administrator';
  if (role === 'COORDINATOR') return 'Cooperative / Biomass Hub Coordinator';
  if (role === 'LGU') return 'LGU / Institutional User';
  return 'Buyer / Institutional Inquirer';
}

function recordAudit(
  state: StoreState,
  entry: {
    actorId: string;
    actorName: string;
    actorRole: UserRole | 'SYSTEM';
    action: AuditActionType;
    entityType: string;
    entityRef: string;
    details: string;
  }
): AuditLogEntry {
  const log: AuditLogEntry = {
    id: `AUD-${state.nextAuditNumber++}`,
    actorId: entry.actorId,
    actorName: entry.actorName,
    actorRole: entry.actorRole,
    action: entry.action,
    entityType: entry.entityType,
    entityRef: entry.entityRef,
    details: entry.details,
    createdAt: new Date().toISOString(),
  };
  state.auditLogs.unshift(log);
  return log;
}

function pushAdminNotification(
  state: StoreState,
  notif: {
    type: AdminNotification['type'];
    title: string;
    message: string;
    relatedRef?: string;
  }
): AdminNotification {
  const entry: AdminNotification = {
    id: `NTF-${state.nextNotificationNumber++}`,
    type: notif.type,
    title: notif.title,
    message: notif.message,
    relatedRef: notif.relatedRef,
    isRead: false,
    createdAt: new Date().toISOString(),
  };
  state.adminNotifications.unshift(entry);
  return entry;
}

function computeReferenceUsage(state: StoreState, item: ReferenceDataItem): number {
  const label = item.label.toLowerCase();
  if (item.category === 'BIOMASS_TYPE') {
    return state.records.filter((r) => r.biomassType.toLowerCase() === label).length;
  }
  if (item.category === 'SOURCE_TYPE') {
    return state.sources.filter((s) => s.sourceType.toLowerCase() === label).length;
  }
  if (item.category === 'UNIT') {
    return state.records.filter((r) => r.unit.toLowerCase() === label).length;
  }
  if (item.category === 'BARANGAY') {
    return state.sources.filter((s) => s.barangay.toLowerCase() === label).length;
  }
  if (item.category === 'CONDITION') {
    return state.records.filter((r) => r.condition.toLowerCase() === label).length;
  }
  if (item.category === 'STORAGE_SETUP') {
    return state.records.filter((r) => r.storageSetup.toLowerCase() === label).length;
  }
  if (item.category === 'AVAILABILITY_CLASS') {
    return state.records.filter((r) => r.externalAvailability.toLowerCase() === label).length;
  }
  return 0;
}

let store: StoreState = loadStore();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Enforce active account status across protected API calls
  app.use('/api', (req, res, next) => {
    if (req.path === '/health' || req.path === '/auth/login' || req.path === '/auth/logout' || req.path === '/auth/register' || req.path === '/demo/reset') {
      next();
      return;
    }
    const actorCandidate =
      (req.query.actorId ? String(req.query.actorId) : null) ||
      (req.body?.actorId ? String(req.body.actorId) : null) ||
      (req.body?.senderId ? String(req.body.senderId) : null) ||
      (req.query.buyerId ? String(req.query.buyerId) : null) ||
      (req.body?.buyerId ? String(req.body.buyerId) : null);

    if (actorCandidate) {
      const actingUser = store.users.find((u) => u.id === actorCandidate);
      if (actingUser && (actingUser.status ?? 'ACTIVE') === 'INACTIVE') {
        res.status(403).json({
          error: 'This account is deactivated and cannot access protected AgriCycle modules.',
        });
        return;
      }
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Authentication
  app.post('/api/auth/login', (req, res) => {
    const { email, password, expectedRole } = req.body ?? {};
    if (!email || !password) {
      res.status(400).json({ error: 'Please enter both your email address and password.' });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = store.users.find((u) => u.email.toLowerCase() === normalizedEmail);

    if (!user || !verifyPassword(String(password), user.password)) {
      if (user && user.role === 'ADMIN') {
        recordAudit(store, {
          actorId: user.id,
          actorName: user.name,
          actorRole: 'ADMIN',
          action: 'LOGIN_FAILED',
          entityType: 'Authentication',
          entityRef: user.id,
          details: 'Failed sign-in attempt on Administrator account.',
        });
        pushAdminNotification(store, {
          type: 'SECURITY_ALERT',
          title: 'Failed Administrator Login Attempt',
          message: `An invalid password was entered for ${user.email}.`,
          relatedRef: user.id,
        });
        saveStore(store);
      }
      res.status(401).json({ error: 'Invalid email address or password. Please verify your credentials.' });
      return;
    }

    if ((user.status ?? 'ACTIVE') === 'INACTIVE') {
      recordAudit(store, {
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'LOGIN_FAILED',
        entityType: 'Authentication',
        entityRef: user.id,
        details: `Blocked login attempt for deactivated account (${user.email}).`,
      });
      pushAdminNotification(store, {
        type: 'SECURITY_ALERT',
        title: 'Deactivated Account Login Blocked',
        message: `${user.name} (${user.email}) attempted to sign in while Inactive.`,
        relatedRef: user.id,
      });
      saveStore(store);
      res.status(403).json({
        error: 'This account has been deactivated by the Administrator and cannot access protected portals.',
      });
      return;
    }

    if (expectedRole && user.role !== expectedRole) {
      const roleLabel = roleDisplayName(user.role);
      res.status(403).json({
        error: `This account is registered as a ${roleLabel}. Select that portal role to sign in.`,
      });
      return;
    }

    const now = new Date().toISOString();
    user.lastLoginAt = now;
    recordAudit(store, {
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'LOGIN',
      entityType: 'Authentication',
      entityRef: user.id,
      details: `${roleDisplayName(user.role)} signed in cleanly.`,
    });
    saveStore(store);

    res.json({ user: toSafeUser(user) });
  });

  app.post('/api/auth/logout', (req, res) => {
    const { userId } = req.body ?? {};
    const user = store.users.find((u) => u.id === userId);
    if (user) {
      recordAudit(store, {
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'LOGOUT',
        entityType: 'Authentication',
        entityRef: user.id,
        details: `${roleDisplayName(user.role)} signed out.`,
      });
      saveStore(store);
    }
    res.json({ ok: true });
  });

  app.post('/api/auth/register', (req, res) => {
    const { name, organization, email, password, sector, phone } = req.body ?? {};
    if (!name || !organization || !email || !password) {
      res.status(400).json({ error: 'Full name, organization, email, and password are required.' });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }

    if (String(password).length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    const exists = store.users.some((u) => u.email.toLowerCase() === normalizedEmail);
    if (exists) {
      res.status(409).json({ error: 'An account with this email address already exists.' });
      return;
    }

    const now = new Date().toISOString();
    const newUser: UserAccount = {
      id: `user-buyer-${Date.now()}`,
      email: normalizedEmail,
      password: hashPassword(String(password)),
      name: String(name).trim(),
      organization: String(organization).trim(),
      sector: sector ? String(sector).trim() : 'Institutional Buyer',
      phone: phone ? String(phone).trim() : '',
      role: 'BUYER',
      status: 'ACTIVE',
      lastLoginAt: now,
      createdAt: now,
    };

    store.users.push(newUser);
    recordAudit(store, {
      actorId: newUser.id,
      actorName: newUser.name,
      actorRole: 'BUYER',
      action: 'USER_CREATED',
      entityType: 'User Account',
      entityRef: newUser.id,
      details: `Self-registered new Buyer account for ${newUser.organization}.`,
    });
    pushAdminNotification(store, {
      type: 'REGISTRATION',
      title: 'New Buyer Registration',
      message: `${newUser.name} (${newUser.organization}) registered a Buyer / Institutional Inquirer account.`,
      relatedRef: newUser.id,
    });
    saveStore(store);
    res.status(201).json({ user: toSafeUser(newUser) });
  });

  app.patch('/api/profile/:userId', (req, res) => {
    const { userId } = req.params;
    const { name, organization, department, sector, phone } = req.body ?? {};
    const user = store.users.find((u) => u.id === userId);
    if (!user) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }
    if ((user.status ?? 'ACTIVE') === 'INACTIVE') {
      res.status(403).json({ error: 'Deactivated accounts cannot update profile details.' });
      return;
    }

    // Intentionally ignore role/status fields here so ordinary users cannot self-promote
    if (name && String(name).trim()) user.name = String(name).trim();
    if (organization && String(organization).trim()) user.organization = String(organization).trim();
    if (department !== undefined) user.department = String(department).trim();
    if (sector !== undefined) user.sector = String(sector).trim();
    if (phone !== undefined) user.phone = String(phone).trim();

    recordAudit(store, {
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      action: 'USER_UPDATED',
      entityType: 'User Account',
      entityRef: user.id,
      details: `Updated own profile details for ${user.name} (${user.organization}).`,
    });

    saveStore(store);
    res.json({ user: toSafeUser(user) });
  });

  // Contributor Sources (Cooperative Only — keeps contributor contact phones private)
  app.get('/api/sources', (req, res) => {
    const role = String(req.query.role || 'COORDINATOR').toUpperCase();
    if (role !== 'COORDINATOR') {
      res.status(403).json({ error: 'Contributor contact directory is restricted to Cooperative Coordinators.' });
      return;
    }
    res.json({ sources: store.sources });
  });

  app.post('/api/sources', (req, res) => {
    const { actorId, name, sourceType, barangay, contactPerson, contactPhone, accessNotes, lat, lng } =
      req.body ?? {};

    const actor = store.users.find((u) => u.id === actorId);
    if (!actor || actor.role !== 'COORDINATOR') {
      res.status(403).json({ error: 'Only Cooperative Coordinators can register contributor sources.' });
      return;
    }

    if (!name || !sourceType || !barangay) {
      res.status(400).json({ error: 'Source name, contributor type, and barangay are required.' });
      return;
    }

    const coords =
      Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))
        ? { lat: Number(lat), lng: Number(lng) }
        : BUTUAN_BARANGAY_CENTROIDS[String(barangay).trim()] ?? { lat: 8.9475, lng: 125.5406 };

    const newSource: ContributorSource = {
      id: `SRC-${String(store.sources.length + 1).padStart(2, '0')}`,
      name: String(name).trim(),
      sourceType,
      barangay: String(barangay).trim(),
      city: 'Butuan City',
      coordinates: coords,
      contactPerson: contactPerson ? String(contactPerson).trim() : undefined,
      contactPhone: contactPhone ? String(contactPhone).trim() : undefined,
      accessNotes: accessNotes ? String(accessNotes).trim() : 'Standard barangay road access',
      locationConfirmed: true,
      createdAt: new Date().toISOString(),
    };

    store.sources.push(newSource);
    saveStore(store);
    res.status(201).json({ source: newSource });
  });

  // Historical & Seasonal Biomass Observations (Strictly separated from current inventory)
  app.get('/api/historical-observations', (_req, res) => {
    res.json({ observations: store.historicalObservations ?? [] });
  });

  // Biomass Records
  app.get('/api/biomass', (req, res) => {
    const role = String(req.query.role || 'BUYER').toUpperCase();
    const todayIso = new Date().toISOString().slice(0, 10);
    if (role === 'BUYER') {
      const buyerEligible = store.records.filter(
        (r) =>
          r.status === 'VALIDATED' &&
          r.externalAvailability === 'Available to Others / Market' &&
          r.availableQuantity > 0 &&
          r.locationConfirmed !== false &&
          (!r.availabilityEnd || r.availabilityEnd >= todayIso)
      );
      res.json({ records: buyerEligible });
      return;
    }
    if (role === 'LGU') {
      const lguAuthorized = store.records.filter((r) => r.status !== 'DRAFT');
      res.json({ records: lguAuthorized });
      return;
    }
    res.json({ records: store.records });
  });

  app.post('/api/biomass', (req, res) => {
    const {
      actorId,
      sourceId,
      biomassType,
      reportedQuantity,
      unit,
      condition,
      conditionNotes,
      storageSetup,
      internalUseQuantity,
      currentUse,
      reservedQuantity,
      externalAvailability,
      availabilityStart,
      availabilityEnd,
      accessNotes,
      supplierPriceAmount,
      supplierPriceUnit,
      supplierPriceStatus,
      supplierPriceNote,
      asDraft,
    } = req.body ?? {};

    const actor = store.users.find((u) => u.id === actorId);
    if (!actor || actor.role !== 'COORDINATOR') {
      res.status(403).json({ error: 'Only Cooperative Coordinators can add biomass records.' });
      return;
    }

    const source = store.sources.find((s) => s.id === sourceId);
    if (!source) {
      res.status(404).json({ error: 'Selected contributor source not found.' });
      return;
    }

    const total = Number(reportedQuantity);
    const internal = Number(internalUseQuantity || 0);
    const reserved = Number(reservedQuantity || 0);

    if (!biomassType || !unit || !Number.isFinite(total) || total <= 0) {
      res.status(400).json({ error: 'Biomass type, unit, and a positive reported quantity are required.' });
      return;
    }
    if (internal < 0 || reserved < 0 || internal + reserved > total) {
      res.status(400).json({
        error: 'Internal use plus reserved quantities cannot exceed the total reported quantity.',
      });
      return;
    }

    const parsedSupplierPrice =
      supplierPriceAmount !== undefined && supplierPriceAmount !== null && supplierPriceAmount !== ''
        ? Number(supplierPriceAmount)
        : undefined;
    const hasCustomPrice =
      parsedSupplierPrice !== undefined && Number.isFinite(parsedSupplierPrice) && parsedSupplierPrice > 0;
    const defaultCatalogPrice = getCatalogPricePerKg(String(biomassType).trim());
    const finalPriceAmount = hasCustomPrice ? Number(parsedSupplierPrice!.toFixed(2)) : defaultCatalogPrice;
    const finalPriceUnit = hasCustomPrice ? supplierPriceUnit || 'per kg' : 'per kg';

    const remainingAvailable = Number((total - internal - reserved).toFixed(2));
    const now = new Date().toISOString();
    const recordId = `REC-${store.nextRecordNumber++}`;
    const initialStatus: RecordStatus = asDraft ? 'DRAFT' : 'SUBMITTED';

    const newRecord: BiomassRecord = {
      id: recordId,
      sourceId: source.id,
      biomassType: String(biomassType).trim(),
      sourceName: source.name,
      sourceType: source.sourceType,
      barangay: source.barangay,
      city: source.city,
      coordinates: source.coordinates,
      accessNotes: accessNotes ? String(accessNotes).trim() : source.accessNotes,
      reportedQuantity: total,
      internalUseQuantity: internal,
      reservedQuantity: reserved,
      availableQuantity: remainingAvailable,
      unit: String(unit),
      reportedMetricTons: Number(toMetricTons(total, String(unit)).toFixed(3)),
      availableMetricTons: Number(toMetricTons(remainingAvailable, String(unit)).toFixed(3)),
      availabilityStart: availabilityStart ? String(availabilityStart) : '',
      availabilityEnd: availabilityEnd ? String(availabilityEnd) : '',
      condition: condition ? String(condition) : 'Dry (<14% moisture)',
      storageSetup: storageSetup ? String(storageSetup) : 'Covered Warehouse',
      conditionNotes: conditionNotes ? String(conditionNotes).trim() : undefined,
      currentUse: currentUse ? String(currentUse).trim() : 'Available / not currently used',
      status: initialStatus,
      externalAvailability:
        externalAvailability === 'Not Available to Others (Internal Only)'
          ? 'Not Available to Others (Internal Only)'
          : 'Available to Others / Market',
      validationBasis: asDraft ? 'Draft (Not Submitted)' : 'Awaiting Verification Review',
      validatorLabel: asDraft ? 'Draft Record' : 'Pending Verification',
      lastValidatedAt: '',
      lastUpdatedAt: now,
      submittedBy: actor.name,
      validationHistory: [],
      updateHistory: [
        {
          id: `uh-${Date.now()}`,
          actorName: actor.name,
          summary: asDraft
            ? 'Saved biomass record as draft.'
            : 'Submitted new biomass record for verification.',
          createdAt: now,
        },
      ],
      supplierPriceAmount: finalPriceAmount,
      supplierPriceUnit: finalPriceUnit,
      supplierPriceStatus: 'CONFIRMED',
      supplierPriceNote: supplierPriceNote
        ? String(supplierPriceNote).trim()
        : hasCustomPrice
          ? 'Contributor-confirmed selling price (paid directly to contributor).'
          : `AgriCycle standard configured price (₱${defaultCatalogPrice.toFixed(2)}/kg), paid directly to contributor.`,
      isDemo: true,
    };

    store.records.unshift(newRecord);
    saveStore(store);
    res.status(201).json({ record: newRecord });
  });

  app.patch('/api/biomass/:id/pricing', (req, res) => {
    const { id } = req.params;
    const { actorId, supplierPriceAmount, supplierPriceUnit, supplierPriceNote } =
      req.body ?? {};

    const actor = store.users.find((u) => u.id === actorId);
    if (!actor || actor.role !== 'COORDINATOR') {
      res.status(403).json({ error: 'Only Cooperative Coordinators can update supplier pricing.' });
      return;
    }

    const record = store.records.find((r) => r.id === id);
    if (!record) {
      res.status(404).json({ error: 'Biomass record not found.' });
      return;
    }

    const parsedPrice =
      supplierPriceAmount !== undefined && supplierPriceAmount !== null && supplierPriceAmount !== ''
        ? Number(supplierPriceAmount)
        : undefined;

    if (!parsedPrice || !Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      res.status(400).json({
        error: 'Enter a valid selling price greater than 0 PHP.',
      });
      return;
    }

    const now = new Date().toISOString();
    record.supplierPriceAmount = Number(parsedPrice.toFixed(2));
    record.supplierPriceUnit = supplierPriceUnit || 'per kg';
    record.supplierPriceStatus = 'CONFIRMED';
    record.supplierPriceNote = supplierPriceNote ? String(supplierPriceNote).trim() : record.supplierPriceNote;
    record.lastUpdatedAt = now;
    record.updateHistory = record.updateHistory || [];
    record.updateHistory.unshift({
      id: `uh-${Date.now()}`,
      actorName: actor.name,
      summary: `Updated supplier price: ₱${record.supplierPriceAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })} ${record.supplierPriceUnit}.`,
      createdAt: now,
    });

    saveStore(store);
    res.json({ record });
  });

  app.patch('/api/biomass/:id/validate', (req, res) => {
    const { id } = req.params;
    const { actorId, decision, basis, remarks } = req.body ?? {};
    const allowed: RecordStatus[] = [
      'SUBMITTED',
      'UNDER_REVIEW',
      'VALIDATED',
      'RETURNED',
      'REJECTED',
      'STALE',
      'UNAVAILABLE',
    ];

    const actor = store.users.find((u) => u.id === actorId);
    if (!actor || actor.role !== 'COORDINATOR') {
      res.status(403).json({ error: 'Only Cooperative Coordinators can update validation status.' });
      return;
    }

    if (!allowed.includes(decision)) {
      res.status(400).json({ error: 'Invalid validation status.' });
      return;
    }

    const record = store.records.find((r) => r.id === id);
    if (!record) {
      res.status(404).json({ error: 'Biomass record not found.' });
      return;
    }

    if ((decision === 'RETURNED' || decision === 'REJECTED') && (!remarks || !String(remarks).trim())) {
      res.status(400).json({
        error: 'Validation remarks are required when returning or rejecting a record.',
      });
      return;
    }

    const now = new Date().toISOString();
    const validationBasis = (basis && String(basis).trim()) || 'Documentary Review (Barangay/Coop records)';
    const cleanRemarks =
      (remarks && String(remarks).trim()) ||
      (decision === 'VALIDATED'
        ? 'Verified biomass volume, condition, and availability window.'
        : `Updated validation status to ${decision}.`);

    record.status = decision;
    record.validationBasis = validationBasis;
    record.validatorLabel = `${actor.name} (Hub Verification)`;
    record.lastUpdatedAt = now;
    if (decision === 'VALIDATED') {
      record.lastValidatedAt = now;
    }

    record.validationHistory = record.validationHistory || [];
    record.validationHistory.unshift({
      id: `vh-${Date.now()}`,
      decision,
      basis: validationBasis,
      validatorName: actor.name,
      remarks: cleanRemarks,
      createdAt: now,
    });

    record.updateHistory = record.updateHistory || [];
    record.updateHistory.unshift({
      id: `uh-${Date.now()}`,
      actorName: actor.name,
      summary: `Status changed to ${decision}: ${cleanRemarks}`,
      createdAt: now,
    });

    saveStore(store);
    res.json({ record });
  });

  // Digital / Information-Level Aggregation Groups
  app.post('/api/aggregation-groups', (req, res) => {
    const { actorId, groupName, hubName, biomassType, memberRecordIds, coordinationNotes } =
      req.body ?? {};

    const actor = store.users.find((u) => u.id === actorId);
    if (!actor || actor.role !== 'COORDINATOR') {
      res.status(403).json({ error: 'Only Cooperative Coordinators can create aggregation groups.' });
      return;
    }

    if (!groupName || !biomassType || !Array.isArray(memberRecordIds) || memberRecordIds.length === 0) {
      res.status(400).json({
        error: 'Group name, biomass type, and at least one eligible validated record are required.',
      });
      return;
    }

    // Deduplicate and verify none are already assigned to an existing aggregation group
    const uniqueIds = Array.from(new Set(memberRecordIds.map((x: unknown) => String(x))));
    const alreadyGrouped = new Set<string>();
    store.records.forEach((r) => {
      if (r.isAggregationGroup && Array.isArray(r.memberRecordIds)) {
        r.memberRecordIds.forEach((mId) => alreadyGrouped.add(mId));
      }
    });

    const selectedRecords = store.records.filter(
      (r) =>
        uniqueIds.includes(r.id) &&
        !r.isAggregationGroup &&
        r.status === 'VALIDATED' &&
        r.biomassType === biomassType &&
        !alreadyGrouped.has(r.id)
    );

    if (selectedRecords.length !== uniqueIds.length) {
      res.status(409).json({
        error:
          'One or more selected records are ineligible, unverified, or already grouped in another hub.',
      });
      return;
    }

    const totalReportedMT = Number(
      selectedRecords.reduce((sum, r) => sum + r.reportedMetricTons, 0).toFixed(3)
    );
    const totalAvailableMT = Number(
      selectedRecords.reduce((sum, r) => sum + r.availableMetricTons, 0).toFixed(3)
    );
    const totalInternalMT = Number(
      selectedRecords
        .reduce((sum, r) => sum + toMetricTons(r.internalUseQuantity, r.unit), 0)
        .toFixed(3)
    );
    const totalReservedMT = Number(
      selectedRecords
        .reduce((sum, r) => sum + toMetricTons(r.reservedQuantity, r.unit), 0)
        .toFixed(3)
    );

    const uniqueBarangays = Array.from(new Set(selectedRecords.map((r) => r.barangay))).join(' & ');
    const avgLat =
      selectedRecords.reduce((s, r) => s + r.coordinates.lat, 0) / selectedRecords.length;
    const avgLng =
      selectedRecords.reduce((s, r) => s + r.coordinates.lng, 0) / selectedRecords.length;

    const now = new Date().toISOString();
    const groupId = `AG-${String(store.nextGroupNumber++).padStart(3, '0')}`;

    const weightedGroupPricePerKg = (() => {
      let weightedSum = 0;
      let totalKg = 0;
      for (const r of selectedRecords) {
        const kg = toKilograms(r.availableQuantity, r.unit);
        weightedSum += kg * getRecordPricePerKg(r);
        totalKg += kg;
      }
      return totalKg > 0
        ? Number((weightedSum / totalKg).toFixed(2))
        : getCatalogPricePerKg(String(biomassType));
    })();

    const newGroupRecord: BiomassRecord = {
      id: groupId,
      biomassType: String(biomassType),
      sourceName: `${String(groupName).trim()} (Aggregation Group)`,
      sourceType: 'Hub Coordination',
      hubName: (hubName && String(hubName).trim()) || 'Butuan Central Biomass Hub',
      barangay: uniqueBarangays,
      city: 'Butuan City',
      coordinates: { lat: Number(avgLat.toFixed(4)), lng: Number(avgLng.toFixed(4)) },
      accessNotes:
        (coordinationNotes && String(coordinationNotes).trim()) ||
        `Information-level aggregation across ${selectedRecords.length} validated member sources.`,
      coordinationNotes: coordinationNotes ? String(coordinationNotes).trim() : undefined,
      reportedQuantity: totalReportedMT,
      internalUseQuantity: totalInternalMT,
      reservedQuantity: totalReservedMT,
      availableQuantity: totalAvailableMT,
      unit: 'Metric Tons (MT)',
      reportedMetricTons: totalReportedMT,
      availableMetricTons: totalAvailableMT,
      availabilityStart: selectedRecords[0].availabilityStart,
      availabilityEnd: selectedRecords[0].availabilityEnd,
      condition: selectedRecords[0].condition,
      storageSetup: 'Multiple Verified Member Facilities',
      conditionNotes:
        'Information-level consolidation of validated member records. Physical collection is arranged separately upon coordination.',
      currentUse: 'Aggregated net available supply after member internal use and commitments',
      status: 'VALIDATED',
      externalAvailability: 'Available to Others / Market',
      validationBasis: `Derived from Validated Member Records (${selectedRecords.length}/${selectedRecords.length} Valid)`,
      validatorLabel: `${actor.name} · Digital Hub Grouping`,
      lastValidatedAt: now,
      lastUpdatedAt: now,
      submittedBy: actor.name,
      isAggregationGroup: true,
      memberRecordIds: selectedRecords.map((r) => r.id),
      memberSources: selectedRecords.map((r) => ({
        recordId: r.id,
        sourceName: r.sourceName,
        barangay: r.barangay,
        reportedQuantity: r.reportedQuantity,
        availableQuantity: r.availableQuantity,
        unit: r.unit,
        availabilityWindow: `${r.availabilityStart || 'Immediate'} – ${r.availabilityEnd || 'Flexible'}`,
        status: r.status,
      })),
      supplierPriceAmount: weightedGroupPricePerKg,
      supplierPriceUnit: 'per kg',
      supplierPriceStatus: 'CONFIRMED',
      supplierPriceNote:
        'Weighted member supplier rate across participating contributors, paid directly to contributors.',
      isDemo: true,
    };

    store.records.unshift(newGroupRecord);
    saveStore(store);
    res.status(201).json({ group: newGroupRecord });
  });

  // Physical Biomass Hubs (Cooperative manages available cooperative & partner/rented hubs)
  app.get('/api/hubs', (_req, res) => {
    res.json({ hubs: store.hubs || [] });
  });

  app.post('/api/hubs', (req, res) => {
    const {
      actorId,
      name,
      ownershipType,
      partnerOrFacilityNote,
      barangay,
      city,
      address,
      availableServices,
      storageRatePerMtPerDay,
      capacityMt,
      availableCapacityMt,
      availabilityStatus,
      pickupInstructions,
      pickupScheduleWindow,
    } = req.body ?? {};

    const actor = store.users.find((u) => u.id === actorId);
    if (!actor || actor.role !== 'COORDINATOR' || (actor.status ?? 'ACTIVE') === 'INACTIVE') {
      res.status(403).json({ error: 'Only active Cooperative Coordinators can manage biomass hubs.' });
      return;
    }

    if (!name || !barangay || !address) {
      res.status(400).json({ error: 'Hub name, barangay, and address are required.' });
      return;
    }

    const rate = Number(storageRatePerMtPerDay ?? 20);
    if (!Number.isFinite(rate) || rate < 0) {
      res.status(400).json({ error: 'Storage rate must be zero or a positive amount.' });
      return;
    }

    const now = new Date().toISOString();
    const nextNum = store.nextHubNumber ?? ((store.hubs?.length ?? 0) + 1);
    store.nextHubNumber = nextNum + 1;
    const newHub: BiomassHub = {
      id: `HUB-${String(nextNum).padStart(2, '0')}`,
      name: String(name).trim(),
      ownershipType: (ownershipType as HubOwnershipType) === 'COOPERATIVE_OWNED' ? 'COOPERATIVE_OWNED' : 'PARTNER_RENTED',
      partnerOrFacilityNote: partnerOrFacilityNote ? String(partnerOrFacilityNote).trim() : undefined,
      barangay: String(barangay).trim(),
      city: city ? String(city).trim() : 'Butuan City',
      address: String(address).trim(),
      availableServices:
        Array.isArray(availableServices) && availableServices.length > 0
          ? availableServices.map((s) => String(s).trim()).filter(Boolean)
          : ['Physical Aggregation & Handling', 'Temporary Biomass Storage'],
      storageRatePerMtPerDay: Number(rate.toFixed(2)),
      capacityMt: capacityMt !== undefined && Number(capacityMt) > 0 ? Number(capacityMt) : undefined,
      availableCapacityMt:
        availableCapacityMt !== undefined && Number(availableCapacityMt) >= 0
          ? Number(availableCapacityMt)
          : undefined,
      availabilityStatus:
        (['AVAILABLE', 'LIMITED', 'UNAVAILABLE'] as HubAvailabilityStatus[]).includes(availabilityStatus)
          ? availabilityStatus
          : 'AVAILABLE',
      pickupInstructions: pickupInstructions ? String(pickupInstructions).trim() : undefined,
      pickupScheduleWindow: pickupScheduleWindow ? String(pickupScheduleWindow).trim() : undefined,
      createdAt: now,
      updatedAt: now,
    };

    store.hubs = store.hubs || [];
    store.hubs.push(newHub);
    saveStore(store);
    res.status(201).json({ hub: newHub });
  });

  app.patch('/api/hubs/:id', (req, res) => {
    const { id } = req.params;
    const {
      actorId,
      name,
      ownershipType,
      partnerOrFacilityNote,
      barangay,
      city,
      address,
      availableServices,
      storageRatePerMtPerDay,
      capacityMt,
      availableCapacityMt,
      availabilityStatus,
      pickupInstructions,
      pickupScheduleWindow,
    } = req.body ?? {};

    const actor = store.users.find((u) => u.id === actorId);
    if (!actor || actor.role !== 'COORDINATOR' || (actor.status ?? 'ACTIVE') === 'INACTIVE') {
      res.status(403).json({ error: 'Only active Cooperative Coordinators can update biomass hubs.' });
      return;
    }

    const hub = (store.hubs || []).find((h) => h.id === id);
    if (!hub) {
      res.status(404).json({ error: 'Biomass hub not found.' });
      return;
    }

    if (name !== undefined && String(name).trim()) hub.name = String(name).trim();
    if (ownershipType === 'COOPERATIVE_OWNED' || ownershipType === 'PARTNER_RENTED') {
      hub.ownershipType = ownershipType;
    }
    if (partnerOrFacilityNote !== undefined) {
      hub.partnerOrFacilityNote = String(partnerOrFacilityNote).trim() || undefined;
    }
    if (barangay !== undefined && String(barangay).trim()) hub.barangay = String(barangay).trim();
    if (city !== undefined && String(city).trim()) hub.city = String(city).trim();
    if (address !== undefined && String(address).trim()) hub.address = String(address).trim();
    if (Array.isArray(availableServices)) {
      hub.availableServices = availableServices.map((s) => String(s).trim()).filter(Boolean);
    }
    if (storageRatePerMtPerDay !== undefined) {
      const rate = Number(storageRatePerMtPerDay);
      if (!Number.isFinite(rate) || rate < 0) {
        res.status(400).json({ error: 'Storage rate must be zero or a positive amount.' });
        return;
      }
      hub.storageRatePerMtPerDay = Number(rate.toFixed(2));
    }
    if (capacityMt !== undefined) {
      hub.capacityMt = Number(capacityMt) > 0 ? Number(capacityMt) : undefined;
    }
    if (availableCapacityMt !== undefined) {
      hub.availableCapacityMt = Number(availableCapacityMt) >= 0 ? Number(availableCapacityMt) : undefined;
    }
    if (
      (['AVAILABLE', 'LIMITED', 'UNAVAILABLE'] as HubAvailabilityStatus[]).includes(availabilityStatus)
    ) {
      hub.availabilityStatus = availabilityStatus;
    }
    if (pickupInstructions !== undefined) {
      hub.pickupInstructions = String(pickupInstructions).trim() || undefined;
    }
    if (pickupScheduleWindow !== undefined) {
      hub.pickupScheduleWindow = String(pickupScheduleWindow).trim() || undefined;
    }
    hub.updatedAt = new Date().toISOString();
    saveStore(store);
    res.json({ hub });
  });

  // Inquiries (Strictly blocked from LGU & Administrator users)
  app.get('/api/inquiries', (req, res) => {
    const buyerId = req.query.buyerId ? String(req.query.buyerId) : null;
    const actorId = req.query.actorId ? String(req.query.actorId) : null;
    const role = String(req.query.role || 'BUYER').toUpperCase();

    if (role === 'LGU' || role === 'ADMIN') {
      res.status(403).json({
        error: 'Private buyer inquiries and conversations are restricted to the participating Buyer and Cooperative Coordinator.',
      });
      return;
    }

    if (actorId) {
      const actor = store.users.find((u) => u.id === actorId);
      if (actor && (actor.role === 'LGU' || actor.role === 'ADMIN' || (actor.status ?? 'ACTIVE') === 'INACTIVE')) {
        res.status(403).json({
          error: 'Access to buyer inquiries is not permitted for this account.',
        });
        return;
      }
    }

    if (role === 'COORDINATOR') {
      const sorted = [...store.inquiries].sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
      res.json({ inquiries: sorted });
      return;
    }

    if (!buyerId) {
      res.status(400).json({ error: 'buyerId is required to fetch buyer inquiries.' });
      return;
    }

    const buyerAccount = store.users.find((u) => u.id === buyerId);
    if (buyerAccount && (buyerAccount.role === 'LGU' || buyerAccount.role === 'ADMIN' || (buyerAccount.status ?? 'ACTIVE') === 'INACTIVE')) {
      res.status(403).json({
        error: 'Access to buyer inquiries is not permitted for this account.',
      });
      return;
    }

    const filtered = store.inquiries
      .filter((inq) => inq.buyerId === buyerId)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

    res.json({ inquiries: filtered });
  });

  app.post('/api/inquiries', (req, res) => {
    const {
      recordId,
      buyerId,
      requestedQuantity,
      requestedUnit,
      intendedUse,
      preferredCollectionDate,
      preferredTimeWindow,
      preferredTimelineNotes,
      conditionRequirements,
      additionalNotes,
      isCombinedInquiry,
      sourceAllocations,
      requestedServices,
      pricingEstimate,
    } = req.body ?? {};

    const hasAllocations = Array.isArray(sourceAllocations) && sourceAllocations.length > 0;
    if ((!recordId && !hasAllocations) || !buyerId || requestedQuantity === undefined) {
      res.status(400).json({ error: 'Biomass record or combined sources, buyer account, and requested quantity are required.' });
      return;
    }

    const qty = Number(requestedQuantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      res.status(400).json({ error: 'Requested quantity must be a positive number.' });
      return;
    }

    const buyer = store.users.find((u) => u.id === buyerId);
    if (!buyer) {
      res.status(404).json({ error: 'Buyer account not found.' });
      return;
    }
    if ((buyer.status ?? 'ACTIVE') === 'INACTIVE') {
      res.status(403).json({
        error: 'Deactivated accounts cannot submit biomass inquiries.',
      });
      return;
    }
    if (buyer.role === 'LGU' || buyer.role === 'ADMIN') {
      res.status(403).json({
        error: 'Only Buyer accounts can submit buyer biomass inquiries.',
      });
      return;
    }

    let primaryRecord = recordId ? store.records.find((r) => r.id === recordId) : undefined;
    let normalizedAllocations: Inquiry['sourceAllocations'] = undefined;
    let inquiryBiomassType = primaryRecord?.biomassType || '';
    let inquirySourceName = primaryRecord?.sourceName || '';
    let inquirySourceLocation = primaryRecord ? `${primaryRecord.barangay}, ${primaryRecord.city}` : '';
    let unitLabel = requestedUnit ? String(requestedUnit) : primaryRecord?.unit || 'Metric Tons (MT)';

    if (hasAllocations) {
      const validatedSources: NonNullable<Inquiry['sourceAllocations']> = [];
      for (const item of sourceAllocations) {
        const matched = store.records.find((r) => r.id === item.recordId);
        if (
          !matched ||
          matched.status !== 'VALIDATED' ||
          matched.externalAvailability !== 'Available to Others / Market' ||
          matched.availableQuantity <= 0
        ) {
          res.status(404).json({
            error: `Source record ${item.recordId || ''} is not validated or currently available for inquiry.`,
          });
          return;
        }
        const allocQty = Number(item.requestedQuantity);
        if (!Number.isFinite(allocQty) || allocQty <= 0) {
          res.status(400).json({ error: `Requested quantity for ${matched.sourceName} must be positive.` });
          return;
        }
        validatedSources.push({
          recordId: matched.id,
          sourceName: matched.sourceName,
          barangay: matched.barangay,
          availableQuantity: matched.availableQuantity,
          requestedQuantity: allocQty,
          unit: String(item.unit || matched.unit),
          availabilityWindow: `${matched.availabilityStart || 'Immediate'} – ${matched.availabilityEnd || 'Flexible'}`,
          supplierPriceAmount: getRecordPricePerKg(matched),
          supplierPriceUnit: 'per kg',
          supplierPriceStatus: 'CONFIRMED',
          contributorConfirmed: false,
        });
      }
      if (!primaryRecord) {
        primaryRecord = store.records.find((r) => r.id === validatedSources[0].recordId);
      }
      normalizedAllocations = validatedSources;
      inquiryBiomassType = primaryRecord?.biomassType || inquiryBiomassType;
      const distinctBarangays = Array.from(new Set(validatedSources.map((s) => s.barangay)));
      inquirySourceName =
        validatedSources.length > 1
          ? `Combined Supply (${validatedSources.length} Sources: ${validatedSources.map((s) => s.sourceName).join(', ')})`
          : validatedSources[0].sourceName;
      inquirySourceLocation = `${distinctBarangays.join(', ')}, Butuan City`;
    } else {
      if (
        !primaryRecord ||
        primaryRecord.status !== 'VALIDATED' ||
        primaryRecord.externalAvailability !== 'Available to Others / Market'
      ) {
        res.status(404).json({ error: 'Selected biomass listing is not available for inquiry.' });
        return;
      }
      normalizedAllocations = [
        {
          recordId: primaryRecord.id,
          sourceName: primaryRecord.sourceName,
          barangay: primaryRecord.barangay,
          availableQuantity: primaryRecord.availableQuantity,
          requestedQuantity: qty,
          unit: unitLabel,
          availabilityWindow: `${primaryRecord.availabilityStart || 'Immediate'} – ${primaryRecord.availabilityEnd || 'Flexible'}`,
          supplierPriceAmount: getRecordPricePerKg(primaryRecord),
          supplierPriceUnit: 'per kg',
          supplierPriceStatus: 'CONFIRMED',
          contributorConfirmed: false,
        },
      ];
    }

    const inquiryId = `INQ-${store.nextInquiryNumber++}`;
    const now = new Date().toISOString();
    const combinedFlag = Boolean(isCombinedInquiry || (normalizedAllocations && normalizedAllocations.length > 1));

    const selectedHub = requestedServices?.selectedHubId
      ? (store.hubs || []).find((h) => h.id === String(requestedServices.selectedHubId))
      : undefined;
    const receivingMethod: ReceivingMethod | undefined =
      requestedServices?.receivingMethod === 'COOPERATIVE_DELIVERY'
        ? 'COOPERATIVE_DELIVERY'
        : requestedServices?.receivingMethod === 'BUYER_PICKUP'
          ? 'BUYER_PICKUP'
          : requestedServices?.transportationCoordination
            ? 'COOPERATIVE_DELIVERY'
            : requestedServices
              ? 'BUYER_PICKUP'
              : undefined;

    const normalizedRequestedServices: Inquiry['requestedServices'] = requestedServices
      ? {
          selectedHubId: selectedHub?.id || requestedServices.selectedHubId,
          selectedHubName: selectedHub?.name || requestedServices.selectedHubName,
          selectedHubAddress: selectedHub?.address || requestedServices.selectedHubAddress,
          hubStorageRatePerMtPerDay:
            selectedHub?.storageRatePerMtPerDay ?? requestedServices.hubStorageRatePerMtPerDay ?? STORAGE_COORDINATION_RATE_PER_MT_PER_DAY,
          physicalAggregationHandling: Boolean(requestedServices.physicalAggregationHandling ?? true),
          temporaryStorage: Boolean(requestedServices.temporaryStorage),
          storageDays: requestedServices.temporaryStorage
            ? Math.max(1, Math.round(Number(requestedServices.storageDays || 1)))
            : undefined,
          receivingMethod,
          transportationCoordination:
            receivingMethod === 'COOPERATIVE_DELIVERY' || Boolean(requestedServices.transportationCoordination),
          deliveryBarangayCity:
            receivingMethod === 'COOPERATIVE_DELIVERY' && requestedServices.deliveryBarangayCity
              ? String(requestedServices.deliveryBarangayCity).trim()
              : undefined,
          deliveryDestination:
            receivingMethod === 'COOPERATIVE_DELIVERY' && requestedServices.deliveryDestination
              ? String(requestedServices.deliveryDestination).trim()
              : undefined,
          preferredDeliveryDate:
            receivingMethod === 'COOPERATIVE_DELIVERY' && requestedServices.preferredDeliveryDate
              ? String(requestedServices.preferredDeliveryDate).trim()
              : undefined,
        }
      : undefined;

    const newInquiry: Inquiry = {
      id: inquiryId,
      recordId: primaryRecord ? primaryRecord.id : 'COMBINED',
      biomassType: inquiryBiomassType,
      sourceName: inquirySourceName,
      sourceLocation: inquirySourceLocation,
      buyerId: buyer.id,
      buyerName: buyer.name,
      buyerOrganization: buyer.organization,
      requestedQuantity: qty,
      requestedUnit: unitLabel,
      intendedUse: intendedUse ? String(intendedUse).trim() : undefined,
      preferredCollectionDate: preferredCollectionDate ? String(preferredCollectionDate).trim() : undefined,
      preferredTimeWindow: preferredTimeWindow ? String(preferredTimeWindow).trim() : undefined,
      preferredTimelineNotes: preferredTimelineNotes ? String(preferredTimelineNotes).trim() : undefined,
      conditionRequirements: conditionRequirements ? String(conditionRequirements).trim() : undefined,
      additionalNotes: additionalNotes ? String(additionalNotes).trim() : undefined,
      isCombinedInquiry: combinedFlag,
      sourceAllocations: normalizedAllocations,
      requestedServices: normalizedRequestedServices,
      pricingEstimate: pricingEstimate || undefined,
      status: 'SUBMITTED',
      isDemo: Boolean(primaryRecord?.isDemo),
      createdAt: now,
      updatedAt: now,
      messages: [],
      timeline: [
        {
          id: `tl-${inquiryId}-1`,
          status: 'SUBMITTED',
          actorName: `${buyer.name} (${buyer.organization})`,
          actorRole: 'BUYER',
          note: combinedFlag
            ? `Submitted combined inquiry for ${qty} ${unitLabel} of ${inquiryBiomassType} across ${normalizedAllocations?.length ?? 0} verified sources (no inventory reserved yet; awaiting cooperative & contributor confirmation).`
            : `Initial inquiry submitted for ${qty} ${unitLabel} of ${inquiryBiomassType}.`,
          createdAt: now,
        },
      ],
    };

    newInquiry.pricingEstimate = recomputeInquiryPricing(newInquiry, store.records, store.hubs);

    store.inquiries.unshift(newInquiry);
    saveStore(store);
    res.status(201).json({ inquiry: newInquiry });
  });

  app.patch('/api/inquiries/:id/sources', (req, res) => {
    const { id } = req.params;
    const { actorId, sourceUpdates, applyReservation } = req.body ?? {};

    const actor = store.users.find((u) => u.id === actorId);
    if (!actor || actor.role !== 'COORDINATOR') {
      res.status(403).json({ error: 'Only Cooperative Coordinators can record contributor confirmations.' });
      return;
    }

    const inquiry = store.inquiries.find((i) => i.id === id);
    if (!inquiry) {
      res.status(404).json({ error: 'Inquiry not found.' });
      return;
    }

    if (!Array.isArray(sourceUpdates)) {
      res.status(400).json({ error: 'sourceUpdates array is required.' });
      return;
    }

    if (!inquiry.sourceAllocations || inquiry.sourceAllocations.length === 0) {
      const rec = store.records.find((r) => r.id === inquiry.recordId);
      if (rec) {
        inquiry.sourceAllocations = [
          {
            recordId: rec.id,
            sourceName: rec.sourceName,
            barangay: rec.barangay,
            availableQuantity: rec.availableQuantity,
            requestedQuantity: inquiry.requestedQuantity,
            unit: inquiry.requestedUnit,
            availabilityWindow: `${rec.availabilityStart || 'Immediate'} – ${rec.availabilityEnd || 'Flexible'}`,
            supplierPriceAmount: getRecordPricePerKg(rec),
            supplierPriceUnit: 'per kg',
            supplierPriceStatus: 'CONFIRMED',
            contributorConfirmed: false,
          },
        ];
      }
    }

    const now = new Date().toISOString();
    const updatedRecords: BiomassRecord[] = [];

    for (const upd of sourceUpdates) {
      const alloc = inquiry.sourceAllocations?.find((s) => s.recordId === upd.recordId);
      if (!alloc) continue;
      alloc.contributorConfirmed = Boolean(upd.contributorConfirmed);
      if (upd.confirmedQuantity !== undefined && Number(upd.confirmedQuantity) >= 0) {
        alloc.confirmedQuantity = Number(upd.confirmedQuantity);
      }
      if (upd.confirmedSupplierPriceAmount !== undefined && Number(upd.confirmedSupplierPriceAmount) > 0) {
        alloc.confirmedSupplierPriceAmount = Number(upd.confirmedSupplierPriceAmount);
        alloc.confirmedSupplierPriceUnit = upd.confirmedSupplierPriceUnit || alloc.supplierPriceUnit || 'per kg';
        alloc.supplierPriceAmount = alloc.confirmedSupplierPriceAmount;
        alloc.supplierPriceUnit = alloc.confirmedSupplierPriceUnit;
        alloc.supplierPriceStatus = 'CONFIRMED';
      }
      if (upd.contributorNote !== undefined) {
        alloc.contributorNote = String(upd.contributorNote).trim();
      }

      const rec = store.records.find((r) => r.id === alloc.recordId);
      if (rec) {
        if (alloc.confirmedSupplierPriceAmount && alloc.confirmedSupplierPriceAmount > 0) {
          rec.supplierPriceAmount = alloc.confirmedSupplierPriceAmount;
          rec.supplierPriceUnit = alloc.confirmedSupplierPriceUnit || 'per kg';
          rec.supplierPriceStatus = 'CONFIRMED';
        }
        if (applyReservation && alloc.contributorConfirmed) {
          const qtyToReserve = alloc.confirmedQuantity ?? alloc.requestedQuantity;
          const reserveKg = toKilograms(qtyToReserve, alloc.unit);
          const recUnitFactor = toKilograms(1, rec.unit) || 1;
          const reserveInRecUnit = Number((reserveKg / recUnitFactor).toFixed(3));
          const safeAdd = Math.min(rec.availableQuantity, Math.max(0, reserveInRecUnit));
          if (safeAdd > 0) {
            rec.reservedQuantity = Number((rec.reservedQuantity + safeAdd).toFixed(3));
            rec.availableQuantity = Number(Math.max(0, rec.reportedQuantity - rec.internalUseQuantity - rec.reservedQuantity).toFixed(3));
            rec.availableMetricTons = Number(toMetricTons(rec.availableQuantity, rec.unit).toFixed(3));
            rec.lastUpdatedAt = now;
            rec.updateHistory = rec.updateHistory || [];
            rec.updateHistory.unshift({
              id: `uh-${Date.now()}-${rec.id}`,
              actorName: actor.name,
              summary: `Committed ${safeAdd} ${rec.unit} toward confirmed inquiry ${inquiry.id}.`,
              createdAt: now,
            });
            updatedRecords.push(rec);
          }
        }
      }
    }

    const confirmedCount = (inquiry.sourceAllocations || []).filter((s) => s.contributorConfirmed).length;
    inquiry.pricingEstimate = recomputeInquiryPricing(inquiry, store.records, store.hubs);
    inquiry.updatedAt = now;
    inquiry.timeline.push({
      id: `tl-${Date.now()}`,
      status: inquiry.status,
      actorName: `${actor.name} (Coordinator)`,
      actorRole: 'COORDINATOR',
      note: applyReservation
        ? `Recorded contributor confirmation (${confirmedCount}/${inquiry.sourceAllocations?.length ?? 0} sources confirmed) and updated inventory reservations.`
        : `Updated contributor confirmation log (${confirmedCount}/${inquiry.sourceAllocations?.length ?? 0} sources confirmed).`,
      createdAt: now,
    });

    saveStore(store);
    res.json({ inquiry, updatedRecords });
  });

  app.post('/api/inquiries/:id/messages', (req, res) => {
    const { id } = req.params;
    const { senderId, body } = req.body ?? {};

    if (!senderId || !body || !String(body).trim()) {
      res.status(400).json({ error: 'Message content cannot be empty.' });
      return;
    }

    const inquiry = store.inquiries.find((i) => i.id === id);
    if (!inquiry) {
      res.status(404).json({ error: 'Inquiry not found.' });
      return;
    }

    if (inquiry.status !== 'ACCEPTED' && inquiry.status !== 'RESPONDED') {
      res.status(409).json({
        error: 'Conversation is only active after the Cooperative Coordinator accepts the inquiry.',
      });
      return;
    }

    const sender = store.users.find((u) => u.id === senderId);
    if (!sender) {
      res.status(404).json({ error: 'Sender account not found.' });
      return;
    }

    if (sender.role === 'BUYER' && inquiry.buyerId !== sender.id) {
      res.status(403).json({ error: 'You can only reply to your own inquiries.' });
      return;
    }

    const now = new Date().toISOString();
    const message = {
      id: `msg-${Date.now()}`,
      inquiryId: inquiry.id,
      senderId: sender.id,
      senderName: sender.name,
      senderRole: sender.role,
      body: String(body).trim(),
      createdAt: now,
    };

    inquiry.messages.push(message);
    if (sender.role === 'COORDINATOR' && inquiry.status === 'ACCEPTED') {
      inquiry.status = 'RESPONDED';
      inquiry.timeline.push({
        id: `tl-${Date.now()}`,
        status: 'RESPONDED',
        actorName: `${sender.name} (Coordinator)`,
        actorRole: 'COORDINATOR',
        note: 'Coordinator sent a response in the inquiry discussion.',
        createdAt: now,
      });
    }
    inquiry.updatedAt = now;

    saveStore(store);
    res.status(201).json({ inquiry, message });
  });

  app.patch('/api/inquiries/:id/status', (req, res) => {
    const { id } = req.params;
    const { actorId, status, note } = req.body ?? {};
    const allowed: InquiryStatus[] = ['ACCEPTED', 'RESPONDED', 'DECLINED', 'CLOSED'];

    if (!allowed.includes(status)) {
      res.status(400).json({ error: 'Invalid coordinator status transition.' });
      return;
    }

    const inquiry = store.inquiries.find((i) => i.id === id);
    if (!inquiry) {
      res.status(404).json({ error: 'Inquiry not found.' });
      return;
    }

    const actor = store.users.find((u) => u.id === actorId);
    if (!actor || actor.role !== 'COORDINATOR') {
      res.status(403).json({ error: 'Only a Cooperative Coordinator can update inquiry status.' });
      return;
    }

    if (inquiry.status === 'WITHDRAWN') {
      res.status(409).json({ error: 'Cannot update an inquiry already withdrawn by the buyer.' });
      return;
    }

    const now = new Date().toISOString();
    inquiry.status = status;
    inquiry.updatedAt = now;
    inquiry.timeline.push({
      id: `tl-${Date.now()}`,
      status,
      actorName: `${actor.name} (Coordinator)`,
      actorRole: 'COORDINATOR',
      note:
        (note && String(note).trim()) ||
        (status === 'ACCEPTED'
          ? 'Inquiry accepted for coordination and further discussion.'
          : status === 'DECLINED'
            ? 'Inquiry declined by Cooperative Coordinator.'
            : `Inquiry status updated to ${status}.`),
      createdAt: now,
    });

    saveStore(store);
    res.json({ inquiry });
  });

  app.post('/api/inquiries/:id/withdraw', (req, res) => {
    const { id } = req.params;
    const { buyerId, reason } = req.body ?? {};

    const inquiry = store.inquiries.find((i) => i.id === id);
    if (!inquiry) {
      res.status(404).json({ error: 'Inquiry not found.' });
      return;
    }

    if (inquiry.buyerId !== buyerId) {
      res.status(403).json({ error: 'You can only withdraw your own inquiries.' });
      return;
    }

    const withdrawable: InquiryStatus[] = ['SUBMITTED', 'ACCEPTED', 'RESPONDED'];
    if (!withdrawable.includes(inquiry.status)) {
      res.status(409).json({
        error: `Withdrawal is not available when inquiry status is ${inquiry.status}.`,
      });
      return;
    }

    const now = new Date().toISOString();
    inquiry.status = 'WITHDRAWN';
    inquiry.updatedAt = now;
    inquiry.timeline.push({
      id: `tl-${Date.now()}`,
      status: 'WITHDRAWN',
      actorName: `${inquiry.buyerName} (Buyer)`,
      actorRole: 'BUYER',
      note: (reason && String(reason).trim()) || 'Buyer withdrew inquiry.',
      createdAt: now,
    });

    saveStore(store);
    res.json({ inquiry });
  });

  // Service Quotations (Coordinator <-> Specific Buyer; strictly blocked from LGU/Admin; never contains internal Coop expenses)
  app.get('/api/quotations', (req, res) => {
    const buyerId = req.query.buyerId ? String(req.query.buyerId) : null;
    const actorId = req.query.actorId ? String(req.query.actorId) : null;
    const role = String(req.query.role || 'BUYER').toUpperCase();

    if (role === 'LGU' || role === 'ADMIN') {
      res.status(403).json({
        error: 'Service quotations are restricted to the participating Buyer and Cooperative Coordinator.',
      });
      return;
    }

    if (actorId) {
      const actor = store.users.find((u) => u.id === actorId);
      if (actor && (actor.role === 'LGU' || actor.role === 'ADMIN' || (actor.status ?? 'ACTIVE') === 'INACTIVE')) {
        res.status(403).json({ error: 'Access to service quotations is not permitted for this account.' });
        return;
      }
    }

    if (role === 'COORDINATOR') {
      const actor = actorId ? store.users.find((u) => u.id === actorId) : null;
      if (!actor || actor.role !== 'COORDINATOR' || (actor.status ?? 'ACTIVE') === 'INACTIVE') {
        res.status(403).json({
          error: 'Only an active Cooperative Coordinator can view all service quotations.',
        });
        return;
      }
      const sorted = [...store.quotations].sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
      res.json({ quotations: sorted });
      return;
    }

    if (!buyerId) {
      res.status(400).json({ error: 'buyerId is required to fetch buyer service quotations.' });
      return;
    }

    const buyerAccount = store.users.find((u) => u.id === buyerId);
    if (
      !buyerAccount ||
      buyerAccount.role !== 'BUYER' ||
      (buyerAccount.status ?? 'ACTIVE') === 'INACTIVE'
    ) {
      res.status(403).json({ error: 'Access to service quotations is restricted to active Buyer accounts.' });
      return;
    }

    const filtered = store.quotations
      .filter((q) => q.buyerId === buyerId)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

    res.json({ quotations: filtered });
  });

  app.post('/api/quotations', (req, res) => {
    const {
      actorId,
      inquiryId,
      agreedQuantity,
      unit,
      biomassSources,
      selectedHubId,
      selectedHubName,
      selectedHubAddress,
      receivingMethod: reqReceivingMethod,
      deliveryBarangayCity,
      deliveryDestination,
      preferredDeliveryDate,
      pickupInstructions,
      includeAggregationHandling,
      includeStorage,
      storageDays,
      storageRatePerMtPerDay,
      storageLocation,
      storageServiceFee,
      warehouseRentalPassThrough,
      includeTransportation,
      transportationArrangement,
      collectionTransportCost,
      collectionTransportNote,
      finalDeliveryCost,
      finalDeliveryNote,
      transportationCost,
      additionalServices,
      otherServiceCosts,
      otherServiceDescription,
      quotationDate,
      validUntil,
      serviceSchedule,
      termsAndNotes,
    } = req.body ?? {};

    const actor = store.users.find((u) => u.id === actorId);
    if (!actor || actor.role !== 'COORDINATOR' || (actor.status ?? 'ACTIVE') === 'INACTIVE') {
      res.status(403).json({ error: 'Only active Cooperative Coordinators can prepare service quotations.' });
      return;
    }

    const inquiry = store.inquiries.find((i) => i.id === inquiryId);
    if (!inquiry) {
      res.status(404).json({ error: 'Referenced inquiry not found.' });
      return;
    }

    if (inquiry.status !== 'ACCEPTED' && inquiry.status !== 'RESPONDED') {
      res.status(409).json({
        error: 'Accept the inquiry before preparing a physical service quotation.',
      });
      return;
    }

    const qty = Number(agreedQuantity ?? inquiry.requestedQuantity);
    const qtyUnit = unit ? String(unit) : inquiry.requestedUnit;
    if (!Number.isFinite(qty) || qty <= 0) {
      res.status(400).json({ error: 'Agreed quantity must be a positive number.' });
      return;
    }

    if (
      Number(otherServiceCosts || 0) > 0 &&
      (!Array.isArray(additionalServices) || additionalServices.length === 0)
    ) {
      res.status(400).json({
        error:
          'Vague miscellaneous charges are not permitted. Add a structured additional service with name, justification, quantity, calculation basis, and unit price.',
      });
      return;
    }

    const validatedAdditional = validateAdditionalServicesInput(additionalServices);
    if (validatedAdditional.ok === false) {
      res.status(400).json({ error: validatedAdditional.error });
      return;
    }

    const resolvedHub =
      (selectedHubId && (store.hubs || []).find((h) => h.id === String(selectedHubId))) ||
      (inquiry.requestedServices?.selectedHubId &&
        (store.hubs || []).find((h) => h.id === inquiry.requestedServices?.selectedHubId)) ||
      (store.hubs || [])[0];
    const resolvedHubId = resolvedHub?.id || (selectedHubId ? String(selectedHubId) : undefined);
    const resolvedHubName =
      (selectedHubName && String(selectedHubName).trim()) ||
      resolvedHub?.name ||
      inquiry.requestedServices?.selectedHubName ||
      'Butuan Central Biomass Hub';
    const resolvedHubAddress =
      (selectedHubAddress && String(selectedHubAddress).trim()) ||
      resolvedHub?.address ||
      inquiry.requestedServices?.selectedHubAddress ||
      'Brgy. Libertad, Butuan City';
    const resolvedReceivingMethod: ReceivingMethod =
      reqReceivingMethod === 'COOPERATIVE_DELIVERY'
        ? 'COOPERATIVE_DELIVERY'
        : reqReceivingMethod === 'BUYER_PICKUP'
          ? 'BUYER_PICKUP'
          : inquiry.requestedServices?.receivingMethod ||
            (includeTransportation ? 'COOPERATIVE_DELIVERY' : 'BUYER_PICKUP');

    const quantityKg = toKilograms(qty, qtyUnit);
    const useAggHandling = Boolean(includeAggregationHandling);
    const useStorage = Boolean(includeStorage);

    const resolvedStorageRate =
      storageRatePerMtPerDay !== undefined && Number.isFinite(Number(storageRatePerMtPerDay))
        ? Math.max(0, Number(storageRatePerMtPerDay))
        : resolvedHub?.storageRatePerMtPerDay ?? STORAGE_COORDINATION_RATE_PER_MT_PER_DAY;

    const aggFee = useAggHandling ? Number((quantityKg * 0.2).toFixed(2)) : 0;
    const cleanStorageDays = useStorage ? Math.max(0, Math.round(Number(storageDays) || 0)) : 0;
    const formulaStorageFee = Number((toMetricTons(qty, qtyUnit) * cleanStorageDays * resolvedStorageRate).toFixed(2));
    const cleanStorageFee = useStorage
      ? storageServiceFee !== undefined && storageServiceFee !== null
        ? Math.max(0, Number(storageServiceFee) || 0)
        : formulaStorageFee
      : 0;
    // Internal warehouse rental costs are never auto-passed through to buyers
    const cleanWhPassThrough = 0;
    void warehouseRentalPassThrough;

    const hasLegCosts = collectionTransportCost !== undefined || finalDeliveryCost !== undefined;
    const cleanCollectionCost = hasLegCosts ? Math.max(0, Number(collectionTransportCost) || 0) : 0;
    const cleanFinalDeliveryCost =
      resolvedReceivingMethod === 'BUYER_PICKUP'
        ? 0
        : hasLegCosts
          ? Math.max(0, Number(finalDeliveryCost) || 0)
          : 0;
    const cleanTransportCost = hasLegCosts
      ? Number((cleanCollectionCost + cleanFinalDeliveryCost).toFixed(2))
      : Boolean(includeTransportation)
        ? Math.max(0, Number(transportationCost) || 0)
        : 0;
    const useTransport = Boolean(includeTransportation) || cleanTransportCost > 0 || resolvedReceivingMethod === 'COOPERATIVE_DELIVERY';
    const cleanOtherCosts = validatedAdditional.total;

    if (
      !useAggHandling &&
      !useStorage &&
      !useTransport &&
      cleanOtherCosts <= 0
    ) {
      res.status(400).json({
        error: 'Select at least one physical cooperative service (aggregation & handling, storage, or transportation) to quote.',
      });
      return;
    }

    const totalServiceCharges = Number(
      (aggFee + cleanStorageFee + cleanWhPassThrough + cleanTransportCost + cleanOtherCosts).toFixed(2)
    );

    const now = new Date().toISOString();
    const quotationId = `QUO-${store.nextQuotationNumber++}`;
    const todayDate = now.slice(0, 10);

    const newQuotation: ServiceQuotation = {
      id: quotationId,
      inquiryId: inquiry.id,
      recordId: inquiry.recordId,
      buyerId: inquiry.buyerId,
      buyerName: inquiry.buyerName,
      buyerOrganization: inquiry.buyerOrganization,
      biomassType: inquiry.biomassType,
      biomassSources: (biomassSources && String(biomassSources).trim()) || inquiry.sourceName,
      agreedQuantity: qty,
      unit: qtyUnit,
      quantityKg,
      selectedHubId: resolvedHubId,
      selectedHubName: resolvedHubName,
      selectedHubAddress: resolvedHubAddress,
      receivingMethod: resolvedReceivingMethod,
      deliveryBarangayCity:
        resolvedReceivingMethod === 'COOPERATIVE_DELIVERY'
          ? (deliveryBarangayCity && String(deliveryBarangayCity).trim()) || inquiry.requestedServices?.deliveryBarangayCity
          : undefined,
      deliveryDestination:
        resolvedReceivingMethod === 'COOPERATIVE_DELIVERY'
          ? (deliveryDestination && String(deliveryDestination).trim()) || inquiry.requestedServices?.deliveryDestination
          : `${resolvedHubName} (${resolvedHubAddress}) — Buyer Pickup`,
      preferredDeliveryDate:
        resolvedReceivingMethod === 'COOPERATIVE_DELIVERY'
          ? (preferredDeliveryDate && String(preferredDeliveryDate).trim()) || inquiry.requestedServices?.preferredDeliveryDate
          : undefined,
      pickupInstructions:
        (pickupInstructions && String(pickupInstructions).trim()) || resolvedHub?.pickupInstructions,
      includeAggregationHandling: useAggHandling,
      aggregationHandlingRatePerKg: 0.2,
      aggregationHandlingFee: aggFee,
      includeStorage: useStorage,
      storageDays: useStorage ? cleanStorageDays : undefined,
      storageRatePerMtPerDay: resolvedStorageRate,
      storageLocation:
        useStorage
          ? (storageLocation && String(storageLocation).trim()) || resolvedHubName
          : undefined,
      storageServiceFee: cleanStorageFee,
      warehouseRentalPassThrough: cleanWhPassThrough,
      includeTransportation: useTransport,
      transportationArrangement:
        useTransport && transportationArrangement
          ? String(transportationArrangement).trim()
          : undefined,
      collectionTransportCost: hasLegCosts ? cleanCollectionCost : undefined,
      collectionTransportNote: collectionTransportNote ? String(collectionTransportNote).trim() : undefined,
      finalDeliveryCost: resolvedReceivingMethod === 'BUYER_PICKUP' ? 0 : hasLegCosts ? cleanFinalDeliveryCost : undefined,
      finalDeliveryNote:
        resolvedReceivingMethod === 'BUYER_PICKUP'
          ? 'Buyer Pickup at selected hub (₱0 final delivery)'
          : finalDeliveryNote
            ? String(finalDeliveryNote).trim()
            : undefined,
      transportationCost: cleanTransportCost,
      additionalServices: validatedAdditional.items,
      otherServiceCosts: cleanOtherCosts,
      otherServiceDescription:
        validatedAdditional.items.length > 0
          ? validatedAdditional.items.map((a) => a.serviceName).join('; ')
          : otherServiceDescription
            ? String(otherServiceDescription).trim()
            : undefined,
      totalServiceCharges,
      quotationDate: (quotationDate && String(quotationDate).trim()) || todayDate,
      validUntil: (validUntil && String(validUntil).trim()) || '',
      serviceSchedule:
        (serviceSchedule && String(serviceSchedule).trim()) ||
        inquiry.preferredCollectionDate ||
        'To be confirmed upon acceptance',
      termsAndNotes:
        (termsAndNotes && String(termsAndNotes).trim()) ||
        'Quotation covers cooperative physical services only. Raw biomass feedstock price with the supplier is paid directly to contributors; AgriCycle does not purchase or take ownership of raw biomass.',
      status: 'SENT',
      preparedBy: actor.name,
      createdAt: now,
      updatedAt: now,
    };

    store.quotations.unshift(newQuotation);

    if (inquiry.status === 'ACCEPTED') {
      inquiry.status = 'RESPONDED';
    }
    inquiry.updatedAt = now;
    inquiry.timeline.push({
      id: `tl-${Date.now()}`,
      status: inquiry.status,
      actorName: `${actor.name} (Coordinator)`,
      actorRole: 'COORDINATOR',
      note: `Issued Service Quotation ${quotationId} (Total Service Charges: ₱${totalServiceCharges.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}).`,
      createdAt: now,
    });

    saveStore(store);
    res.status(201).json({ quotation: newQuotation, inquiry });
  });

  app.patch('/api/quotations/:id', (req, res) => {
    const { id } = req.params;
    const {
      actorId,
      agreedQuantity,
      unit,
      biomassSources,
      selectedHubId,
      selectedHubName,
      selectedHubAddress,
      receivingMethod: reqReceivingMethod,
      deliveryBarangayCity,
      deliveryDestination,
      preferredDeliveryDate,
      pickupInstructions,
      includeAggregationHandling,
      includeStorage,
      storageDays,
      storageRatePerMtPerDay,
      storageLocation,
      storageServiceFee,
      warehouseRentalPassThrough,
      includeTransportation,
      transportationArrangement,
      collectionTransportCost,
      collectionTransportNote,
      finalDeliveryCost,
      finalDeliveryNote,
      transportationCost,
      additionalServices,
      otherServiceCosts,
      otherServiceDescription,
      validUntil,
      serviceSchedule,
      termsAndNotes,
    } = req.body ?? {};

    const actor = store.users.find((u) => u.id === actorId);
    if (!actor || actor.role !== 'COORDINATOR' || (actor.status ?? 'ACTIVE') === 'INACTIVE') {
      res.status(403).json({ error: 'Only active Cooperative Coordinators can revise quotations.' });
      return;
    }

    const quotation = store.quotations.find((q) => q.id === id);
    if (!quotation) {
      res.status(404).json({ error: 'Service quotation not found.' });
      return;
    }

    if (quotation.status === 'ACCEPTED' && quotation.linkedServiceId) {
      res.status(409).json({
        error: 'An accepted quotation already linked to Service Coordination cannot be overwritten.',
      });
      return;
    }

    if (
      additionalServices === undefined &&
      otherServiceCosts !== undefined &&
      Number(otherServiceCosts) > 0
    ) {
      res.status(400).json({
        error:
          'Vague miscellaneous charges are not permitted. Provide structured additional services with name, justification, calculation basis, quantity, and unit price.',
      });
      return;
    }

    const validatedAdditional =
      additionalServices !== undefined
        ? validateAdditionalServicesInput(additionalServices)
        : {
            ok: true as const,
            items: quotation.additionalServices ?? [],
            total: (quotation.additionalServices ?? []).reduce((s, a) => s + a.totalAmount, 0),
          };
    if (validatedAdditional.ok === false) {
      res.status(400).json({ error: validatedAdditional.error });
      return;
    }

    const qty = agreedQuantity !== undefined ? Number(agreedQuantity) : quotation.agreedQuantity;
    const qtyUnit = unit !== undefined ? String(unit) : quotation.unit;
    if (!Number.isFinite(qty) || qty <= 0) {
      res.status(400).json({ error: 'Agreed quantity must be a positive number.' });
      return;
    }

    const resolvedHub = selectedHubId
      ? (store.hubs || []).find((h) => h.id === String(selectedHubId))
      : quotation.selectedHubId
        ? (store.hubs || []).find((h) => h.id === quotation.selectedHubId)
        : undefined;

    const resolvedReceivingMethod: ReceivingMethod =
      reqReceivingMethod === 'COOPERATIVE_DELIVERY'
        ? 'COOPERATIVE_DELIVERY'
        : reqReceivingMethod === 'BUYER_PICKUP'
          ? 'BUYER_PICKUP'
          : quotation.receivingMethod || 'BUYER_PICKUP';

    const useAggHandling =
      includeAggregationHandling !== undefined
        ? Boolean(includeAggregationHandling)
        : quotation.includeAggregationHandling;
    const useStorage =
      includeStorage !== undefined ? Boolean(includeStorage) : quotation.includeStorage;

    const resolvedStorageRate =
      storageRatePerMtPerDay !== undefined && Number.isFinite(Number(storageRatePerMtPerDay))
        ? Math.max(0, Number(storageRatePerMtPerDay))
        : resolvedHub?.storageRatePerMtPerDay ?? quotation.storageRatePerMtPerDay ?? STORAGE_COORDINATION_RATE_PER_MT_PER_DAY;

    const quantityKg = toKilograms(qty, qtyUnit);
    const aggFee = useAggHandling ? Number((quantityKg * 0.2).toFixed(2)) : 0;
    const cleanStorageDays = useStorage
      ? Math.max(0, Math.round(Number(storageDays ?? quotation.storageDays ?? 0)))
      : 0;
    const formulaStorageFee = Number((toMetricTons(qty, qtyUnit) * cleanStorageDays * resolvedStorageRate).toFixed(2));
    const cleanStorageFee = useStorage
      ? storageServiceFee !== undefined
        ? Math.max(0, Number(storageServiceFee) || 0)
        : (storageDays !== undefined || storageRatePerMtPerDay !== undefined || selectedHubId !== undefined)
          ? formulaStorageFee
          : Math.max(0, Number(quotation.storageServiceFee) || 0)
      : 0;
    const cleanWhPassThrough = 0;
    void warehouseRentalPassThrough;

    const hasLegCosts =
      collectionTransportCost !== undefined ||
      finalDeliveryCost !== undefined ||
      quotation.collectionTransportCost !== undefined ||
      quotation.finalDeliveryCost !== undefined;
    const cleanCollectionCost = hasLegCosts
      ? Math.max(0, Number(collectionTransportCost ?? quotation.collectionTransportCost) || 0)
      : 0;
    const cleanFinalDeliveryCost =
      resolvedReceivingMethod === 'BUYER_PICKUP'
        ? 0
        : hasLegCosts
          ? Math.max(0, Number(finalDeliveryCost ?? quotation.finalDeliveryCost) || 0)
          : 0;
    const useTransport =
      includeTransportation !== undefined
        ? Boolean(includeTransportation)
        : quotation.includeTransportation || cleanCollectionCost > 0 || cleanFinalDeliveryCost > 0;
    const cleanTransportCost = hasLegCosts
      ? Number((cleanCollectionCost + cleanFinalDeliveryCost).toFixed(2))
      : useTransport
        ? Math.max(0, Number(transportationCost ?? quotation.transportationCost) || 0)
        : 0;
    const cleanOtherCosts = Number(validatedAdditional.total.toFixed(2));

    if (!useAggHandling && !useStorage && !useTransport && cleanOtherCosts <= 0) {
      res.status(400).json({
        error: 'Select at least one physical cooperative service to quote.',
      });
      return;
    }

    const totalServiceCharges = Number(
      (aggFee + cleanStorageFee + cleanWhPassThrough + cleanTransportCost + cleanOtherCosts).toFixed(2)
    );
    const now = new Date().toISOString();

    quotation.agreedQuantity = qty;
    quotation.unit = qtyUnit;
    quotation.quantityKg = quantityKg;
    if (biomassSources !== undefined) quotation.biomassSources = String(biomassSources).trim();
    if (resolvedHub) {
      quotation.selectedHubId = resolvedHub.id;
      quotation.selectedHubName = (selectedHubName && String(selectedHubName).trim()) || resolvedHub.name;
      quotation.selectedHubAddress = (selectedHubAddress && String(selectedHubAddress).trim()) || resolvedHub.address;
    } else {
      if (selectedHubId !== undefined) quotation.selectedHubId = String(selectedHubId);
      if (selectedHubName !== undefined) quotation.selectedHubName = String(selectedHubName).trim();
      if (selectedHubAddress !== undefined) quotation.selectedHubAddress = String(selectedHubAddress).trim();
    }
    quotation.receivingMethod = resolvedReceivingMethod;
    if (deliveryBarangayCity !== undefined) {
      quotation.deliveryBarangayCity =
        resolvedReceivingMethod === 'COOPERATIVE_DELIVERY' ? String(deliveryBarangayCity).trim() : undefined;
    }
    if (deliveryDestination !== undefined) {
      quotation.deliveryDestination = String(deliveryDestination).trim();
    }
    if (preferredDeliveryDate !== undefined) {
      quotation.preferredDeliveryDate =
        resolvedReceivingMethod === 'COOPERATIVE_DELIVERY' ? String(preferredDeliveryDate).trim() : undefined;
    }
    if (pickupInstructions !== undefined) {
      quotation.pickupInstructions = String(pickupInstructions).trim();
    }
    quotation.includeAggregationHandling = useAggHandling;
    quotation.aggregationHandlingRatePerKg = 0.2;
    quotation.aggregationHandlingFee = aggFee;
    quotation.includeStorage = useStorage;
    quotation.storageDays = useStorage ? cleanStorageDays : undefined;
    quotation.storageRatePerMtPerDay = resolvedStorageRate;
    quotation.storageLocation = useStorage
      ? storageLocation !== undefined
        ? String(storageLocation).trim()
        : quotation.storageLocation || quotation.selectedHubName
      : undefined;
    quotation.storageServiceFee = cleanStorageFee;
    quotation.warehouseRentalPassThrough = cleanWhPassThrough;
    quotation.includeTransportation = useTransport;
    quotation.transportationArrangement = useTransport
      ? transportationArrangement !== undefined
        ? String(transportationArrangement).trim()
        : quotation.transportationArrangement
      : undefined;
    if (hasLegCosts) {
      quotation.collectionTransportCost = cleanCollectionCost;
      quotation.finalDeliveryCost = cleanFinalDeliveryCost;
    }
    if (collectionTransportNote !== undefined) {
      quotation.collectionTransportNote = String(collectionTransportNote).trim();
    }
    if (finalDeliveryNote !== undefined || resolvedReceivingMethod === 'BUYER_PICKUP') {
      quotation.finalDeliveryNote =
        resolvedReceivingMethod === 'BUYER_PICKUP'
          ? 'Buyer Pickup at selected hub (₱0 final delivery)'
          : String(finalDeliveryNote || '').trim();
    }
    quotation.transportationCost = cleanTransportCost;
    quotation.additionalServices = validatedAdditional.items;
    quotation.otherServiceCosts = cleanOtherCosts;
    quotation.otherServiceDescription =
      validatedAdditional.items.length > 0
        ? validatedAdditional.items.map((a) => a.serviceName).join('; ')
        : otherServiceDescription !== undefined
          ? String(otherServiceDescription).trim()
          : undefined;
    quotation.totalServiceCharges = totalServiceCharges;
    if (validUntil !== undefined) quotation.validUntil = String(validUntil).trim();
    if (serviceSchedule !== undefined) quotation.serviceSchedule = String(serviceSchedule).trim();
    if (termsAndNotes !== undefined) quotation.termsAndNotes = String(termsAndNotes).trim();
    quotation.status = 'SENT';
    quotation.buyerResponseNote = undefined;
    quotation.respondedAt = undefined;
    quotation.updatedAt = now;

    const inquiry = store.inquiries.find((i) => i.id === quotation.inquiryId);
    if (inquiry) {
      inquiry.updatedAt = now;
      inquiry.timeline.push({
        id: `tl-${Date.now()}`,
        status: inquiry.status,
        actorName: `${actor.name} (Coordinator)`,
        actorRole: 'COORDINATOR',
        note: `Revised Service Quotation ${quotation.id} (Updated Total: ₱${totalServiceCharges.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}).`,
        createdAt: now,
      });
    }

    saveStore(store);
    res.json({ quotation, inquiry });
  });

  app.post('/api/quotations/:id/respond', (req, res) => {
    const { id } = req.params;
    const { buyerId, decision, note } = req.body ?? {};

    const allowedDecisions: QuotationStatus[] = ['ACCEPTED', 'CHANGES_REQUESTED', 'DECLINED'];
    if (!allowedDecisions.includes(decision)) {
      res.status(400).json({ error: 'Invalid quotation response decision.' });
      return;
    }

    const quotation = store.quotations.find((q) => q.id === id);
    if (!quotation) {
      res.status(404).json({ error: 'Service quotation not found.' });
      return;
    }

    const buyer = store.users.find((u) => u.id === buyerId);
    if (!buyer || buyer.role !== 'BUYER' || (buyer.status ?? 'ACTIVE') === 'INACTIVE') {
      res.status(403).json({ error: 'Only the active Buyer account can respond to this quotation.' });
      return;
    }

    if (quotation.buyerId !== buyer.id) {
      res.status(403).json({ error: 'You can only respond to quotations issued for your own inquiries.' });
      return;
    }

    if (decision === 'CHANGES_REQUESTED' && (!note || !String(note).trim())) {
      res.status(400).json({
        error: 'Please enter a short note describing the changes you are requesting.',
      });
      return;
    }

    const now = new Date().toISOString();
    const cleanNote = note ? String(note).trim() : '';

    quotation.status = decision;
    quotation.buyerResponseNote = cleanNote || undefined;
    quotation.respondedAt = now;
    quotation.updatedAt = now;

    if (decision === 'ACCEPTED' && Array.isArray(quotation.additionalServices)) {
      quotation.additionalServices = quotation.additionalServices.map((item) => ({
        ...item,
        buyerApproved: true,
        approvedAt: now,
      }));
    }

    const inquiry = store.inquiries.find((i) => i.id === quotation.inquiryId);
    if (inquiry) {
      inquiry.updatedAt = now;
      const actionLabel =
        decision === 'ACCEPTED'
          ? 'accepted'
          : decision === 'CHANGES_REQUESTED'
            ? 'requested changes on'
            : 'declined';
      inquiry.timeline.push({
        id: `tl-${Date.now()}`,
        status: inquiry.status,
        actorName: `${buyer.name} (${buyer.organization})`,
        actorRole: 'BUYER',
        note: `Buyer ${actionLabel} Service Quotation ${quotation.id}${cleanNote ? `: ${cleanNote}` : '.'}`,
        createdAt: now,
      });
    }

    const linkedService = quotation.linkedServiceId
      ? store.services.find((s) => s.id === quotation.linkedServiceId)
      : undefined;
    if (linkedService) {
      if (decision === 'ACCEPTED') {
        if (Array.isArray(quotation.additionalServices)) {
          linkedService.additionalServices = quotation.additionalServices;
          linkedService.otherAgreedCharges = quotation.otherServiceCosts;
        }
        if (
          linkedService.status === 'AWAITING_BUYER_APPROVAL' ||
          linkedService.status === 'FOR_COORDINATION'
        ) {
          linkedService.status = 'CONFIRMED';
        }
      } else if (decision === 'CHANGES_REQUESTED') {
        linkedService.status = 'AWAITING_BUYER_APPROVAL';
        linkedService.buyerResponseNote = cleanNote || undefined;
        linkedService.buyerRespondedAt = now;
      } else if (decision === 'DECLINED') {
        linkedService.status = 'CANCELLED';
        linkedService.buyerResponseNote = cleanNote || undefined;
        linkedService.buyerRespondedAt = now;
      }
      linkedService.updatedAt = now;
    }

    saveStore(store);
    res.json({ quotation, inquiry });
  });

  // Biomass Service Orders (Coordinator sees all + internal costs; Buyer sees own sanitized orders; blocked from LGU/Admin)
  app.get('/api/services', (req, res) => {
    const role = String(req.query.role || 'COORDINATOR').toUpperCase();
    const actorId = req.query.actorId ? String(req.query.actorId) : '';
    const buyerId = req.query.buyerId ? String(req.query.buyerId) : '';

    if (role === 'LGU' || role === 'ADMIN') {
      res.status(403).json({
        error: 'Biomass Service Orders are restricted to the participating Buyer and Cooperative Coordinator.',
      });
      return;
    }

    if (role === 'BUYER') {
      const buyer = store.users.find((u) => u.id === (buyerId || actorId));
      if (!buyer || buyer.role !== 'BUYER' || (buyer.status ?? 'ACTIVE') === 'INACTIVE') {
        res.status(403).json({
          error: 'Only active Buyer accounts can view their own Biomass Service Orders.',
        });
        return;
      }
      const buyerOrders = store.services
        .filter((s) => s.buyerId === buyer.id)
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
        .map(sanitizeServiceForBuyer);
      res.json({ services: buyerOrders });
      return;
    }

    const actor = store.users.find((u) => u.id === actorId);
    if (!actor || actor.role !== 'COORDINATOR') {
      res.status(403).json({
        error: 'Cooperative Service Orders and internal costs are restricted to Cooperative Coordinators.',
      });
      return;
    }
    const sorted = [...store.services].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    res.json({ services: sorted });
  });

  app.post('/api/services', (req, res) => {
    const {
      actorId,
      buyerOrganization,
      buyerName,
      buyerId,
      relatedInquiryId,
      linkedQuotationId,
      biomassType,
      biomassSources,
      quantity,
      unit,
      serviceTypes,
      preferredServiceDate,
      serviceLocation,
      additionalRequirements,
      hubUsed,
      selectedHubId,
      selectedHubName,
      selectedHubAddress,
      hubOwnershipType,
      hubStorageRatePerMtPerDay,
      receivingMethod: reqReceivingMethod,
      deliveryBarangayCity,
      preferredDeliveryDate,
      pickupInstructions,
      warehouseProvider,
      rentedStorageSpace,
      storageDays,
      equipmentProvider,
      equipmentRequired,
      personnelAssigned,
      pickupLocations,
      deliveryDestination,
      pickupPointCount,
      vehicleTypeCapacity,
      requiredTrips,
      collectionScheduleDetails,
      actualQuantityCollected,
      collectionTransportCost,
      collectionVehicle,
      collectionTrips,
      collectionSequence,
      collectionProvider,
      finalDeliveryCost,
      deliveryVehicle,
      deliveryTrips,
      sourceCollectionBreakdown,
      coordinationNotes,
      biomassPurchasePrice,
      agreedServiceFee,
      aggregationHandlingFee,
      storageServiceFee,
      transportationQuotation,
      additionalServices,
      otherAgreedCharges,
      warehouseRentalExpense,
      storageCoordinationExpense,
      equipmentRentalExpense,
      transportationExpense,
      laborHandlingExpense,
      otherExpenses,
      paymentArrangementNote,
      status: requestedStatus,
    } = req.body ?? {};

    const actor = store.users.find((u) => u.id === actorId);
    if (!actor || actor.role !== 'COORDINATOR') {
      res.status(403).json({ error: 'Only Cooperative Coordinators can create service orders.' });
      return;
    }

    if (
      !buyerOrganization ||
      !biomassType ||
      !serviceLocation ||
      !Array.isArray(serviceTypes) ||
      serviceTypes.length === 0
    ) {
      res.status(400).json({
        error: 'Buyer organization, biomass type, service location, and at least one service type are required.',
      });
      return;
    }

    const hasStorage = serviceTypes.includes('Temporary Biomass Storage');
    const hasTransport = serviceTypes.includes('Transportation Coordination');
    const linkedQ = linkedQuotationId
      ? store.quotations.find((q) => q.id === String(linkedQuotationId).trim())
      : undefined;

    if (
      Number(otherAgreedCharges || 0) > 0 &&
      (!Array.isArray(additionalServices) || additionalServices.length === 0)
    ) {
      res.status(400).json({
        error:
          'Vague "Other Agreed Charges" are not permitted. Provide structured additional services with service name, justification, quantity, calculation basis, and unit price.',
      });
      return;
    }

    const validatedAdditional = validateAdditionalServicesInput(
      additionalServices ?? (linkedQ?.additionalServices ?? []),
      linkedQ?.status === 'ACCEPTED' ? linkedQ.additionalServices ?? [] : []
    );
    if (validatedAdditional.ok === false) {
      res.status(400).json({ error: validatedAdditional.error });
      return;
    }
    const hasUnapprovedAdditional = validatedAdditional.items.some((a) => !a.buyerApproved);

    const allowedInitial: ServiceCoordinationStatus[] = [
      'AWAITING_BUYER_APPROVAL',
      'CONFIRMED',
      'SCHEDULED',
      'IN_PROGRESS',
      'READY_FOR_PICKUP_OR_DELIVERY',
    ];
    if (
      hasUnapprovedAdditional &&
      requestedStatus &&
      requestedStatus !== 'AWAITING_BUYER_APPROVAL'
    ) {
      res.status(400).json({
        error:
          'Additional services require buyer approval before confirming or scheduling this service order.',
      });
      return;
    }

    const initialStatus: ServiceCoordinationStatus = hasUnapprovedAdditional
      ? 'AWAITING_BUYER_APPROVAL'
      : requestedStatus && allowedInitial.includes(requestedStatus)
        ? requestedStatus
        : linkedQ?.status === 'ACCEPTED'
          ? 'CONFIRMED'
          : 'AWAITING_BUYER_APPROVAL';

    const linkedInq = relatedInquiryId
      ? store.inquiries.find((i) => i.id === String(relatedInquiryId).trim())
      : undefined;

    const matchedHub =
      (selectedHubId && (store.hubs || []).find((h) => h.id === String(selectedHubId))) ||
      (linkedQ?.selectedHubId && (store.hubs || []).find((h) => h.id === linkedQ.selectedHubId)) ||
      (linkedInq?.requestedServices?.selectedHubId &&
        (store.hubs || []).find((h) => h.id === linkedInq.requestedServices?.selectedHubId)) ||
      (hubUsed &&
        (store.hubs || []).find((h) => h.name.toLowerCase() === String(hubUsed).trim().toLowerCase())) ||
      (store.hubs || [])[0];

    const resolvedHubName =
      (selectedHubName && String(selectedHubName).trim()) ||
      matchedHub?.name ||
      (hubUsed && String(hubUsed).trim()) ||
      'Butuan Central Biomass Hub';
    const resolvedHubAddress =
      (selectedHubAddress && String(selectedHubAddress).trim()) ||
      matchedHub?.address ||
      'Brgy. Libertad, Butuan City';
    const resolvedHubOwnership: HubOwnershipType =
      hubOwnershipType === 'COOPERATIVE_OWNED' || hubOwnershipType === 'PARTNER_RENTED'
        ? hubOwnershipType
        : matchedHub?.ownershipType || 'COOPERATIVE_OWNED';
    const resolvedHubRate =
      hubStorageRatePerMtPerDay !== undefined && Number.isFinite(Number(hubStorageRatePerMtPerDay))
        ? Math.max(0, Number(hubStorageRatePerMtPerDay))
        : matchedHub?.storageRatePerMtPerDay ?? STORAGE_COORDINATION_RATE_PER_MT_PER_DAY;

    const resolvedReceivingMethod: ReceivingMethod =
      reqReceivingMethod === 'COOPERATIVE_DELIVERY'
        ? 'COOPERATIVE_DELIVERY'
        : reqReceivingMethod === 'BUYER_PICKUP'
          ? 'BUYER_PICKUP'
          : linkedQ?.receivingMethod ||
            linkedInq?.requestedServices?.receivingMethod ||
            (hasTransport && deliveryDestination ? 'COOPERATIVE_DELIVERY' : 'BUYER_PICKUP');

    const resolvedBiomassPrice =
      biomassPurchasePrice !== undefined
        ? Math.max(0, Number(biomassPurchasePrice) || 0)
        : linkedInq?.pricingEstimate?.biomassSubtotalConfirmed ?? 0;

    const cleanAggFee =
      aggregationHandlingFee !== undefined ? Math.max(0, Number(aggregationHandlingFee) || 0) : 0;
    const cleanStorageFee = hasStorage
      ? Math.max(0, Number(storageServiceFee ?? 0) || 0)
      : 0;

    const hasLegs = collectionTransportCost !== undefined || finalDeliveryCost !== undefined;
    const cleanCollectionTransport = hasLegs ? Math.max(0, Number(collectionTransportCost) || 0) : undefined;
    const cleanFinalDelivery =
      resolvedReceivingMethod === 'BUYER_PICKUP'
        ? 0
        : hasLegs
          ? Math.max(0, Number(finalDeliveryCost) || 0)
          : undefined;

    const cleanTransportFee = computeCombinedTransportationTotal({
      receivingMethod: resolvedReceivingMethod,
      collectionTransportCost: cleanCollectionTransport,
      finalDeliveryCost: cleanFinalDelivery,
      fallbackTotal: hasTransport || (cleanCollectionTransport ?? 0) > 0
        ? Math.max(0, Number(transportationQuotation ?? 0) || 0)
        : 0,
    });

    const cleanOtherCharges = validatedAdditional.total;
    const computedServiceTotal = Number(
      (cleanAggFee + cleanStorageFee + cleanTransportFee + cleanOtherCharges).toFixed(2)
    );
    const finalServiceFee =
      agreedServiceFee !== undefined && Number(agreedServiceFee) > 0
        ? Math.max(0, Number(agreedServiceFee))
        : computedServiceTotal;

    const now = new Date().toISOString();
    const newService: ServiceCoordinationRecord = {
      id: `SRV-${store.nextServiceNumber++}`,
      buyerId: buyerId ? String(buyerId) : linkedInq?.buyerId,
      buyerOrganization: String(buyerOrganization).trim(),
      buyerName: buyerName ? String(buyerName).trim() : linkedInq?.buyerName,
      relatedInquiryId: relatedInquiryId ? String(relatedInquiryId).trim() : undefined,
      linkedQuotationId: linkedQuotationId ? String(linkedQuotationId).trim() : undefined,
      biomassType: String(biomassType).trim(),
      biomassSources: (biomassSources && String(biomassSources).trim()) || 'To be assigned',
      quantity: Number(quantity) || 0,
      unit: (unit && String(unit)) || 'Metric Tons (MT)',
      serviceTypes,
      preferredServiceDate: preferredServiceDate ? String(preferredServiceDate) : undefined,
      serviceLocation: String(serviceLocation).trim(),
      additionalRequirements: additionalRequirements ? String(additionalRequirements).trim() : undefined,
      hubUsed: resolvedHubName,
      selectedHubId: matchedHub?.id || (selectedHubId ? String(selectedHubId) : undefined),
      selectedHubName: resolvedHubName,
      selectedHubAddress: resolvedHubAddress,
      hubOwnershipType: resolvedHubOwnership,
      hubStorageRatePerMtPerDay: resolvedHubRate,
      receivingMethod: resolvedReceivingMethod,
      deliveryBarangayCity:
        resolvedReceivingMethod === 'COOPERATIVE_DELIVERY'
          ? (deliveryBarangayCity && String(deliveryBarangayCity).trim()) || linkedQ?.deliveryBarangayCity || linkedInq?.requestedServices?.deliveryBarangayCity
          : undefined,
      preferredDeliveryDate:
        resolvedReceivingMethod === 'COOPERATIVE_DELIVERY'
          ? (preferredDeliveryDate && String(preferredDeliveryDate).trim()) || linkedQ?.preferredDeliveryDate || linkedInq?.requestedServices?.preferredDeliveryDate
          : undefined,
      pickupInstructions:
        (pickupInstructions && String(pickupInstructions).trim()) || matchedHub?.pickupInstructions,
      warehouseProvider: hasStorage && warehouseProvider ? String(warehouseProvider).trim() : undefined,
      rentedStorageSpace: hasStorage && rentedStorageSpace ? String(rentedStorageSpace).trim() : undefined,
      storageDays: hasStorage && storageDays !== undefined ? Math.max(0, Number(storageDays) || 0) : undefined,
      equipmentProvider: (hasTransport || (cleanCollectionTransport ?? 0) > 0) && equipmentProvider ? String(equipmentProvider).trim() : undefined,
      equipmentRequired: equipmentRequired ? String(equipmentRequired).trim() : undefined,
      personnelAssigned: personnelAssigned ? String(personnelAssigned).trim() : undefined,
      pickupLocations: pickupLocations ? String(pickupLocations).trim() : undefined,
      deliveryDestination:
        resolvedReceivingMethod === 'BUYER_PICKUP'
          ? (deliveryDestination && String(deliveryDestination).trim()) || `${resolvedHubName} — Buyer Pickup`
          : (deliveryDestination && String(deliveryDestination).trim()) || linkedQ?.deliveryDestination || linkedInq?.requestedServices?.deliveryDestination,
      pickupPointCount: pickupPointCount !== undefined ? Math.max(1, Number(pickupPointCount) || 1) : 1,
      vehicleTypeCapacity:
        (hasTransport || (cleanCollectionTransport ?? 0) > 0) && vehicleTypeCapacity
          ? String(vehicleTypeCapacity).trim()
          : undefined,
      requiredTrips:
        (hasTransport || (cleanCollectionTransport ?? 0) > 0) && requiredTrips !== undefined
          ? Math.max(1, Number(requiredTrips) || 1)
          : undefined,
      collectionScheduleDetails: collectionScheduleDetails ? String(collectionScheduleDetails).trim() : undefined,
      actualQuantityCollected: actualQuantityCollected !== undefined ? Math.max(0, Number(actualQuantityCollected) || 0) : undefined,
      collectionTransportCost: cleanCollectionTransport,
      collectionVehicle: collectionVehicle ? String(collectionVehicle).trim() : undefined,
      collectionTrips: collectionTrips !== undefined ? Math.max(1, Number(collectionTrips) || 1) : undefined,
      collectionSequence: collectionSequence ? String(collectionSequence).trim() : undefined,
      collectionProvider: collectionProvider ? String(collectionProvider).trim() : undefined,
      finalDeliveryCost: cleanFinalDelivery,
      deliveryVehicle:
        resolvedReceivingMethod === 'COOPERATIVE_DELIVERY' && deliveryVehicle
          ? String(deliveryVehicle).trim()
          : undefined,
      deliveryTrips:
        resolvedReceivingMethod === 'COOPERATIVE_DELIVERY' && deliveryTrips !== undefined
          ? Math.max(1, Number(deliveryTrips) || 1)
          : undefined,
      sourceCollectionBreakdown: Array.isArray(sourceCollectionBreakdown) ? sourceCollectionBreakdown : undefined,
      coordinationNotes: coordinationNotes ? String(coordinationNotes).trim() : undefined,
      biomassPurchasePrice: resolvedBiomassPrice,
      agreedServiceFee: finalServiceFee,
      aggregationHandlingFee: cleanAggFee,
      storageServiceFee: cleanStorageFee,
      transportationQuotation: cleanTransportFee,
      additionalServices: validatedAdditional.items,
      otherAgreedCharges: cleanOtherCharges,
      paymentStatus: 'UNPAID',
      warehouseRentalExpense: Math.max(0, Number(warehouseRentalExpense) || 0),
      storageCoordinationExpense:
        storageCoordinationExpense !== undefined
          ? Math.max(0, Number(storageCoordinationExpense) || 0)
          : 0,
      equipmentRentalExpense: Math.max(0, Number(equipmentRentalExpense) || 0),
      transportationExpense: Math.max(0, Number(transportationExpense) || 0),
      laborHandlingExpense: Math.max(0, Number(laborHandlingExpense) || 0),
      otherExpenses: Math.max(0, Number(otherExpenses) || 0),
      paymentArrangementNote: paymentArrangementNote ? String(paymentArrangementNote).trim() : undefined,
      status: initialStatus,
      createdAt: now,
      updatedAt: now,
      isDemo: true,
    };

    if (linkedQ) {
      linkedQ.linkedServiceId = newService.id;
      linkedQ.updatedAt = now;
    }

    store.services.unshift(newService);
    saveStore(store);
    res.status(201).json({ service: newService });
  });

  app.patch('/api/services/:id', (req, res) => {
    const { id } = req.params;
    const { actorId, status, serviceTypes, ...updates } = req.body ?? {};
    const allowed: ServiceCoordinationStatus[] = [
      'AWAITING_BUYER_APPROVAL',
      'FOR_COORDINATION',
      'CONFIRMED',
      'SCHEDULED',
      'IN_PROGRESS',
      'READY_FOR_PICKUP_OR_DELIVERY',
      'COMPLETED',
      'CANCELLED',
    ];

    const actor = store.users.find((u) => u.id === actorId);
    if (!actor || actor.role !== 'COORDINATOR') {
      res.status(403).json({ error: 'Only Cooperative Coordinators can update service orders.' });
      return;
    }

    const service = store.services.find((s) => s.id === id);
    if (!service) {
      res.status(404).json({ error: 'Service order not found.' });
      return;
    }

    if (
      updates.additionalServices === undefined &&
      updates.otherAgreedCharges !== undefined &&
      Number(updates.otherAgreedCharges) > 0
    ) {
      res.status(400).json({
        error:
          'Vague "Other Agreed Charges" are not permitted. Provide structured additional services with service name, justification, quantity, calculation basis, and unit price.',
      });
      return;
    }

    let nextAdditionalServices = service.additionalServices ?? [];
    if (updates.additionalServices !== undefined) {
      const linkedQ = service.linkedQuotationId
        ? store.quotations.find((q) => q.id === service.linkedQuotationId)
        : undefined;
      const existingApproved = [
        ...(service.additionalServices ?? []).filter((a) => a.buyerApproved),
        ...(linkedQ?.status === 'ACCEPTED' ? linkedQ.additionalServices ?? [] : []),
      ];
      const validated = validateAdditionalServicesInput(
        updates.additionalServices,
        existingApproved
      );
      if (validated.ok === false) {
        res.status(400).json({ error: validated.error });
        return;
      }
      nextAdditionalServices = validated.items;
    }

    const hasUnapprovedAdditional = nextAdditionalServices.some((a) => !a.buyerApproved);
    const confirmationStatuses: ServiceCoordinationStatus[] = [
      'CONFIRMED',
      'SCHEDULED',
      'IN_PROGRESS',
      'READY_FOR_PICKUP_OR_DELIVERY',
      'COMPLETED',
    ];
    if (hasUnapprovedAdditional && status && confirmationStatuses.includes(status)) {
      res.status(400).json({
        error:
          'Additional charges must be approved by the buyer before confirming, scheduling, or completing this service order.',
      });
      return;
    }

    if (updates.additionalServices !== undefined) {
      service.additionalServices = nextAdditionalServices;
      service.otherAgreedCharges = Number(
        nextAdditionalServices.reduce((sum, a) => sum + a.totalAmount, 0).toFixed(2)
      );
      if (hasUnapprovedAdditional) {
        service.status = 'AWAITING_BUYER_APPROVAL';
      }
    }

    if (!hasUnapprovedAdditional && status && allowed.includes(status)) {
      service.status = status;
    } else if (status === 'AWAITING_BUYER_APPROVAL' || status === 'CANCELLED') {
      service.status = status;
    }

    if (Array.isArray(serviceTypes) && serviceTypes.length > 0) {
      service.serviceTypes = serviceTypes;
    }

    if (updates.receivingMethod === 'BUYER_PICKUP' || updates.receivingMethod === 'COOPERATIVE_DELIVERY') {
      service.receivingMethod = updates.receivingMethod;
    }

    if (updates.selectedHubId) {
      const matchedHub = (store.hubs || []).find((h) => h.id === String(updates.selectedHubId));
      if (matchedHub) {
        service.selectedHubId = matchedHub.id;
        service.selectedHubName = matchedHub.name;
        service.selectedHubAddress = matchedHub.address;
        service.hubUsed = matchedHub.name;
        service.hubOwnershipType = matchedHub.ownershipType;
        service.hubStorageRatePerMtPerDay = matchedHub.storageRatePerMtPerDay;
        if (updates.pickupInstructions === undefined) {
          service.pickupInstructions = matchedHub.pickupInstructions;
        }
      }
    }

    const numericFields = [
      'biomassPurchasePrice',
      'agreedServiceFee',
      'aggregationHandlingFee',
      'storageServiceFee',
      'transportationQuotation',
      'collectionTransportCost',
      'collectionTrips',
      'finalDeliveryCost',
      'deliveryTrips',
      'hubStorageRatePerMtPerDay',
      'warehouseRentalExpense',
      'storageCoordinationExpense',
      'equipmentRentalExpense',
      'transportationExpense',
      'laborHandlingExpense',
      'otherExpenses',
      'storageDays',
      'pickupPointCount',
      'requiredTrips',
      'actualQuantityCollected',
    ] as const;

    numericFields.forEach((field) => {
      if (updates[field] !== undefined) {
        (service as unknown as Record<string, unknown>)[field] = Math.max(0, Number(updates[field]) || 0);
      }
    });

    if (service.receivingMethod === 'BUYER_PICKUP') {
      service.finalDeliveryCost = 0;
    }

    if (
      updates.collectionTransportCost !== undefined ||
      updates.finalDeliveryCost !== undefined ||
      updates.receivingMethod !== undefined
    ) {
      if (
        service.collectionTransportCost !== undefined ||
        service.finalDeliveryCost !== undefined
      ) {
        service.transportationQuotation = computeCombinedTransportationTotal({
          receivingMethod: service.receivingMethod,
          collectionTransportCost: service.collectionTransportCost,
          finalDeliveryCost: service.finalDeliveryCost,
          fallbackTotal: service.transportationQuotation,
        });
      }
    }

    if (
      updates.agreedServiceFee === undefined &&
      (updates.aggregationHandlingFee !== undefined ||
        updates.storageServiceFee !== undefined ||
        updates.transportationQuotation !== undefined ||
        updates.collectionTransportCost !== undefined ||
        updates.finalDeliveryCost !== undefined ||
        updates.additionalServices !== undefined)
    ) {
      service.agreedServiceFee = Number(
        (
          (service.aggregationHandlingFee || 0) +
          (service.storageServiceFee || 0) +
          (service.transportationQuotation || 0) +
          (service.otherAgreedCharges || 0)
        ).toFixed(2)
      );
    }

    const stringFields = [
      'hubUsed',
      'selectedHubName',
      'selectedHubAddress',
      'deliveryBarangayCity',
      'preferredDeliveryDate',
      'pickupInstructions',
      'collectionVehicle',
      'collectionSequence',
      'collectionProvider',
      'deliveryVehicle',
      'warehouseProvider',
      'rentedStorageSpace',
      'equipmentProvider',
      'equipmentRequired',
      'personnelAssigned',
      'pickupLocations',
      'deliveryDestination',
      'vehicleTypeCapacity',
      'collectionScheduleDetails',
      'coordinationNotes',
      'paymentArrangementNote',
      'preferredServiceDate',
      'serviceLocation',
      'biomassSources',
    ] as const;

    stringFields.forEach((field) => {
      if (updates[field] !== undefined) {
        (service as unknown as Record<string, unknown>)[field] = String(updates[field]).trim();
      }
    });

    if (Array.isArray(updates.sourceCollectionBreakdown)) {
      service.sourceCollectionBreakdown = updates.sourceCollectionBreakdown;
    }

    service.updatedAt = new Date().toISOString();
    saveStore(store);
    res.json({ service });
  });

  app.post('/api/services/:id/respond', (req, res) => {
    const { id } = req.params;
    const { buyerId, decision, note } = req.body ?? {};
    const allowedDecisions: QuotationStatus[] = ['ACCEPTED', 'CHANGES_REQUESTED', 'DECLINED'];
    if (!allowedDecisions.includes(decision)) {
      res.status(400).json({ error: 'Invalid service order response decision.' });
      return;
    }

    const service = store.services.find((s) => s.id === id);
    if (!service) {
      res.status(404).json({ error: 'Service order not found.' });
      return;
    }

    const buyer = store.users.find((u) => u.id === buyerId);
    if (!buyer || buyer.role !== 'BUYER' || (buyer.status ?? 'ACTIVE') === 'INACTIVE') {
      res.status(403).json({ error: 'Only an active Buyer account can respond to this service order.' });
      return;
    }

    if (service.buyerId !== buyer.id) {
      res.status(403).json({ error: 'You can only respond to your own Biomass Service Orders.' });
      return;
    }

    if (service.status !== 'AWAITING_BUYER_APPROVAL' && service.status !== 'FOR_COORDINATION') {
      res.status(409).json({
        error: 'Only service orders awaiting buyer approval can be updated here.',
      });
      return;
    }

    const cleanNote = note ? String(note).trim() : '';
    if (decision === 'CHANGES_REQUESTED' && !cleanNote) {
      res.status(400).json({
        error: 'Please enter a short note describing the requested adjustments.',
      });
      return;
    }

    const now = new Date().toISOString();
    service.buyerResponseNote = cleanNote || undefined;
    service.buyerRespondedAt = now;
    service.status =
      decision === 'ACCEPTED'
        ? 'CONFIRMED'
        : decision === 'CHANGES_REQUESTED'
          ? 'AWAITING_BUYER_APPROVAL'
          : 'CANCELLED';
    if (decision === 'ACCEPTED' && Array.isArray(service.additionalServices)) {
      service.additionalServices = service.additionalServices.map((item) => ({
        ...item,
        buyerApproved: true,
        approvedAt: now,
      }));
    }
    service.updatedAt = now;

    const linkedQuotation = service.linkedQuotationId
      ? store.quotations.find((q) => q.id === service.linkedQuotationId)
      : undefined;
    if (linkedQuotation) {
      linkedQuotation.status = decision;
      linkedQuotation.buyerResponseNote = cleanNote || undefined;
      linkedQuotation.respondedAt = now;
      if (decision === 'ACCEPTED' && Array.isArray(service.additionalServices)) {
        linkedQuotation.additionalServices = service.additionalServices;
      }
      linkedQuotation.updatedAt = now;
    }

    const inquiry = service.relatedInquiryId
      ? store.inquiries.find((i) => i.id === service.relatedInquiryId)
      : undefined;
    if (inquiry) {
      const actionLabel =
        decision === 'ACCEPTED'
          ? 'confirmed'
          : decision === 'CHANGES_REQUESTED'
            ? 'requested adjustments on'
            : 'declined';
      inquiry.updatedAt = now;
      inquiry.timeline.push({
        id: `tl-${Date.now()}`,
        status: inquiry.status,
        actorName: `${buyer.name} (${buyer.organization})`,
        actorRole: 'BUYER',
        note: `Buyer ${actionLabel} Service Order ${service.id}${cleanNote ? `: ${cleanNote}` : '.'}`,
        createdAt: now,
      });
    }

    saveStore(store);
    res.json({
      service: sanitizeServiceForBuyer(service),
      quotation: linkedQuotation,
      inquiry,
    });
  });

  app.post('/api/services/:id/payment', (req, res) => {
    const { id } = req.params;
    const { actorId, paymentDate, paymentReference, paymentMethodNote, officialReceiptAuthorized } =
      req.body ?? {};

    const actor = store.users.find((u) => u.id === actorId);
    if (!actor || actor.role !== 'COORDINATOR' || (actor.status ?? 'ACTIVE') === 'INACTIVE') {
      res.status(403).json({ error: 'Only active Cooperative Coordinators can record offline payments.' });
      return;
    }

    const service = store.services.find((s) => s.id === id);
    if (!service) {
      res.status(404).json({ error: 'Service order not found.' });
      return;
    }

    if (
      service.status === 'AWAITING_BUYER_APPROVAL' ||
      service.status === 'FOR_COORDINATION' ||
      service.status === 'CANCELLED'
    ) {
      res.status(409).json({
        error: 'Buyer confirmation is required before recording payment for this service order.',
      });
      return;
    }

    const cleanDate = String(paymentDate ?? '').trim();
    const cleanRef = String(paymentReference ?? '').trim();
    if (!cleanDate) {
      res.status(400).json({ error: 'Payment date is required.' });
      return;
    }
    if (!cleanRef) {
      res.status(400).json({ error: 'Transaction or receipt reference is required.' });
      return;
    }

    const now = new Date().toISOString();
    service.paymentStatus = 'PAID';
    service.paymentDate = cleanDate;
    service.paymentReference = cleanRef;
    service.paymentMethodNote = paymentMethodNote ? String(paymentMethodNote).trim() : undefined;
    service.paymentRecordedBy = actor.name;
    service.officialReceiptAuthorized = Boolean(officialReceiptAuthorized);
    service.updatedAt = now;

    saveStore(store);
    res.json({ service });
  });

  // Customized Biomass Report Requests
  app.get('/api/reports', (req, res) => {
    const buyerId = req.query.buyerId ? String(req.query.buyerId) : null;
    const role = String(req.query.role || 'BUYER').toUpperCase();

    if (role === 'COORDINATOR') {
      const sorted = [...store.reportRequests]
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
        .map((r) => enrichReportWithSnapshotRecords(r, store.records));
      res.json({ reports: sorted });
      return;
    }

    if (!buyerId) {
      res.status(400).json({ error: 'buyerId is required to fetch report requests.' });
      return;
    }

    const requester = store.users.find((u) => u.id === buyerId);
    if (role === 'LGU' && requester && requester.role !== 'LGU') {
      res.status(403).json({ error: 'Access restricted to your own institutional requests.' });
      return;
    }

    const filtered = store.reportRequests
      .filter((r) => r.buyerId === buyerId)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .map((r) => {
        const sanitized = sanitizeReportForRequester(r);
        return sanitized.preparedReport
          ? enrichReportWithSnapshotRecords(sanitized, store.records)
          : sanitized;
      });

    res.json({ reports: filtered });
  });

  app.post('/api/reports', (req, res) => {
    const {
      buyerId,
      organizationName,
      contactPerson,
      contactEmail,
      customerProfile,
      purpose,
      preferredLocation,
      biomassTypes,
      requiredQuantity,
      requiredUnit,
      reportingPeriod,
      requestedContents,
      additionalInstructions,
      reportPackage,
      packageBasePrice,
      hasOutOfScopeRequest,
    } = req.body ?? {};

    if (
      !buyerId ||
      !organizationName ||
      !contactPerson ||
      !purpose ||
      !preferredLocation ||
      !reportingPeriod ||
      !Array.isArray(biomassTypes) ||
      biomassTypes.length === 0
    ) {
      res.status(400).json({
        error: 'Please fill in all required report fields and select at least one biomass type.',
      });
      return;
    }

    const buyer = store.users.find((u) => u.id === buyerId);
    if (!buyer) {
      res.status(404).json({ error: 'Buyer account not found.' });
      return;
    }

    const parsedQty =
      requiredQuantity !== undefined && requiredQuantity !== null && requiredQuantity !== ''
        ? Number(requiredQuantity)
        : undefined;
    if (parsedQty !== undefined && (!Number.isFinite(parsedQty) || parsedQty <= 0)) {
      res.status(400).json({ error: 'Required biomass quantity must be a positive number.' });
      return;
    }
    const cleanUnit = parsedQty !== undefined ? String(requiredUnit || 'Metric Tons (MT)').trim() : undefined;

    const now = new Date().toISOString();
    const reportId = `RPT-${store.nextReportNumber++}`;
    const requesterRole: 'BUYER' | 'LGU' = buyer.role === 'LGU' ? 'LGU' : 'BUYER';
    const cleanBasePrice =
      packageBasePrice !== undefined && packageBasePrice !== null && Number.isFinite(Number(packageBasePrice))
        ? Math.max(0, Number(packageBasePrice))
        : reportPackage && reportPackage in REPORT_PACKAGE_PRICES
        ? REPORT_PACKAGE_PRICES[String(reportPackage)]
        : undefined;

    const newReport: ReportRequest = {
      id: reportId,
      buyerId: buyer.id,
      buyerName: buyer.name,
      organizationName: String(organizationName).trim(),
      contactPerson: String(contactPerson).trim(),
      contactEmail: contactEmail ? String(contactEmail).trim() : buyer.email,
      customerProfile: customerProfile ? String(customerProfile).trim() : 'Institutional Buyer',
      purpose: String(purpose).trim(),
      preferredLocation: String(preferredLocation).trim(),
      biomassTypes: biomassTypes.map((t: unknown) => String(t)),
      requiredQuantity: parsedQty,
      requiredUnit: cleanUnit,
      reportingPeriod: String(reportingPeriod).trim(),
      requestedContents: Array.isArray(requestedContents)
        ? requestedContents.map((c: unknown) => String(c))
        : [],
      additionalInstructions: additionalInstructions ? String(additionalInstructions).trim() : undefined,
      reportPackage: reportPackage || undefined,
      packageBasePrice: cleanBasePrice,
      hasOutOfScopeRequest: Boolean(hasOutOfScopeRequest),
      status: 'SUBMITTED',
      communicationLog: [
        {
          id: `rpt-log-${Date.now()}`,
          actorName: buyer.name,
          actorRole: requesterRole,
          note:
            parsedQty !== undefined
              ? `Submitted free report request for ${parsedQty} ${cleanUnit} of ${biomassTypes.join(', ')} (${String(preferredLocation).trim()}).`
              : `Submitted free report request for ${biomassTypes.join(', ')} (${String(preferredLocation).trim()}).`,
          statusAtTime: 'SUBMITTED',
          createdAt: now,
        },
      ],
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    };

    store.reportRequests.unshift(newReport);
    saveStore(store);
    res.status(201).json({ report: sanitizeReportForRequester(newReport) });
  });

  app.patch('/api/reports/:id', (req, res) => {
    const { id } = req.params;
    const {
      actorId,
      status,
      cooperativeNotes,
      pricingBasis,
      proposedFeeNote,
      agreedFeeAmount,
      extraScopeFee,
      reportPreparationExpense,
      preparedReport,
    } = req.body ?? {};
    const allowed: ReportRequestStatus[] = [
      'SUBMITTED',
      'UNDER_REVIEW',
      'NEEDS_CLARIFICATION',
      'QUOTED',
      'IN_PREPARATION',
      'READY_FOR_RELEASE',
      'READY',
      'RELEASED',
      'CLOSED',
    ];

    const actor = store.users.find((u) => u.id === actorId);
    if (!actor || actor.role !== 'COORDINATOR') {
      res.status(403).json({ error: 'Only a Cooperative Coordinator can update report requests.' });
      return;
    }

    const report = store.reportRequests.find((r) => r.id === id);
    if (!report) {
      res.status(404).json({ error: 'Report request not found.' });
      return;
    }

    const prevStatus = report.status;
    const prevNotes = report.cooperativeNotes || '';
    const prevFeeNote = report.proposedFeeNote || '';

    if (status && allowed.includes(status)) {
      report.status = status;
    }
    if (cooperativeNotes !== undefined) {
      report.cooperativeNotes = String(cooperativeNotes).trim();
    }
    if (pricingBasis !== undefined) {
      report.pricingBasis = String(pricingBasis).trim();
    }
    if (proposedFeeNote !== undefined) {
      report.proposedFeeNote = String(proposedFeeNote).trim();
    }
    if (extraScopeFee !== undefined) {
      report.extraScopeFee = Math.max(0, Number(extraScopeFee) || 0);
    }
    if (agreedFeeAmount !== undefined) {
      report.agreedFeeAmount = Math.max(0, Number(agreedFeeAmount) || 0);
    }
    if (reportPreparationExpense !== undefined) {
      report.reportPreparationExpense = Math.max(0, Number(reportPreparationExpense) || 0);
    }
    if (preparedReport !== undefined) {
      const { snapshotRecords: _omitSnapshot, ...cleanPrepared } = preparedReport;
      report.preparedReport = cleanPrepared;
    }

    const now = new Date().toISOString();
    const statusChanged = report.status !== prevStatus;
    const notesChanged = (report.cooperativeNotes || '') !== prevNotes && Boolean(report.cooperativeNotes);
    const feeNoteChanged = (report.proposedFeeNote || '') !== prevFeeNote && Boolean(report.proposedFeeNote);

    if (statusChanged || notesChanged || feeNoteChanged) {
      const logParts: string[] = [];
      if (statusChanged) logParts.push(`Status updated to ${report.status.replace(/_/g, ' ')}.`);
      if (notesChanged && report.cooperativeNotes) logParts.push(report.cooperativeNotes);
      if (report.status === 'QUOTED' && (statusChanged || feeNoteChanged) && report.agreedFeeAmount !== undefined) {
        logParts.push(`Report price confirmed: ₱${report.agreedFeeAmount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}.`);
      }
      report.communicationLog = [
        ...(report.communicationLog ?? []),
        {
          id: `rpt-log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          actorName: actor.name,
          actorRole: 'COORDINATOR',
          note: logParts.join(' '),
          statusAtTime: report.status,
          createdAt: now,
        },
      ];
    }

    report.updatedAt = now;

    saveStore(store);
    res.json({ report: enrichReportWithSnapshotRecords(report, store.records) });
  });

  app.post('/api/reports/:id/messages', (req, res) => {
    const { id } = req.params;
    const { actorId, note } = req.body ?? {};
    const cleanNote = note ? String(note).trim() : '';
    if (!cleanNote) {
      res.status(400).json({ error: 'Message text is required.' });
      return;
    }

    const report = store.reportRequests.find((r) => r.id === id);
    if (!report) {
      res.status(404).json({ error: 'Report request not found.' });
      return;
    }

    const actor = store.users.find((u) => u.id === actorId);
    if (!actor || (actor.status ?? 'ACTIVE') === 'INACTIVE') {
      res.status(403).json({ error: 'Active account required to send a message.' });
      return;
    }

    if (actor.role !== 'COORDINATOR' && report.buyerId !== actor.id) {
      res.status(403).json({ error: 'You can only send messages on your own report requests.' });
      return;
    }

    const now = new Date().toISOString();
    const senderRole: 'BUYER' | 'COORDINATOR' | 'LGU' =
      actor.role === 'COORDINATOR' ? 'COORDINATOR' : actor.role === 'LGU' ? 'LGU' : 'BUYER';
    report.communicationLog = [
      ...(report.communicationLog ?? []),
      {
        id: `rpt-log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        actorName: actor.name,
        actorRole: senderRole,
        note: cleanNote,
        statusAtTime: report.status,
        createdAt: now,
      },
    ];
    report.updatedAt = now;

    saveStore(store);
    if (actor.role === 'COORDINATOR') {
      res.json({ report: enrichReportWithSnapshotRecords(report, store.records) });
    } else {
      const sanitized = sanitizeReportForRequester(report);
      res.json({
        report: sanitized.preparedReport
          ? enrichReportWithSnapshotRecords(sanitized, store.records)
          : sanitized,
      });
    }
  });

  app.post('/api/reports/:id/respond', (req, res) => {
    const { id } = req.params;
    const { buyerId, decision, note } = req.body ?? {};

    if (!['ACCEPTED', 'CHANGES_REQUESTED', 'DECLINED'].includes(decision)) {
      res.status(400).json({ error: 'Invalid report response decision.' });
      return;
    }

    const report = store.reportRequests.find((r) => r.id === id);
    if (!report) {
      res.status(404).json({ error: 'Report request not found.' });
      return;
    }

    const requester = store.users.find((u) => u.id === buyerId);
    if (!requester || (requester.status ?? 'ACTIVE') === 'INACTIVE') {
      res.status(403).json({ error: 'Active requester account required.' });
      return;
    }

    if (report.buyerId !== requester.id) {
      res.status(403).json({ error: 'You can only respond to your own report requests.' });
      return;
    }

    if (report.status !== 'QUOTED') {
      res.status(409).json({ error: 'Only requests awaiting customer approval can be confirmed or revised.' });
      return;
    }

    const cleanNote = note ? String(note).trim() : '';
    if (decision === 'CHANGES_REQUESTED' && !cleanNote) {
      res.status(400).json({ error: 'Please explain what adjustments you are requesting.' });
      return;
    }

    const now = new Date().toISOString();
    report.buyerQuotationResponse = decision;
    report.buyerQuotationNote = cleanNote || undefined;
    report.buyerRespondedAt = now;
    report.status =
      decision === 'ACCEPTED'
        ? 'IN_PREPARATION'
        : decision === 'CHANGES_REQUESTED'
          ? 'UNDER_REVIEW'
          : 'CLOSED';
    report.communicationLog = [
      ...(report.communicationLog ?? []),
      {
        id: `rpt-log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        actorName: requester.name,
        actorRole: requester.role === 'LGU' ? 'LGU' : 'BUYER',
        note:
          decision === 'ACCEPTED'
            ? `Approved report price${cleanNote ? `: ${cleanNote}` : '.'}`
            : decision === 'CHANGES_REQUESTED'
              ? `Requested adjustments: ${cleanNote}`
              : `Declined report request${cleanNote ? `: ${cleanNote}` : '.'}`,
        statusAtTime: report.status,
        createdAt: now,
      },
    ];
    report.updatedAt = now;

    saveStore(store);
    res.json({ report: sanitizeReportForRequester(report) });
  });

  // Institutional Feedback & Coordination (LGU <-> Cooperative; never alters official records)
  app.get('/api/feedback', (req, res) => {
    const actorId = req.query.actorId ? String(req.query.actorId) : '';
    const actor = store.users.find((u) => u.id === actorId);
    if (!actor || (actor.role !== 'LGU' && actor.role !== 'COORDINATOR')) {
      res.status(403).json({
        error: 'Institutional feedback is accessible only to authorized LGU and Cooperative users.',
      });
      return;
    }

    const list =
      actor.role === 'COORDINATOR'
        ? [...store.feedbacks]
        : store.feedbacks.filter((f) => f.lguUserId === actor.id);

    list.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    res.json({ feedbacks: list });
  });

  app.post('/api/feedback', (req, res) => {
    const { actorId, relatedRecordId, category, subject, observation } = req.body ?? {};
    const actor = store.users.find((u) => u.id === actorId);
    if (!actor || actor.role !== 'LGU') {
      res.status(403).json({
        error: 'Only authorized LGU / Institutional users can submit institutional feedback.',
      });
      return;
    }

    const validCategories: FeedbackCategory[] = [
      'Possible Incorrect Information',
      'Outdated Biomass Availability',
      'Missing Biomass Source',
      'Location Information Concern',
      'Other Institutional Observation',
    ];
    if (!validCategories.includes(category)) {
      res.status(400).json({ error: 'Please select a valid institutional feedback category.' });
      return;
    }

    if (!subject || !String(subject).trim() || !observation || !String(observation).trim()) {
      res.status(400).json({ error: 'Feedback subject and observation details are required.' });
      return;
    }

    const linkedRecord = relatedRecordId
      ? store.records.find((r) => r.id === String(relatedRecordId))
      : undefined;

    const now = new Date().toISOString();
    const feedbackId = `FB-${store.nextFeedbackNumber++}`;
    const cleanObs = String(observation).trim();

    const newFeedback: InstitutionalFeedback = {
      id: feedbackId,
      lguUserId: actor.id,
      lguUserName: actor.name,
      lguOrganization: actor.organization,
      relatedRecordId: linkedRecord?.id,
      relatedBiomassType: linkedRecord?.biomassType,
      relatedLocation: linkedRecord ? `${linkedRecord.barangay}, ${linkedRecord.city}` : undefined,
      category,
      subject: String(subject).trim(),
      observation: cleanObs,
      status: 'SUBMITTED',
      messages: [
        {
          id: `fbm-${Date.now()}`,
          feedbackId,
          senderId: actor.id,
          senderName: actor.name,
          senderRole: 'LGU',
          body: cleanObs,
          createdAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
      isDemo: true,
    };

    store.feedbacks.unshift(newFeedback);
    saveStore(store);
    res.status(201).json({ feedback: newFeedback });
  });

  app.patch('/api/feedback/:id', (req, res) => {
    const { id } = req.params;
    const { actorId, status, responseText } = req.body ?? {};
    const allowed: FeedbackStatus[] = ['SUBMITTED', 'UNDER_REVIEW', 'RESPONDED', 'CLOSED'];

    const actor = store.users.find((u) => u.id === actorId);
    if (!actor || actor.role !== 'COORDINATOR') {
      res.status(403).json({
        error: 'Only Cooperative Coordinators can update feedback review status.',
      });
      return;
    }

    const feedback = store.feedbacks.find((f) => f.id === id);
    if (!feedback) {
      res.status(404).json({ error: 'Institutional feedback entry not found.' });
      return;
    }

    if (status && !allowed.includes(status)) {
      res.status(400).json({ error: 'Invalid feedback status.' });
      return;
    }

    const now = new Date().toISOString();
    if (status) {
      feedback.status = status;
    }
    if (responseText && String(responseText).trim()) {
      const cleanReply = String(responseText).trim();
      feedback.cooperativeResponse = cleanReply;
      feedback.messages.push({
        id: `fbm-${Date.now()}`,
        feedbackId: feedback.id,
        senderId: actor.id,
        senderName: actor.name,
        senderRole: 'COORDINATOR',
        body: cleanReply,
        createdAt: now,
      });
      if (!status || feedback.status === 'SUBMITTED' || feedback.status === 'UNDER_REVIEW') {
        feedback.status = 'RESPONDED';
      }
    }
    feedback.updatedAt = now;

    saveStore(store);
    res.json({ feedback });
  });

  app.post('/api/feedback/:id/messages', (req, res) => {
    const { id } = req.params;
    const { senderId, body } = req.body ?? {};

    if (!senderId || !body || !String(body).trim()) {
      res.status(400).json({ error: 'Message content cannot be empty.' });
      return;
    }

    const feedback = store.feedbacks.find((f) => f.id === id);
    if (!feedback) {
      res.status(404).json({ error: 'Institutional feedback entry not found.' });
      return;
    }

    const sender = store.users.find((u) => u.id === senderId);
    if (!sender || (sender.role !== 'LGU' && sender.role !== 'COORDINATOR')) {
      res.status(403).json({ error: 'Unauthorized feedback participant.' });
      return;
    }
    if (sender.role === 'LGU' && feedback.lguUserId !== sender.id) {
      res.status(403).json({ error: 'You can only follow up on your own office feedback.' });
      return;
    }
    if (feedback.status === 'CLOSED') {
      res.status(409).json({ error: 'This feedback thread is closed.' });
      return;
    }

    const now = new Date().toISOString();
    feedback.messages.push({
      id: `fbm-${Date.now()}`,
      feedbackId: feedback.id,
      senderId: sender.id,
      senderName: sender.name,
      senderRole: sender.role,
      body: String(body).trim(),
      createdAt: now,
    });
    if (sender.role === 'COORDINATOR') {
      feedback.cooperativeResponse = String(body).trim();
      if (feedback.status === 'SUBMITTED' || feedback.status === 'UNDER_REVIEW') {
        feedback.status = 'RESPONDED';
      }
    }
    feedback.updatedAt = now;

    saveStore(store);
    res.status(201).json({ feedback });
  });

  // Reference Data (Shared read for all roles; Admin-only mutations)
  app.get('/api/reference-data', (req, res) => {
    const includeInactive = String(req.query.includeInactive || '') === 'true';
    const items = store.referenceData
      .filter((item) => includeInactive || item.isActive)
      .map((item) => ({
        ...item,
        usageCount: computeReferenceUsage(store, item),
      }));
    res.json({ items });
  });

  app.post('/api/reference-data', (req, res) => {
    const { actorId, category, label, description } = req.body ?? {};
    const actor = store.users.find((u) => u.id === actorId);
    if (!actor || actor.role !== 'ADMIN' || (actor.status ?? 'ACTIVE') === 'INACTIVE') {
      if (actor) {
        recordAudit(store, {
          actorId: actor.id,
          actorName: actor.name,
          actorRole: actor.role,
          action: 'UNAUTHORIZED_ACTION',
          entityType: 'Reference Data',
          entityRef: 'NEW',
          details: 'Blocked non-administrator attempt to create reference data.',
        });
        pushAdminNotification(store, {
          type: 'SECURITY_ALERT',
          title: 'Unauthorized Reference Data Attempt',
          message: `${actor.name} attempted to add reference data without Administrator permission.`,
          relatedRef: actor.id,
        });
        saveStore(store);
      }
      res.status(403).json({ error: 'Only active Administrators can manage Reference Data.' });
      return;
    }

    const validCategories: ReferenceCategory[] = [
      'BIOMASS_TYPE',
      'SOURCE_TYPE',
      'UNIT',
      'BARANGAY',
      'CONDITION',
      'STORAGE_SETUP',
      'AVAILABILITY_CLASS',
    ];
    if (!validCategories.includes(category)) {
      res.status(400).json({ error: 'Invalid reference data category.' });
      return;
    }
    if (!label || !String(label).trim()) {
      res.status(400).json({ error: 'Reference value label is required.' });
      return;
    }

    const cleanLabel = String(label).trim();
    const duplicate = store.referenceData.some(
      (r) => r.category === category && r.label.toLowerCase() === cleanLabel.toLowerCase()
    );
    if (duplicate) {
      res.status(409).json({ error: `"${cleanLabel}" already exists in this reference category.` });
      return;
    }

    const now = new Date().toISOString();
    const newItem: ReferenceDataItem = {
      id: `REF-${String(store.nextRefNumber++).padStart(3, '0')}`,
      category,
      label: cleanLabel,
      description: description ? String(description).trim() : undefined,
      isActive: true,
      systemLocked: category === 'UNIT' || category === 'AVAILABILITY_CLASS',
      createdAt: now,
      updatedAt: now,
    };

    store.referenceData.push(newItem);
    recordAudit(store, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: 'ADMIN',
      action: 'REFERENCE_DATA_ADDED',
      entityType: 'Reference Data',
      entityRef: newItem.id,
      details: `Added "${newItem.label}" under ${newItem.category}.`,
    });
    saveStore(store);
    res.status(201).json({ item: { ...newItem, usageCount: 0 } });
  });

  app.patch('/api/reference-data/:id', (req, res) => {
    const { id } = req.params;
    const { actorId, label, description, isActive } = req.body ?? {};
    const actor = store.users.find((u) => u.id === actorId);
    if (!actor || actor.role !== 'ADMIN' || (actor.status ?? 'ACTIVE') === 'INACTIVE') {
      res.status(403).json({ error: 'Only active Administrators can update Reference Data.' });
      return;
    }

    const item = store.referenceData.find((r) => r.id === id);
    if (!item) {
      res.status(404).json({ error: 'Reference data entry not found.' });
      return;
    }

    const usageCount = computeReferenceUsage(store, item);

    if (label !== undefined && String(label).trim() !== item.label) {
      const cleanLabel = String(label).trim();
      if (!cleanLabel) {
        res.status(400).json({ error: 'Reference label cannot be empty.' });
        return;
      }
      if (item.systemLocked) {
        res.status(409).json({
          error:
            'System-bound units and availability classifications cannot be renamed because metric-ton conversions and buyer visibility rules depend on them.',
        });
        return;
      }
      const dup = store.referenceData.some(
        (r) =>
          r.id !== item.id &&
          r.category === item.category &&
          r.label.toLowerCase() === cleanLabel.toLowerCase()
      );
      if (dup) {
        res.status(409).json({ error: `"${cleanLabel}" already exists in this category.` });
        return;
      }
      item.label = cleanLabel;
    }

    if (description !== undefined) {
      item.description = String(description).trim();
    }

    let action: AuditActionType = 'REFERENCE_DATA_UPDATED';
    let detailMsg = `Updated "${item.label}" (${item.category}).`;

    if (typeof isActive === 'boolean' && isActive !== item.isActive) {
      if (!isActive && item.systemLocked) {
        res.status(409).json({
          error: 'Core calculation/visibility reference values cannot be deactivated.',
        });
        return;
      }
      item.isActive = isActive;
      action = isActive ? 'REFERENCE_DATA_ACTIVATED' : 'REFERENCE_DATA_DEACTIVATED';
      detailMsg = isActive
        ? `Reactivated reference value "${item.label}" (${item.category}).`
        : `Deactivated reference value "${item.label}" (${item.category}); ${usageCount} historical records preserved.`;
    }

    item.updatedAt = new Date().toISOString();
    recordAudit(store, {
      actorId: actor.id,
      actorName: actor.name,
      actorRole: 'ADMIN',
      action,
      entityType: 'Reference Data',
      entityRef: item.id,
      details: detailMsg,
    });
    saveStore(store);

    res.json({ item: { ...item, usageCount: computeReferenceUsage(store, item) } });
  });

  // Administrator Governance Endpoints (Strict ADMIN Role + Active Account Check)
  function verifyAdminActor(actorId: string | undefined | null, attemptedAction: string): UserAccount | null {
    const actor = actorId ? store.users.find((u) => u.id === actorId) : undefined;
    if (!actor || actor.role !== 'ADMIN' || (actor.status ?? 'ACTIVE') === 'INACTIVE') {
      if (actor) {
        recordAudit(store, {
          actorId: actor.id,
          actorName: actor.name,
          actorRole: actor.role,
          action: 'UNAUTHORIZED_ACTION',
          entityType: 'Administration',
          entityRef: attemptedAction,
          details: `Blocked ${actor.role} attempt to access ${attemptedAction}.`,
        });
        pushAdminNotification(store, {
          type: 'SECURITY_ALERT',
          title: 'Unauthorized Admin Access Blocked',
          message: `${actor.name} (${actor.role}) attempted to access ${attemptedAction}.`,
          relatedRef: actor.id,
        });
        saveStore(store);
      }
      return null;
    }
    return actor;
  }

  app.get('/api/admin/overview', (req, res) => {
    const actorId = req.query.actorId ? String(req.query.actorId) : '';
    const admin = verifyAdminActor(actorId, 'Admin Overview');
    if (!admin) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }

    const totalUsers = store.users.length;
    const activeUsers = store.users.filter((u) => (u.status ?? 'ACTIVE') === 'ACTIVE').length;
    const inactiveUsers = totalUsers - activeUsers;
    const nonGroupRecords = store.records.filter((r) => !r.isAggregationGroup);

    const usersByRole = APPROVED_ROLES.map((role) => {
      const group = store.users.filter((u) => u.role === role);
      return {
        role,
        label: roleDisplayName(role),
        total: group.length,
        active: group.filter((u) => (u.status ?? 'ACTIVE') === 'ACTIVE').length,
        inactive: group.filter((u) => (u.status ?? 'ACTIVE') === 'INACTIVE').length,
      };
    });

    const recentRegistrations = [...store.users]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 6)
      .map(toSafeUser);

    const adminActions: AuditActionType[] = [
      'USER_CREATED',
      'USER_UPDATED',
      'ROLE_ASSIGNED',
      'ACCOUNT_ACTIVATED',
      'ACCOUNT_DEACTIVATED',
      'REFERENCE_DATA_ADDED',
      'REFERENCE_DATA_UPDATED',
      'REFERENCE_DATA_ACTIVATED',
      'REFERENCE_DATA_DEACTIVATED',
      'UNAUTHORIZED_ACTION',
    ];
    const recentAuditLogs = store.auditLogs
      .filter((log) => adminActions.includes(log.action))
      .slice(0, 8);

    const notifications = [...store.adminNotifications].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    const overview: AdminOverviewData = {
      metrics: {
        totalUsers,
        activeUsers,
        inactiveUsers,
        totalBiomassRecords: nonGroupRecords.length,
        validatedBiomassRecords: nonGroupRecords.filter((r) => r.status === 'VALIDATED').length,
        totalInquiries: store.inquiries.length,
        totalCustomReports: store.reportRequests.length,
        totalInstitutionalFeedbacks: store.feedbacks.length,
      },
      usersByRole,
      recentRegistrations,
      recentAuditLogs,
      notifications,
      lastDataUpdateAt: new Date().toISOString(),
    };

    res.json({ overview });
  });

  app.get('/api/admin/users', (req, res) => {
    const actorId = req.query.actorId ? String(req.query.actorId) : '';
    const admin = verifyAdminActor(actorId, 'User Directory');
    if (!admin) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    const users = [...store.users]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map(toSafeUser);
    res.json({ users });
  });

  app.post('/api/admin/users', (req, res) => {
    const { actorId, name, email, password, phone, organization, department, role, status } =
      req.body ?? {};
    const admin = verifyAdminActor(actorId, 'Create User');
    if (!admin) {
      res.status(403).json({ error: 'Only active Administrators can create user accounts.' });
      return;
    }

    if (!name || !email || !organization || !password || !role) {
      res.status(400).json({
        error: 'Full name, email address, organization, initial password, and role are required.',
      });
      return;
    }

    if (!APPROVED_ROLES.includes(role)) {
      res.status(400).json({
        error: 'Only the four approved AgriCycle roles (ADMIN, COORDINATOR, LGU, BUYER) may be assigned.',
      });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (String(password).length < 6) {
      res.status(400).json({ error: 'Initial password must be at least 6 characters.' });
      return;
    }
    if (store.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      res.status(409).json({ error: 'An account with this email address already exists.' });
      return;
    }

    const initialStatus: AccountStatus = status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
    const prefix =
      role === 'ADMIN'
        ? 'admin'
        : role === 'COORDINATOR'
          ? 'coord'
          : role === 'LGU'
            ? 'lgu'
            : 'buyer';
    const now = new Date().toISOString();

    const newUser: UserAccount = {
      id: `user-${prefix}-${Date.now()}`,
      email: normalizedEmail,
      password: hashPassword(String(password)),
      name: String(name).trim(),
      organization: String(organization).trim(),
      department: department ? String(department).trim() : undefined,
      sector: roleDisplayName(role),
      phone: phone ? String(phone).trim() : '',
      role,
      status: initialStatus,
      createdAt: now,
    };

    store.users.unshift(newUser);
    recordAudit(store, {
      actorId: admin.id,
      actorName: admin.name,
      actorRole: 'ADMIN',
      action: 'USER_CREATED',
      entityType: 'User Account',
      entityRef: newUser.id,
      details: `Created ${roleDisplayName(newUser.role)} account for ${newUser.name} (${newUser.organization}) [${initialStatus}].`,
    });
    pushAdminNotification(store, {
      type: 'REGISTRATION',
      title: 'User Account Provisioned',
      message: `${newUser.name} (${newUser.organization}) added with role ${roleDisplayName(newUser.role)}.`,
      relatedRef: newUser.id,
    });
    saveStore(store);

    res.status(201).json({ user: toSafeUser(newUser) });
  });

  app.patch('/api/admin/users/:id', (req, res) => {
    const { id } = req.params;
    const { actorId, name, organization, department, phone, role } = req.body ?? {};
    const admin = verifyAdminActor(actorId, `Edit User ${id}`);
    if (!admin) {
      res.status(403).json({ error: 'Only active Administrators can modify user accounts.' });
      return;
    }

    const target = store.users.find((u) => u.id === id);
    if (!target) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }

    if (role !== undefined && !APPROVED_ROLES.includes(role)) {
      res.status(400).json({
        error: 'Only the four approved AgriCycle roles may be assigned.',
      });
      return;
    }

    if (target.id === admin.id && role && role !== 'ADMIN') {
      res.status(409).json({
        error: 'For platform safety, an Administrator cannot downgrade their own active Administrator role.',
      });
      return;
    }

    const prevRole = target.role;
    if (name && String(name).trim()) target.name = String(name).trim();
    if (organization && String(organization).trim()) target.organization = String(organization).trim();
    if (department !== undefined) target.department = String(department).trim();
    if (phone !== undefined) target.phone = String(phone).trim();
    if (role && role !== prevRole) {
      target.role = role;
      target.sector = roleDisplayName(role);
      recordAudit(store, {
        actorId: admin.id,
        actorName: admin.name,
        actorRole: 'ADMIN',
        action: 'ROLE_ASSIGNED',
        entityType: 'User Account',
        entityRef: target.id,
        details: `Changed role for ${target.name} from ${roleDisplayName(prevRole)} to ${roleDisplayName(role)}.`,
      });
      pushAdminNotification(store, {
        type: 'ROLE_CHANGE',
        title: 'Role Assignment Changed',
        message: `${target.name} reassigned from ${roleDisplayName(prevRole)} to ${roleDisplayName(role)}.`,
        relatedRef: target.id,
      });
    } else {
      recordAudit(store, {
        actorId: admin.id,
        actorName: admin.name,
        actorRole: 'ADMIN',
        action: 'USER_UPDATED',
        entityType: 'User Account',
        entityRef: target.id,
        details: `Updated profile details for ${target.name} (${target.organization}).`,
      });
    }

    saveStore(store);
    res.json({ user: toSafeUser(target) });
  });

  app.patch('/api/admin/users/:id/status', (req, res) => {
    const { id } = req.params;
    const { actorId, status, reason } = req.body ?? {};
    const admin = verifyAdminActor(actorId, `Update Status ${id}`);
    if (!admin) {
      res.status(403).json({ error: 'Only active Administrators can activate or deactivate accounts.' });
      return;
    }

    if (status !== 'ACTIVE' && status !== 'INACTIVE') {
      res.status(400).json({ error: 'Account status must be ACTIVE or INACTIVE.' });
      return;
    }

    const target = store.users.find((u) => u.id === id);
    if (!target) {
      res.status(404).json({ error: 'User account not found.' });
      return;
    }

    if (target.id === admin.id && status === 'INACTIVE') {
      res.status(409).json({
        error: 'An Administrator cannot deactivate their own currently signed-in account.',
      });
      return;
    }

    target.status = status;
    const cleanReason = reason && String(reason).trim() ? ` Reason: ${String(reason).trim()}` : '';
    recordAudit(store, {
      actorId: admin.id,
      actorName: admin.name,
      actorRole: 'ADMIN',
      action: status === 'ACTIVE' ? 'ACCOUNT_ACTIVATED' : 'ACCOUNT_DEACTIVATED',
      entityType: 'User Account',
      entityRef: target.id,
      details:
        status === 'ACTIVE'
          ? `Activated account for ${target.name} (${target.email}).${cleanReason}`
          : `Deactivated account for ${target.name} (${target.email}); portal access revoked and historical records preserved.${cleanReason}`,
    });
    pushAdminNotification(store, {
      type: 'STATUS_CHANGE',
      title: status === 'ACTIVE' ? 'Account Activated' : 'Account Deactivated',
      message: `${target.name} (${roleDisplayName(target.role)}) marked ${status}.`,
      relatedRef: target.id,
    });
    saveStore(store);

    res.json({ user: toSafeUser(target) });
  });

  app.get('/api/admin/audit-logs', (req, res) => {
    const actorId = req.query.actorId ? String(req.query.actorId) : '';
    const admin = verifyAdminActor(actorId, 'Audit Logs');
    if (!admin) {
      res.status(403).json({ error: 'Audit logs are restricted to active Administrators.' });
      return;
    }
    const logs = [...store.auditLogs].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    res.json({ logs });
  });

  app.get('/api/admin/notifications', (req, res) => {
    const actorId = req.query.actorId ? String(req.query.actorId) : '';
    const admin = verifyAdminActor(actorId, 'System Notifications');
    if (!admin) {
      res.status(403).json({ error: 'System notifications are restricted to active Administrators.' });
      return;
    }
    const notifications = [...store.adminNotifications].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    res.json({ notifications });
  });

  app.patch('/api/admin/notifications/:id/read', (req, res) => {
    const { id } = req.params;
    const { actorId } = req.body ?? {};
    const admin = verifyAdminActor(actorId, 'Mark Notification Read');
    if (!admin) {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }

    if (id === 'ALL') {
      store.adminNotifications.forEach((n) => {
        n.isRead = true;
      });
      saveStore(store);
      res.json({ notifications: store.adminNotifications });
      return;
    }

    const notif = store.adminNotifications.find((n) => n.id === id);
    if (!notif) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    notif.isRead = true;
    saveStore(store);
    res.json({ notification: notif });
  });

  // Reset demonstration data for classroom pitch repeatability
  app.post('/api/demo/reset', (_req, res) => {
    store = cloneInitial();
    saveStore(store);
    res.json({ ok: true });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AgriCycle server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
