import type { BiomassRecord, RecordStatus, ReportRequest } from '../types/agricycle';

export function toMetricTons(qty: number, unit: string): number {
  if (!Number.isFinite(qty) || qty <= 0) return 0;
  const lower = (unit || '').toLowerCase();
  if (lower.includes('mt') || lower.includes('metric ton')) return qty;
  if (lower.includes('50kg') || lower.includes('bag')) return (qty * 50) / 1000;
  if (lower.includes('kg') || lower.includes('kilogram')) return qty / 1000;
  return qty;
}

export function isLocationMatch(preferredLocation: string, barangay: string): boolean {
  const pref = (preferredLocation || '').toLowerCase().trim();
  const brgy = (barangay || '').toLowerCase().trim();
  if (!pref) return true;
  if (
    pref.includes('all') ||
    pref.includes('citywide') ||
    pref.includes('butuan city wide') ||
    pref === 'butuan city'
  ) {
    return true;
  }
  if (!brgy) return false;
  return pref.includes(brgy);
}

export function matchesBiomassScope(biomassTypes: string[], recordType: string): boolean {
  if (!biomassTypes || biomassTypes.length === 0) return true;
  const lower = recordType.toLowerCase();
  return biomassTypes.some((bt) => bt.toLowerCase() === lower);
}

export interface MapSourcePoint {
  id: string;
  biomassType: string;
  sourceName: string;
  sourceType: string;
  barangay: string;
  lat: number;
  lng: number;
  reportedMT: number;
  availableMT: number;
  availableQuantity: number;
  unit: string;
  status: RecordStatus;
  isVerified: boolean;
  inPreferredArea: boolean;
  availabilityStart: string;
  availabilityEnd: string;
}

export interface SeasonalMonthBucket {
  monthKey: string; // YYYY-MM
  label: string; // e.g., Nov 2026
  activeRecordCount: number;
  verifiedRecordCount: number;
  availableMT: number;
  records: Array<{ id: string; biomassType: string; sourceName: string; availableMT: number; status: RecordStatus }>;
}

export interface ContributorShare {
  sourceName: string;
  barangay: string;
  sourceType: string;
  recordCount: number;
  verifiedCount: number;
  availableMT: number;
  sharePct: number;
}

export interface BiomassTypeBreakdown {
  biomassType: string;
  recordCount: number;
  verifiedCount: number;
  reportedMT: number;
  internalUseMT: number;
  reservedMT: number;
  availableMT: number;
}

export interface BarangayBreakdown {
  barangay: string;
  recordCount: number;
  verifiedCount: number;
  reportedMT: number;
  availableMT: number;
  sharePct: number;
}

export interface ReportAssessmentAnalytics {
  includedRecords: BiomassRecord[];
  verifiedIncludedRecords: BiomassRecord[];
  unconfirmedIncludedRecords: BiomassRecord[];
  recordsRequiringConfirmation: BiomassRecord[];
  adjacentVerifiedSources: BiomassRecord[];
  // Section A: Consolidated Supply Profile
  reportedMT: number;
  internalUseMT: number;
  reservedMT: number;
  availableMT: number;
  verifiedAvailableMT: number;
  unconfirmedAvailableMT: number;
  biomassBreakdown: BiomassTypeBreakdown[];
  // Section B: Geographic Mapping
  mapPoints: MapSourcePoint[];
  barangayBreakdown: BarangayBreakdown[];
  // Section C: Seasonal Availability
  seasonalBuckets: SeasonalMonthBucket[];
  recordsWithDatesCount: number;
  recordsMissingDatesCount: number;
  hasSufficientSeasonalData: boolean;
  seasonalCoverageSummary: string;
  // Section D: Project Supply Matching & Gap Analysis
  hasTargetQuantity: boolean;
  requiredQuantityDisplay: string;
  requiredMT: number;
  matchedQuantityMT: number;
  supplyGapMT: number; // > 0 means shortfall; <= 0 means surplus/buffer
  supplySurplusMT: number;
  coveragePct: number;
  unconfirmedPotentialMT: number;
  adjacentVerifiedMT: number;
  // Section E: Source Distribution & Concentration
  contributorShares: ContributorShare[];
  contributorCount: number;
  top1Contributor: ContributorShare | null;
  top1SharePct: number;
  top2SharePct: number;
  concentrationLabel:
    | 'No Verified Supply'
    | 'Single-Source Concentration'
    | 'High Concentration'
    | 'Moderate Concentration'
    | 'Distributed Supply';
  concentrationSummary: string;
  // Section F: Data Reliability & Freshness
  statusCounts: Record<string, number>;
  oldestValidationDate: string | null;
  newestValidationDate: string | null;
  newestUpdateDate: string | null;
  missingConditionNotesCount: number;
  // Section G: Auto-drafted Summary
  autoAssessmentSummary: string;
}

