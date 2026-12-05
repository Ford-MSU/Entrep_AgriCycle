import { useState } from 'react';
import { ArrowLeft, MapPin, ShieldCheck, Send, Info, Layers } from 'lucide-react';
import { StatusBadge } from '../StatusBadge';
import {
  calculateSupplierSubtotal,
  formatAvailabilityWindow,
  formatDateShort,
  formatDateTime,
  formatPHP,
  formatQuantity,
  getRecordPricePerKg,
  toKilograms,
} from '../../lib/format';
import type { BiomassRecord } from '../../types/agricycle';

interface BiomassDetailsProps {
  record: BiomassRecord;
  onBack: () => void;
  onSendInquiry: (record: BiomassRecord, initialQty?: number) => void;
  onViewOnMap: (record: BiomassRecord) => void;
}

export function BiomassDetails({
  record,
  onBack,
  onSendInquiry,
  onViewOnMap,
}: BiomassDetailsProps) {
  const [estQtyInput, setEstQtyInput] = useState(
    String(Math.min(record.availableQuantity, record.unit.toLowerCase().includes('kg') && !record.unit.toLowerCase().includes('50kg') ? 1000 : 5))
  );
  const pricePerKg = getRecordPricePerKg(record);
  const parsedEstQty = Math.max(0, Number(estQtyInput) || 0);
  const estKg = toKilograms(parsedEstQty, record.unit);
  const estBiomassSubtotal = calculateSupplierSubtotal(
    parsedEstQty,
    record.unit,
    pricePerKg,
    'per kg',
    record.biomassType
  );
  return (
    <div className="space-y-6">
      {/* Top Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#245D43] hover:underline mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Explore Biomass</span>
          </button>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-2xl font-bold text-[#202B25]">{record.biomassType}</h2>
            <StatusBadge status={record.status} />
          </div>
          <p className="text-sm text-[#647067] mt-1">
            Record <span className="font-mono-num font-medium text-[#202B25]">{record.id}</span> · {record.sourceName} · {record.barangay}, {record.city}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onViewOnMap(record)}
            className="h-11 px-4 rounded-xl border border-[#E1E8E2] bg-white hover:bg-[#F7F8F5] text-[#202B25] text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <MapPin className="w-4 h-4 text-[#245D43]" />
            <span>View on Map</span>
          </button>
          <button
            type="button"
            onClick={() => onSendInquiry(record, parsedEstQty > 0 ? parsedEstQty : undefined)}
            className="h-11 px-5 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>Send Inquiry</span>
          </button>
        </div>
      </div>

      {/* 5 Structured Visual Groups */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column: Overview + Quantity & Availability + Condition */}
        <div className="lg:col-span-7 space-y-5">
          {/* 1. Biomass Overview */}
          <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
            <h3 className="text-base font-bold text-[#202B25] border-b border-[#E1E8E2] pb-3">
              1. Biomass Overview
            </h3>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs font-medium text-[#647067]">Biomass Type</dt>
                <dd className="mt-1 font-semibold text-[#202B25]">{record.biomassType}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[#647067]">Listing Classification</dt>
                <dd className="mt-1 font-medium text-[#202B25]">
                  {record.isAggregationGroup
                    ? 'Hub Aggregation Group (Information-Level)'
                    : 'Single Source Biomass Listing'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-[#647067]">Present Producer / Internal Use</dt>
                <dd className="mt-1 text-[#202B25]">{record.currentUse}</dd>
              </div>
            </dl>
          </section>

          {/* 2. Quantity and Availability */}
          <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
            <h3 className="text-base font-bold text-[#202B25] border-b border-[#E1E8E2] pb-3">
              2. Quantity and Availability
            </h3>

            {/* Prominent Available Quantity Highlight */}
            <div className="rounded-xl bg-[#EFF5EF] border border-[#C5DBC8] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <span className="text-xs font-semibold text-[#245D43] block">
                  Remaining Available Quantity for Inquiry
                </span>
                <span className="text-2xl sm:text-3xl font-bold text-[#245D43] font-mono-num">
                  {formatQuantity(record.availableQuantity, record.unit)}
                </span>
              </div>
              <div className="text-xs text-[#202B25]">
                <span className="text-[#647067] block">Availability Period</span>
                <span className="font-semibold">
                  {formatAvailabilityWindow(record.availabilityStart, record.availabilityEnd)}
                </span>
              </div>
            </div>

            {/* Supplier Selling Price vs Cooperative Services Clarification */}
            <div className="rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <span className="text-xs font-semibold text-[#647067] block">
                  Biomass Price (Paid to Contributor)
                </span>
                <p className="mt-1 text-base font-bold text-[#202B25] font-mono-num">
                  {formatPHP(pricePerKg)}{' '}
                  <span className="text-xs font-normal text-[#647067]">per kg</span>
                </p>
                <p className="text-xs text-[#647067] mt-1">
                  {record.supplierPriceNote ||
                    'Paid to the biomass contributor; AgriCycle and the Cooperative do not purchase or take ownership of raw biomass.'}
                </p>
              </div>
              <div className="sm:border-l sm:border-[#E1E8E2] sm:pl-4">
                <span className="text-xs font-semibold text-[#647067] block">
                  Optional Cooperative Physical Services
                </span>
                <p className="mt-1 text-xs text-[#202B25]">
                  Physical Aggregation &amp; Handling:{' '}
                  <strong className="font-mono-num">₱1 per 5 kg (₱0.20/kg · ₱200/MT)</strong>
                </p>
                <p className="text-xs text-[#202B25] mt-0.5">
                  Temporary Storage Coordination:{' '}
                  <strong className="font-mono-num">₱20 / MT / day</strong>
                </p>
                <p className="text-xs text-[#647067] mt-1">
                  Browsing listings &amp; submitting inquiries are always free. Service charges apply only when requested.
                </p>
              </div>
            </div>

            {/* Quick Biomass Price Estimator */}
            <div className="rounded-xl bg-[#F7F5EF] border border-[#E1E8E2] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="space-y-1">
                <label htmlFor="detail-est-qty" className="font-bold text-[#203B34] block">
                  Quick Biomass Subtotal Estimator ({record.unit})
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="detail-est-qty"
                    type="number"
                    min="0"
                    step="any"
                    value={estQtyInput}
                    onChange={(e) => setEstQtyInput(e.target.value)}
                    className="w-28 h-9 px-2.5 rounded-lg border border-[#E1E8E2] bg-white font-mono-num text-xs text-[#202B25]"
                  />
                  <span className="text-[#647067] font-mono-num">
                    = {estKg.toLocaleString('en-US')} kg × {formatPHP(pricePerKg)}/kg
                  </span>
                </div>
              </div>
              <div className="sm:text-right">
                <span className="text-[#647067] block">Estimated Biomass Subtotal</span>
                <span className="text-lg font-bold text-[#203B34] font-mono-num">
                  {formatPHP(estBiomassSubtotal)}
                </span>
              </div>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm pt-1">
              <div>
                <dt className="text-xs font-medium text-[#647067]">Reported Total Quantity</dt>
                <dd className="mt-1 font-semibold text-[#202B25] font-mono-num">
                  {formatQuantity(record.reportedQuantity, record.unit)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[#69756F]">Internal Farm / Mill Use</dt>
                <dd className="mt-1 font-semibold text-[#203B34] font-mono-num">
                  {formatQuantity(record.internalUseQuantity, record.unit)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[#69756F]">Reserved / Committed</dt>
                <dd className="mt-1 font-semibold text-[#C84C22] font-mono-num">
                  {formatQuantity(record.reservedQuantity, record.unit)}
                </dd>
              </div>
            </dl>

            {record.isAggregationGroup && record.memberSources && (
              <div className="pt-3 border-t border-[#E1E8E2] space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#245D43]">
                  <Layers className="w-4 h-4" />
                  <span>Contributing Validated Member Sources (Information-Level Grouping)</span>
                </div>
                <div className="divide-y divide-[#E1E8E2] border border-[#E1E8E2] rounded-xl overflow-hidden">
                  {record.memberSources.map((m, idx) => (
                    <div key={idx} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs bg-[#F7F8F5]">
                      <div>
                        <span className="font-semibold text-[#202B25]">{m.sourceName}</span>
                        <span className="text-[#647067]"> · {m.barangay}</span>
                      </div>
                      <span className="font-semibold text-[#245D43] font-mono-num">
                        {formatQuantity(m.availableQuantity, m.unit)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* 4. Condition and Storage Information */}
          <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
            <h3 className="text-base font-bold text-[#202B25] border-b border-[#E1E8E2] pb-3">
              4. Condition and Storage Information
            </h3>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-xs font-medium text-[#647067]">Biomass Condition</dt>
                <dd className="mt-1 font-semibold text-[#202B25]">{record.condition}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[#647067]">Storage Setup</dt>
                <dd className="mt-1 font-semibold text-[#202B25]">{record.storageSetup}</dd>
              </div>
              {record.conditionNotes && (
                <div className="sm:col-span-2">
                  <dt className="text-xs font-medium text-[#647067]">Condition Notes</dt>
                  <dd className="mt-1 text-[#202B25]">{record.conditionNotes}</dd>
                </div>
              )}
            </dl>
          </section>
        </div>

        {/* Right Column: Source Location + Verification Info + Action */}
        <div className="lg:col-span-5 space-y-5">
          {/* 3. Source Location */}
          <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
            <h3 className="text-base font-bold text-[#202B25] border-b border-[#E1E8E2] pb-3">
              3. Source Location
            </h3>
            <dl className="space-y-3.5 text-sm">
              <div>
                <dt className="text-xs font-medium text-[#647067]">Source / Cooperative Hub</dt>
                <dd className="mt-1 font-semibold text-[#202B25]">{record.sourceName}</dd>
                <dd className="text-xs text-[#647067]">{record.sourceType}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[#647067]">General Location</dt>
                <dd className="mt-1 font-medium text-[#202B25]">
                  Barangay {record.barangay}, {record.city}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[#647067]">Hauling &amp; Road Access Notes</dt>
                <dd className="mt-1 text-[#202B25]">{record.accessNotes}</dd>
              </div>
            </dl>
            <p className="text-xs text-[#647067] bg-[#F7F8F5] border border-[#E1E8E2] rounded-xl p-3">
              Exact supplier contact details are coordinated directly through the AgriCycle Cooperative Hub once your inquiry is accepted.
            </p>
          </section>

          {/* 5. Record Update and Verification Information */}
          <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
            <h3 className="text-base font-bold text-[#202B25] border-b border-[#E1E8E2] pb-3">
              5. Record Update and Verification Information
            </h3>
            <dl className="space-y-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-xs font-medium text-[#647067]">Verification Status</dt>
                <dd>
                  <StatusBadge status={record.status} />
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[#647067]">Validation Basis</dt>
                <dd className="mt-0.5 font-medium text-[#202B25]">{record.validationBasis}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-[#647067]">Validated By</dt>
                <dd className="mt-0.5 text-[#202B25] inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#245D43] shrink-0" />
                  <span>{record.validatorLabel}</span>
                </dd>
              </div>
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <dt className="text-xs font-medium text-[#647067]">Last Validated</dt>
                  <dd className="mt-0.5 text-xs font-medium text-[#202B25]">
                    {formatDateShort(record.lastValidatedAt)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-[#647067]">Last Updated</dt>
                  <dd className="mt-0.5 text-xs font-medium text-[#202B25]">
                    {formatDateTime(record.lastUpdatedAt)}
                  </dd>
                </div>
              </div>
            </dl>
          </section>

          {/* Inquiry Coordination Callout */}
          <section className="bg-[#EFF5EF] border border-[#C5DBC8] rounded-2xl p-5 space-y-3">
            <div className="flex items-start gap-2.5">
              <Info className="w-4 h-4 text-[#245D43] shrink-0 mt-0.5" />
              <p className="text-xs text-[#202B25] leading-relaxed">
                Submitting an inquiry initiates coordination with the cooperative hub regarding supply availability, handling, and collection arrangements. It is non-binding and free of charge.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSendInquiry(record)}
              className="w-full h-12 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>Send Inquiry for {record.biomassType}</span>
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
