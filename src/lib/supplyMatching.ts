import {
  calculateAggregationHandlingFee,
  calculateSupplierSubtotal,
  formatAvailabilityWindow,
  getRecordPricePerKg,
  toKilograms,
  toMetricTons,
} from './format';
import type { BiomassRecord } from '../types/agricycle';

export interface SupplySearchCriteria {
  biomassType: string;
  requiredQuantity: number;
  requiredUnit: string;
  preferredArea: string; // 'ALL' or barangay name
  restrictToArea: boolean;
  collectionStart?: string;
  collectionEnd?: string;
  conditionRequirement: string; // 'ANY' | 'Dry (<14% moisture)' | 'Semi-Dry (15–25% moisture)' | 'Baled / Compacted'
  notes?: string;
}

export interface MatchedSourceAllocation {
  record: BiomassRecord;
  allocatedQuantityInRecordUnit: number;
  allocatedKg: number;
  allocatedMt: number;
  pricePerKg: number;
  supplierSubtotal: number;
  availabilityWindow: string;
  matchesPreferredArea: boolean;
}

export interface ExcludedSourceNote {
  recordId: string;
  sourceName: string;
  barangay: string;
  status: string;
  reason: string;
}

export interface SupplyMatchResult {
  criteria: SupplySearchCriteria;
  requestedKg: number;
  requestedMt: number;
  totalCompatibleAvailableKg: number;
  totalCompatibleAvailableMt: number;
  gapKg: number;
  gapMt: number;
  isSufficient: boolean;
  allocations: MatchedSourceAllocation[];
  excludedRecords: ExcludedSourceNote[];
  confirmedPriceSubtotal: number;
  awaitingPriceCount: number;
  estimatedHandlingFee: number;
}

function isConditionCompatible(recordCondition: string, required: string): boolean {
  if (!required || required === 'ANY') return true;
  const rc = recordCondition.toLowerCase();
  const req = required.toLowerCase();
  if (req.includes('dry (<14%')) {
    return rc.includes('dry (<14%');
  }
  if (req.includes('semi-dry')) {
    return rc.includes('dry (<14%') || rc.includes('semi-dry');
  }
  if (req.includes('baled')) {
    return rc.includes('baled');
  }
  return rc.includes(req);
}

function datesOverlap(
  recStart: string,
  recEnd: string,
  reqStart?: string,
  reqEnd?: string
): boolean {
  if (!reqStart && !reqEnd) return true;
  const rStart = recStart ? new Date(recStart).getTime() : -Infinity;
  const rEnd = recEnd ? new Date(recEnd).getTime() : Infinity;
  const qStart = reqStart ? new Date(reqStart).getTime() : -Infinity;
  const qEnd = reqEnd ? new Date(reqEnd).getTime() : Infinity;
  if (Number.isNaN(rStart) || Number.isNaN(rEnd) || Number.isNaN(qStart) || Number.isNaN(qEnd)) {
    return true;
  }
  return rStart <= qEnd && qStart <= rEnd;
}

