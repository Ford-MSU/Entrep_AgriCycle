export function formatDateShort(isoOrDate: string): string {
  if (!isoOrDate) return '—';
  const parsed = new Date(isoOrDate);
  if (Number.isNaN(parsed.getTime())) return isoOrDate;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatAvailabilityWindow(start: string, end: string): string {
  if (!start && !end) return 'Immediate / Flexible';
  if (start && end) {
    return `${formatDateShort(start)} – ${formatDateShort(end)}`;
  }
  if (start) return `From ${formatDateShort(start)}`;
  return `Until ${formatDateShort(end)}`;
}

export function formatQuantity(qty: number, unit: string): string {
  const formatted = Number.isInteger(qty) ? qty.toLocaleString('en-US') : qty.toLocaleString('en-US', { maximumFractionDigits: 2 });
  return `${formatted} ${unit}`;
}

export const AGGREGATION_HANDLING_RATE_PER_KG = 0.2; // ₱1 per 5 kg = ₱0.20 / kg = ₱200 / MT
export const STORAGE_COORDINATION_RATE_PER_MT_PER_DAY = 20; // ₱20 / MT / day

export const AGRI_BIOMASS_PRICE_CATALOG: Record<string, number> = {
  'Rice Husk': 2.5,
  'Rice Straw': 1.5,
  'Coconut Husk': 3.0,
  'Coconut Shell': 4.0,
  'Corn Cobs and Stalks': 2.0,
  'Corn Cob': 2.0,
  'Corn Stalk/Residue': 2.0,
  'Wood Chips': 3.5,
  Sawdust: 2.0,
};

export function getCatalogPricePerKg(biomassType: string): number {
  const normalized = (biomassType || '').trim().toLowerCase();
  for (const [key, price] of Object.entries(AGRI_BIOMASS_PRICE_CATALOG)) {
    if (key.toLowerCase() === normalized) return price;
  }
  if (normalized.includes('rice husk')) return 2.5;
  if (normalized.includes('rice straw')) return 1.5;
  if (normalized.includes('coconut husk')) return 3.0;
  if (normalized.includes('coconut shell')) return 4.0;
  if (normalized.includes('corn')) return 2.0;
  if (normalized.includes('wood chip')) return 3.5;
  if (normalized.includes('sawdust')) return 2.0;
  return 2.0;
}

export function normalizePriceToPerKg(
  amount?: number,
  priceUnit?: 'per kg' | 'per MT' | 'per 50kg bag' | string,
  biomassType?: string
): number {
  if (amount !== undefined && amount !== null && Number.isFinite(amount) && amount > 0) {
    const pUnit = (priceUnit || 'per kg').toLowerCase();
    if (pUnit.includes('mt') || pUnit.includes('metric ton')) {
      return Number((amount / 1000).toFixed(4));
    }
    if (pUnit.includes('50kg') || pUnit.includes('bag')) {
      return Number((amount / 50).toFixed(4));
    }
    return Number(amount.toFixed(4));
  }
  return getCatalogPricePerKg(biomassType || '');
}

export function getRecordPricePerKg(record: {
  biomassType: string;
  supplierPriceAmount?: number;
  supplierPriceUnit?: 'per kg' | 'per MT' | 'per 50kg bag' | string;
}): number {
  return normalizePriceToPerKg(
    record.supplierPriceAmount,
    record.supplierPriceUnit,
    record.biomassType
  );
}

export function toKilograms(qty: number, unit: string): number {
  if (!Number.isFinite(qty) || qty <= 0) return 0;
  const lower = unit.toLowerCase();
  if (lower.includes('mt') || lower.includes('metric ton')) return Number((qty * 1000).toFixed(2));
  if (lower.includes('50kg') || lower.includes('bag')) return Number((qty * 50).toFixed(2));
  return Number(qty.toFixed(2));
}

export function toMetricTons(qty: number, unit: string): number {
  if (!Number.isFinite(qty) || qty <= 0) return 0;
  return Number((toKilograms(qty, unit) / 1000).toFixed(4));
}

export function calculateAggregationHandlingFee(
  qty: number,
  unit: string
): { quantityKg: number; fee: number } {
  const quantityKg = toKilograms(qty, unit);
  const fee = Number((quantityKg * AGGREGATION_HANDLING_RATE_PER_KG).toFixed(2));
  return { quantityKg, fee };
}

export function calculateStorageCoordinationFee(
  qty: number,
  unit: string,
  days: number,
  ratePerMtPerDay: number = STORAGE_COORDINATION_RATE_PER_MT_PER_DAY
): { quantityMt: number; days: number; ratePerMtPerDay: number; fee: number } {
  const cleanDays = Math.max(0, Math.round(Number(days) || 0));
  const cleanRate = Number.isFinite(Number(ratePerMtPerDay)) && Number(ratePerMtPerDay) >= 0
    ? Number(ratePerMtPerDay)
    : STORAGE_COORDINATION_RATE_PER_MT_PER_DAY;
  const quantityMt = toMetricTons(qty, unit);
  const fee = Number((quantityMt * cleanDays * cleanRate).toFixed(2));
  return { quantityMt, days: cleanDays, ratePerMtPerDay: cleanRate, fee };
}

export function getReceivingMethodLabel(method?: string): string {
  if (method === 'BUYER_PICKUP') return 'Buyer Pickup';
  if (method === 'COOPERATIVE_DELIVERY') return 'Cooperative-Arranged Delivery';
  return 'Buyer Pickup';
}

export function computeCombinedTransportationTotal(params: {
  receivingMethod?: string;
  collectionTransportCost?: number;
  finalDeliveryCost?: number;
  fallbackTotal?: number;
}): number {
  const hasExplicitLegs =
    params.collectionTransportCost !== undefined || params.finalDeliveryCost !== undefined;
  if (!hasExplicitLegs) {
    return Number((Number(params.fallbackTotal) || 0).toFixed(2));
  }
  const collection = Math.max(0, Number(params.collectionTransportCost) || 0);
  const delivery =
    params.receivingMethod === 'BUYER_PICKUP'
      ? 0
      : Math.max(0, Number(params.finalDeliveryCost) || 0);
  return Number((collection + delivery).toFixed(2));
}

export function calculateSupplierSubtotal(
  qty: number,
  qtyUnit: string,
  supplierPriceAmount?: number,
  supplierPriceUnit?: 'per kg' | 'per MT' | 'per 50kg bag' | string,
  biomassType?: string
): number {
  const kg = toKilograms(qty, qtyUnit);
  if (kg <= 0) return 0;
  const perKg = normalizePriceToPerKg(supplierPriceAmount, supplierPriceUnit, biomassType);
  return Number((kg * perKg).toFixed(2));
}

export interface ReportPackageDefinition {
  id:
    | 'BIOMASS_AVAILABILITY_PROFILE'
    | 'SEASONAL_SUPPLY_ANALYSIS'
    | 'PROJECT_AREA_ASSESSMENT'
    | 'INSTITUTIONAL_LGU';
  name: string;
  pricePhp: number | null;
  priceLabel: string;
  summary: string;
  turnaround: string;
  includedContents: string[];
}

export const REPORT_PACKAGES: ReportPackageDefinition[] = [
  {
    id: 'BIOMASS_AVAILABILITY_PROFILE',
    name: 'Biomass Availability Profile',
    pricePhp: 1500,
    priceLabel: '₱1,500',
    summary:
      'Verified current biomass availability breakdown by type, barangay, reported vs. reserved vs. remaining volumes, and validation status.',
    turnaround: '3–4 business days',
    includedContents: [
      'Biomass availability by type and location',
      'Reported, reserved, and remaining quantities',
      'Data collection dates and validation status',
      'Data limitations and assessment notes',
    ],
  },
  {
    id: 'SEASONAL_SUPPLY_ANALYSIS',
    name: 'Seasonal and Supply Analysis',
    pricePhp: 2500,
    priceLabel: '₱2,500',
    summary:
      'Includes the Biomass Availability Profile plus historical and seasonal availability patterns where sufficient verified records exist.',
    turnaround: '4–5 business days',
    includedContents: [
      'Biomass availability by type and location',
      'Reported, reserved, and remaining quantities',
      'Seasonal availability patterns (if sufficient data exists)',
      'Data collection dates and validation status',
      'Data limitations and assessment notes',
    ],
  },
  {
    id: 'PROJECT_AREA_ASSESSMENT',
    name: 'Project-Area Biomass Assessment',
    pricePhp: 4000,
    priceLabel: '₱4,000',
    summary:
      'Full area assessment with GIS source distribution map, project supply requirement matching & gap analysis, and source concentration review.',
    turnaround: '5–7 business days',
    includedContents: [
      'Biomass availability by type and location',
      'Reported, reserved, and remaining quantities',
      'GIS maps of biomass source distribution',
      'Project supply matching and gap analysis',
      'Seasonal availability patterns (if sufficient data exists)',
      'Data collection dates and validation status',
      'Data limitations and assessment notes',
    ],
  },
];

export function formatPHP(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `₱${safe.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}


