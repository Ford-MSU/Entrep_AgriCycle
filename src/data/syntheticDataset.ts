import type {
  AdminNotification,
  AuditLogEntry,
  BiomassRecord,
  ContributorSource,
  FeedbackCategory,
  FeedbackStatus,
  HistoricalBiomassObservation,
  Inquiry,
  InquiryStatus,
  InstitutionalFeedback,
  QuotationStatus,
  RecordStatus,
  ReferenceDataItem,
  ReportRequest,
  ReportRequestStatus,
  SeasonClassification,
  ServiceCoordinationRecord,
  ServiceCoordinationStatus,
  ServiceQuotation,
  SourceCategory,
  StoreState,
  UserAccount,
} from '../types/agricycle';
import { getCatalogPricePerKg, getRecordPricePerKg, toKilograms } from '../lib/format';

export const SYNTHETIC_BATCH_ID = 'SYNTH_2026_V1';

export const BUTUAN_BARANGAY_CENTROIDS: Record<string, { lat: number; lng: number }> = {
  Libertad: { lat: 8.9432, lng: 125.4985 },
  'Bit-os': { lat: 8.9185, lng: 125.534 },
  Ampayon: { lat: 8.9565, lng: 125.605 },
  Lumbocan: { lat: 8.989, lng: 125.5125 },
  Antongalon: { lat: 8.9612, lng: 125.582 },
  Anticala: { lat: 8.9845, lng: 125.631 },
  Bonbon: { lat: 8.929, lng: 125.509 },
  Basag: { lat: 8.971, lng: 125.548 },
  Taguibo: { lat: 8.9675, lng: 125.595 },
  Ambago: { lat: 8.963, lng: 125.504 },
  'Baan Km. 3': { lat: 8.951, lng: 125.558 },
  Bancasi: { lat: 8.948, lng: 125.479 },
  Doongan: { lat: 8.957, lng: 125.524 },
  Lemon: { lat: 8.938, lng: 125.576 },
  'Los Angeles': { lat: 8.994, lng: 125.612 },
  Mahogany: { lat: 8.947, lng: 125.549 },
  Pangabugan: { lat: 8.934, lng: 125.546 },
  'San Vicente': { lat: 8.923, lng: 125.549 },
  Sumilihon: { lat: 8.999, lng: 125.598 },
  Taligaman: { lat: 8.949, lng: 125.591 },
};

function toMT(qty: number, unit: string): number {
  const lower = unit.toLowerCase();
  if (lower.includes('mt') || lower.includes('metric ton')) return Number(qty.toFixed(3));
  if (lower.includes('50kg') || lower.includes('bag')) return Number(((qty * 50) / 1000).toFixed(3));
  if (lower.includes('kg') || lower.includes('kilogram')) return Number((qty / 1000).toFixed(3));
  return Number(qty.toFixed(3));
}

function toKg(qty: number, unit: string): number {
  const lower = unit.toLowerCase();
  if (lower.includes('mt') || lower.includes('metric ton')) return Number((qty * 1000).toFixed(2));
  if (lower.includes('50kg') || lower.includes('bag')) return Number((qty * 50).toFixed(2));
  return Number(qty.toFixed(2));
}

function jitterCoords(
  barangay: string,
  seedIdx: number
): { lat: number; lng: number } {
  const base = BUTUAN_BARANGAY_CENTROIDS[barangay] ?? { lat: 8.953, lng: 125.545 };
  const latOffset = (((seedIdx * 37) % 11) - 5) * 0.00045;
  const lngOffset = (((seedIdx * 53) % 11) - 5) * 0.00045;
  return {
    lat: Number((base.lat + latOffset).toFixed(4)),
    lng: Number((base.lng + lngOffset).toFixed(4)),
  };
}

export interface SyntheticDatasetBundle {
  referenceData: ReferenceDataItem[];
  sources: ContributorSource[];
  records: BiomassRecord[];
  historicalObservations: HistoricalBiomassObservation[];
  users: UserAccount[];
  inquiries: Inquiry[];
  quotations: ServiceQuotation[];
  services: ServiceCoordinationRecord[];
  reportRequests: ReportRequest[];
  feedbacks: InstitutionalFeedback[];
  auditLogs: AuditLogEntry[];
  adminNotifications: AdminNotification[];
}

