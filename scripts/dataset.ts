import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { INITIAL_STORE_STATE } from '../src/data/seedData.ts';
import {
  applySyntheticDataset,
  BUTUAN_BARANGAY_CENTROIDS,
  purgeSyntheticDataset,
  SYNTHETIC_BATCH_ID,
} from '../src/data/syntheticDataset.ts';
import { toKilograms } from '../src/lib/format.ts';
import { computeReportAssessment, toMetricTons } from '../src/lib/reportAnalytics.ts';
import { findCombinedSupplyMatches } from '../src/lib/supplyMatching.ts';
import type { RecordStatus, StoreState } from '../src/types/agricycle.ts';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_PATH = path.join(DATA_DIR, 'agricycle-store.json');

function hashPasswordDeterministic(plain: string, saltSeed: string): string {
  const salt = crypto.createHash('sha256').update(`agricycle:${saltSeed}`).digest('hex').slice(0, 32);
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function loadStoreFile(): StoreState {
  if (fs.existsSync(STORE_PATH)) {
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as StoreState;
    return {
      ...parsed,
      historicalObservations: parsed.historicalObservations ?? [],
    };
  }
  return JSON.parse(JSON.stringify(INITIAL_STORE_STATE)) as StoreState;
}

function saveStoreFile(store: StoreState): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tempPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(store, null, 2), 'utf-8');
  fs.renameSync(tempPath, STORE_PATH);
}