export function findCombinedSupplyMatches(
  allRecords: BiomassRecord[],
  criteria: SupplySearchCriteria
): SupplyMatchResult {
  const requestedKg = toKilograms(criteria.requiredQuantity, criteria.requiredUnit);
  const requestedMt = toMetricTons(criteria.requiredQuantity, criteria.requiredUnit);

  const sameTypeIndividuals = allRecords.filter(
    (r) =>
      !r.isAggregationGroup &&
      r.biomassType.toLowerCase() === criteria.biomassType.toLowerCase()
  );

  const eligible: BiomassRecord[] = [];
  const excludedRecords: ExcludedSourceNote[] = [];

  const todayIso = new Date().toISOString().slice(0, 10);

  for (const rec of sameTypeIndividuals) {
    if (rec.status !== 'VALIDATED') {
      excludedRecords.push({
        recordId: rec.id,
        sourceName: rec.sourceName,
        barangay: rec.barangay,
        status: rec.status,
        reason: `Excluded because record status is ${rec.status} (only VALIDATED records are eligible).`,
      });
      continue;
    }
    if (rec.locationConfirmed === false) {
      excludedRecords.push({
        recordId: rec.id,
        sourceName: rec.sourceName,
        barangay: rec.barangay,
        status: 'UNCONFIRMED_LOCATION',
        reason: 'Excluded because contributor location details are unconfirmed or incomplete.',
      });
      continue;
    }
    if (rec.externalAvailability !== 'Available to Others / Market') {
      excludedRecords.push({
        recordId: rec.id,
        sourceName: rec.sourceName,
        barangay: rec.barangay,
        status: 'INTERNAL_ONLY',
        reason: 'Excluded because stock is reserved for internal producer use only.',
      });
      continue;
    }
    if (rec.availableQuantity <= 0) {
      excludedRecords.push({
        recordId: rec.id,
        sourceName: rec.sourceName,
        barangay: rec.barangay,
        status: 'DEPLETED',
        reason: 'Excluded because remaining available quantity is 0 after internal use and commitments.',
      });
      continue;
    }
    if (rec.availabilityEnd && rec.availabilityEnd < todayIso) {
      excludedRecords.push({
        recordId: rec.id,
        sourceName: rec.sourceName,
        barangay: rec.barangay,
        status: 'EXPIRED',
        reason: `Excluded because availability window ended on ${rec.availabilityEnd} and requires revalidation.`,
      });
      continue;
    }
    if (!isConditionCompatible(rec.condition, criteria.conditionRequirement)) {
      excludedRecords.push({
        recordId: rec.id,
        sourceName: rec.sourceName,
        barangay: rec.barangay,
        status: 'CONDITION_MISMATCH',
        reason: `Condition (${rec.condition}) does not match required ${criteria.conditionRequirement}.`,
      });
      continue;
    }
    if (
      !datesOverlap(
        rec.availabilityStart,
        rec.availabilityEnd,
        criteria.collectionStart,
        criteria.collectionEnd
      )
    ) {
      excludedRecords.push({
        recordId: rec.id,
        sourceName: rec.sourceName,
        barangay: rec.barangay,
        status: 'DATE_MISMATCH',
        reason: `Availability window (${formatAvailabilityWindow(
          rec.availabilityStart,
          rec.availabilityEnd
        )}) does not overlap your requested schedule.`,
      });
      continue;
    }
    if (
      criteria.restrictToArea &&
      criteria.preferredArea !== 'ALL' &&
      rec.barangay.toLowerCase() !== criteria.preferredArea.toLowerCase()
    ) {
      excludedRecords.push({
        recordId: rec.id,
        sourceName: rec.sourceName,
        barangay: rec.barangay,
        status: 'OUTSIDE_AREA',
        reason: `Located in Barangay ${rec.barangay}, outside selected preferred area (${criteria.preferredArea}).`,
      });
      continue;
    }

    eligible.push(rec);
  }

  // Sort deterministically: preferred area first, then confirmed supplier price, then larger available volume
  eligible.sort((a, b) => {
    const aArea =
      criteria.preferredArea !== 'ALL' &&
      a.barangay.toLowerCase() === criteria.preferredArea.toLowerCase()
        ? 1
        : 0;
    const bArea =
      criteria.preferredArea !== 'ALL' &&
      b.barangay.toLowerCase() === criteria.preferredArea.toLowerCase()
        ? 1
        : 0;
    if (aArea !== bArea) return bArea - aArea;

    const aPriced = a.supplierPriceAmount && a.supplierPriceAmount > 0 ? 1 : 0;
    const bPriced = b.supplierPriceAmount && b.supplierPriceAmount > 0 ? 1 : 0;
    if (aPriced !== bPriced) return bPriced - aPriced;

    return (
      toKilograms(b.availableQuantity, b.unit) - toKilograms(a.availableQuantity, a.unit)
    );
  });

  const totalCompatibleAvailableKg = Number(
    eligible.reduce((sum, r) => sum + toKilograms(r.availableQuantity, r.unit), 0).toFixed(2)
  );
  const totalCompatibleAvailableMt = Number((totalCompatibleAvailableKg / 1000).toFixed(4));

  let remainingToAllocateKg = requestedKg;
  const allocations: MatchedSourceAllocation[] = [];

  for (const rec of eligible) {
    if (remainingToAllocateKg <= 0) break;
    const availKg = toKilograms(rec.availableQuantity, rec.unit);
    if (availKg <= 0) continue;

    const takeKg = Math.min(availKg, remainingToAllocateKg);
    const kgPerRecordUnit = toKilograms(1, rec.unit) || 1;
    const allocatedQuantityInRecordUnit = Number((takeKg / kgPerRecordUnit).toFixed(3));
    const allocatedMt = Number((takeKg / 1000).toFixed(4));
    const pricePerKg = getRecordPricePerKg(rec);
    const supplierSubtotal = calculateSupplierSubtotal(
      allocatedQuantityInRecordUnit,
      rec.unit,
      rec.supplierPriceAmount,
      rec.supplierPriceUnit,
      rec.biomassType
    );

    allocations.push({
      record: rec,
      allocatedQuantityInRecordUnit,
      allocatedKg: Number(takeKg.toFixed(2)),
      allocatedMt,
      pricePerKg,
      supplierSubtotal,
      availabilityWindow: formatAvailabilityWindow(rec.availabilityStart, rec.availabilityEnd),
      matchesPreferredArea:
        criteria.preferredArea === 'ALL' ||
        rec.barangay.toLowerCase() === criteria.preferredArea.toLowerCase(),
    });

    remainingToAllocateKg = Number(Math.max(0, remainingToAllocateKg - takeKg).toFixed(2));
  }

  const gapKg = Number(Math.max(0, requestedKg - totalCompatibleAvailableKg).toFixed(2));
  const gapMt = Number((gapKg / 1000).toFixed(4));
  const isSufficient = totalCompatibleAvailableKg >= requestedKg && requestedKg > 0;

  const confirmedPriceSubtotal = Number(
    allocations.reduce((sum, alloc) => sum + alloc.supplierSubtotal, 0).toFixed(2)
  );
  const awaitingPriceCount = 0;

  const totalAllocatedKg = allocations.reduce((s, a) => s + a.allocatedKg, 0);
  const { fee: estimatedHandlingFee } = calculateAggregationHandlingFee(
    totalAllocatedKg,
    'Kilograms (kg)'
  );

  return {
    criteria,
    requestedKg,
    requestedMt,
    totalCompatibleAvailableKg,
    totalCompatibleAvailableMt,
    gapKg,
    gapMt,
    isSufficient,
    allocations,
    excludedRecords,
    confirmedPriceSubtotal,
    awaitingPriceCount,
    estimatedHandlingFee,
  };
}