export function buildSyntheticDataset(
  hashPasswordFn: (plain: string, saltSeed: string) => string
): SyntheticDatasetBundle {
  const tag = {
    isSyntheticTestData: true,
    datasetBatchId: SYNTHETIC_BATCH_ID,
  } as const;

  const refTimestamp = '2026-11-12T08:00:00.000Z';
  const referenceData: ReferenceDataItem[] = [
    {
      id: 'REF-033',
      category: 'BIOMASS_TYPE',
      label: 'Sawdust',
      description: 'Fine milled timber and carpentry wood residue',
      isActive: true,
      createdAt: refTimestamp,
      updatedAt: refTimestamp,
      ...tag,
    },
    ...(
      [
        ['REF-034', 'Ambago', 'Butuan City — Northwestern delta rice zone'],
        ['REF-035', 'Baan Km. 3', 'Butuan City — Eastern milling & commercial corridor'],
        ['REF-036', 'Bancasi', 'Butuan City — Western coconut & agro-processing zone'],
        ['REF-037', 'Doongan', 'Butuan City — North-central riverine processing hub'],
        ['REF-038', 'Lemon', 'Butuan City — Southeastern maize & paddy plain'],
        ['REF-039', 'Los Angeles', 'Butuan City — Northern upland corn & coconut area'],
        ['REF-040', 'Mahogany', 'Butuan City — Central lumber & woodwork district'],
        ['REF-041', 'Pangabugan', 'Butuan City — Southern riverbank coconut zone'],
        ['REF-042', 'San Vicente', 'Butuan City — Southern agricultural & rice plain'],
        ['REF-043', 'Sumilihon', 'Butuan City — Northern timber & sawmill corridor'],
        ['REF-044', 'Taligaman', 'Butuan City — Eastern irrigated rice & corn zone'],
      ] as const
    ).map(([id, label, description]) => ({
      id,
      category: 'BARANGAY' as const,
      label,
      description,
      isActive: true,
      createdAt: refTimestamp,
      updatedAt: refTimestamp,
      ...tag,
    })),
    {
      id: 'REF-045',
      category: 'CONDITION',
      label: 'Baled / Compacted',
      description: 'Mechanically compacted field bales ready for hauling',
      isActive: true,
      createdAt: refTimestamp,
      updatedAt: refTimestamp,
      ...tag,
    },
    {
      id: 'REF-046',
      category: 'STORAGE_SETUP',
      label: 'Open Field (Tarpaulin covered)',
      description: 'Stacked outdoor bales or piles protected with waterproof tarpaulin',
      isActive: true,
      createdAt: refTimestamp,
      updatedAt: refTimestamp,
      ...tag,
    },
  ];

  // 21 new contributor sources (SRC-10 .. SRC-30), preserving SRC-01 .. SRC-09 = 30 total
  const sourceSpecs: Array<{
    id: string;
    name: string;
    sourceType: SourceCategory;
    barangay: string;
    contactPerson: string;
    contactPhone: string;
    accessNotes: string;
    locationConfirmed?: boolean;
  }> = [
    {
      id: 'SRC-10',
      name: 'Baan Km. 3 Rice Millers Assoc.',
      sourceType: 'Agricultural Coop',
      barangay: 'Baan Km. 3',
      contactPerson: 'Tomas Caballes',
      contactPhone: '+63 917 555 1010',
      accessNotes: 'Paved highway access suitable for 6-wheeler and 10-wheeler trucks',
    },
    {
      id: 'SRC-11',
      name: 'Golden Plains Rice Mill',
      sourceType: 'Industrial',
      barangay: 'Baan Km. 3',
      contactPerson: 'Mabel Ocampo',
      contactPhone: '+63 917 555 1011',
      accessNotes: 'Covered loading bay inside industrial rice milling compound',
    },
    {
      id: 'SRC-12',
      name: 'Taguibo Agro-Residue Coop',
      sourceType: 'Agricultural Coop',
      barangay: 'Taguibo',
      contactPerson: 'Nestor Almonte',
      contactPhone: '+63 917 555 1012',
      accessNotes: 'Accessible via Taguibo barangay road; 6-wheeler truck clearance',
    },
    {
      id: 'SRC-13',
      name: 'Taguibo Valley Farmers Group',
      sourceType: 'Farm',
      barangay: 'Taguibo',
      contactPerson: 'Lydia Magbanua',
      contactPhone: '+63 917 555 1013',
      accessNotes: 'Staging shed near Taguibo irrigation lateral canal',
    },
    {
      id: 'SRC-14',
      name: 'Taligaman Grain Millers',
      sourceType: 'Industrial',
      barangay: 'Taligaman',
      contactPerson: 'Oscar Balansag',
      contactPhone: '+63 917 555 1014',
      accessNotes: 'All-weather concrete driveway off national highway',
    },
    {
      id: 'SRC-15',
      name: 'Taligaman Rice Farmers Assoc.',
      sourceType: 'Agricultural Coop',
      barangay: 'Taligaman',
      contactPerson: 'Belen Cordero',
      contactPhone: '+63 917 555 1015',
      accessNotes: 'Barangay multipurpose drying pavement and shed',
    },
    {
      id: 'SRC-16',
      name: 'Lemon Upland Corn Growers',
      sourceType: 'Agricultural Coop',
      barangay: 'Lemon',
      contactPerson: 'Gerry Salcedo',
      contactPhone: '+63 917 555 1016',
      accessNotes: 'Gravel feeder road; suitable for 4-wheeler and 6-wheeler haulers',
    },
    {
      id: 'SRC-17',
      name: 'San Vicente Agri-Coop',
      sourceType: 'Agricultural Coop',
      barangay: 'San Vicente',
      contactPerson: 'Teresita Pineda',
      contactPhone: '+63 917 555 1017',
      accessNotes: 'Concrete barangay market access road with covered loading shed',
    },
    {
      id: 'SRC-18',
      name: 'Ambago Delta Rice Producers',
      sourceType: 'Farm',
      barangay: 'Ambago',
      contactPerson: 'Victor Espinoza',
      contactPhone: '+63 917 555 1018',
      accessNotes: 'Dry-weather farm track near Ambago perimeter road',
    },
    {
      id: 'SRC-19',
      name: 'Bancasi Coconut Processing Hub',
      sourceType: 'Industrial',
      barangay: 'Bancasi',
      contactPerson: 'Evelyn Trinidad',
      contactPhone: '+63 917 555 1019',
      accessNotes: 'Direct access from Butuan–Cagayan highway corridor',
    },
    {
      id: 'SRC-20',
      name: 'Doongan Mill & Biomass Yard',
      sourceType: 'Industrial',
      barangay: 'Doongan',
      contactPerson: 'Hector Lagman',
      contactPhone: '+63 917 555 1020',
      accessNotes: 'Fenced staging compound with forklift loading support',
    },
    {
      id: 'SRC-21',
      name: 'Mahogany Woodworks & Carpentry',
      sourceType: 'Industrial',
      barangay: 'Mahogany',
      contactPerson: 'Engr. Danilo Roque',
      contactPhone: '+63 917 555 1021',
      accessNotes: 'Urban industrial street; weekday daytime pickup window',
    },
    {
      id: 'SRC-22',
      name: 'Pangabugan Coconut & Copra Yard',
      sourceType: 'Industrial',
      barangay: 'Pangabugan',
      contactPerson: 'Sonia De Leon',
      contactPhone: '+63 917 555 1022',
      accessNotes: 'Paved barangay road near Pangabugan riverbank depot',
    },
    {
      id: 'SRC-23',
      name: 'Los Angeles Maize & Stover Coop',
      sourceType: 'Agricultural Coop',
      barangay: 'Los Angeles',
      contactPerson: 'Arnulfo Padrones',
      contactPhone: '+63 917 555 1023',
      accessNotes: 'Near northern highway junction; 6-wheeler accessible',
    },
    {
      id: 'SRC-24',
      name: 'Sumilihon Timber & Sawmill',
      sourceType: 'Industrial',
      barangay: 'Sumilihon',
      contactPerson: 'Rodolfo Macaraeg',
      contactPhone: '+63 917 555 1024',
      accessNotes: 'Main highway industrial gate with covered sawdust bin',
    },
    {
      id: 'SRC-25',
      name: 'Basag Coconut Mill',
      sourceType: 'Industrial',
      barangay: 'Basag',
      contactPerson: 'Alma Vergara',
      contactPhone: '+63 917 555 1025',
      accessNotes: 'Accessible via Basag paved access road, 4-wheeler & 6-wheeler',
    },
    {
      id: 'SRC-26',
      name: 'Ampayon Grain & Corn Dryer',
      sourceType: 'Industrial',
      barangay: 'Ampayon',
      contactPerson: 'Renato Galang',
      contactPhone: '+63 917 555 1026',
      accessNotes: 'Commercial drying yard off Ampayon highway',
    },
    {
      id: 'SRC-27',
      name: 'Anticala Wood & Agroforestry Yard',
      sourceType: 'Farm',
      barangay: 'Anticala',
      contactPerson: 'fictional_contact_anticala',
      contactPhone: '+63 917 555 1027',
      accessNotes: 'Upland agroforestry depot accessible by 4-wheeler pickup',
    },
    {
      id: 'SRC-28',
      name: 'Antongalon Multi-Purpose Coop',
      sourceType: 'Agricultural Coop',
      barangay: 'Antongalon',
      contactPerson: 'Celia Morales',
      contactPhone: '+63 917 555 1028',
      accessNotes: 'Coop warehouse along Antongalon farm-to-market road',
    },
    {
      id: 'SRC-29',
      name: 'Bit-os Corn & Husk Growers',
      sourceType: 'Farm',
      barangay: 'Bit-os',
      contactPerson: 'Mario Pangilinan',
      contactPhone: '+63 917 555 1029',
      accessNotes: 'Covered farm shed near Bit-os elementary junction',
    },
    {
      id: 'SRC-30',
      name: 'Bonbon Riverbank Smallholders',
      sourceType: 'Farm',
      barangay: 'Bonbon',
      contactPerson: 'Nora Cabanban',
      contactPhone: '+63 917 555 1030',
      accessNotes: 'Pending barangay road sketch & exact pickup pin confirmation',
      locationConfirmed: false,
    },
  ];
  // Replace placeholder contact name cleanly
  sourceSpecs[17].contactPerson = 'Fidel Manalo';

  const sources: ContributorSource[] = sourceSpecs.map((s, idx) => ({
    id: s.id,
    name: s.name,
    sourceType: s.sourceType,
    barangay: s.barangay,
    city: 'Butuan City',
    coordinates: jitterCoords(s.barangay, idx + 10),
    contactPerson: s.contactPerson,
    contactPhone: s.contactPhone,
    accessNotes: s.accessNotes,
    locationConfirmed: s.locationConfirmed ?? true,
    geoDataSource: 'Butuan City Barangay Centroid Reference (Approximate Zone Only)',
    coordinatesPrecision: 'BARANGAY_CENTROID_APPROXIMATE',
    createdAt: `2026-10-${String((idx % 20) + 5).padStart(2, '0')}T08:00:00.000Z`,
    ...tag,
  }));

  const sourceMap = new Map<string, ContributorSource>(sources.map((s) => [s.id, s]));
  // Also allow looking up SRC-01..SRC-09 coordinates/meta
  const baseSourcesFallback: Record<
    string,
    { name: string; sourceType: SourceCategory; barangay: string; accessNotes: string }
  > = {
    'SRC-01': {
      name: 'Libertad Rice Farmers Coop',
      sourceType: 'Agricultural Coop',
      barangay: 'Libertad',
      accessNotes: 'Accessible by 6-wheeler and 10-wheeler haulers via Libertad–Butuan highway',
    },
    'SRC-02': {
      name: 'Bit-os Farmers Association',
      sourceType: 'Agricultural Coop',
      barangay: 'Bit-os',
      accessNotes: 'Barangay staging yard near Bit-os farm-to-market road',
    },
    'SRC-03': {
      name: 'Ampayon Corn Growers',
      sourceType: 'Agricultural Coop',
      barangay: 'Ampayon',
      accessNotes: 'Near national highway junction, Ampayon collection shed',
    },
    'SRC-04': {
      name: 'Lumbocan Lumber & Sawmill',
      sourceType: 'Industrial',
      barangay: 'Lumbocan',
      accessNotes: 'Gated industrial yard, accessible by 6-wheeler trucks',
    },
    'SRC-05': {
      name: 'Libertad Coconut Growers Hub',
      sourceType: 'Agricultural Coop',
      barangay: 'Libertad',
      accessNotes: 'Accessible via paved barangay road, loading bay available',
    },
    'SRC-06': {
      name: 'Maya Mill',
      sourceType: 'Industrial',
      barangay: 'Antongalon',
      accessNotes: 'Accessible through Antongalon farm-to-market road',
    },
    'SRC-07': {
      name: 'Golden Mill',
      sourceType: 'Industrial',
      barangay: 'Anticala',
      accessNotes: 'Accessible location along Anticala feeder road',
    },
    'SRC-08': {
      name: 'Bonbon Lumber Workshop',
      sourceType: 'Industrial',
      barangay: 'Bonbon',
      accessNotes: 'Accessible by light delivery vehicles',
    },
    'SRC-09': {
      name: 'Poblacion Farm',
      sourceType: 'Farm',
      barangay: 'Libertad',
      accessNotes: 'Covered warehouse near Libertad feeder road',
    },
  };

  interface RecordSpec {
    id: string;
    sourceId: string;
    biomassType: string;
    reported: number;
    internal: number;
    reserved: number;
    unit: string;
    start: string;
    end: string;
    condition: string;
    storage: string;
    conditionNotes?: string;
    currentUse: string;
    status: RecordStatus;
    external?: 'Available to Others / Market' | 'Not Available to Others (Internal Only)';
    priceAmount?: number;
    priceUnit?: 'per kg' | 'per MT' | 'per 50kg bag';
    priceStatus?: 'CONFIRMED' | 'AWAITING_CONFIRMATION';
    priceNote?: string;
    updatedAt: string;
    validatedAt?: string;
    locationConfirmed?: boolean;
    remarks?: string;
  }

  const makeRecord = (spec: RecordSpec, idx: number): BiomassRecord => {
    const src = sourceMap.get(spec.sourceId);
    const fallbackSrc = baseSourcesFallback[spec.sourceId];
    const sourceName = src?.name ?? fallbackSrc?.name ?? 'Butuan Contributor';
    const sourceType = src?.sourceType ?? fallbackSrc?.sourceType ?? 'Agricultural Coop';
    const barangay = src?.barangay ?? fallbackSrc?.barangay ?? 'Libertad';
    const accessNotes = src?.accessNotes ?? fallbackSrc?.accessNotes ?? 'Standard barangay road access';
    const coords = src?.coordinates ?? jitterCoords(barangay, idx + 40);

    const available = Number((spec.reported - spec.internal - spec.reserved).toFixed(2));
    const reportedMT = toMT(spec.reported, spec.unit);
    const availableMT = toMT(available, spec.unit);
    const isVal = spec.status === 'VALIDATED';
    const validatedAt = isVal ? spec.validatedAt || spec.updatedAt : spec.validatedAt || '';
    const externalAvailability =
      spec.external ??
      (spec.internal >= spec.reported && available === 0
        ? 'Not Available to Others (Internal Only)'
        : 'Available to Others / Market');

    const hasConfirmedPrice =
      spec.priceStatus === 'CONFIRMED' && spec.priceAmount && spec.priceAmount > 0;

    return {
      id: spec.id,
      sourceId: spec.sourceId,
      biomassType: spec.biomassType,
      sourceName,
      sourceType,
      barangay,
      city: 'Butuan City',
      coordinates: coords,
      accessNotes,
      reportedQuantity: spec.reported,
      internalUseQuantity: spec.internal,
      reservedQuantity: spec.reserved,
      availableQuantity: available,
      unit: spec.unit,
      reportedMetricTons: reportedMT,
      availableMetricTons: availableMT,
      availabilityStart: spec.start,
      availabilityEnd: spec.end,
      condition: spec.condition,
      storageSetup: spec.storage,
      conditionNotes: spec.conditionNotes,
      currentUse: spec.currentUse,
      status: spec.status,
      externalAvailability,
      validationBasis: isVal
        ? 'Documentary Review & Field Verification'
        : spec.status === 'STALE'
          ? 'Freshness Queue Review'
          : spec.status === 'RETURNED'
            ? 'Cooperative Quality Check'
            : spec.status === 'REJECTED'
              ? 'Contamination / Eligibility Check'
              : 'Pending Hub Verification',
      validatorLabel: isVal ? 'Butuan Central Hub & LGU Validated' : 'Cooperative Review Queue',
      lastValidatedAt: validatedAt,
      lastUpdatedAt: spec.updatedAt,
      submittedBy: 'Arvin Jimenez',
      validationHistory: isVal || spec.status === 'RETURNED' || spec.status === 'REJECTED' || spec.status === 'STALE'
        ? [
            {
              id: `vh-${spec.id}`,
              decision: spec.status,
              basis: isVal ? 'Documentary Review & Field Inspection' : 'Quality & Freshness Review',
              validatorName: 'Arvin Jimenez',
              remarks:
                spec.remarks ||
                (isVal
                  ? 'Verified net available volume, storage setup, and collection window.'
                  : `Record marked ${spec.status} during cooperative review.`),
              createdAt: validatedAt || spec.updatedAt,
            },
          ]
        : [],
      updateHistory: [
        {
          id: `uh-${spec.id}`,
          actorName: 'Arvin Jimenez',
          summary: `Recorded ${spec.reported} ${spec.unit} (${available} ${spec.unit} net available) for ${spec.biomassType}.`,
          createdAt: spec.updatedAt,
        },
      ],
      supplierPriceAmount:
        spec.priceAmount && spec.priceAmount > 0
          ? Number(spec.priceAmount.toFixed(2))
          : getCatalogPricePerKg(spec.biomassType),
      supplierPriceUnit:
        spec.priceAmount && spec.priceAmount > 0 ? spec.priceUnit || 'per kg' : 'per kg',
      supplierPriceStatus: 'CONFIRMED',
      supplierPriceNote:
        spec.priceNote ||
        (spec.priceAmount && spec.priceAmount > 0
          ? 'Contributor-confirmed farmgate/mill-gate selling price (paid directly to contributor).'
          : `AgriCycle standard configured price (₱${getCatalogPricePerKg(spec.biomassType).toFixed(2)}/kg), paid directly to contributor.`),
      locationConfirmed: spec.locationConfirmed ?? src?.locationConfirmed ?? true,
      geoDataSource: 'Butuan City Barangay Centroid Reference (Approximate Zone Only)',
      coordinatesPrecision: 'BARANGAY_CENTROID_APPROXIMATE',
      ...tag,
    };
  };

  // Explicit scenario anchors (REC-2001 .. REC-2033) covering Part 3 (10 conditions) & Part 5 (Scenarios A-J)
  const anchorSpecs: RecordSpec[] = [
    // Scenario B: Baan Km. 3 Rice Husk Dry = 5 MT + 5 MT = 10 MT exact 2-source match
    {
      id: 'REC-2001',
      sourceId: 'SRC-10',
      biomassType: 'Rice Husk',
      reported: 7,
      internal: 1,
      reserved: 1,
      unit: 'Metric Tons (MT)',
      start: '2026-11-22',
      end: '2026-12-30',
      condition: 'Dry (<14% moisture)',
      storage: 'Covered Warehouse',
      conditionNotes: 'Sieved dry rice husk stored in clean 50kg sacks on pallets.',
      currentUse: '1 MT for coop paddy dryer; 1 MT reserved for local poultry litter',
      status: 'VALIDATED',
      priceAmount: 1.8,
      priceUnit: 'per kg',
      priceStatus: 'CONFIRMED',
      updatedAt: '2026-11-23T09:00:00.000Z',
    },
    {
      id: 'REC-2002',
      sourceId: 'SRC-11',
      biomassType: 'Rice Husk',
      reported: 6,
      internal: 1,
      reserved: 0,
      unit: 'Metric Tons (MT)',
      start: '2026-11-23',
      end: '2026-12-28',
      condition: 'Dry (<14% moisture)',
      storage: 'Covered Warehouse',
      conditionNotes: 'Freshly milled dry hull stored inside covered mill warehouse.',
      currentUse: '1 MT retained for boiler pre-heating',
      status: 'VALIDATED',
      priceAmount: 1.95,
      priceUnit: 'per kg',
      priceStatus: 'CONFIRMED',
      updatedAt: '2026-11-24T10:15:00.000Z',
    },
    // Scenario C: Taguibo Rice Husk Dry = 4 + 3.5 + 2.5 (+ 3 reserve source) -> 10 MT match without overshooting
    {
      id: 'REC-2003',
      sourceId: 'SRC-12',
      biomassType: 'Rice Husk',
      reported: 5,
      internal: 0.5,
      reserved: 0.5,
      unit: 'Metric Tons (MT)',
      start: '2026-11-20',
      end: '2026-12-29',
      condition: 'Dry (<14% moisture)',
      storage: 'Covered Warehouse',
      conditionNotes: 'Clean dry rice husk packed in woven sacks.',
      currentUse: '0.5 MT internal farm nursery use; 0.5 MT locally committed',
      status: 'VALIDATED',
      priceAmount: 1.75,
      priceUnit: 'per kg',
      priceStatus: 'CONFIRMED',
      updatedAt: '2026-11-22T11:30:00.000Z',
    },
    {
      id: 'REC-2004',
      sourceId: 'SRC-13',
      biomassType: 'Rice Husk',
      reported: 4.5,
      internal: 0.5,
      reserved: 0.5,
      unit: 'Metric Tons (MT)',
      start: '2026-11-21',
      end: '2026-12-27',
      condition: 'Dry (<14% moisture)',
      storage: 'Semi-Covered Shed',
      conditionNotes: 'Dry hull stored under roofed shed with concrete floor.',
      currentUse: '0.5 MT composting; 0.5 MT reserved',
      status: 'VALIDATED',
      priceAmount: 1.85,
      priceUnit: 'per kg',
      priceStatus: 'CONFIRMED',
      updatedAt: '2026-11-23T14:00:00.000Z',
    },
    {
      id: 'REC-2005',
      sourceId: 'SRC-12',
      biomassType: 'Rice Husk',
      reported: 3,
      internal: 0.5,
      reserved: 0,
      unit: 'Metric Tons (MT)',
      start: '2026-11-24',
      end: '2027-01-05',
      condition: 'Dry (<14% moisture)',
      storage: 'Covered Warehouse',
      conditionNotes: 'Late-November milling batch, dry and clean.',
      currentUse: '0.5 MT retained for coop use',
      status: 'VALIDATED',
      priceAmount: 1.9,
      priceUnit: 'per kg',
      priceStatus: 'CONFIRMED',
      updatedAt: '2026-11-24T15:20:00.000Z',
    },
    {
      id: 'REC-2006',
      sourceId: 'SRC-13',
      biomassType: 'Rice Husk',
      reported: 4,
      internal: 1,
      reserved: 0,
      unit: 'Metric Tons (MT)',
      start: '2026-11-25',
      end: '2027-01-10',
      condition: 'Dry (<14% moisture)',
      storage: 'Covered Warehouse',
      conditionNotes: 'Secondary storage lot at Taguibo Valley Farmers Group.',
      currentUse: '1 MT retained for farm bedding',
      status: 'VALIDATED',
      priceStatus: 'AWAITING_CONFIRMATION',
      updatedAt: '2026-11-25T08:00:00.000Z',
    },
    // Scenario D: Citywide Sawdust validated compatible = 8 + 7 + 5 = exactly 20.0 MT (so 30 MT search -> 10 MT gap)
    {
      id: 'REC-2007',
      sourceId: 'SRC-21',
      biomassType: 'Sawdust',
      reported: 10,
      internal: 1,
      reserved: 1,
      unit: 'Metric Tons (MT)',
      start: '2026-11-20',
      end: '2026-12-30',
      condition: 'Dry (<14% moisture)',
      storage: 'Covered Warehouse',
      conditionNotes: 'Untreated fine hardwood sawdust stored in covered bin.',
      currentUse: '1 MT workshop use; 1 MT committed to local briquette maker',
      status: 'VALIDATED',
      priceAmount: 1.4,
      priceUnit: 'per kg',
      priceStatus: 'CONFIRMED',
      updatedAt: '2026-11-24T09:10:00.000Z',
    },
    {
      id: 'REC-2008',
      sourceId: 'SRC-24',
      biomassType: 'Sawdust',
      reported: 9,
      internal: 1,
      reserved: 1,
      unit: 'Metric Tons (MT)',
      start: '2026-11-21',
      end: '2026-12-28',
      condition: 'Dry (<14% moisture)',
      storage: 'Covered Warehouse',
      conditionNotes: 'Clean dry sawdust screened for briquetting.',
      currentUse: '1 MT kiln boiler; 1 MT reserved',
      status: 'VALIDATED',
      priceAmount: 1.35,
      priceUnit: 'per kg',
      priceStatus: 'CONFIRMED',
      updatedAt: '2026-11-23T16:10:00.000Z',
    },
    {
      id: 'REC-2009',
      sourceId: 'SRC-27',
      biomassType: 'Sawdust',
      reported: 6,
      internal: 1,
      reserved: 0,
      unit: 'Metric Tons (MT)',
      start: '2026-11-22',
      end: '2026-12-26',
      condition: 'Dry (<14% moisture)',
      storage: 'Semi-Covered Shed',
      conditionNotes: 'Air-dried wood planer shavings and sawdust.',
      currentUse: '1 MT orchard mulching',
      status: 'VALIDATED',
      priceStatus: 'AWAITING_CONFIRMATION',
      updatedAt: '2026-11-22T13:45:00.000Z',
    },
    // Sawdust non-eligible records proving all Part 3 & Scenario H exclusion checks
    {
      id: 'REC-2010',
      sourceId: 'SRC-04',
      biomassType: 'Sawdust',
      reported: 6,
      internal: 0,
      reserved: 0,
      unit: 'Metric Tons (MT)',
      start: '2026-11-24',
      end: '2026-12-30',
      condition: 'Dry (<14% moisture)',
      storage: 'Covered Warehouse',
      conditionNotes: 'Pending coordinator moisture verification.',
      currentUse: 'Available / not currently used',
      status: 'SUBMITTED',
      priceAmount: 1.45,
      priceUnit: 'per kg',
      priceStatus: 'CONFIRMED',
      updatedAt: '2026-11-24T17:00:00.000Z',
    },
    {
      id: 'REC-2011',
      sourceId: 'SRC-21',
      biomassType: 'Sawdust',
      reported: 5,
      internal: 1,
      reserved: 0,
      unit: 'Metric Tons (MT)',
      start: '2026-10-01',
      end: '2026-10-28',
      condition: 'Semi-Dry (14–20% moisture)',
      storage: 'Semi-Covered Shed',
      currentUse: '1 MT workshop use',
      status: 'STALE',
      priceStatus: 'AWAITING_CONFIRMATION',
      updatedAt: '2026-10-29T08:00:00.000Z',
      remarks: 'Availability window expired Oct 28; flagged stale for reconfirmation.',
    },
    {
      id: 'REC-2012',
      sourceId: 'SRC-24',
      biomassType: 'Sawdust',
      reported: 8,
      internal: 8,
      reserved: 0,
      unit: 'Metric Tons (MT)',
      start: '2026-11-20',
      end: '2026-12-31',
      condition: 'Dry (<14% moisture)',
      storage: 'Covered Warehouse',
      conditionNotes: 'All 8 MT dedicated to sawmill kiln drying boiler.',
      currentUse: '100% Internal boiler feedstock',
      status: 'VALIDATED',
      external: 'Not Available to Others (Internal Only)',
      priceStatus: 'AWAITING_CONFIRMATION',
      updatedAt: '2026-11-21T09:00:00.000Z',
    },
    {
      id: 'REC-2013',
      sourceId: 'SRC-08',
      biomassType: 'Sawdust',
      reported: 4,
      internal: 1,
      reserved: 1,
      unit: 'Metric Tons (MT)',
      start: '2026-11-24',
      end: '2026-12-24',
      condition: 'Dry (<14% moisture)',
      storage: 'Covered Warehouse',
      currentUse: '1 MT workshop floor sweep; 1 MT reserved',
      status: 'UNDER_REVIEW',
      priceStatus: 'AWAITING_CONFIRMATION',
      updatedAt: '2026-11-24T12:00:00.000Z',
    },
    {
      id: 'REC-2014',
      sourceId: 'SRC-27',
      biomassType: 'Sawdust',
      reported: 3,
      internal: 0,
      reserved: 3,
      unit: 'Metric Tons (MT)',
      start: '2026-11-20',
      end: '2026-12-20',
      condition: 'Dry (<14% moisture)',
      storage: 'Semi-Covered Shed',
      conditionNotes: 'Fully committed under prior local buyer confirmation.',
      currentUse: '3 MT fully reserved',
      status: 'VALIDATED',
      priceAmount: 1.5,
      priceUnit: 'per kg',
      priceStatus: 'CONFIRMED',
      updatedAt: '2026-11-22T14:10:00.000Z',
    },
    {
      id: 'REC-2015',
      sourceId: 'SRC-30',
      biomassType: 'Sawdust',
      reported: 3,
      internal: 0,
      reserved: 0,
      unit: 'Metric Tons (MT)',
      start: '2026-11-23',
      end: '2026-12-23',
      condition: 'Dry (<14% moisture)',
      storage: 'Open Yard / Tarpaulin Covered',
      currentUse: 'Available / not currently used',
      status: 'VALIDATED',
      locationConfirmed: false,
      priceStatus: 'AWAITING_CONFIRMATION',
      updatedAt: '2026-11-23T08:00:00.000Z',
      remarks: 'Volume verified but barangay pickup pin still requires confirmation.',
    },
    {
      id: 'REC-2016',
      sourceId: 'SRC-21',
      biomassType: 'Sawdust',
      reported: 4,
      internal: 0,
      reserved: 0,
      unit: 'Metric Tons (MT)',
      start: '2026-10-10',
      end: '2026-11-05',
      condition: 'Dry (<14% moisture)',
      storage: 'Covered Warehouse',
      currentUse: 'Available / not currently used',
      status: 'VALIDATED',
      priceAmount: 1.4,
      priceUnit: 'per kg',
      priceStatus: 'CONFIRMED',
      updatedAt: '2026-11-01T10:00:00.000Z',
    },
    {
      id: 'REC-2017',
      sourceId: 'SRC-24',
      biomassType: 'Sawdust',
      reported: 2,
      internal: 0,
      reserved: 0,
      unit: 'Metric Tons (MT)',
      start: '2026-11-18',
      end: '2026-12-10',
      condition: 'Fresh / Wet (>20% moisture)',
      storage: 'Open Yard / Tarpaulin Covered',
      currentUse: 'Contaminated with treated wood offcuts',
      status: 'REJECTED',
      priceStatus: 'AWAITING_CONFIRMATION',
      updatedAt: '2026-11-19T11:00:00.000Z',
      remarks: 'Rejected: mixed treated lumber residue unsuitable for bioenergy feedstock.',
    },
    {
      id: 'REC-2018',
      sourceId: 'SRC-08',
      biomassType: 'Sawdust',
      reported: 3,
      internal: 0,
      reserved: 0,
      unit: 'Metric Tons (MT)',
      start: '2026-11-22',
      end: '2026-12-22',
      condition: 'Semi-Dry (14–20% moisture)',
      storage: 'Semi-Covered Shed',
      currentUse: 'Available / not currently used',
      status: 'RETURNED',
      priceStatus: 'AWAITING_CONFIRMATION',
      updatedAt: '2026-11-22T16:00:00.000Z',
      remarks: 'Returned to contributor: please attach storage condition notes and moisture check.',
    },
    // Libertad Rice Husk non-Dry/unverified records (keeps REC-1028 as exact 20 MT Dry Rice Husk in Libertad)
    {
      id: 'REC-2019',
      sourceId: 'SRC-01',
      biomassType: 'Rice Husk',
      reported: 10,
      internal: 2,
      reserved: 0,
      unit: 'Metric Tons (MT)',
      start: '2026-11-24',
      end: '2026-12-28',
      condition: 'Semi-Dry (14–20% moisture)',
      storage: 'Semi-Covered Shed',
      conditionNotes: 'Freshly milled damp hull requiring brief sun-drying.',
      currentUse: '2 MT retained for local compost pit',
      status: 'VALIDATED',
      priceAmount: 1.35,
      priceUnit: 'per kg',
      priceStatus: 'CONFIRMED',
      updatedAt: '2026-11-24T08:40:00.000Z',
    },
    {
      id: 'REC-2020',
      sourceId: 'SRC-09',
      biomassType: 'Rice Husk',
      reported: 8,
      internal: 1,
      reserved: 0,
      unit: 'Metric Tons (MT)',
      start: '2026-11-25',
      end: '2027-01-05',
      condition: 'Dry (<14% moisture)',
      storage: 'Covered Warehouse',
      currentUse: '1 MT poultry house litter',
      status: 'SUBMITTED',
      priceAmount: 1.75,
      priceUnit: 'per kg',
      priceStatus: 'CONFIRMED',
      updatedAt: '2026-11-25T07:30:00.000Z',
    },
    {
      id: 'REC-2021',
      sourceId: 'SRC-09',
      biomassType: 'Rice Husk',
      reported: 5,
      internal: 3,
      reserved: 2,
      unit: 'Metric Tons (MT)',
      start: '2026-11-18',
      end: '2026-12-18',
      condition: 'Dry (<14% moisture)',
      storage: 'Covered Warehouse',
      conditionNotes: 'All remaining hull allocated to partner farm.',
      currentUse: '3 MT internal; 2 MT committed',
      status: 'UNAVAILABLE',
      priceStatus: 'AWAITING_CONFIRMATION',
      updatedAt: '2026-11-20T14:20:00.000Z',
    },
    // Future-window validated records (Scenario F: non-overlapping dates)
    {
      id: 'REC-2022',
      sourceId: 'SRC-14',
      biomassType: 'Rice Husk',
      reported: 14,
      internal: 2,
      reserved: 0,
      unit: 'Metric Tons (MT)',
      start: '2027-01-12',
      end: '2027-02-28',
      condition: 'Dry (<14% moisture)',
      storage: 'Covered Warehouse',
      conditionNotes: 'Scheduled January milling batch.',
      currentUse: '2 MT mill fuel reserve',
      status: 'VALIDATED',
      priceAmount: 1.85,
      priceUnit: 'per kg',
      priceStatus: 'CONFIRMED',
      updatedAt: '2026-11-24T11:00:00.000Z',
    },
    {
      id: 'REC-2023',
      sourceId: 'SRC-15',
      biomassType: 'Rice Straw',
      reported: 16,
      internal: 4,
      reserved: 0,
      unit: 'Metric Tons (MT)',
      start: '2027-01-15',
      end: '2027-03-01',
      condition: 'Baled / Compacted',
      storage: 'Open Field (Tarpaulin covered)',
      conditionNotes: 'Dry-season early harvest baling allocation.',
      currentUse: '4 MT livestock silage & mulching',
      status: 'VALIDATED',
      priceAmount: 1.15,
      priceUnit: 'per kg',
      priceStatus: 'CONFIRMED',
      updatedAt: '2026-11-23T12:15:00.000Z',
    },
    // Unconfirmed location RETURNED record (Part 3 #10)
    {
      id: 'REC-2024',
      sourceId: 'SRC-30',
      biomassType: 'Coconut Husk',
      reported: 6,
      internal: 1,
      reserved: 0,
      unit: 'Metric Tons (MT)',
      start: '2026-11-22',
      end: '2026-12-25',
      condition: 'Semi-Dry (14–20% moisture)',
      storage: 'Semi-Covered Shed',
      currentUse: '1 MT copra kiln drying',
      status: 'RETURNED',
      locationConfirmed: false,
      priceStatus: 'AWAITING_CONFIRMATION',
      updatedAt: '2026-11-21T09:40:00.000Z',
      remarks: 'Returned: pickup road coordinates and staging shed landmark require confirmation.',
    },
    // Missing condition/storage notes record (Part 3 #9)
    {
      id: 'REC-2025',
      sourceId: 'SRC-18',
      biomassType: 'Rice Straw',
      reported: 12,
      internal: 2,
      reserved: 0,
      unit: 'Metric Tons (MT)',
      start: '2026-11-24',
      end: '2026-12-30',
      condition: 'Fresh / Wet (>20% moisture)',
      storage: 'Open Field (Tarpaulin covered)',
      conditionNotes: undefined,
      currentUse: '2 MT field incorporation',
      status: 'RETURNED',
      priceStatus: 'AWAITING_CONFIRMATION',
      updatedAt: '2026-11-22T15:00:00.000Z',
      remarks: 'Incomplete condition and moisture documentation; returned for field notes.',
    },
    // Outdated (>14 days old) records (Part 3 #7)
    {
      id: 'REC-2026',
      sourceId: 'SRC-16',
      biomassType: 'Corn Cob',
      reported: 9,
      internal: 1,
      reserved: 2,
      unit: 'Metric Tons (MT)',
      start: '2026-11-01',
      end: '2026-12-15',
      condition: 'Dry (<14% moisture)',
      storage: 'Semi-Covered Shed',
      conditionNotes: 'Shelled corn cobs bagged early November.',
      currentUse: '1 MT poultry litter; 2 MT reserved',
      status: 'VALIDATED',
      priceAmount: 2.1,
      priceUnit: 'per kg',
      priceStatus: 'CONFIRMED',
      updatedAt: '2026-11-04T10:20:00.000Z',
      validatedAt: '2026-11-04T10:20:00.000Z',
    },
    {
      id: 'REC-2027',
      sourceId: 'SRC-23',
      biomassType: 'Corn Stalk/Residue',
      reported: 14,
      internal: 3,
      reserved: 0,
      unit: 'Metric Tons (MT)',
      start: '2026-10-15',
      end: '2026-11-12',
      condition: 'Semi-Dry (14–20% moisture)',
      storage: 'Open Yard / Tarpaulin Covered',
      conditionNotes: 'October harvest corn stover windrows.',
      currentUse: '3 MT cattle forage',
      status: 'STALE',
      priceStatus: 'AWAITING_CONFIRMATION',
      updatedAt: '2026-10-25T11:10:00.000Z',
      remarks: 'Availability window ended Nov 12; record flagged stale (>30 days since update).',
    },
    // Partially reserved net math examples (Part 3 #2 & Scenario G)
    {
      id: 'REC-2028',
      sourceId: 'SRC-17',
      biomassType: 'Rice Husk',
      reported: 20,
      internal: 3,
      reserved: 11,
      unit: 'Metric Tons (MT)',
      start: '2026-11-22',
      end: '2026-12-31',
      condition: 'Dry (<14% moisture)',
      storage: 'Covered Warehouse',
      conditionNotes: 'High-volume warehouse stock; 11 MT already committed to existing buyers.',
      currentUse: '3 MT cooperative dryer; 11 MT reserved',
      status: 'VALIDATED',
      priceAmount: 1.7,
      priceUnit: 'per kg',
      priceStatus: 'CONFIRMED',
      updatedAt: '2026-11-24T13:30:00.000Z',
    },
    {
      id: 'REC-2029',
      sourceId: 'SRC-19',
      biomassType: 'Coconut Shell',
      reported: 15,
      internal: 2,
      reserved: 7,
      unit: 'Metric Tons (MT)',
      start: '2026-11-20',
      end: '2026-12-30',
      condition: 'Dry (<14% moisture)',
      storage: 'Covered Warehouse',
      conditionNotes: 'Clean broken dry shells suitable for activated carbon kilns.',
      currentUse: '2 MT internal processing; 7 MT committed to regional buyer',
      status: 'VALIDATED',
      priceAmount: 3.4,
      priceUnit: 'per kg',
      priceStatus: 'CONFIRMED',
      updatedAt: '2026-11-24T14:40:00.000Z',
    },
    // Aggregation Group AG-012 members (Corn Cob in Antongalon & Ampayon)
    {
      id: 'REC-2030',
      sourceId: 'SRC-28',
      biomassType: 'Corn Cob',
      reported: 10,
      internal: 2,
      reserved: 1,
      unit: 'Metric Tons (MT)',
      start: '2026-11-21',
      end: '2026-12-28',
      condition: 'Dry (<14% moisture)',
      storage: 'Covered Warehouse',
      conditionNotes: 'Clean dry maize cobs stored in jumbo sacks.',
      currentUse: '2 MT coop feed mill; 1 MT reserved',
      status: 'VALIDATED',
      priceAmount: 2.05,
      priceUnit: 'per kg',
      priceStatus: 'CONFIRMED',
      updatedAt: '2026-11-23T11:00:00.000Z',
    },
    {
      id: 'REC-2031',
      sourceId: 'SRC-26',
      biomassType: 'Corn Cob',
      reported: 12,
      internal: 2,
      reserved: 2,
      unit: 'Metric Tons (MT)',
      start: '2026-11-22',
      end: '2026-12-29',
      condition: 'Dry (<14% moisture)',
      storage: 'Covered Warehouse',
      conditionNotes: 'Dry shelled cobs graded at Ampayon grain dryer.',
      currentUse: '2 MT dryer burner; 2 MT reserved',
      status: 'VALIDATED',
      priceAmount: 2.15,
      priceUnit: 'per kg',
      priceStatus: 'CONFIRMED',
      updatedAt: '2026-11-24T09:45:00.000Z',
    },
    // Depleted & Internal-only anchor examples
    {
      id: 'REC-2032',
      sourceId: 'SRC-22',
      biomassType: 'Coconut Husk',
      reported: 10,
      internal: 4,
      reserved: 6,
      unit: 'Metric Tons (MT)',
      start: '2026-11-15',
      end: '2026-12-15',
      condition: 'Dry (<14% moisture)',
      storage: 'Covered Warehouse',
      conditionNotes: 'All harvest stock now consumed or committed.',
      currentUse: '4 MT copra drying; 6 MT fully reserved',
      status: 'UNAVAILABLE',
      priceAmount: 1.5,
      priceUnit: 'per kg',
      priceStatus: 'CONFIRMED',
      updatedAt: '2026-11-23T17:00:00.000Z',
    },
    {
      id: 'REC-2033',
      sourceId: 'SRC-25',
      biomassType: 'Coconut Shell',
      reported: 8,
      internal: 8,
      reserved: 0,
      unit: 'Metric Tons (MT)',
      start: '2026-11-20',
      end: '2026-12-30',
      condition: 'Dry (<14% moisture)',
      storage: 'Covered Warehouse',
      conditionNotes: 'Retained entirely for internal copra dryer operations.',
      currentUse: '8 MT internal kiln fuel',
      status: 'VALIDATED',
      external: 'Not Available to Others (Internal Only)',
      priceStatus: 'AWAITING_CONFIRMATION',
      updatedAt: '2026-11-24T08:15:00.000Z',
    },
  ];

  // Generate 76 additional diverse records (REC-2034 .. REC-2109) -> 33 + 76 = 109 new + 11 existing = 120 base records!
  const typeCatalog: Array<{
    type: string;
    sources: string[];
    units: Array<{ unit: string; mult: number }>;
    conditions: string[];
    priceRange: [number, number];
  }> = [
    {
      type: 'Rice Husk',
      sources: ['SRC-14', 'SRC-15', 'SRC-17', 'SRC-18', 'SRC-20', 'SRC-28'],
      units: [
        { unit: 'Metric Tons (MT)', mult: 1 },
        { unit: '50kg Bags', mult: 20 },
        { unit: 'Kilograms (kg)', mult: 1000 },
      ],
      conditions: ['Dry (<14% moisture)', 'Semi-Dry (14–20% moisture)'],
      priceRange: [1.55, 2.15],
    },
    {
      type: 'Rice Straw',
      sources: ['SRC-02', 'SRC-10', 'SRC-15', 'SRC-17', 'SRC-18', 'SRC-28'],
      units: [
        { unit: 'Metric Tons (MT)', mult: 1 },
        { unit: 'Kilograms (kg)', mult: 1000 },
      ],
      conditions: ['Baled / Compacted', 'Dry (<14% moisture)', 'Semi-Dry (14–20% moisture)', 'Fresh / Wet (>20% moisture)'],
      priceRange: [1.05, 1.65],
    },
    {
      type: 'Corn Cob',
      sources: ['SRC-03', 'SRC-06', 'SRC-16', 'SRC-23', 'SRC-26', 'SRC-29'],
      units: [
        { unit: 'Metric Tons (MT)', mult: 1 },
        { unit: '50kg Bags', mult: 20 },
        { unit: 'Kilograms (kg)', mult: 1000 },
      ],
      conditions: ['Dry (<14% moisture)', 'Semi-Dry (14–20% moisture)'],
      priceRange: [1.85, 2.5],
    },
    {
      type: 'Corn Stalk/Residue',
      sources: ['SRC-03', 'SRC-16', 'SRC-23', 'SRC-26', 'SRC-29'],
      units: [
        { unit: 'Metric Tons (MT)', mult: 1 },
        { unit: 'Kilograms (kg)', mult: 1000 },
      ],
      conditions: ['Dry (<14% moisture)', 'Semi-Dry (14–20% moisture)', 'Baled / Compacted', 'Fresh / Wet (>20% moisture)'],
      priceRange: [1.1, 1.7],
    },
    {
      type: 'Coconut Husk',
      sources: ['SRC-05', 'SRC-19', 'SRC-22', 'SRC-25', 'SRC-12'],
      units: [
        { unit: 'Metric Tons (MT)', mult: 1 },
        { unit: 'Kilograms (kg)', mult: 1000 },
        { unit: '50kg Bags', mult: 20 },
      ],
      conditions: ['Dry (<14% moisture)', 'Semi-Dry (14–20% moisture)', 'Fresh / Wet (>20% moisture)'],
      priceRange: [1.25, 1.95],
    },
    {
      type: 'Coconut Shell',
      sources: ['SRC-19', 'SRC-22', 'SRC-25', 'SRC-20'],
      units: [
        { unit: 'Metric Tons (MT)', mult: 1 },
        { unit: 'Kilograms (kg)', mult: 1000 },
      ],
      conditions: ['Dry (<14% moisture)', 'Semi-Dry (14–20% moisture)'],
      priceRange: [2.95, 3.85],
    },
    {
      type: 'Wood Chips',
      sources: ['SRC-04', 'SRC-08', 'SRC-20', 'SRC-21', 'SRC-24', 'SRC-27'],
      units: [
        { unit: 'Metric Tons (MT)', mult: 1 },
        { unit: 'Kilograms (kg)', mult: 1000 },
      ],
      conditions: ['Dry (<14% moisture)', 'Semi-Dry (14–20% moisture)', 'Fresh / Wet (>20% moisture)'],
      priceRange: [1.65, 2.45],
    },
  ];

  const storageSetups = [
    'Covered Warehouse',
    'Semi-Covered Shed',
    'Open Yard / Tarpaulin Covered',
    'Open Field (Tarpaulin covered)',
  ];

  // Status pattern across the 76 generated records (~53 VALIDATED, ~8 SUBMITTED, ~6 UNDER_REVIEW, ~3 RETURNED, ~2 REJECTED, ~3 STALE, ~1 UNAVAILABLE)
  const statusCycle: RecordStatus[] = [
    'VALIDATED', 'VALIDATED', 'VALIDATED', 'VALIDATED', 'VALIDATED',
    'VALIDATED', 'VALIDATED', 'SUBMITTED', 'UNDER_REVIEW', 'VALIDATED',
    'VALIDATED', 'VALIDATED', 'RETURNED', 'VALIDATED', 'VALIDATED',
    'SUBMITTED', 'VALIDATED', 'STALE', 'VALIDATED', 'REJECTED',
  ];

  const bulkSpecs: RecordSpec[] = [];
  for (let i = 0; i < 76; i++) {
    const recId = `REC-${2034 + i}`;
    const cat = typeCatalog[i % typeCatalog.length];
    const sourceId = cat.sources[Math.floor(i / typeCatalog.length) % cat.sources.length];
    const unitChoice = cat.units[(i + 1) % cat.units.length];
    const status = statusCycle[i % statusCycle.length];
    const condition = cat.conditions[i % cat.conditions.length];
    const storage = storageSetups[i % storageSetups.length];

    const baseMT = 4 + ((i * 3) % 13); // 4..16 MT
    const isInternalOnly = status === 'VALIDATED' && i % 19 === 4;
    const isDepleted = status === 'UNAVAILABLE' || (status === 'VALIDATED' && i % 29 === 7);

    const internalMT = isInternalOnly ? baseMT : Math.max(0.5, Math.floor(baseMT * 0.15 * 2) / 2);
    const reservedMT = isInternalOnly
      ? 0
      : isDepleted
        ? Number((baseMT - internalMT).toFixed(2))
        : i % 3 === 0
          ? Math.max(0.5, Math.floor(baseMT * 0.15 * 2) / 2)
          : 0;

    const reported = Math.round(baseMT * unitChoice.mult);
    const internal = isInternalOnly
      ? reported
      : Math.min(reported, Math.round(internalMT * unitChoice.mult));
    const reserved = isInternalOnly
      ? 0
      : isDepleted
        ? Math.max(0, reported - internal)
        : Math.min(Math.max(0, reported - internal), Math.round(reservedMT * unitChoice.mult));

    const isExpired = status === 'STALE';
    const isOldValidated = status === 'VALIDATED' && i % 17 === 3;
    const isFutureWindow = status === 'VALIDATED' && i % 23 === 5;

    const start = isExpired
      ? '2026-10-08'
      : isFutureWindow
        ? '2027-01-10'
        : `2026-11-${String(12 + (i % 13)).padStart(2, '0')}`;
    const end = isExpired
      ? '2026-11-02'
      : isFutureWindow
        ? '2027-02-20'
        : `2026-12-${String(15 + (i % 15)).padStart(2, '0')}`;

    const updatedAt = isExpired
      ? '2026-10-28T10:00:00.000Z'
      : isOldValidated
        ? '2026-11-03T11:30:00.000Z'
        : `2026-11-${String(16 + (i % 10)).padStart(2, '0')}T${String(8 + (i % 9)).padStart(2, '0')}:15:00.000Z`;

    const hasConfirmedPrice = i % 10 < 7; // Preserve 70% custom recorded prices; fill remaining 30% from AgriCycle price catalog
    const rawPrice =
      cat.priceRange[0] +
      ((i % 7) / 6) * (cat.priceRange[1] - cat.priceRange[0]);
    const priceAmount = hasConfirmedPrice ? Number(rawPrice.toFixed(2)) : getCatalogPricePerKg(cat.type);

    const missingNotes = status === 'SUBMITTED' && i % 2 === 1;

    bulkSpecs.push({
      id: recId,
      sourceId,
      biomassType: cat.type,
      reported,
      internal,
      reserved,
      unit: unitChoice.unit,
      start,
      end,
      condition,
      storage,
      conditionNotes: missingNotes
        ? undefined
        : `${cat.type} batch (${condition.toLowerCase()}) stored under ${storage.toLowerCase()}.`,
      currentUse: isInternalOnly
        ? 'Retained entirely for internal producer drying/boiler operations'
        : `${internal} ${unitChoice.unit} retained for farm/mill operations${reserved > 0 ? `; ${reserved} ${unitChoice.unit} committed` : ''}`,
      status,
      external: isInternalOnly
        ? 'Not Available to Others (Internal Only)'
        : 'Available to Others / Market',
      priceAmount,
      priceUnit: 'per kg',
      priceStatus: 'CONFIRMED',
      priceNote: hasConfirmedPrice
        ? 'Contributor-confirmed farmgate/mill-gate selling price (paid directly to contributor).'
        : `AgriCycle standard configured price (₱${priceAmount.toFixed(2)}/kg), paid directly to contributor.`,
      updatedAt,
    });
  }

  const individualRecords: BiomassRecord[] = [
    ...anchorSpecs.map((spec, idx) => makeRecord(spec, idx)),
    ...bulkSpecs.map((spec, idx) => makeRecord(spec, idx + anchorSpecs.length)),
  ];

  // 2 New Aggregation Groups (AG-011, AG-012) linking real validated records -> 4 groups total
  const r2001 = individualRecords.find((r) => r.id === 'REC-2001')!;
  const r2003 = individualRecords.find((r) => r.id === 'REC-2003')!;
  const r2030 = individualRecords.find((r) => r.id === 'REC-2030')!;
  const r2031 = individualRecords.find((r) => r.id === 'REC-2031')!;

  const aggregationGroups: BiomassRecord[] = [
    {
      id: 'AG-011',
      biomassType: 'Rice Husk',
      sourceName: 'Baan–Taguibo East Rice Husk Cluster (Aggregation Group)',
      sourceType: 'Hub Coordination',
      hubName: 'Butuan Central Biomass Hub',
      barangay: 'Baan Km. 3 & Taguibo',
      city: 'Butuan City',
      coordinates: { lat: 8.9593, lng: 125.5765 },
      accessNotes:
        'Information-level consolidation of 2 validated eastern rice husk sources; pickup scheduled per contributor.',
      coordinationNotes:
        'Coordinates Baan Km. 3 Rice Millers Assoc. and Taguibo Agro-Residue Coop dry rice husk supply.',
      reportedQuantity: Number((r2001.reportedMetricTons + r2003.reportedMetricTons).toFixed(3)),
      internalUseQuantity: Number(
        (toMT(r2001.internalUseQuantity, r2001.unit) + toMT(r2003.internalUseQuantity, r2003.unit)).toFixed(3)
      ),
      reservedQuantity: Number(
        (toMT(r2001.reservedQuantity, r2001.unit) + toMT(r2003.reservedQuantity, r2003.unit)).toFixed(3)
      ),
      availableQuantity: Number((r2001.availableMetricTons + r2003.availableMetricTons).toFixed(3)),
      unit: 'Metric Tons (MT)',
      reportedMetricTons: Number((r2001.reportedMetricTons + r2003.reportedMetricTons).toFixed(3)),
      availableMetricTons: Number((r2001.availableMetricTons + r2003.availableMetricTons).toFixed(3)),
      availabilityStart: '2026-11-22',
      availabilityEnd: '2026-12-29',
      condition: 'Dry (<14% moisture)',
      storageSetup: 'Multiple Verified Member Facilities',
      conditionNotes:
        'Information-level consolidation of validated member records. Physical collection is arranged separately upon coordination.',
      currentUse: 'Aggregated net available supply after member internal use and commitments',
      status: 'VALIDATED',
      externalAvailability: 'Available to Others / Market',
      validationBasis: 'Derived from Validated Member Records (2/2 Valid)',
      validatorLabel: 'Arvin Jimenez · Digital Hub Grouping',
      lastValidatedAt: '2026-11-23T12:00:00.000Z',
      lastUpdatedAt: '2026-11-23T12:00:00.000Z',
      submittedBy: 'Arvin Jimenez',
      isAggregationGroup: true,
      memberRecordIds: [r2001.id, r2003.id],
      memberSources: [r2001, r2003].map((m) => ({
        recordId: m.id,
        sourceName: m.sourceName,
        barangay: m.barangay,
        reportedQuantity: m.reportedQuantity,
        availableQuantity: m.availableQuantity,
        unit: m.unit,
        availabilityWindow: `${m.availabilityStart} – ${m.availabilityEnd}`,
        status: m.status,
      })),
      supplierPriceAmount: Number(
        (
          (toKilograms(r2001.availableQuantity, r2001.unit) * getRecordPricePerKg(r2001) +
            toKilograms(r2003.availableQuantity, r2003.unit) * getRecordPricePerKg(r2003)) /
          Math.max(
            1,
            toKilograms(r2001.availableQuantity, r2001.unit) +
              toKilograms(r2003.availableQuantity, r2003.unit)
          )
        ).toFixed(2)
      ),
      supplierPriceUnit: 'per kg',
      supplierPriceStatus: 'CONFIRMED',
      supplierPriceNote:
        'Weighted member supplier rate across participating Rice Husk contributors, paid directly to contributors.',
      geoDataSource: 'Derived Member Barangay Centroids (Butuan City)',
      coordinatesPrecision: 'BARANGAY_CENTROID_APPROXIMATE',
      ...tag,
    },
    {
      id: 'AG-012',
      biomassType: 'Corn Cob',
      sourceName: 'Ampayon–Antongalon Corn Cob Hub (Aggregation Group)',
      sourceType: 'Hub Coordination',
      hubName: 'Butuan Central Biomass Hub',
      barangay: 'Antongalon & Ampayon',
      city: 'Butuan City',
      coordinates: { lat: 8.9588, lng: 125.5935 },
      accessNotes:
        'Digital hub group combining dry corn cob stock across Antongalon and Ampayon highway yards.',
      coordinationNotes: 'Consolidated for industrial boiler and biochar buyers.',
      reportedQuantity: Number((r2030.reportedMetricTons + r2031.reportedMetricTons).toFixed(3)),
      internalUseQuantity: Number(
        (toMT(r2030.internalUseQuantity, r2030.unit) + toMT(r2031.internalUseQuantity, r2031.unit)).toFixed(3)
      ),
      reservedQuantity: Number(
        (toMT(r2030.reservedQuantity, r2030.unit) + toMT(r2031.reservedQuantity, r2031.unit)).toFixed(3)
      ),
      availableQuantity: Number((r2030.availableMetricTons + r2031.availableMetricTons).toFixed(3)),
      unit: 'Metric Tons (MT)',
      reportedMetricTons: Number((r2030.reportedMetricTons + r2031.reportedMetricTons).toFixed(3)),
      availableMetricTons: Number((r2030.availableMetricTons + r2031.availableMetricTons).toFixed(3)),
      availabilityStart: '2026-11-22',
      availabilityEnd: '2026-12-28',
      condition: 'Dry (<14% moisture)',
      storageSetup: 'Multiple Verified Member Facilities',
      conditionNotes:
        'Information-level consolidation of validated member records. Physical collection is arranged separately upon coordination.',
      currentUse: 'Aggregated net available supply after member internal use and commitments',
      status: 'VALIDATED',
      externalAvailability: 'Available to Others / Market',
      validationBasis: 'Derived from Validated Member Records (2/2 Valid)',
      validatorLabel: 'Arvin Jimenez · Digital Hub Grouping',
      lastValidatedAt: '2026-11-24T10:00:00.000Z',
      lastUpdatedAt: '2026-11-24T10:00:00.000Z',
      submittedBy: 'Arvin Jimenez',
      isAggregationGroup: true,
      memberRecordIds: [r2030.id, r2031.id],
      memberSources: [r2030, r2031].map((m) => ({
        recordId: m.id,
        sourceName: m.sourceName,
        barangay: m.barangay,
        reportedQuantity: m.reportedQuantity,
        availableQuantity: m.availableQuantity,
        unit: m.unit,
        availabilityWindow: `${m.availabilityStart} – ${m.availabilityEnd}`,
        status: m.status,
      })),
      supplierPriceAmount: Number(
        (
          (toKilograms(r2030.availableQuantity, r2030.unit) * getRecordPricePerKg(r2030) +
            toKilograms(r2031.availableQuantity, r2031.unit) * getRecordPricePerKg(r2031)) /
          Math.max(
            1,
            toKilograms(r2030.availableQuantity, r2030.unit) +
              toKilograms(r2031.availableQuantity, r2031.unit)
          )
        ).toFixed(2)
      ),
      supplierPriceUnit: 'per kg',
      supplierPriceStatus: 'CONFIRMED',
      supplierPriceNote:
        'Weighted member supplier rate across participating Corn Cob contributors, paid directly to contributors.',
      geoDataSource: 'Derived Member Barangay Centroids (Butuan City)',
      coordinatesPrecision: 'BARANGAY_CENTROID_APPROXIMATE',
      ...tag,
    },
  ];

  const records: BiomassRecord[] = [...individualRecords, ...aggregationGroups];

  // Part 6: 12-Month Historical & Seasonal Biomass Observations (Dec 2025 – Nov 2026) — 144 isolated records
  const months: Array<{
    key: string;
    label: string;
    season: SeasonClassification;
    factor: number;
  }> = [
    { key: '2025-12', label: 'Dec 2025', season: 'Dry Season', factor: 0.92 },
    { key: '2026-01', label: 'Jan 2026', season: 'Dry Season', factor: 0.88 },
    { key: '2026-02', label: 'Feb 2026', season: 'Dry Season', factor: 1.05 },
    { key: '2026-03', label: 'Mar 2026', season: 'Dry Season', factor: 1.28 },
    { key: '2026-04', label: 'Apr 2026', season: 'Dry Season', factor: 1.42 },
    { key: '2026-05', label: 'May 2026', season: 'Dry Season', factor: 1.35 },
    { key: '2026-06', label: 'Jun 2026', season: 'Wet Season', factor: 0.86 },
    { key: '2026-07', label: 'Jul 2026', season: 'Wet Season', factor: 0.78 },
    { key: '2026-08', label: 'Aug 2026', season: 'Wet Season', factor: 0.84 },
    { key: '2026-09', label: 'Sep 2026', season: 'Wet Season', factor: 1.12 },
    { key: '2026-10', label: 'Oct 2026', season: 'Wet Season', factor: 1.24 },
    { key: '2026-11', label: 'Nov 2026', season: 'Wet Season', factor: 1.18 },
  ];

  const historicalTemplates: Array<{
    sourceId: string;
    biomassType: string;
    baseReported: number;
    internalRatio: number;
  }> = [
    { sourceId: 'SRC-10', biomassType: 'Rice Husk', baseReported: 24, internalRatio: 0.16 },
    { sourceId: 'SRC-11', biomassType: 'Rice Husk', baseReported: 18, internalRatio: 0.15 },
    { sourceId: 'SRC-15', biomassType: 'Rice Straw', baseReported: 32, internalRatio: 0.25 },
    { sourceId: 'SRC-17', biomassType: 'Rice Straw', baseReported: 26, internalRatio: 0.22 },
    { sourceId: 'SRC-16', biomassType: 'Corn Cob', baseReported: 14, internalRatio: 0.18 },
    { sourceId: 'SRC-26', biomassType: 'Corn Cob', baseReported: 16, internalRatio: 0.2 },
    { sourceId: 'SRC-23', biomassType: 'Corn Stalk/Residue', baseReported: 20, internalRatio: 0.25 },
    { sourceId: 'SRC-19', biomassType: 'Coconut Husk', baseReported: 18, internalRatio: 0.2 },
    { sourceId: 'SRC-22', biomassType: 'Coconut Husk', baseReported: 15, internalRatio: 0.22 },
    { sourceId: 'SRC-25', biomassType: 'Coconut Shell', baseReported: 12, internalRatio: 0.18 },
    { sourceId: 'SRC-21', biomassType: 'Wood Chips', baseReported: 11, internalRatio: 0.2 },
    { sourceId: 'SRC-24', biomassType: 'Sawdust', baseReported: 10, internalRatio: 0.22 },
  ];

  const historicalObservations: HistoricalBiomassObservation[] = [];
  let histCounter = 1;
  months.forEach((m, mIdx) => {
    historicalTemplates.forEach((tpl, tIdx) => {
      const src = sourceMap.get(tpl.sourceId)!;
      // Year-round steady commodities (coconut/wood) vary less seasonally than paddy/corn harvests
      const isCrop =
        tpl.biomassType.includes('Rice') || tpl.biomassType.includes('Corn');
      const effectiveFactor = isCrop
        ? m.factor
        : Number((0.92 + ((mIdx + tIdx) % 4) * 0.05).toFixed(2));
      const reportedMT = Number((tpl.baseReported * effectiveFactor).toFixed(1));
      const internalMT = Number((reportedMT * tpl.internalRatio).toFixed(1));
      const availableMT = Number(Math.max(0, reportedMT - internalMT).toFixed(1));

      historicalObservations.push({
        id: `HIST-${String(histCounter++).padStart(3, '0')}`,
        observationMonth: m.key,
        monthLabel: m.label,
        season: m.season,
        sourceId: src.id,
        sourceName: src.name,
        sourceType: src.sourceType,
        barangay: src.barangay,
        biomassType: tpl.biomassType,
        observedReportedMT: reportedMT,
        observedAvailableMT: availableMT,
        observedInternalUseMT: internalMT,
        observationNotes: `${m.season} historical monthly tally for ${tpl.biomassType} in Brgy. ${src.barangay} (separate from current active inventory).`,
        isHistoricalObservation: true,
        createdAt: `${m.key}-28T10:00:00.000Z`,
        ...tag,
      });
    });
  });

  // Part 7: 7 new Buyer accounts (preserving 3 existing = 10 Buyer organizations across all 6 customer profiles)
  const buyerSpecs: Array<{
    id: string;
    email: string;
    name: string;
    organization: string;
    department: string;
    sector: string;
    phone: string;
    status: 'ACTIVE' | 'INACTIVE';
    lastLoginAt: string;
    createdAt: string;
  }> = [
    {
      id: 'user-buyer-s01',
      email: 'sourcing@agusangreenpower.ph',
      name: 'Engr. Rafael Navarro',
      organization: 'Agusan GreenPower Biomass Corp.',
      department: 'Fuel Supply & Logistics',
      sector: 'Renewable Energy Project Developer',
      phone: '+63 917 555 2101',
      status: 'ACTIVE',
      lastLoginAt: '2026-11-24T09:10:00.000Z',
      createdAt: '2026-10-08T08:00:00.000Z',
    },
    {
      id: 'user-buyer-s02',
      email: 'ops@butuanecobriquette.ph',
      name: 'Marisol Villanueva',
      organization: 'Butuan EcoBriquette Ventures',
      department: 'Raw Material Purchasing',
      sector: 'Biomass Processing Company',
      phone: '+63 917 555 2102',
      status: 'ACTIVE',
      lastLoginAt: '2026-11-23T15:40:00.000Z',
      createdAt: '2026-10-10T09:00:00.000Z',
    },
    {
      id: 'user-buyer-s03',
      email: 'dev@mindanaobiochar.ph',
      name: 'Kenji Takahashi',
      organization: 'Northern Mindanao Biochar Co.',
      department: 'Pyrolysis Project Development',
      sector: 'Prospective Biomass Project Developer',
      phone: '+63 917 555 2103',
      status: 'ACTIVE',
      lastLoginAt: '2026-11-22T11:20:00.000Z',
      createdAt: '2026-10-12T08:30:00.000Z',
    },
    {
      id: 'user-buyer-s04',
      email: 'analysts@caragacleanfund.ph',
      name: 'Patricia Lim',
      organization: 'Surigao-Caraga Clean Energy Fund',
      department: 'Feedstock Due Diligence',
      sector: 'Investor',
      phone: '+63 917 555 2104',
      status: 'ACTIVE',
      lastLoginAt: '2026-11-21T16:05:00.000Z',
      createdAt: '2026-10-15T10:00:00.000Z',
    },
    {
      id: 'user-buyer-s05',
      email: 'studies@pacificagroconsult.ph',
      name: 'Dr. Jerome Alcantara',
      organization: 'Pacific Agro-Feasibility Partners',
      department: 'Resource Assessment Practice',
      sector: 'Feasibility Study Consultant',
      phone: '+63 917 555 2105',
      status: 'ACTIVE',
      lastLoginAt: '2026-11-20T14:50:00.000Z',
      createdAt: '2026-10-18T09:15:00.000Z',
    },
    {
      id: 'user-buyer-s06',
      email: 'research@caragabiomassdesk.edu.ph',
      name: 'Prof. Corazon Delgado',
      organization: 'Caraga State Biomass Research Desk',
      department: 'Regional Residue Mapping',
      sector: 'Institutional Researcher / Supply Analyst',
      phone: '+63 917 555 2106',
      status: 'ACTIVE',
      lastLoginAt: '2026-11-19T10:30:00.000Z',
      createdAt: '2026-10-20T08:45:00.000Z',
    },
    {
      id: 'user-buyer-s07',
      email: 'archived@mindanaoholdings.ph',
      name: 'Armand Soriano',
      organization: 'Mindanao Feedstock Holdings (Inactive)',
      department: 'Former Bio-Pellet Unit',
      sector: 'Investor',
      phone: '+63 917 555 2107',
      status: 'INACTIVE',
      lastLoginAt: '2026-10-28T09:00:00.000Z',
      createdAt: '2026-10-03T08:00:00.000Z',
    },
  ];

  const users: UserAccount[] = buyerSpecs.map((b) => ({
    ...b,
    password: hashPasswordFn('demo123', b.id),
    role: 'BUYER',
    ...tag,
  }));

  // Map buyer lookup (including baseline buyers)
  const buyerDirectory: Record<string, { name: string; org: string }> = {
    'user-buyer-demo': { name: 'Elena Santos', org: 'Caraga BioEnergy Ventures Inc.' },
    'user-buyer-other': { name: 'Marco Reyes', org: 'Mindanao Agri-Pellet Corp.' },
    ...Object.fromEntries(users.map((u) => [u.id, { name: u.name, org: u.organization }])),
  };

  // Part 8: 21 New Buyer Inquiries (INQ-2001 .. INQ-2021) + ~50 Messages (25 inquiries total!)
  const validatedRecords = records.filter(
    (r) =>
      !r.isAggregationGroup &&
      r.status === 'VALIDATED' &&
      r.externalAvailability === 'Available to Others / Market' &&
      r.availableQuantity > 0 &&
      r.locationConfirmed !== false
  );

  const inquiryStatuses: InquiryStatus[] = [
    'ACCEPTED', 'ACCEPTED', 'RESPONDED', 'RESPONDED', 'CLOSED',
    'ACCEPTED', 'RESPONDED', 'CLOSED', 'ACCEPTED', 'RESPONDED',
    'CLOSED', 'SUBMITTED', 'SUBMITTED', 'SUBMITTED', 'SUBMITTED',
    'RESPONDED', 'ACCEPTED', 'WITHDRAWN', 'WITHDRAWN', 'DECLINED',
    'DECLINED',
  ];

  const buyerIdsCycle = [
    'user-buyer-demo',
    'user-buyer-other',
    'user-buyer-s01',
    'user-buyer-s02',
    'user-buyer-s03',
    'user-buyer-s04',
    'user-buyer-s05',
    'user-buyer-s06',
  ];

  const inquiries: Inquiry[] = [];
  for (let i = 0; i < 21; i++) {
    const inqId = `INQ-${2001 + i}`;
    const buyerId = buyerIdsCycle[i % buyerIdsCycle.length];
    const buyerInfo = buyerDirectory[buyerId];
    const status = inquiryStatuses[i];
    const isCombined = i % 4 === 1;
    const primaryRec = validatedRecords[(i * 2) % validatedRecords.length];
    const secondaryRec = validatedRecords[(i * 2 + 1) % validatedRecords.length];

    const allocs: NonNullable<Inquiry['sourceAllocations']> = isCombined
      ? [primaryRec, secondaryRec].map((rec, aIdx) => {
          const reqQty = Number(Math.max(1, Math.min(rec.availableQuantity, 4 - aIdx)).toFixed(2));
          const confirmed = status === 'ACCEPTED' || status === 'CLOSED';
          return {
            recordId: rec.id,
            sourceName: rec.sourceName,
            barangay: rec.barangay,
            availableQuantity: rec.availableQuantity,
            requestedQuantity: reqQty,
            unit: rec.unit,
            availabilityWindow: `${rec.availabilityStart} – ${rec.availabilityEnd}`,
            supplierPriceAmount: getRecordPricePerKg(rec),
            supplierPriceUnit: 'per kg',
            supplierPriceStatus: 'CONFIRMED',
            contributorConfirmed: confirmed,
            confirmedQuantity: confirmed ? reqQty : undefined,
            confirmedSupplierPriceAmount: confirmed ? getRecordPricePerKg(rec) : undefined,
            confirmedSupplierPriceUnit: confirmed ? 'per kg' : undefined,
            contributorNote: confirmed ? 'Contributor confirmed lot readiness.' : undefined,
          };
        })
      : [
          {
            recordId: primaryRec.id,
            sourceName: primaryRec.sourceName,
            barangay: primaryRec.barangay,
            availableQuantity: primaryRec.availableQuantity,
            requestedQuantity: Number(Math.max(1, Math.min(primaryRec.availableQuantity, 5)).toFixed(2)),
            unit: primaryRec.unit,
            availabilityWindow: `${primaryRec.availabilityStart} – ${primaryRec.availabilityEnd}`,
            supplierPriceAmount: getRecordPricePerKg(primaryRec),
            supplierPriceUnit: 'per kg',
            supplierPriceStatus: 'CONFIRMED',
            contributorConfirmed: status === 'ACCEPTED' || status === 'CLOSED',
            confirmedQuantity:
              status === 'ACCEPTED' || status === 'CLOSED'
                ? Number(Math.max(1, Math.min(primaryRec.availableQuantity, 5)).toFixed(2))
                : undefined,
            confirmedSupplierPriceAmount:
              status === 'ACCEPTED' || status === 'CLOSED'
                ? getRecordPricePerKg(primaryRec)
                : undefined,
            confirmedSupplierPriceUnit:
              status === 'ACCEPTED' || status === 'CLOSED'
                ? 'per kg'
                : undefined,
          },
        ];

    const totalReqKg = allocs.reduce((s, a) => s + toKg(a.requestedQuantity, a.unit), 0);
    const reqUnit = isCombined ? 'Metric Tons (MT)' : primaryRec.unit;
    const reqQty = isCombined
      ? Number((totalReqKg / 1000).toFixed(2))
      : allocs[0].requestedQuantity;

    const handlingFee = Number((totalReqKg * 0.2).toFixed(2));
    const storageDays = i % 2 === 0 ? 4 : 0;
    const storageFee = storageDays > 0 ? Number(((totalReqKg / 1000) * storageDays * 20).toFixed(2)) : 0;

    let confirmedSum: number | null = 0;
    let awaitingCount = 0;
    allocs.forEach((a) => {
      if (a.supplierPriceAmount && a.supplierPriceAmount > 0) {
        const kg = toKg(a.requestedQuantity, a.unit);
        const perKg =
          a.supplierPriceUnit === 'per MT'
            ? a.supplierPriceAmount / 1000
            : a.supplierPriceUnit === 'per 50kg bag'
              ? a.supplierPriceAmount / 50
              : a.supplierPriceAmount;
        confirmedSum = Number(((confirmedSum ?? 0) + kg * perKg).toFixed(2));
      } else {
        awaitingCount += 1;
      }
    });
    if (awaitingCount === allocs.length) confirmedSum = null;

    const createdDay = 8 + (i % 15);
    const createdAt = `2026-11-${String(createdDay).padStart(2, '0')}T08:30:00.000Z`;
    const updatedAt = `2026-11-${String(Math.min(25, createdDay + 2)).padStart(2, '0')}T14:20:00.000Z`;

    const messages: Inquiry['messages'] = [];
    if (status !== 'SUBMITTED') {
      messages.push({
        id: `msg-${inqId}-1`,
        inquiryId: inqId,
        senderId: 'user-coord-arvin',
        senderName: 'Arvin Jimenez',
        senderRole: 'COORDINATOR',
        body: `Hello ${buyerInfo.name}, we received your ${reqQty} ${reqUnit} inquiry for ${primaryRec.biomassType}. Checking contributor availability and staging schedule in Brgy. ${primaryRec.barangay}.`,
        createdAt: `2026-11-${String(Math.min(25, createdDay + 1)).padStart(2, '0')}T09:15:00.000Z`,
      });
      if (status !== 'DECLINED') {
        messages.push({
          id: `msg-${inqId}-2`,
          inquiryId: inqId,
          senderId: buyerId,
          senderName: buyerInfo.name,
          senderRole: 'BUYER',
          body:
            status === 'WITHDRAWN'
              ? 'Thank you for checking. Our procurement schedule shifted, so we will withdraw this inquiry for now.'
              : 'Thanks Arvin! Please proceed with contributor confirmation and share the cooperative service quotation if hub handling applies.',
          createdAt: `2026-11-${String(Math.min(25, createdDay + 1)).padStart(2, '0')}T11:45:00.000Z`,
        });
      }
      if (status === 'ACCEPTED' || status === 'RESPONDED' || status === 'CLOSED') {
        messages.push({
          id: `msg-${inqId}-3`,
          inquiryId: inqId,
          senderId: 'user-coord-arvin',
          senderName: 'Arvin Jimenez',
          senderRole: 'COORDINATOR',
          body:
            status === 'CLOSED'
              ? 'Coordination and dispatch sign-off completed. Marking this inquiry closed with full summary recorded.'
              : 'Contributor confirmed availability. Service quotation and staging slot are prepared for your review.',
          createdAt: updatedAt,
        });
      }
      if (status === 'CLOSED') {
        messages.push({
          id: `msg-${inqId}-4`,
          inquiryId: inqId,
          senderId: buyerId,
          senderName: buyerInfo.name,
          senderRole: 'BUYER',
          body: 'Confirmed receipt of dispatched batch and weighing documentation. Thank you for coordinating!',
          createdAt: `2026-11-${String(Math.min(25, createdDay + 2)).padStart(2, '0')}T16:40:00.000Z`,
        });
      }
    }

    const timeline: Inquiry['timeline'] = [
      {
        id: `tl-${inqId}-1`,
        status: 'SUBMITTED',
        actorName: `${buyerInfo.name} (${buyerInfo.org})`,
        actorRole: 'BUYER',
        note: `Submitted inquiry for ${reqQty} ${reqUnit} of ${primaryRec.biomassType}.`,
        createdAt,
      },
    ];
    if (status !== 'SUBMITTED') {
      timeline.push({
        id: `tl-${inqId}-2`,
        status,
        actorName: status === 'WITHDRAWN' ? buyerInfo.name : 'Arvin Jimenez (Coordinator)',
        actorRole: status === 'WITHDRAWN' ? 'BUYER' : 'COORDINATOR',
        note: `Status updated to ${status}.`,
        createdAt: updatedAt,
      });
    }

    inquiries.push({
      id: inqId,
      recordId: primaryRec.id,
      biomassType: primaryRec.biomassType,
      sourceName: isCombined
        ? `Combined Supply (${allocs.length} Sources: ${allocs.map((a) => a.sourceName).join(', ')})`
        : primaryRec.sourceName,
      sourceLocation: isCombined
        ? `${Array.from(new Set(allocs.map((a) => a.barangay))).join(', ')}, Butuan City`
        : `${primaryRec.barangay}, Butuan City`,
      buyerId,
      buyerName: buyerInfo.name,
      buyerOrganization: buyerInfo.org,
      requestedQuantity: reqQty,
      requestedUnit: reqUnit,
      intendedUse: i % 3 === 0 ? 'Industrial Boiler Fuel' : i % 3 === 1 ? 'Briquette / Pellet Feedstock' : 'Biochar & Soil Amendment',
      preferredCollectionDate: `2026-12-${String(2 + (i % 15)).padStart(2, '0')}`,
      preferredTimeWindow: '08:30 AM – 11:30 AM',
      preferredTimelineNotes: 'Weekday morning pickup window preferred',
      conditionRequirements: primaryRec.condition,
      additionalNotes: 'Require cooperative weighing slip upon dispatch.',
      isCombinedInquiry: isCombined,
      sourceAllocations: allocs,
      requestedServices: {
        physicalAggregationHandling: true,
        temporaryStorage: storageDays > 0,
        storageDays: storageDays || undefined,
        transportationCoordination: i % 3 === 0,
        deliveryDestination: i % 3 === 0 ? 'Butuan Industrial Agro-Park' : undefined,
      },
      pricingEstimate: {
        biomassSubtotalConfirmed: confirmedSum,
        awaitingSupplierPriceCount: awaitingCount,
        aggregationHandlingFee: handlingFee,
        storageCoordinationFee: storageFee,
        transportationNote:
          i % 3 === 0
            ? 'Third-party hauling quote to be coordinated separately.'
            : 'Buyer self-pickup at contributor/hub staging area.',
        estimatedConfirmedTotal: Number(((confirmedSum ?? 0) + handlingFee + storageFee).toFixed(2)),
      },
      status,
      createdAt,
      updatedAt,
      messages,
      timeline,
      ...tag,
    });
  }

  // Part 9: 11 New Quotations (QUO-801 .. QUO-811) + 11 New Physical Service Coordination Records (SRV-401 .. SRV-411)
  const quotations: ServiceQuotation[] = [];
  const services: ServiceCoordinationRecord[] = [];
  const serviceStatuses: ServiceCoordinationStatus[] = [
    'COMPLETED',
    'COMPLETED',
    'COMPLETED',
    'IN_PROGRESS',
    'IN_PROGRESS',
    'SCHEDULED',
    'CONFIRMED',
    'CONFIRMED',
    'AWAITING_BUYER_APPROVAL',
    'AWAITING_BUYER_APPROVAL',
    'CANCELLED',
  ];
  const quotationStatuses: QuotationStatus[] = [
    'ACCEPTED',
    'ACCEPTED',
    'ACCEPTED',
    'ACCEPTED',
    'ACCEPTED',
    'ACCEPTED',
    'ACCEPTED',
    'ACCEPTED',
    'CHANGES_REQUESTED',
    'SENT',
    'DECLINED',
  ];

  for (let i = 0; i < 11; i++) {
    const inq = inquiries[i];
    const quoId = `QUO-${801 + i}`;
    const srvId = `SRV-${401 + i}`;
    const qStatus = quotationStatuses[i];
    const sStatus = serviceStatuses[i];

    const qtyKg = toKg(inq.requestedQuantity, inq.requestedUnit);
    const qtyMt = qtyKg / 1000;
    const handlingFee = Number((qtyKg * 0.2).toFixed(2));
    const includeStorage = i % 2 === 0;
    const storageDays = includeStorage ? 3 + (i % 4) : 0;
    const storageFee = includeStorage ? Number((qtyMt * storageDays * 20).toFixed(2)) : 0;
    const warehousePassThrough = includeStorage ? 450 : 0;
    const includeTransport = i % 3 === 0;
    const transportQuote = includeTransport ? 2200 + (i % 3) * 400 : 0;
    const totalCharges = Number(
      (handlingFee + storageFee + warehousePassThrough + transportQuote).toFixed(2)
    );
    const biomassPurchasePrice = inq.pricingEstimate?.biomassSubtotalConfirmed ?? 0;

    quotations.push({
      id: quoId,
      inquiryId: inq.id,
      recordId: inq.recordId,
      buyerId: inq.buyerId,
      buyerName: inq.buyerName,
      buyerOrganization: inq.buyerOrganization,
      biomassType: inq.biomassType,
      biomassSources: inq.sourceName,
      agreedQuantity: inq.requestedQuantity,
      unit: inq.requestedUnit,
      quantityKg: qtyKg,
      includeAggregationHandling: true,
      aggregationHandlingRatePerKg: 0.2,
      aggregationHandlingFee: handlingFee,
      includeStorage,
      storageDays: storageDays || undefined,
      storageRatePerMtPerDay: includeStorage ? 20 : undefined,
      storageLocation: includeStorage ? 'Butuan Central Biomass Hub (Covered Bay)' : undefined,
      storageServiceFee: storageFee,
      warehouseRentalPassThrough: warehousePassThrough,
      includeTransportation: includeTransport,
      transportationArrangement: includeTransport
        ? 'Coordinated 6-wheeler local hauler pass-through'
        : 'Buyer self-pickup',
      transportationCost: transportQuote,
      otherServiceCosts: 0,
      totalServiceCharges: totalCharges,
      quotationDate: '2026-11-18',
      validUntil: '2026-12-10',
      serviceSchedule: `2026-12-${String(2 + i).padStart(2, '0')} (09:00 AM staging)`,
      termsAndNotes:
        'Handling fee at ₱0.20/kg (₱1 per 5 kg); optional temporary storage at ₱20/MT/day. Raw biomass feedstock payment is settled directly with the contributor.',
      status: qStatus,
      buyerResponseNote:
        qStatus === 'ACCEPTED'
          ? 'Approved quotation and staging schedule.'
          : qStatus === 'CHANGES_REQUESTED'
            ? 'Requested reduction of temporary storage from 4 days to 2 days.'
            : qStatus === 'DECLINED'
              ? 'Buyer postponed haulage schedule.'
              : undefined,
      respondedAt: qStatus !== 'SENT' ? '2026-11-21T10:00:00.000Z' : undefined,
      linkedServiceId: srvId,
      preparedBy: 'Arvin Jimenez',
      createdAt: inq.createdAt,
      updatedAt: inq.updatedAt,
      ...tag,
    });

    const warehouseExp = includeStorage ? 350 : 0;
    const storageCoordExp = includeStorage ? Math.round(storageFee * 0.35) : 0;
    const equipmentExp = 280 + (i % 3) * 70;
    const transportExp = includeTransport ? Math.round(transportQuote * 0.9) : 0;
    const laborExp = Math.round(handlingFee * 0.45);
    const otherExp = 120;

    services.push({
      id: srvId,
      buyerId: inq.buyerId,
      buyerOrganization: inq.buyerOrganization,
      buyerName: inq.buyerName,
      relatedInquiryId: inq.id,
      linkedQuotationId: quoId,
      biomassType: inq.biomassType,
      biomassSources: inq.sourceName,
      quantity: inq.requestedQuantity,
      unit: inq.requestedUnit,
      serviceTypes: [
        ...(inq.isCombinedInquiry ? (['Physical Biomass Aggregation'] as const) : []),
        'Biomass Handling',
        ...(includeStorage ? (['Temporary Biomass Storage'] as const) : []),
        ...(includeTransport ? (['Transportation Coordination'] as const) : []),
      ],
      preferredServiceDate: `2026-12-${String(2 + i).padStart(2, '0')}`,
      serviceLocation: includeTransport
        ? 'Butuan Industrial Agro-Park'
        : 'Butuan Central Biomass Hub (Main Bay)',
      additionalRequirements: 'Bagging, weighing scale verification, and dispatch tally sheet.',
      hubUsed: i % 2 === 0 ? 'Butuan Central Biomass Hub (Main Bay)' : 'Libertad Staging Shed',
      warehouseProvider: includeStorage ? 'Butuan Farmers Covered Warehouse' : undefined,
      rentedStorageSpace: includeStorage ? `25 sq.m. covered pallet bay (${storageDays} days)` : undefined,
      storageDays: storageDays || undefined,
      equipmentProvider: includeTransport ? 'Caraga Light Equipment Rentals' : undefined,
      equipmentRequired: 'Digital platform scale and sack stitcher',
      personnelAssigned: '2 Cooperative Handling Staff (J. Cruz, R. Perez)',
      pickupLocations: inq.sourceLocation,
      deliveryDestination: includeTransport ? 'Butuan Industrial Agro-Park' : 'Hub Loading Bay (Buyer Pickup)',
      pickupPointCount: inq.sourceAllocations?.length ?? 1,
      vehicleTypeCapacity: includeTransport ? '6-Wheeler Dropside Truck (6 MT cap.)' : undefined,
      requiredTrips: includeTransport ? 1 : undefined,
      collectionScheduleDetails: `Staging window 08:30 AM – 11:30 AM`,
      actualQuantityCollected: sStatus === 'COMPLETED' ? inq.requestedQuantity : undefined,
      sourceCollectionBreakdown: (inq.sourceAllocations ?? []).map((a) => ({
        sourceName: a.sourceName,
        location: a.barangay,
        quantityCollected: a.requestedQuantity,
        unit: a.unit,
      })),
      coordinationNotes: `Service order linked to inquiry ${inq.id}.`,
      biomassPurchasePrice,
      agreedServiceFee: totalCharges,
      aggregationHandlingFee: handlingFee,
      storageServiceFee: includeStorage ? Number((storageFee + warehousePassThrough).toFixed(2)) : 0,
      transportationQuotation: transportQuote,
      otherAgreedCharges: 0,
      warehouseRentalExpense: warehouseExp,
      storageCoordinationExpense: storageCoordExp,
      equipmentRentalExpense: equipmentExp,
      transportationExpense: transportExp,
      laborHandlingExpense: laborExp,
      otherExpenses: otherExp,
      paymentArrangementNote: 'Offline cooperative billing upon dispatch sign-off.',
      status: sStatus,
      createdAt: inq.createdAt,
      updatedAt: inq.updatedAt,
      ...tag,
    });
  }

  // Part 10: 9 New Customized Report Requests (RPT-301 .. RPT-309) -> 10 total with RPT-201
  const validatedIdsByType = (t: string) =>
    records
      .filter((r) => !r.isAggregationGroup && r.status === 'VALIDATED' && r.biomassType === t)
      .map((r) => r.id);

  const reportSpecs: Array<{
    id: string;
    buyerId: string;
    org: string;
    contactPerson: string;
    contactEmail: string;
    profile: string;
    purpose: string;
    location: string;
    types: string[];
    qty?: number;
    unit?: string;
    period: string;
    pkg: ReportRequest['reportPackage'];
    basePrice: number;
    status: ReportRequestStatus;
    prepExpense?: number;
    hasPrepared?: boolean;
  }> = [
    {
      id: 'RPT-301',
      buyerId: 'user-buyer-s01',
      org: 'Agusan GreenPower Biomass Corp.',
      contactPerson: 'Engr. Rafael Navarro',
      contactEmail: 'sourcing@agusangreenpower.ph',
      profile: 'Renewable Energy Project Developer',
      purpose: '2 MW Rice Husk Gasifier Feedstock Screening',
      location: 'Baan Km. 3, Taguibo, and Libertad',
      types: ['Rice Husk'],
      qty: 35,
      unit: 'Metric Tons (MT)',
      period: 'Q1 2027',
      pkg: 'PROJECT_AREA_ASSESSMENT',
      basePrice: 4000,
      status: 'SUBMITTED',
    },
    {
      id: 'RPT-302',
      buyerId: 'user-buyer-s02',
      org: 'Butuan EcoBriquette Ventures',
      contactPerson: 'Marisol Villanueva',
      contactEmail: 'ops@butuanecobriquette.ph',
      profile: 'Biomass Processing Company',
      purpose: 'Sawdust & Wood Chip Briquette Line Expansion',
      location: 'Mahogany, Sumilihon, and Lumbocan',
      types: ['Sawdust', 'Wood Chips'],
      qty: 30,
      unit: 'Metric Tons (MT)',
      period: 'Dec 2026 – May 2027',
      pkg: 'BIOMASS_AVAILABILITY_PROFILE',
      basePrice: 1500,
      status: 'UNDER_REVIEW',
    },
    {
      id: 'RPT-303',
      buyerId: 'user-buyer-s03',
      org: 'Northern Mindanao Biochar Co.',
      contactPerson: 'Kenji Takahashi',
      contactEmail: 'dev@mindanaobiochar.ph',
      profile: 'Prospective Biomass Project Developer',
      purpose: 'Coconut Shell & Corn Cob Pyrolysis Site Assessment',
      location: 'Bancasi, Basag, and Ampayon',
      types: ['Coconut Shell', 'Corn Cob'],
      qty: 40,
      unit: 'Metric Tons (MT)',
      period: 'Full Year 2027',
      pkg: 'SEASONAL_SUPPLY_ANALYSIS',
      basePrice: 2500,
      status: 'NEEDS_CLARIFICATION',
    },
    {
      id: 'RPT-304',
      buyerId: 'user-buyer-s04',
      org: 'Surigao-Caraga Clean Energy Fund',
      contactPerson: 'Patricia Lim',
      contactEmail: 'analysts@caragacleanfund.ph',
      profile: 'Investor',
      purpose: 'Multi-Barangay Agricultural Residue Concentration Check',
      location: 'Butuan City (All Verified Barangays)',
      types: ['Rice Husk', 'Rice Straw', 'Corn Cob'],
      qty: 100,
      unit: 'Metric Tons (MT)',
      period: 'Q1–Q4 2027',
      pkg: 'PROJECT_AREA_ASSESSMENT',
      basePrice: 4000,
      status: 'QUOTED',
    },
    {
      id: 'RPT-305',
      buyerId: 'user-buyer-s05',
      org: 'Pacific Agro-Feasibility Partners',
      contactPerson: 'Dr. Jerome Alcantara',
      contactEmail: 'studies@pacificagroconsult.ph',
      profile: 'Feasibility Study Consultant',
      purpose: 'Dry vs Wet Season Rice Straw Collection Analysis',
      location: 'Bit-os, San Vicente, and Taligaman',
      types: ['Rice Straw'],
      qty: 60,
      unit: 'Metric Tons (MT)',
      period: '12-Month Seasonal Review',
      pkg: 'SEASONAL_SUPPLY_ANALYSIS',
      basePrice: 2500,
      status: 'IN_PREPARATION',
      prepExpense: 950,
    },
    {
      id: 'RPT-306',
      buyerId: 'user-buyer-other',
      org: 'Mindanao Agri-Pellet Corp.',
      contactPerson: 'Marco Reyes',
      contactEmail: 'procurement@mindanaopellets.ph',
      profile: 'Biomass Processing Company',
      purpose: 'Butuan East Corridor Rice Husk & Corn Cob Supply Assessment',
      location: 'Baan Km. 3, Taguibo, Ampayon, and Antongalon',
      types: ['Rice Husk', 'Corn Cob'],
      qty: 45,
      unit: 'Metric Tons (MT)',
      period: 'Q1 2027',
      pkg: 'PROJECT_AREA_ASSESSMENT',
      basePrice: 4000,
      status: 'READY_FOR_RELEASE',
      prepExpense: 1450,
      hasPrepared: true,
    },
    {
      id: 'RPT-307',
      buyerId: 'user-buyer-demo',
      org: 'Caraga BioEnergy Ventures Inc.',
      contactPerson: 'Elena Santos',
      contactEmail: 'buyer@agricycle.ph',
      profile: 'Renewable Energy Project Developer',
      purpose: 'Coconut Husk & Wood Chips Boiler Co-Firing Profile',
      location: 'Libertad, Bancasi, and Lumbocan',
      types: ['Coconut Husk', 'Wood Chips'],
      qty: 25,
      unit: 'Metric Tons (MT)',
      period: 'Nov 2026 – Mar 2027',
      pkg: 'BIOMASS_AVAILABILITY_PROFILE',
      basePrice: 1500,
      status: 'RELEASED',
      prepExpense: 620,
      hasPrepared: true,
    },
    {
      id: 'RPT-308',
      buyerId: 'user-lgu-butuan',
      org: 'Butuan City Agriculture & Environment Office',
      contactPerson: 'Engr. Clarissa Bautista',
      contactEmail: 'lgu@agricycle.ph',
      profile: 'Local Government Unit (LGU)',
      purpose: 'Municipal Biomass Residue & Open-Burning Diversion Baseline',
      location: 'Butuan City (All Agricultural Barangays)',
      types: ['Rice Husk', 'Rice Straw', 'Corn Stalk/Residue'],
      qty: 120,
      unit: 'Metric Tons (MT)',
      period: 'Annual LGU Planning Cycle 2027',
      pkg: 'INSTITUTIONAL_LGU',
      basePrice: 0,
      status: 'RELEASED',
      prepExpense: 400,
      hasPrepared: true,
    },
    {
      id: 'RPT-309',
      buyerId: 'user-buyer-s06',
      org: 'Caraga State Biomass Research Desk',
      contactPerson: 'Prof. Corazon Delgado',
      contactEmail: 'research@caragabiomassdesk.edu.ph',
      profile: 'Institutional Researcher / Supply Analyst',
      purpose: 'Sawdust & Forestry Residue Availability Baseline',
      location: 'Mahogany, Sumilihon, and Anticala',
      types: ['Sawdust', 'Wood Chips'],
      qty: 30,
      unit: 'Metric Tons (MT)',
      period: 'Q4 2026',
      pkg: 'SEASONAL_SUPPLY_ANALYSIS',
      basePrice: 2500,
      status: 'CLOSED',
      prepExpense: 880,
      hasPrepared: true,
    },
  ];

  const reportRequests: ReportRequest[] = reportSpecs.map((rs, idx) => {
    const includedIds = rs.types.flatMap((t) => validatedIdsByType(t)).slice(0, 10);
    const createdAt = `2026-11-${String(10 + idx).padStart(2, '0')}T09:00:00.000Z`;
    const updatedAt = `2026-11-${String(Math.min(25, 14 + idx)).padStart(2, '0')}T15:30:00.000Z`;
    const isQuotedOrBeyond = ['QUOTED', 'IN_PREPARATION', 'READY_FOR_RELEASE', 'RELEASED', 'CLOSED'].includes(rs.status);
    const isAcceptedByBuyer = ['IN_PREPARATION', 'READY_FOR_RELEASE', 'RELEASED', 'CLOSED'].includes(rs.status);

    return {
      id: rs.id,
      buyerId: rs.buyerId,
      buyerName: rs.contactPerson,
      organizationName: rs.org,
      contactPerson: rs.contactPerson,
      contactEmail: rs.contactEmail,
      customerProfile: rs.profile,
      purpose: rs.purpose,
      preferredLocation: rs.location,
      biomassTypes: rs.types,
      requiredQuantity: rs.qty,
      requiredUnit: rs.unit,
      reportingPeriod: rs.period,
      requestedContents: [
        'Biomass availability by type and location',
        'Reported, reserved, and remaining quantities',
        'Project supply matching and gap analysis',
        'GIS maps of biomass source distribution',
        'Seasonal availability patterns (if sufficient data exists)',
        'Data collection dates and validation status',
        'Data limitations and assessment notes',
      ],
      reportPackage: rs.pkg,
      packageBasePrice: rs.basePrice,
      status: rs.status,
      cooperativeNotes:
        rs.status === 'NEEDS_CLARIFICATION'
          ? 'Please confirm whether you need moisture-separated dry shells only or combined semi-dry lots.'
          : 'Compiled from verified Cooperative Hub records and separated 12-month historical observations.',
      pricingBasis:
        rs.pkg === 'INSTITUTIONAL_LGU'
          ? 'Institutional LGU Partner Planning Report — ₱0 (Free Public Sector Access)'
          : `Transparent package rate (${rs.pkg}) covering verified records and GIS mapping`,
      proposedFeeNote: isQuotedOrBeyond
        ? rs.basePrice === 0
          ? 'Institutional LGU Assessment — ₱0.00'
          : `Standard Package Assessment Fee: ₱${rs.basePrice.toLocaleString('en-US')}`
        : undefined,
      agreedFeeAmount: isQuotedOrBeyond ? rs.basePrice : undefined,
      buyerQuotationResponse: isAcceptedByBuyer ? 'ACCEPTED' : undefined,
      buyerQuotationNote: isAcceptedByBuyer ? 'Proceed with report compilation.' : undefined,
      buyerRespondedAt: isAcceptedByBuyer ? updatedAt : undefined,
      reportPreparationExpense: rs.prepExpense,
      communicationLog: [
        {
          id: `rpt-log-${rs.id}-1`,
          actorName: rs.contactPerson,
          actorRole: rs.buyerId === 'user-lgu-butuan' ? 'LGU' : 'BUYER',
          note: `Submitted free customized report request for ${rs.types.join(', ')} (${rs.location}).`,
          statusAtTime: 'SUBMITTED',
          createdAt,
        },
        ...(rs.status !== 'SUBMITTED'
          ? [
              {
                id: `rpt-log-${rs.id}-2`,
                actorName: 'Arvin Jimenez',
                actorRole: 'COORDINATOR' as const,
                note: `Updated report workflow status to ${rs.status}.`,
                statusAtTime: rs.status,
                createdAt: updatedAt,
              },
            ]
          : []),
      ],
      preparedReport: rs.hasPrepared
        ? {
            title: `Biomass Availability & Supply Assessment — ${rs.org}`,
            executiveSummary: `Preliminary biomass availability screening covering ${rs.types.join(', ')} across ${rs.location}. Net available volumes exclude internal producer consumption and existing commitments.`,
            assessmentSummary: `Based on validated cooperative inventory records, ${includedIds.length} verified records were compiled alongside separated 12-month historical seasonal observations.`,
            seasonalNote:
              'Dry season (Dec–May) exhibits stronger rice hull and corn cob availability, while wet-season records show higher moisture levels requiring covered storage.',
            assumptionsNote:
              'Quantities are expressed in Metric Tons (MT) using standard conversion factors (1,000 kg = 1 MT; 20 × 50kg bags = 1 MT).',
            includeGisMap: true,
            includeSeasonalAnalysis: true,
            includeSupplyMatching: true,
            includeConcentrationAnalysis: true,
            includedSections: [
              'Consolidated Biomass Supply Profile',
              'Geographic Biomass Source Mapping',
              'Seasonal Availability Analysis',
              'Project Supply Matching & Gap Analysis',
              'Source Distribution & Concentration',
              'Data Reliability & Freshness',
            ],
            includedRecordIds: includedIds,
            limitationsNote:
              'This assessment is based on recorded cooperative inventory and historical observations; it is not a complete technical/financial feasibility study or binding supply contract.',
            generatedAt: updatedAt,
            preparedBy: 'Arvin Jimenez · Butuan Central Biomass Hub',
          }
        : undefined,
      createdAt,
      updatedAt,
      ...tag,
    };
  });

  // Part 11: 9 New LGU Institutional Feedback Records (FB-501 .. FB-509) -> 10 total with FB-401
  const feedbackSpecs: Array<{
    id: string;
    recordId: string;
    biomassType: string;
    location: string;
    category: FeedbackCategory;
    subject: string;
    observation: string;
    status: FeedbackStatus;
    response?: string;
    day: number;
  }> = [
    {
      id: 'FB-501',
      recordId: 'REC-2011',
      biomassType: 'Sawdust',
      location: 'Mahogany, Butuan City',
      category: 'Outdated Biomass Availability',
      subject: 'Verify October sawdust expiration on REC-2011',
      observation:
        'Record REC-2011 in Barangay Mahogany shows an October 28 availability end date and is flagged Stale. Kindly verify if fresh November milling sawdust is available.',
      status: 'SUBMITTED',
      day: 21,
    },
    {
      id: 'FB-502',
      recordId: 'REC-2015',
      biomassType: 'Sawdust',
      location: 'Bonbon, Butuan City',
      category: 'Location Information Concern',
      subject: 'Confirm Barangay Bonbon staging access for REC-2015',
      observation:
        'REC-2015 indicates unconfirmed barangay road access details. Please confirm whether pickup vehicles can reach the smallholder yard during wet weather.',
      status: 'SUBMITTED',
      day: 22,
    },
    {
      id: 'FB-503',
      recordId: 'REC-2024',
      biomassType: 'Coconut Husk',
      location: 'Bonbon, Butuan City',
      category: 'Location Information Concern',
      subject: 'Clarify riverbank landmark for Bonbon coconut husk stock',
      observation:
        'Barangay Bonbon inventory planning map needs confirmed staging shed landmark for REC-2024 before inclusion in district waste diversion targets.',
      status: 'UNDER_REVIEW',
      response: 'Field coordinator scheduled site verification with Bonbon barangay secretary.',
      day: 19,
    },
    {
      id: 'FB-504',
      recordId: 'REC-2025',
      biomassType: 'Rice Straw',
      location: 'Ambago, Butuan City',
      category: 'Possible Incorrect Information',
      subject: 'Missing moisture & storage notes on REC-2025',
      observation:
        'REC-2025 lists Fresh / Wet rice straw in Ambago without condition notes or tarpaulin verification. Please update storage inspection notes.',
      status: 'UNDER_REVIEW',
      response: 'Returned to Ambago Delta Rice Producers for moisture verification.',
      day: 18,
    },
    {
      id: 'FB-505',
      recordId: 'REC-2027',
      biomassType: 'Corn Stalk/Residue',
      location: 'Los Angeles, Butuan City',
      category: 'Outdated Biomass Availability',
      subject: 'Update November stover balance for Barangay Los Angeles',
      observation:
        'REC-2027 corn stalk windrows expired Nov 12. Please confirm if remaining stock was diverted to cattle forage or remains available.',
      status: 'RESPONDED',
      response:
        'Coordinated with Los Angeles Maize & Stover Coop; October lot closed out and fresh November records entered separately.',
      day: 16,
    },
    {
      id: 'FB-506',
      recordId: 'REC-2026',
      biomassType: 'Corn Cob',
      location: 'Lemon, Butuan City',
      category: 'Outdated Biomass Availability',
      subject: 'Confirm 20-day age on Lemon corn cob record REC-2026',
      observation:
        'Data freshness monitor flagged REC-2026 (>14 days since validation). Please reconfirm remaining net quantity in Barangay Lemon.',
      status: 'RESPONDED',
      response: 'Lemon Upland Corn Growers confirmed remaining 6 MT dry cobs remain intact in shed.',
      day: 15,
    },
    {
      id: 'FB-507',
      recordId: 'REC-2016',
      biomassType: 'Sawdust',
      location: 'Mahogany, Butuan City',
      category: 'Outdated Biomass Availability',
      subject: 'Archive expired Nov 5 availability window on REC-2016',
      observation:
        'REC-2016 still carries VALIDATED status despite availability ending Nov 5. Recommend transitioning to STALE or updating collection dates.',
      status: 'SUBMITTED',
      day: 24,
    },
    {
      id: 'FB-508',
      recordId: 'REC-2001',
      biomassType: 'Rice Husk',
      location: 'Baan Km. 3, Butuan City',
      category: 'Missing Biomass Source',
      subject: 'Add secondary cooperative mill in Baan Km. 3 district',
      observation:
        'LGU agricultural census lists an additional dry-season milling yard near Baan Km. 3 boundary. Requesting cooperative outreach for next inventory cycle.',
      status: 'CLOSED',
      response:
        'Outreach completed and Golden Plains Rice Mill onboarded under SRC-11.',
      day: 10,
    },
    {
      id: 'FB-509',
      recordId: 'REC-2007',
      biomassType: 'Sawdust',
      location: 'Mahogany, Butuan City',
      category: 'Other Institutional Observation',
      subject: 'Confirm untreated wood compliance for municipal composting plan',
      observation:
        'Planning office requests confirmation that Mahogany sawdust lots exclude chemically treated plywood dust.',
      status: 'CLOSED',
      response:
        'Verified via site inspection: REC-2007 contains untreated hardwood dust only; treated offcuts segregated under rejected record REC-2017.',
      day: 12,
    },
  ];

  const feedbacks: InstitutionalFeedback[] = feedbackSpecs.map((fb) => {
    const createdAt = `2026-11-${String(fb.day).padStart(2, '0')}T09:30:00.000Z`;
    const updatedAt = `2026-11-${String(Math.min(25, fb.day + 1)).padStart(2, '0')}T14:00:00.000Z`;
    const messages: InstitutionalFeedback['messages'] = [
      {
        id: `fbm-${fb.id}-1`,
        feedbackId: fb.id,
        senderId: 'user-lgu-butuan',
        senderName: 'Engr. Clarissa Bautista',
        senderRole: 'LGU',
        body: fb.observation,
        createdAt,
      },
    ];
    if (fb.response) {
      messages.push({
        id: `fbm-${fb.id}-2`,
        feedbackId: fb.id,
        senderId: 'user-coord-arvin',
        senderName: 'Arvin Jimenez',
        senderRole: 'COORDINATOR',
        body: fb.response,
        createdAt: updatedAt,
      });
    }
    return {
      id: fb.id,
      lguUserId: 'user-lgu-butuan',
      lguUserName: 'Engr. Clarissa Bautista',
      lguOrganization: 'Butuan City Agriculture & Environment Office',
      relatedRecordId: fb.recordId,
      relatedBiomassType: fb.biomassType,
      relatedLocation: fb.location,
      category: fb.category,
      subject: fb.subject,
      observation: fb.observation,
      status: fb.status,
      cooperativeResponse: fb.response,
      messages,
      createdAt,
      updatedAt,
      ...tag,
    };
  });

  // Part 12: Admin Audit Logs & Notifications strictly tied to seeded accounts & reference entries
  const auditLogs: AuditLogEntry[] = [
    ...users.map((u, idx) => ({
      id: `AUD-${601 + idx}`,
      actorId: 'user-admin-1',
      actorName: 'Atty. Ramon Villanueva',
      actorRole: 'ADMIN' as const,
      action: 'USER_CREATED' as const,
      entityType: 'User Account',
      entityRef: u.id,
      details: `Provisioned Buyer / Institutional Inquirer account for ${u.name} (${u.organization}) [${u.status}].`,
      createdAt: u.createdAt,
      ...tag,
    })),
    {
      id: 'AUD-608',
      actorId: 'user-admin-1',
      actorName: 'Atty. Ramon Villanueva',
      actorRole: 'ADMIN',
      action: 'ACCOUNT_DEACTIVATED',
      entityType: 'User Account',
      entityRef: 'user-buyer-s07',
      details:
        'Deactivated Mindanao Feedstock Holdings (Inactive) account upon pilot wind-down; historical logs preserved.',
      createdAt: '2026-10-30T10:15:00.000Z',
      ...tag,
    },
    {
      id: 'AUD-609',
      actorId: 'user-admin-1',
      actorName: 'Atty. Ramon Villanueva',
      actorRole: 'ADMIN',
      action: 'REFERENCE_DATA_ADDED',
      entityType: 'Reference Data',
      entityRef: 'REF-033',
      details: 'Added "Sawdust" under BIOMASS_TYPE for sawmill residue tracking.',
      createdAt: refTimestamp,
      ...tag,
    },
    {
      id: 'AUD-610',
      actorId: 'user-admin-1',
      actorName: 'Atty. Ramon Villanueva',
      actorRole: 'ADMIN',
      action: 'REFERENCE_DATA_ADDED',
      entityType: 'Reference Data',
      entityRef: 'REF-035',
      details: 'Added expanded Butuan City agricultural barangay references (REF-034 through REF-044).',
      createdAt: refTimestamp,
      ...tag,
    },
    ...users
      .filter((u) => u.status === 'ACTIVE')
      .map((u, idx) => ({
        id: `AUD-${611 + idx}`,
        actorId: u.id,
        actorName: u.name,
        actorRole: 'BUYER' as const,
        action: 'LOGIN' as const,
        entityType: 'Authentication',
        entityRef: u.id,
        details: 'Buyer / Institutional Inquirer signed in cleanly.',
        createdAt: u.lastLoginAt!,
        ...tag,
      })),
  ];

  const adminNotifications: AdminNotification[] = [
    {
      id: 'NTF-201',
      type: 'REGISTRATION',
      title: 'Buyer Cohort Accounts Provisioned',
      message: 'Added 6 active buyer organizations across renewable energy, processing, investor, and research profiles.',
      relatedRef: 'user-buyer-s01',
      isRead: false,
      createdAt: '2026-10-20T09:00:00.000Z',
      ...tag,
    },
    {
      id: 'NTF-202',
      type: 'STATUS_CHANGE',
      title: 'Buyer Account Deactivated',
      message: 'Mindanao Feedstock Holdings (Armand Soriano) marked INACTIVE; portal login disabled.',
      relatedRef: 'user-buyer-s07',
      isRead: false,
      createdAt: '2026-10-30T10:15:00.000Z',
      ...tag,
    },
    {
      id: 'NTF-203',
      type: 'ROLE_CHANGE',
      title: 'Reference Data Standardized',
      message: 'Sawdust biomass type and 11 Butuan City barangay codes published to active dropdowns.',
      relatedRef: 'REF-033',
      isRead: true,
      createdAt: refTimestamp,
      ...tag,
    },
  ];

  return {
    referenceData,
    sources,
    records,
    historicalObservations,
    users,
    inquiries,
    quotations,
    services,
    reportRequests,
    feedbacks,
    auditLogs,
    adminNotifications,
  };
}