function summarizeCounts(store: StoreState) {
  const individualRecords = store.records.filter((r) => !r.isAggregationGroup);
  const aggregationGroups = store.records.filter((r) => r.isAggregationGroup);
  const totalMessages = store.inquiries.reduce((acc, i) => acc + i.messages.length, 0);
  const buyers = store.users.filter((u) => u.role === 'BUYER');
  return {
    users: store.users.length,
    buyers: buyers.length,
    sources: store.sources.length,
    individualRecords: individualRecords.length,
    aggregationGroups: aggregationGroups.length,
    historicalObservations: (store.historicalObservations ?? []).length,
    inquiries: store.inquiries.length,
    inquiryMessages: totalMessages,
    quotations: store.quotations.length,
    services: store.services.length,
    reportRequests: store.reportRequests.length,
    feedbacks: store.feedbacks.length,
    referenceData: store.referenceData.length,
    auditLogs: store.auditLogs.length,
    adminNotifications: store.adminNotifications.length,
  };
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

function runVerify(store: StoreState) {
  const counts = summarizeCounts(store);
  console.log('=== Store Counts ===');
  console.table(counts);

  // 1. Unique IDs across every collection
  const assertUniqueIds = (name: string, items: Array<{ id: string }>) => {
    const seen = new Set<string>();
    for (const item of items) {
      assert(!seen.has(item.id), `Duplicate ID ${item.id} in ${name}`);
      seen.add(item.id);
    }
  };
  assertUniqueIds('users', store.users);
  assertUniqueIds('sources', store.sources);
  assertUniqueIds('records', store.records);
  assertUniqueIds('historicalObservations', store.historicalObservations ?? []);
  assertUniqueIds('inquiries', store.inquiries);
  assertUniqueIds('quotations', store.quotations);
  assertUniqueIds('services', store.services);
  assertUniqueIds('reportRequests', store.reportRequests);
  assertUniqueIds('feedbacks', store.feedbacks);
  assertUniqueIds('referenceData', store.referenceData);
  assertUniqueIds('auditLogs', store.auditLogs);
  assertUniqueIds('adminNotifications', store.adminNotifications);

  // 2. Unique buyer emails & source names + scrypt password hashes
  const emails = new Set<string>();
  for (const u of store.users) {
    const key = u.email.toLowerCase();
    assert(!emails.has(key), `Duplicate user email: ${u.email}`);
    emails.add(key);
    assert(u.password.length > 0, `User ${u.id} missing password`);
    if (u.isSyntheticTestData) {
      assert(u.password.startsWith('scrypt:'), `Synthetic user ${u.id} password is not scrypt-hashed`);
    }
  }
  const sourceNames = new Set<string>();
  for (const s of store.sources) {
    const key = s.name.toLowerCase();
    assert(!sourceNames.has(key), `Duplicate source name: ${s.name}`);
    sourceNames.add(key);
  }

  // 3. Exact expected scale minimums
  assert(counts.sources >= 30, `Expected >= 30 sources, got ${counts.sources}`);
  assert(counts.individualRecords >= 120, `Expected >= 120 individual records, got ${counts.individualRecords}`);
  assert(counts.aggregationGroups >= 4, `Expected >= 4 aggregation groups, got ${counts.aggregationGroups}`);
  assert(counts.historicalObservations >= 144, `Expected >= 144 historical observations, got ${counts.historicalObservations}`);
  assert(counts.buyers >= 10, `Expected >= 10 buyer accounts, got ${counts.buyers}`);
  assert(counts.inquiries >= 25, `Expected >= 25 inquiries, got ${counts.inquiries}`);
  assert(counts.inquiryMessages >= 50, `Expected >= 50 inquiry messages, got ${counts.inquiryMessages}`);
  assert(counts.quotations >= 12, `Expected >= 12 quotations, got ${counts.quotations}`);
  assert(counts.services >= 12, `Expected >= 12 service coordinations, got ${counts.services}`);
  assert(counts.reportRequests >= 10, `Expected >= 10 custom reports, got ${counts.reportRequests}`);
  assert(counts.feedbacks >= 10, `Expected >= 10 feedbacks, got ${counts.feedbacks}`);

  // 4. Inventory Math & Foreign Key Integrity on all records
  const sourceIds = new Set(store.sources.map((s) => s.id));
  const recordIds = new Set(store.records.map((r) => r.id));
  for (const rec of store.records) {
    if (!rec.isAggregationGroup) {
      if (rec.sourceId) {
        assert(sourceIds.has(rec.sourceId), `Record ${rec.id} references missing sourceId ${rec.sourceId}`);
      }
    } else {
      const hasMembers =
        (Array.isArray(rec.memberRecordIds) && rec.memberRecordIds.length > 0) ||
        (Array.isArray(rec.memberSources) && rec.memberSources.length > 0);
      assert(hasMembers, `Aggregation group ${rec.id} missing memberRecordIds/memberSources`);
      if (Array.isArray(rec.memberRecordIds)) {
        for (const childId of rec.memberRecordIds) {
          assert(
            recordIds.has(childId),
            `Aggregation group ${rec.id} references missing child record ${childId}`
          );
        }
      }
    }

    assert(rec.reportedQuantity >= 0, `Record ${rec.id} negative reportedQuantity`);
    assert(rec.internalUseQuantity >= 0, `Record ${rec.id} negative internalUseQuantity`);
    assert(rec.reservedQuantity >= 0, `Record ${rec.id} negative reservedQuantity`);
    assert(rec.availableQuantity >= 0, `Record ${rec.id} negative availableQuantity`);

    const expectedAvail = Number(
      (rec.reportedQuantity - rec.internalUseQuantity - rec.reservedQuantity).toFixed(4)
    );
    assert(
      Math.abs(rec.availableQuantity - expectedAvail) < 0.01,
      `Record ${rec.id} availableQuantity (${rec.availableQuantity}) != reported - internal - reserved (${expectedAvail})`
    );
    const expectedAvailMt = Number(toMetricTons(rec.availableQuantity, rec.unit).toFixed(3));
    assert(
      Math.abs(rec.availableMetricTons - expectedAvailMt) < 0.02,
      `Record ${rec.id} availableMetricTons (${rec.availableMetricTons}) != converted (${expectedAvailMt})`
    );
    if (!rec.isAggregationGroup) {
      assert(
        BUTUAN_BARANGAY_CENTROIDS[rec.barangay] !== undefined,
        `Record ${rec.id} uses unknown barangay ${rec.barangay}`
      );
    }
  }

  // 5. Inquiry, Quotation, Service math & linking integrity
  const userIds = new Set(store.users.map((u) => u.id));
  const inquiryIds = new Set(store.inquiries.map((i) => i.id));
  for (const inq of store.inquiries) {
    if (inq.recordId && inq.recordId !== 'COMBINED-MATCH') {
      assert(recordIds.has(inq.recordId), `Inquiry ${inq.id} references missing record ${inq.recordId}`);
    }
    assert(userIds.has(inq.buyerId), `Inquiry ${inq.id} references missing buyer ${inq.buyerId}`);
    if (inq.sourceAllocations) {
      for (const a of inq.sourceAllocations) {
        assert(recordIds.has(a.recordId), `Inquiry ${inq.id} allocation references missing record ${a.recordId}`);
      }
    }
  }
  for (const q of store.quotations) {
    assert(inquiryIds.has(q.inquiryId), `Quotation ${q.id} references missing inquiry ${q.inquiryId}`);
    const expectedTotal = Number(
      (
        q.aggregationHandlingFee +
        q.storageServiceFee +
        q.warehouseRentalPassThrough +
        q.transportationCost +
        q.otherServiceCosts
      ).toFixed(2)
    );
    assert(
      Math.abs(q.totalServiceCharges - expectedTotal) < 0.1,
      `Quotation ${q.id} totalServiceCharges (${q.totalServiceCharges}) != component sum (${expectedTotal})`
    );
  }
  for (const s of store.services) {
    if (s.relatedInquiryId) {
      assert(
        inquiryIds.has(s.relatedInquiryId),
        `Service ${s.id} references missing inquiry ${s.relatedInquiryId}`
      );
    }
    if (typeof s.aggregationHandlingFee === 'number' && s.aggregationHandlingFee > 0) {
      const qtyKg = toKilograms(s.quantity, s.unit);
      const expectedHandling = Number((qtyKg * 0.2).toFixed(2));
      assert(
        Math.abs(s.aggregationHandlingFee - expectedHandling) < 0.1,
        `Service ${s.id} aggregationHandlingFee (${s.aggregationHandlingFee}) != qtyKg * 0.20 (${expectedHandling})`
      );
    }
  }

  // 6. Biomass Type & Non-Draft Status coverage
  const indiv = store.records.filter((r) => !r.isAggregationGroup);
  const expectedTypes = [
    'Rice Husk',
    'Rice Straw',
    'Coconut Husk',
    'Coconut Shell',
    'Corn Cob',
    'Corn Stalk/Residue',
    'Wood Chips',
    'Sawdust',
  ];
  for (const t of expectedTypes) {
    assert(indiv.some((r) => r.biomassType === t), `Missing biomassType ${t}`);
  }
  const expectedStatuses: RecordStatus[] = [
    'VALIDATED',
    'SUBMITTED',
    'UNDER_REVIEW',
    'RETURNED',
    'REJECTED',
    'STALE',
    'UNAVAILABLE',
  ];
  for (const st of expectedStatuses) {
    assert(indiv.some((r) => r.status === st), `Missing record status ${st}`);
  }

  // 7. Historical Observation separation
  const hist = store.historicalObservations ?? [];
  const monthSet = new Set(hist.map((h) => h.observationMonth));
  assert(monthSet.size === 12, `Expected 12 distinct historical months, got ${monthSet.size}`);
  for (const h of hist) {
    assert(h.isHistoricalObservation === true, `Historical obs ${h.id} missing isHistoricalObservation=true`);
    assert(!recordIds.has(h.id), `Historical ID ${h.id} collides with active records`);
  }

  // 8. Combined Supply Scenarios A-J Verification
  // Scenario A: Libertad Rice Husk Dry 5 MT single source (REC-1028)
  const scenA = findCombinedSupplyMatches(store.records, {
    biomassType: 'Rice Husk',
    requiredQuantity: 5,
    requiredUnit: 'Metric Tons (MT)',
    preferredArea: 'Libertad',
    restrictToArea: true,
    conditionRequirement: 'Dry (<14% moisture)',
  });
  assert(scenA.isSufficient, 'Scenario A should be sufficient');
  assert(scenA.allocations.length === 1, 'Scenario A should match 1 single source');
  assert(scenA.allocations.some((a) => a.record.id === 'REC-1028'), 'Scenario A should include REC-1028');

  // Scenario B: Baan Km. 3 Rice Husk Dry 10 MT exact 2-source match
  const scenB = findCombinedSupplyMatches(store.records, {
    biomassType: 'Rice Husk',
    requiredQuantity: 10,
    requiredUnit: 'Metric Tons (MT)',
    preferredArea: 'Baan Km. 3',
    restrictToArea: true,
    conditionRequirement: 'Dry (<14% moisture)',
  });
  assert(scenB.isSufficient, 'Scenario B should be sufficient');
  assert(scenB.allocations.length === 2, `Scenario B expected 2 sources, got ${scenB.allocations.length}`);
  assert(Math.abs(scenB.gapMt) < 0.001, 'Scenario B gap should be 0');

  // Scenario C: Taguibo Rice Husk Dry 10 MT across multiple smaller sources
  const scenC = findCombinedSupplyMatches(store.records, {
    biomassType: 'Rice Husk',
    requiredQuantity: 10,
    requiredUnit: 'Metric Tons (MT)',
    preferredArea: 'Taguibo',
    restrictToArea: true,
    conditionRequirement: 'Dry (<14% moisture)',
  });
  assert(scenC.isSufficient, 'Scenario C should be sufficient');
  assert(scenC.allocations.length === 3, `Scenario C expected 3 small sources, got ${scenC.allocations.length}`);

  // Scenario D: Citywide Sawdust Dry 30 MT -> 20 MT available + 10 MT gap
  const scenD = findCombinedSupplyMatches(store.records, {
    biomassType: 'Sawdust',
    requiredQuantity: 30,
    requiredUnit: 'Metric Tons (MT)',
    preferredArea: 'ALL',
    restrictToArea: false,
    conditionRequirement: 'Dry (<14% moisture)',
  });
  assert(!scenD.isSufficient, 'Scenario D should show partial shortfall');
  assert(
    Math.abs(scenD.totalCompatibleAvailableMt - 20) < 0.01,
    `Scenario D expected 20 MT compatible, got ${scenD.totalCompatibleAvailableMt}`
  );
  assert(Math.abs(scenD.gapMt - 10) < 0.01, `Scenario D expected 10 MT gap, got ${scenD.gapMt}`);

  // Scenario E: Moisture mismatch excludes wet/semi-dry sources when Dry is requested
  const scenE = findCombinedSupplyMatches(store.records, {
    biomassType: 'Rice Husk',
    requiredQuantity: 15,
    requiredUnit: 'Metric Tons (MT)',
    preferredArea: 'Taguibo',
    restrictToArea: true,
    conditionRequirement: 'Dry (<14% moisture)',
  });
  assert(
    scenE.excludedRecords.some((e) => e.status === 'CONDITION_MISMATCH'),
    'Scenario E should explicitly note moisture condition mismatches'
  );

  // Scenario F: Future Jan-Feb 2027 window excludes Nov-Dec 2026 only records
  const scenF = findCombinedSupplyMatches(store.records, {
    biomassType: 'Rice Husk',
    requiredQuantity: 10,
    requiredUnit: 'Metric Tons (MT)',
    preferredArea: 'ALL',
    restrictToArea: false,
    collectionStart: '2027-01-12',
    collectionEnd: '2027-02-25',
    conditionRequirement: 'ANY',
  });
  assert(scenF.isSufficient, 'Scenario F future window should match 2027 Rice Husk records');
  assert(
    scenF.allocations.some((a) => a.record.id === 'REC-2022'),
    'Scenario F should match future-window record REC-2022'
  );
  assert(
    scenF.excludedRecords.some((e) => e.status === 'DATE_MISMATCH'),
    'Scenario F should record non-overlapping date exclusions'
  );

  // Scenario H: Excludes unconfirmed location & expired records (Sawdust REC-2015, REC-2016)
  const scenH = findCombinedSupplyMatches(store.records, {
    biomassType: 'Sawdust',
    requiredQuantity: 5,
    requiredUnit: 'Metric Tons (MT)',
    preferredArea: 'ALL',
    restrictToArea: false,
    conditionRequirement: 'ANY',
  });
  assert(
    scenH.excludedRecords.some((e) => e.recordId === 'REC-2015' && e.status === 'UNCONFIRMED_LOCATION'),
    'Scenario H should exclude unconfirmed-location record REC-2015'
  );
  assert(
    scenH.excludedRecords.some((e) => e.recordId === 'REC-2016' && e.status === 'EXPIRED'),
    'Scenario H should exclude expired-window record REC-2016'
  );

  // Scenario J: Every biomass listing and combined match has an active per-kg price (0 awaiting confirmation)
  const scenJ = findCombinedSupplyMatches(store.records, {
    biomassType: 'Wood Chips',
    requiredQuantity: 60,
    requiredUnit: 'Metric Tons (MT)',
    preferredArea: 'ALL',
    restrictToArea: false,
    conditionRequirement: 'ANY',
  });
  assert(
    scenJ.awaitingPriceCount === 0 &&
      scenA.awaitingPriceCount === 0 &&
      (scenJ.confirmedPriceSubtotal ?? 0) > 0 &&
      store.records.every((r) => typeof r.supplierPriceAmount === 'number' && r.supplierPriceAmount > 0),
    'Scenario J should ensure 100% of biomass records and combined matches have an active per-kg price'
  );

  // 9. Report Assessment engine check on RPT-306
  const rpt306 = store.reportRequests.find((r) => r.id === 'RPT-306');
  assert(rpt306 !== undefined, 'Missing RPT-306');
  const assessment = computeReportAssessment(
    rpt306,
    store.records,
    rpt306.preparedReport?.includedRecordIds
  );
  assert(assessment.includedRecords.length > 0, 'RPT-306 assessment has 0 included records');

  // 10. Idempotency + Selective Purge Preservation simulation (in-memory)
  const twice = applySyntheticDataset(store, hashPasswordDeterministic);
  assert(
    twice.records.length === store.records.length &&
      twice.sources.length === store.sources.length &&
      twice.inquiries.length === store.inquiries.length &&
      (twice.historicalObservations?.length ?? 0) === (store.historicalObservations?.length ?? 0),
    'applySyntheticDataset is not idempotent!'
  );

  const userCustomSource = {
    ...store.sources[0],
    id: 'SRC-USER-TEST',
    name: 'User Custom Preservation Check Source',
    isSyntheticTestData: undefined,
    datasetBatchId: undefined,
  };
  const withCustom: StoreState = {
    ...twice,
    sources: [...twice.sources, userCustomSource],
  };
  const purged = purgeSyntheticDataset(withCustom, SYNTHETIC_BATCH_ID);
  assert(
    purged.sources.some((s) => s.id === 'SRC-01') &&
      purged.sources.some((s) => s.id === 'SRC-USER-TEST') &&
      !purged.sources.some((s) => s.datasetBatchId === SYNTHETIC_BATCH_ID),
    'purgeSyntheticDataset did not selectively remove only tagged synthetic records!'
  );

  console.log('ALL VERIFICATION CHECKS PASSED!');
}

const command = process.argv[2] || 'verify';

if (command === 'populate') {
  const before = loadStoreFile();
  const beforeCounts = summarizeCounts(before);
  const after = applySyntheticDataset(before, hashPasswordDeterministic);
  saveStoreFile(after);
  const afterCounts = summarizeCounts(after);
  console.log(`Applied synthetic batch ${SYNTHETIC_BATCH_ID} to ${STORE_PATH}`);
  console.log('Before:', beforeCounts);
  console.log('After :', afterCounts);
} else if (command === 'purge') {
  const before = loadStoreFile();
  const beforeCounts = summarizeCounts(before);
  const after = purgeSyntheticDataset(before, SYNTHETIC_BATCH_ID);
  saveStoreFile(after);
  const afterCounts = summarizeCounts(after);
  console.log(`Purged synthetic batch ${SYNTHETIC_BATCH_ID} from ${STORE_PATH}`);
  console.log('Before:', beforeCounts);
  console.log('After :', afterCounts);
} else if (command === 'verify') {
  const store = loadStoreFile();
  runVerify(store);
} else {
  console.error(`Unknown command: ${command}. Use: populate | purge | verify`);
  process.exit(1);
}