function getMonthKeysInRange(startStr: string, endStr: string): Array<{ key: string; label: string }> {
  if (!startStr || !endStr) return [];
  const start = new Date(startStr);
  const end = new Date(endStr);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return [];
  }
  const results: Array<{ key: string; label: string }> = [];
  const cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
  const endMonth = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), 1));
  let guard = 0;
  while (cursor <= endMonth && guard < 24) {
    const y = cursor.getUTCFullYear();
    const m = cursor.getUTCMonth();
    const key = `${y}-${String(m + 1).padStart(2, '0')}`;
    const label = cursor.toLocaleDateString('en-US', {
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
    results.push({ key, label });
    cursor.setUTCMonth(m + 1);
    guard += 1;
  }
  return results;
}

export function computeReportAssessment(
  report: ReportRequest,
  allRecords: BiomassRecord[],
  overrideIncludedIds?: string[]
): ReportAssessmentAnalytics {
  const baseRecords = allRecords.filter((r) => !r.isAggregationGroup && r.status !== 'DRAFT');

  const explicitIds =
    overrideIncludedIds ??
    (report.preparedReport?.includedRecordIds && report.preparedReport.includedRecordIds.length > 0
      ? report.preparedReport.includedRecordIds
      : null);

  const includedRecords = explicitIds
    ? baseRecords.filter((r) => explicitIds.includes(r.id))
    : baseRecords.filter(
        (r) =>
          matchesBiomassScope(report.biomassTypes, r.biomassType) &&
          isLocationMatch(report.preferredLocation, r.barangay) &&
          r.status === 'VALIDATED'
      );

  const verifiedIncludedRecords = includedRecords.filter(
    (r) => r.status === 'VALIDATED' && r.externalAvailability === 'Available to Others / Market'
  );
  const unconfirmedIncludedRecords = includedRecords.filter(
    (r) => r.status !== 'VALIDATED' || r.externalAvailability !== 'Available to Others / Market'
  );

  // Records in the same biomass scope requiring confirmation (either unconfirmed included, or pending/stale in DB)
  const unconfirmedStatuses: RecordStatus[] = ['SUBMITTED', 'UNDER_REVIEW', 'RETURNED', 'STALE'];
  const recordsRequiringConfirmation = baseRecords.filter((r) => {
    const inBiomass = matchesBiomassScope(report.biomassTypes, r.biomassType);
    if (!inBiomass) return false;
    return unconfirmedStatuses.includes(r.status);
  });

  // Additional verified sources matching biomass type outside selected area / outside explicit included IDs
  const includedIdSet = new Set(includedRecords.map((r) => r.id));
  const adjacentVerifiedSources = baseRecords.filter(
    (r) =>
      !includedIdSet.has(r.id) &&
      r.status === 'VALIDATED' &&
      r.externalAvailability === 'Available to Others / Market' &&
      matchesBiomassScope(report.biomassTypes, r.biomassType)
  );

  // Section A totals
  const reportedMT = includedRecords.reduce((s, r) => s + r.reportedMetricTons, 0);
  const internalUseMT = includedRecords.reduce(
    (s, r) => s + toMetricTons(r.internalUseQuantity, r.unit),
    0
  );
  const reservedMT = includedRecords.reduce(
    (s, r) => s + toMetricTons(r.reservedQuantity, r.unit),
    0
  );
  const availableMT = includedRecords.reduce((s, r) => s + r.availableMetricTons, 0);
  const verifiedAvailableMT = verifiedIncludedRecords.reduce((s, r) => s + r.availableMetricTons, 0);
  const unconfirmedAvailableMT = unconfirmedIncludedRecords.reduce(
    (s, r) => s + r.availableMetricTons,
    0
  );

  const typeMap = new Map<string, BiomassTypeBreakdown>();
  includedRecords.forEach((r) => {
    const cur = typeMap.get(r.biomassType) ?? {
      biomassType: r.biomassType,
      recordCount: 0,
      verifiedCount: 0,
      reportedMT: 0,
      internalUseMT: 0,
      reservedMT: 0,
      availableMT: 0,
    };
    cur.recordCount += 1;
    if (r.status === 'VALIDATED') cur.verifiedCount += 1;
    cur.reportedMT += r.reportedMetricTons;
    cur.internalUseMT += toMetricTons(r.internalUseQuantity, r.unit);
    cur.reservedMT += toMetricTons(r.reservedQuantity, r.unit);
    cur.availableMT += r.availableMetricTons;
    typeMap.set(r.biomassType, cur);
  });
  const biomassBreakdown = Array.from(typeMap.values()).sort(
    (a, b) => b.availableMT - a.availableMT
  );

  // Section B: Geographic Mapping & Barangay Distribution (verified scope sources only)
  const mapSourceSet = new Map<string, BiomassRecord>();
  includedRecords.forEach((r) => mapSourceSet.set(r.id, r));

  const mapPoints: MapSourcePoint[] = Array.from(mapSourceSet.values()).map((r) => ({
    id: r.id,
    biomassType: r.biomassType,
    sourceName: r.sourceName,
    sourceType: r.sourceType,
    barangay: r.barangay,
    lat: r.coordinates.lat,
    lng: r.coordinates.lng,
    reportedMT: r.reportedMetricTons,
    availableMT: r.availableMetricTons,
    availableQuantity: r.availableQuantity,
    unit: r.unit,
    status: r.status,
    isVerified: r.status === 'VALIDATED',
    inPreferredArea: isLocationMatch(report.preferredLocation, r.barangay),
    availabilityStart: r.availabilityStart,
    availabilityEnd: r.availabilityEnd,
  }));

  const brgyMap = new Map<string, BarangayBreakdown>();
  includedRecords.forEach((r) => {
    const cur = brgyMap.get(r.barangay) ?? {
      barangay: r.barangay,
      recordCount: 0,
      verifiedCount: 0,
      reportedMT: 0,
      availableMT: 0,
      sharePct: 0,
    };
    cur.recordCount += 1;
    if (r.status === 'VALIDATED') cur.verifiedCount += 1;
    cur.reportedMT += r.reportedMetricTons;
    cur.availableMT += r.availableMetricTons;
    brgyMap.set(r.barangay, cur);
  });
  const barangayBreakdown = Array.from(brgyMap.values())
    .map((b) => ({
      ...b,
      sharePct: availableMT > 0 ? (b.availableMT / availableMT) * 100 : 0,
    }))
    .sort((a, b) => b.availableMT - a.availableMT);

  // Section C: Seasonal Availability Analysis (never invent missing trends)
  const monthMap = new Map<string, SeasonalMonthBucket>();
  let recordsWithDatesCount = 0;
  let recordsMissingDatesCount = 0;

  includedRecords.forEach((r) => {
    const months = getMonthKeysInRange(r.availabilityStart, r.availabilityEnd);
    if (months.length === 0) {
      recordsMissingDatesCount += 1;
      return;
    }
    recordsWithDatesCount += 1;
    months.forEach(({ key, label }) => {
      const cur = monthMap.get(key) ?? {
        monthKey: key,
        label,
        activeRecordCount: 0,
        verifiedRecordCount: 0,
        availableMT: 0,
        records: [],
      };
      cur.activeRecordCount += 1;
      if (r.status === 'VALIDATED') cur.verifiedRecordCount += 1;
      cur.availableMT += r.availableMetricTons;
      cur.records.push({
        id: r.id,
        biomassType: r.biomassType,
        sourceName: r.sourceName,
        availableMT: r.availableMetricTons,
        status: r.status,
      });
      monthMap.set(key, cur);
    });
  });

  const seasonalBuckets = Array.from(monthMap.values()).sort((a, b) =>
    a.monthKey.localeCompare(b.monthKey)
  );

  // Require >= 6 months of distinct recorded seasonal data to assert multi-season trends
  const hasSufficientSeasonalData = seasonalBuckets.length >= 6 && recordsWithDatesCount >= 4;
  const seasonalCoverageSummary =
    seasonalBuckets.length === 0
      ? 'No explicit availability start/end dates are recorded across the selected records. Multi-month or seasonal patterns cannot be evaluated from current records.'
      : hasSufficientSeasonalData
      ? `Recorded availability spans ${seasonalBuckets.length} calendar months (${seasonalBuckets[0].label} – ${seasonalBuckets[seasonalBuckets.length - 1].label}) across ${recordsWithDatesCount} dated source record(s).`
      : `Recorded availability windows currently span ${seasonalBuckets.length} month(s) (${seasonalBuckets[0].label} – ${seasonalBuckets[seasonalBuckets.length - 1].label}) from active short-term inventory logs. Historical dry-season vs. wet-season harvest time series are not yet sufficient in AgriCycle to extrapolate seasonal trends for ${report.reportingPeriod}.`;

  // Section D: Project Supply Matching & Gap Analysis
  const hasTargetQuantity =
    typeof report.requiredQuantity === 'number' &&
    Number.isFinite(report.requiredQuantity) &&
    report.requiredQuantity > 0;
  const requiredUnit = report.requiredUnit || 'Metric Tons (MT)';
  const requiredMT = hasTargetQuantity
    ? toMetricTons(report.requiredQuantity as number, requiredUnit)
    : 0;
  const requiredQuantityDisplay = hasTargetQuantity
    ? `${(report.requiredQuantity as number).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${requiredUnit}`
    : 'Not specified';

  const matchedQuantityMT = hasTargetQuantity ? Math.min(requiredMT, verifiedAvailableMT) : verifiedAvailableMT;
  const rawDiff = hasTargetQuantity ? requiredMT - verifiedAvailableMT : 0;
  const supplyGapMT = rawDiff > 0 ? rawDiff : 0;
  const supplySurplusMT = rawDiff < 0 ? Math.abs(rawDiff) : 0;
  const coveragePct =
    hasTargetQuantity && requiredMT > 0
      ? Math.min(100, (verifiedAvailableMT / requiredMT) * 100)
      : verifiedAvailableMT > 0
      ? 100
      : 0;

  const unconfirmedPotentialMT = recordsRequiringConfirmation.reduce(
    (s, r) => s + r.availableMetricTons,
    0
  );
  const adjacentVerifiedMT = adjacentVerifiedSources.reduce(
    (s, r) => s + r.availableMetricTons,
    0
  );

  // Section E: Source Distribution & Supply Concentration
  const contribMap = new Map<string, ContributorShare>();
  includedRecords.forEach((r) => {
    const key = `${r.sourceName}__${r.barangay}`;
    const cur = contribMap.get(key) ?? {
      sourceName: r.sourceName,
      barangay: r.barangay,
      sourceType: r.sourceType,
      recordCount: 0,
      verifiedCount: 0,
      availableMT: 0,
      sharePct: 0,
    };
    cur.recordCount += 1;
    if (r.status === 'VALIDATED') cur.verifiedCount += 1;
    cur.availableMT += r.availableMetricTons;
    contribMap.set(key, cur);
  });

  const contributorShares = Array.from(contribMap.values())
    .map((c) => ({
      ...c,
      sharePct: availableMT > 0 ? (c.availableMT / availableMT) * 100 : 0,
    }))
    .sort((a, b) => b.availableMT - a.availableMT);

  const contributorCount = contributorShares.length;
  const top1Contributor = contributorShares[0] ?? null;
  const top1SharePct = top1Contributor ? top1Contributor.sharePct : 0;
  const top2SharePct =
    contributorShares.slice(0, 2).reduce((s, c) => s + c.sharePct, 0);

  let concentrationLabel: ReportAssessmentAnalytics['concentrationLabel'] = 'Distributed Supply';
  if (availableMT <= 0 || contributorCount === 0) {
    concentrationLabel = 'No Verified Supply';
  } else if (contributorCount === 1) {
    concentrationLabel = 'Single-Source Concentration';
  } else if (top1SharePct >= 50) {
    concentrationLabel = 'High Concentration';
  } else if (top1SharePct >= 35 || contributorCount === 2) {
    concentrationLabel = 'Moderate Concentration';
  }

  const concentrationSummary =
    contributorCount === 0
      ? 'No contributor volume is currently included in this assessment scope.'
      : contributorCount === 1 && top1Contributor
      ? `100.0% of recorded supply (${top1Contributor.availableMT.toFixed(2)} MT) comes from a single contributor (${top1Contributor.sourceName} in ${top1Contributor.barangay}). Disruption or internal retention at this source would affect the entire assessed volume.`
      : top1Contributor
      ? `Supply is distributed across ${contributorCount} contributors. The largest source (${top1Contributor.sourceName}, ${top1Contributor.barangay}) accounts for ${top1SharePct.toFixed(1)}% (${top1Contributor.availableMT.toFixed(2)} MT) of assessed available volume${
          top1SharePct >= 50
            ? ', indicating high dependency on one contributor.'
            : top1SharePct >= 35
            ? ', indicating moderate concentration.'
            : ', reflecting balanced multi-source distribution.'
        }`
      : '';

  // Section F: Data Reliability & Freshness
  const statusCounts: Record<string, number> = {};
  [...includedRecords, ...recordsRequiringConfirmation].forEach((r) => {
    statusCounts[r.status] = (statusCounts[r.status] ?? 0) + 1;
  });

  const valDates = includedRecords
    .map((r) => r.lastValidatedAt)
    .filter(Boolean)
    .sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
  const updDates = includedRecords
    .map((r) => r.lastUpdatedAt)
    .filter(Boolean)
    .sort((a, b) => new Date(a).getTime() - new Date(b).getTime());

  const missingConditionNotesCount = includedRecords.filter(
    (r) => !r.conditionNotes || !r.conditionNotes.trim()
  ).length;

  // Section G: Auto Assessment Summary (clean customer-facing business summary)
  const summaryParts: string[] = [];
  summaryParts.push(
    `Across ${report.preferredLocation}, AgriCycle identified ${verifiedIncludedRecords.length} verified biomass source(s) providing ${verifiedAvailableMT.toFixed(2)} MT of available ${report.biomassTypes.join(' / ')} (${reportedMT.toFixed(2)} MT total reported, less ${internalUseMT.toFixed(2)} MT for internal use and ${reservedMT.toFixed(2)} MT reserved).`
  );
  if (hasTargetQuantity) {
    if (supplyGapMT > 0) {
      summaryParts.push(
        `Against the target requirement of ${requiredQuantityDisplay} (${requiredMT.toFixed(2)} MT), current verified supply covers ${coveragePct.toFixed(1)}% (${matchedQuantityMT.toFixed(2)} MT), leaving a preliminary supply gap of ${supplyGapMT.toFixed(2)} MT.`
      );
    } else {
      summaryParts.push(
        `Against the target requirement of ${requiredQuantityDisplay} (${requiredMT.toFixed(2)} MT), current verified supply covers 100% of the requested volume with an unallocated buffer of ${supplySurplusMT.toFixed(2)} MT.`
      );
    }
  }
  if (recordsRequiringConfirmation.length > 0) {
    summaryParts.push(
      'Some biomass records were excluded because they require verification or updated information.'
    );
  }
  if (!hasSufficientSeasonalData) {
    summaryParts.push(
      'Seasonal information reflects active inventory windows because multi-year harvest history is limited.'
    );
  }

  return {
    includedRecords,
    verifiedIncludedRecords,
    unconfirmedIncludedRecords,
    recordsRequiringConfirmation,
    adjacentVerifiedSources,
    reportedMT,
    internalUseMT,
    reservedMT,
    availableMT,
    verifiedAvailableMT,
    unconfirmedAvailableMT,
    biomassBreakdown,
    mapPoints,
    barangayBreakdown,
    seasonalBuckets,
    recordsWithDatesCount,
    recordsMissingDatesCount,
    hasSufficientSeasonalData,
    seasonalCoverageSummary,
    hasTargetQuantity,
    requiredQuantityDisplay,
    requiredMT,
    matchedQuantityMT,
    supplyGapMT,
    supplySurplusMT,
    coveragePct,
    unconfirmedPotentialMT,
    adjacentVerifiedMT,
    contributorShares,
    contributorCount,
    top1Contributor,
    top1SharePct,
    top2SharePct,
    concentrationLabel,
    concentrationSummary,
    statusCounts,
    oldestValidationDate: valDates[0] ?? null,
    newestValidationDate: valDates[valDates.length - 1] ?? null,
    newestUpdateDate: updDates[updDates.length - 1] ?? null,
    missingConditionNotesCount,
    autoAssessmentSummary: summaryParts.join(' '),
  };
}