function mergeUniqueBy<T extends { id: string }>(
  existing: T[],
  incoming: T[],
  dedupeKeyFn?: (item: T) => string
): T[] {
  const seenIds = new Set(existing.map((x) => x.id));
  const seenKeys = dedupeKeyFn ? new Set(existing.map(dedupeKeyFn)) : null;
  const additions: T[] = [];
  for (const item of incoming) {
    if (seenIds.has(item.id)) continue;
    if (seenKeys) {
      const k = dedupeKeyFn!(item);
      if (seenKeys.has(k)) continue;
      seenKeys.add(k);
    }
    seenIds.add(item.id);
    additions.push(item);
  }
  return [...existing, ...additions];
}

function maxNumericSuffix(items: Array<{ id: string }>, prefix: string, minVal: number): number {
  let max = minVal;
  for (const item of items) {
    if (item.id.startsWith(prefix)) {
      const n = Number(item.id.slice(prefix.length));
      if (Number.isFinite(n) && n + 1 > max) {
        max = n + 1;
      }
    }
  }
  return max;
}

/**
 * Idempotent, non-destructive population of StoreState.
 * Never overwrites or deletes existing or user-created records.
 */
export function applySyntheticDataset(
  current: StoreState,
  hashPasswordFn: (plain: string, saltSeed: string) => string
): StoreState {
  const bundle = buildSyntheticDataset(hashPasswordFn);

  const users = mergeUniqueBy(current.users, bundle.users, (u) => u.email.toLowerCase());
  const sources = mergeUniqueBy(current.sources, bundle.sources, (s) => s.name.toLowerCase());
  const records = mergeUniqueBy(current.records, bundle.records);
  const historicalObservations = mergeUniqueBy(
    current.historicalObservations ?? [],
    bundle.historicalObservations
  );
  const inquiries = mergeUniqueBy(current.inquiries, bundle.inquiries);
  const quotations = mergeUniqueBy(current.quotations, bundle.quotations);
  const services = mergeUniqueBy(current.services, bundle.services);
  const reportRequests = mergeUniqueBy(current.reportRequests, bundle.reportRequests);
  const feedbacks = mergeUniqueBy(current.feedbacks, bundle.feedbacks);
  const referenceData = mergeUniqueBy(
    current.referenceData,
    bundle.referenceData,
    (r) => `${r.category}:${r.label.toLowerCase()}`
  );
  const auditLogs = mergeUniqueBy(current.auditLogs, bundle.auditLogs);
  const adminNotifications = mergeUniqueBy(
    current.adminNotifications,
    bundle.adminNotifications
  );

  return {
    ...current,
    users,
    sources,
    records,
    historicalObservations,
    inquiries,
    quotations,
    services,
    reportRequests,
    feedbacks,
    referenceData,
    auditLogs,
    adminNotifications,
    nextRecordNumber: Math.max(
      current.nextRecordNumber,
      maxNumericSuffix(records.filter((r) => !r.isAggregationGroup), 'REC-', 2110)
    ),
    nextGroupNumber: Math.max(
      current.nextGroupNumber,
      maxNumericSuffix(records.filter((r) => r.isAggregationGroup), 'AG-', 13)
    ),
    nextInquiryNumber: Math.max(
      current.nextInquiryNumber,
      maxNumericSuffix(inquiries, 'INQ-', 2022)
    ),
    nextQuotationNumber: Math.max(
      current.nextQuotationNumber,
      maxNumericSuffix(quotations, 'QUO-', 812)
    ),
    nextServiceNumber: Math.max(
      current.nextServiceNumber,
      maxNumericSuffix(services, 'SRV-', 412)
    ),
    nextReportNumber: Math.max(
      current.nextReportNumber,
      maxNumericSuffix(reportRequests, 'RPT-', 310)
    ),
    nextFeedbackNumber: Math.max(
      current.nextFeedbackNumber,
      maxNumericSuffix(feedbacks, 'FB-', 510)
    ),
    nextRefNumber: Math.max(
      current.nextRefNumber,
      maxNumericSuffix(referenceData, 'REF-', 47)
    ),
    nextAuditNumber: Math.max(
      current.nextAuditNumber,
      maxNumericSuffix(auditLogs, 'AUD-', 620)
    ),
    nextNotificationNumber: Math.max(
      current.nextNotificationNumber,
      maxNumericSuffix(adminNotifications, 'NTF-', 204)
    ),
  };
}

/**
 * Selectively removes ONLY synthetic test data tagged with `batchId` while
 * preserving all baseline records and all user-entered runtime records.
 */
export function purgeSyntheticDataset(
  current: StoreState,
  batchId: string = SYNTHETIC_BATCH_ID
): StoreState {
  const keep = <T extends { datasetBatchId?: string }>(items: T[]): T[] =>
    items.filter((item) => item.datasetBatchId !== batchId);

  return {
    ...current,
    users: keep(current.users),
    sources: keep(current.sources),
    records: keep(current.records),
    historicalObservations: keep(current.historicalObservations ?? []),
    inquiries: keep(current.inquiries),
    quotations: keep(current.quotations),
    services: keep(current.services),
    reportRequests: keep(current.reportRequests),
    feedbacks: keep(current.feedbacks),
    referenceData: keep(current.referenceData),
    auditLogs: keep(current.auditLogs),
    adminNotifications: keep(current.adminNotifications),
  };
}
