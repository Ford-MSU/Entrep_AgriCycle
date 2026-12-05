import {
  Calendar,
  CheckCircle2,
  FileCheck2,
  FileText,
  MapPin,
  Truck,
  Warehouse,
} from 'lucide-react';
import { StatusBadge } from '../StatusBadge';
import {
  computeCombinedTransportationTotal,
  formatDateShort,
  formatPHP,
  formatQuantity,
  getReceivingMethodLabel,
} from '../../lib/format';
import type {
  AdditionalServiceCharge,
  ServiceCoordinationRecord,
  ServiceCoordinationStatus,
} from '../../types/agricycle';

export const SERVICE_STATUS_DESCRIPTIONS: Record<ServiceCoordinationStatus, string> = {
  AWAITING_BUYER_APPROVAL:
    'Service quotation and customer price breakdown are ready for buyer review and approval.',
  FOR_COORDINATION:
    'Service quotation and customer price breakdown are ready for buyer review and approval.',
  CONFIRMED: 'Buyer confirmed the service quotation; cooperative hub scheduling is ready.',
  SCHEDULED: 'Collection date, hub preparation schedule, and receiving plan are confirmed.',
  IN_PROGRESS: 'Physical aggregation, handling, storage, or transport is currently underway.',
  READY_FOR_PICKUP_OR_DELIVERY:
    'Biomass is prepared at the selected hub and ready for buyer pickup or cooperative delivery.',
  COMPLETED: 'All requested biomass services and receiving have been completed and tallied.',
  CANCELLED: 'This service order was cancelled or declined.',
};

export function getServiceStatusLabel(status: ServiceCoordinationStatus): string {
  switch (status) {
    case 'AWAITING_BUYER_APPROVAL':
    case 'FOR_COORDINATION':
      return 'Awaiting Buyer Approval';
    case 'CONFIRMED':
      return 'Confirmed';
    case 'SCHEDULED':
      return 'Scheduled';
    case 'IN_PROGRESS':
      return 'In Progress';
    case 'READY_FOR_PICKUP_OR_DELIVERY':
      return 'Ready for Pickup or Delivery';
    case 'COMPLETED':
      return 'Completed';
    case 'CANCELLED':
      return 'Cancelled';
    default:
      return status;
  }
}

export function getOrderCustomerTotals(service: ServiceCoordinationRecord) {
  const hasStorage = service.serviceTypes.includes('Temporary Biomass Storage');
  const biomassPurchasePrice = Math.max(0, Number(service.biomassPurchasePrice ?? 0));
  const handlingFee = Math.max(0, Number(service.aggregationHandlingFee ?? 0));
  const storageFee = hasStorage ? Math.max(0, Number(service.storageServiceFee ?? 0)) : 0;

  const hasExplicitTransportLegs =
    service.collectionTransportCost !== undefined || service.finalDeliveryCost !== undefined;
  const collectionCost = Math.max(0, Number(service.collectionTransportCost ?? 0));
  const deliveryCost =
    service.receivingMethod === 'BUYER_PICKUP'
      ? 0
      : Math.max(0, Number(service.finalDeliveryCost ?? 0));

  const transportFee = hasExplicitTransportLegs
    ? computeCombinedTransportationTotal({
        receivingMethod: service.receivingMethod,
        collectionTransportCost: collectionCost,
        finalDeliveryCost: deliveryCost,
        fallbackTotal: service.transportationQuotation,
      })
    : Math.max(0, Number(service.transportationQuotation ?? 0));

  const additionalServices: AdditionalServiceCharge[] = Array.isArray(service.additionalServices)
    ? service.additionalServices.filter((item) => item.totalAmount > 0)
    : [];
  const additionalServicesTotal = Number(
    additionalServices.reduce((sum, item) => sum + Math.max(0, Number(item.totalAmount) || 0), 0).toFixed(2)
  );
  const hasUnapprovedAdditional = additionalServices.some((item) => !item.buyerApproved);

  const itemizedServiceSum = Number(
    (handlingFee + storageFee + transportFee + additionalServicesTotal).toFixed(2)
  );
  const serviceFeeTotal =
    itemizedServiceSum > 0 ? itemizedServiceSum : Math.max(0, Number(service.agreedServiceFee || 0));
  const totalEstimatedAmount = Number((biomassPurchasePrice + serviceFeeTotal).toFixed(2));

  return {
    hasStorage,
    hasExplicitTransportLegs,
    collectionCost,
    deliveryCost,
    biomassPurchasePrice,
    handlingFee,
    storageFee,
    transportFee,
    additionalServices,
    additionalServicesTotal,
    hasUnapprovedAdditional,
    itemizedServiceSum,
    serviceFeeTotal,
    totalEstimatedAmount,
  };
}

interface TransparentChargeRow {
  key: string;
  label: string;
  description: string;
  basisOrReference: string;
  applicableService: string;
  amount: number;
  statusNote?: string;
}

export function buildTransparentChargeRows(service: ServiceCoordinationRecord): TransparentChargeRow[] {
  const totals = getOrderCustomerTotals(service);
  const receivingMethod = service.receivingMethod || 'BUYER_PICKUP';
  const isDelivery = receivingMethod === 'COOPERATIVE_DELIVERY';
  const hubName = service.selectedHubName || service.hubUsed || 'Selected Biomass Hub';
  const quoteRef = service.linkedQuotationId ? `Quotation ${service.linkedQuotationId}` : `Order ${service.id}`;

  const rows: TransparentChargeRow[] = [];

  if (totals.biomassPurchasePrice > 0) {
    rows.push({
      key: 'biomass-purchase',
      label: 'Biomass Purchase Price',
      description: 'Direct raw biomass feedstock payment to contributor sources',
      basisOrReference: `${formatQuantity(service.quantity, service.unit)} confirmed supply · ${quoteRef}`,
      applicableService: 'Raw Biomass Feedstock',
      amount: totals.biomassPurchasePrice,
    });
  }

  if (totals.handlingFee > 0) {
    rows.push({
      key: 'aggregation-handling',
      label: 'Aggregation and Handling Fee',
      description: 'Physical biomass collection staging, weighing, and handling at hub',
      basisOrReference: `₱0.20/kg (₱1 per 5 kg) · ${quoteRef}`,
      applicableService: 'Physical Aggregation & Handling',
      amount: totals.handlingFee,
    });
  }

  if (totals.hasStorage && totals.storageFee > 0) {
    const rate = service.hubStorageRatePerMtPerDay ?? 20;
    const basisText =
      service.storageDays && service.storageDays > 0
        ? `${service.storageDays} days at ${hubName} (₱${rate.toFixed(0)}/MT/day) · ${quoteRef}`
        : `Temporary covered storage at ${hubName} · ${quoteRef}`;
    rows.push({
      key: 'storage-fee',
      label: 'Storage Fee',
      description: `Temporary biomass storage and protection at ${hubName}`,
      basisOrReference: basisText,
      applicableService: 'Temporary Biomass Storage',
      amount: totals.storageFee,
    });
  }

  // Collection Transportation Cost (leg 1: sources -> hub)
  const effectiveCollectionCost = totals.hasExplicitTransportLegs
    ? totals.collectionCost
    : !isDelivery
      ? totals.transportFee
      : totals.transportFee;
  const showCollectionRow =
    totals.collectionCost > 0 ||
    (!totals.hasExplicitTransportLegs && totals.transportFee > 0 && !isDelivery);

  if (showCollectionRow && effectiveCollectionCost > 0) {
    rows.push({
      key: 'collection-transport',
      label: 'Collection Transportation Cost',
      description: `Collection hauling from biomass sources to ${hubName}`,
      basisOrReference: `${service.collectionSequence || service.pickupLocations || 'Confirmed transport provider quote'} · ${quoteRef}`,
      applicableService: 'Collection Transportation (Sources → Hub)',
      amount: effectiveCollectionCost,
    });
  }

  // Final Delivery Transportation Cost (leg 2: hub -> buyer destination, when applicable)
  if (isDelivery) {
    const effectiveDeliveryCost = totals.hasExplicitTransportLegs
      ? totals.deliveryCost
      : totals.collectionCost === 0
        ? totals.transportFee
        : 0;
    if (effectiveDeliveryCost > 0) {
      rows.push({
        key: 'final-delivery-transport',
        label: 'Final Delivery Transportation Cost',
        description: `Final delivery from ${hubName} to ${service.deliveryDestination || 'buyer facility'}`,
        basisOrReference: `${service.deliveryVehicle || service.vehicleTypeCapacity || 'Confirmed delivery hauler quote'} · ${quoteRef}`,
        applicableService: 'Cooperative-Arranged Final Delivery',
        amount: effectiveDeliveryCost,
      });
    } else if (!totals.hasExplicitTransportLegs && totals.transportFee > 0) {
      rows.push({
        key: 'final-delivery-transport',
        label: 'Final Delivery Transportation Cost',
        description: `Coordinated transport to ${service.deliveryDestination || 'buyer destination'}`,
        basisOrReference: `Confirmed transport provider quote · ${quoteRef}`,
        applicableService: 'Cooperative-Arranged Delivery',
        amount: totals.transportFee,
      });
    }
  }

  for (const extra of totals.additionalServices) {
    rows.push({
      key: `additional-${extra.id}`,
      label: extra.serviceName,
      description: extra.justification,
      basisOrReference: `${extra.quantity} ${extra.calculationBasis} × ${formatPHP(extra.unitPrice)} · ${quoteRef}`,
      applicableService: 'Buyer-Approved Additional Service',
      amount: extra.totalAmount,
      statusNote: extra.buyerApproved ? 'Approved by Buyer' : 'Pending Buyer Approval',
    });
  }

  return rows;
}

interface ServiceOrderDetailsProps {
  service: ServiceCoordinationRecord;
}

export function ServiceOrderDetails({ service }: ServiceOrderDetailsProps) {
  const totals = getOrderCustomerTotals(service);
  const chargeRows = buildTransparentChargeRows(service);
  const receivingMethod = service.receivingMethod || 'BUYER_PICKUP';
  const isDelivery = receivingMethod === 'COOPERATIVE_DELIVERY';
  const isPaid = service.paymentStatus === 'PAID';

  const sourceRows =
    service.sourceCollectionBreakdown && service.sourceCollectionBreakdown.length > 0
      ? service.sourceCollectionBreakdown
      : [
          {
            sourceName: service.biomassSources,
            location: service.pickupLocations || service.serviceLocation,
            quantityCollected: service.quantity,
            unit: service.unit,
          },
        ];

  const hubName = service.selectedHubName || service.hubUsed || 'Butuan Central Biomass Hub';
  const hubAddress = service.selectedHubAddress || service.serviceLocation;
  const hubTypeLabel =
    service.hubOwnershipType === 'PARTNER_RENTED'
      ? 'Partner / Rented Facility'
      : 'Cooperative Biomass Hub';

  const statusDescription =
    SERVICE_STATUS_DESCRIPTIONS[service.status] ??
    'Track service order schedule, status, and customer price breakdown.';

  return (
    <div className="space-y-5">
      {/* 1. Buyer and Biomass Details */}
      <section className="space-y-2.5">
        <h4 className="text-xs font-bold uppercase tracking-wide text-[#69756F]">
          1. Buyer and Biomass Details
        </h4>
        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 p-4 rounded-xl bg-[#F7F5EF] border border-[#E8E4DC] text-xs">
          <div>
            <dt className="text-[#69756F]">Buyer / Organization</dt>
            <dd className="font-bold text-[#203B34] mt-0.5 text-sm">{service.buyerOrganization}</dd>
            {service.buyerName && (
              <dd className="text-[#69756F] mt-0.5">Contact: {service.buyerName}</dd>
            )}
          </div>
          <div>
            <dt className="text-[#69756F]">Biomass Type &amp; Quantity</dt>
            <dd className="font-bold text-[#203B34] mt-0.5 text-sm">{service.biomassType}</dd>
            <dd className="font-mono-num font-semibold text-[#3F805B] mt-0.5">
              {formatQuantity(service.quantity, service.unit)}
            </dd>
          </div>
          <div>
            <dt className="text-[#69756F]">Requested Preparation Services</dt>
            <dd className="font-medium text-[#26352F] mt-0.5">
              Physical Aggregation &amp; Handling
              {totals.hasStorage ? ', Temporary Storage' : ''}
              {isDelivery ? ', Cooperative Delivery' : ''}
            </dd>
          </div>
          <div>
            <dt className="text-[#69756F]">Document Reference</dt>
            <dd className="font-mono-num font-semibold text-[#203B34] mt-0.5">
              Order {service.id}
            </dd>
            {(service.relatedInquiryId || service.linkedQuotationId) && (
              <dd className="text-[#69756F] font-mono-num mt-0.5">
                {[
                  service.relatedInquiryId ? `Inquiry ${service.relatedInquiryId}` : null,
                  service.linkedQuotationId ? `Quote ${service.linkedQuotationId}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </dd>
            )}
          </div>
        </dl>
      </section>

      {/* 2. Selected Sources */}
      <section className="space-y-2.5">
        <h4 className="text-xs font-bold uppercase tracking-wide text-[#69756F]">
          2. Selected Sources
        </h4>
        <div className="border border-[#E8E4DC] rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-[#F7F5EF] border-b border-[#E8E4DC] text-xs text-[#69756F]">
                <th className="py-2.5 px-4 font-semibold">Biomass Source &amp; Location</th>
                <th className="py-2.5 px-4 font-semibold text-right">Quantity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E4DC]">
              {sourceRows.map((row, idx) => (
                <tr key={`${row.sourceName}-${idx}`} className="bg-white">
                  <td className="py-2.5 px-4">
                    <span className="font-semibold text-[#203B34] block">{row.sourceName}</span>
                    {row.location && (
                      <span className="text-xs text-[#69756F]">{row.location}</span>
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono-num font-medium text-[#26352F]">
                    {formatQuantity(row.quantityCollected, row.unit)}
                  </td>
                </tr>
              ))}
              <tr className="bg-[#EAF2EC]/70">
                <td className="py-2.5 px-4 font-bold text-[#203B34]">Total Biomass Quantity</td>
                <td className="py-2.5 px-4 text-right font-mono-num font-bold text-[#3F805B]">
                  {formatQuantity(service.quantity, service.unit)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. Selected Hub & 4. Receiving Method */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="space-y-2.5">
          <h4 className="text-xs font-bold uppercase tracking-wide text-[#69756F]">
            3. Selected Hub (Preparation &amp; Storage)
          </h4>
          <div className="p-4 rounded-xl bg-white border border-[#E8E4DC] space-y-2.5 text-xs h-full">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                <Warehouse className="w-4 h-4 text-[#3F805B] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-sm text-[#203B34]">{hubName}</p>
                  <p className="text-[#69756F] mt-0.5">{hubAddress}</p>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded bg-[#EAF2EC] text-[#203B34] font-semibold whitespace-nowrap">
                {hubTypeLabel}
              </span>
            </div>

            <div className="pt-2 border-t border-[#E8E4DC] grid grid-cols-2 gap-2.5">
              <div>
                <span className="text-[#69756F] block">Physical Handling</span>
                <span className="font-semibold text-[#203B34]">
                  {totals.handlingFee > 0 ? 'Included (₱0.20/kg)' : 'Coordinated at Hub'}
                </span>
              </div>
              <div>
                <span className="text-[#69756F] block">Temporary Storage</span>
                <span className="font-semibold text-[#203B34]">
                  {totals.hasStorage && (service.storageDays ?? 0) > 0
                    ? `${service.storageDays} days @ ₱${(service.hubStorageRatePerMtPerDay ?? 20).toFixed(0)}/MT/day`
                    : 'Not Requested (₱0.00)'}
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className="space-y-2.5">
          <h4 className="text-xs font-bold uppercase tracking-wide text-[#69756F]">
            4. Receiving Method
          </h4>
          <div className="p-4 rounded-xl bg-white border border-[#E8E4DC] space-y-2.5 text-xs h-full">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {isDelivery ? (
                  <Truck className="w-4 h-4 text-[#3F805B] shrink-0" />
                ) : (
                  <MapPin className="w-4 h-4 text-[#3F805B] shrink-0" />
                )}
                <span className="font-bold text-sm text-[#203B34]">
                  {getReceivingMethodLabel(receivingMethod)}
                </span>
              </div>
              {!isDelivery && (
                <span className="text-xs font-semibold text-[#3F805B]">
                  No Final Delivery Charge
                </span>
              )}
            </div>

            {!isDelivery ? (
              <dl className="pt-2 border-t border-[#E8E4DC] space-y-1.5">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#69756F]">Pickup Hub Address</dt>
                  <dd className="font-medium text-[#203B34] text-right">{hubAddress}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#69756F]">Biomass Prepared</dt>
                  <dd className="font-mono-num font-semibold text-[#203B34]">
                    {formatQuantity(service.quantity, service.unit)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#69756F]">Pickup Schedule</dt>
                  <dd className="font-medium text-[#203B34] text-right">
                    {service.collectionScheduleDetails ||
                      (service.preferredServiceDate
                        ? formatDateShort(service.preferredServiceDate)
                        : 'To be confirmed')}
                  </dd>
                </div>
                {service.pickupInstructions && (
                  <div className="pt-1 text-[#69756F]">
                    <strong className="text-[#203B34]">Pickup Instructions:</strong>{' '}
                    {service.pickupInstructions}
                  </div>
                )}
              </dl>
            ) : (
              <dl className="pt-2 border-t border-[#E8E4DC] space-y-1.5">
                {service.deliveryBarangayCity && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#69756F]">Delivery Area</dt>
                    <dd className="font-medium text-[#203B34] text-right">
                      {service.deliveryBarangayCity}
                    </dd>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <dt className="text-[#69756F]">Destination Address</dt>
                  <dd className="font-medium text-[#203B34] text-right">
                    {service.deliveryDestination || service.serviceLocation}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#69756F]">Preferred Delivery Date</dt>
                  <dd className="font-mono-num font-medium text-[#203B34]">
                    {service.preferredDeliveryDate
                      ? formatDateShort(service.preferredDeliveryDate)
                      : service.preferredServiceDate
                        ? formatDateShort(service.preferredServiceDate)
                        : 'To be confirmed'}
                  </dd>
                </div>
                {(service.deliveryVehicle || service.vehicleTypeCapacity) && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#69756F]">Delivery Vehicle</dt>
                    <dd className="font-medium text-[#203B34] text-right">
                      {service.deliveryVehicle || service.vehicleTypeCapacity}
                    </dd>
                  </div>
                )}
              </dl>
            )}
          </div>
        </section>
      </div>

      {/* 5. Service Schedule and Status */}
      <section className="space-y-2.5">
        <h4 className="text-xs font-bold uppercase tracking-wide text-[#69756F]">
          5. Service Schedule and Status
        </h4>
        <div className="p-4 rounded-xl bg-white border border-[#E8E4DC] space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E8E4DC]">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={service.status} />
                <span className="text-xs font-medium text-[#203B34]">
                  {statusDescription}
                </span>
              </div>
              {service.buyerResponseNote && (
                <p className="text-xs text-[#C84C22] pt-1">
                  <strong>Buyer Note:</strong> {service.buyerResponseNote}
                </p>
              )}
            </div>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <dt className="text-[#69756F] inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-[#3F805B]" />
                <span>Service Date</span>
              </dt>
              <dd className="font-semibold text-[#203B34] mt-0.5 font-mono-num">
                {service.preferredServiceDate
                  ? formatDateShort(service.preferredServiceDate)
                  : 'To be scheduled'}
              </dd>
            </div>
            <div>
              <dt className="text-[#69756F]">Collection &amp; Staging Schedule</dt>
              <dd className="font-semibold text-[#203B34] mt-0.5">
                {service.collectionScheduleDetails || 'Standard hub preparation window'}
              </dd>
            </div>
            <div>
              <dt className="text-[#69756F]">Source Collection Points</dt>
              <dd className="font-semibold text-[#203B34] mt-0.5">
                {sourceRows.length} {sourceRows.length === 1 ? 'source' : 'sources'} → {hubName}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* 6. Service Quotation / Price Breakdown */}
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-bold uppercase tracking-wide text-[#69756F] inline-flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-[#3F805B]" />
            <span>
              {isPaid
                ? '6. Agreed Price Breakdown'
                : '6. Service Quotation — Itemized Price Breakdown'}
            </span>
          </h4>
          <span className="text-xs font-semibold text-[#69756F]">
            {isPaid
              ? 'Payment Recorded'
              : 'Service Quotation · Unpaid (Not a Payment Receipt)'}
          </span>
        </div>

        <div className="border border-[#E8E4DC] rounded-xl overflow-hidden text-xs sm:text-sm bg-white">
          <div className="divide-y divide-[#E8E4DC]">
            {chargeRows.map((row) => (
              <div
                key={row.key}
                className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#203B34]">{row.label}</span>
                    {row.statusNote && (
                      <span
                        className={`text-[11px] font-semibold ${
                          row.statusNote === 'Approved by Buyer'
                            ? 'text-[#3F805B]'
                            : 'text-[#C84C22]'
                        }`}
                      >
                        · {row.statusNote}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#26352F]">{row.description}</p>
                  <p className="text-[11px] text-[#69756F]">
                    Service: {row.applicableService} · Basis: {row.basisOrReference}
                  </p>
                </div>
                <span className="font-mono-num font-bold text-[#203B34] shrink-0 text-right">
                  {formatPHP(row.amount)}
                </span>
              </div>
            ))}

            {chargeRows.length === 0 && (
              <div className="px-4 py-3 text-xs text-[#69756F]">
                No requested service charges are attached to this quotation yet.
              </div>
            )}

            <div className="px-4 py-3 bg-[#EAF2EC] flex items-center justify-between gap-4">
              <div>
                <span className="font-bold text-[#203B34] block">
                  {isPaid ? 'Total Agreed Amount' : 'Total Quoted Amount (Service Quotation)'}
                </span>
                <span className="text-xs text-[#3F805B] font-mono-num">
                  Includes {formatPHP(totals.serviceFeeTotal)} cooperative service charges
                </span>
              </div>
              <span className="text-base sm:text-lg font-extrabold font-mono-num text-[#203B34] shrink-0">
                {formatPHP(totals.totalEstimatedAmount)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Itemized Payment Record (Only shown AFTER payment has actually been received & recorded) */}
      {isPaid && (
        <section className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wide text-[#3F805B] inline-flex items-center gap-1.5">
              <FileCheck2 className="w-4 h-4 text-[#3F805B]" />
              <span>7. Itemized Payment Record</span>
            </h4>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#3F805B]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Paid · Offline Settlement Recorded</span>
            </span>
          </div>

          <div className="border border-[#C6DDD0] rounded-xl overflow-hidden bg-white">
            <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 bg-[#EAF2EC]/60 border-b border-[#C6DDD0] text-xs">
              <div>
                <dt className="text-[#69756F]">Transaction / Receipt Reference</dt>
                <dd className="font-mono-num font-bold text-[#203B34] mt-0.5">
                  {service.paymentReference || `PAY-${service.id}`}
                </dd>
              </div>
              <div>
                <dt className="text-[#69756F]">Buyer / Organization</dt>
                <dd className="font-bold text-[#203B34] mt-0.5">{service.buyerOrganization}</dd>
                {service.buyerName && (
                  <dd className="text-[#69756F]">{service.buyerName}</dd>
                )}
              </div>
              <div>
                <dt className="text-[#69756F]">Date of Payment</dt>
                <dd className="font-mono-num font-bold text-[#203B34] mt-0.5">
                  {service.paymentDate ? formatDateShort(service.paymentDate) : formatDateShort(service.updatedAt)}
                </dd>
              </div>
              <div>
                <dt className="text-[#69756F]">Payment Status</dt>
                <dd className="font-bold text-[#3F805B] mt-0.5">Paid (Confirmed Offline)</dd>
                {service.paymentRecordedBy && (
                  <dd className="text-[#69756F]">Recorded by {service.paymentRecordedBy}</dd>
                )}
              </div>
            </dl>

            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F7F5EF] border-b border-[#E8E4DC] text-[#69756F]">
                  <th className="py-2.5 px-4 font-semibold">Charge Description</th>
                  <th className="py-2.5 px-4 font-semibold">Applicable Service &amp; Basis</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Amount Paid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E4DC]">
                {chargeRows.map((row) => (
                  <tr key={`paid-${row.key}`}>
                    <td className="py-2.5 px-4 font-semibold text-[#203B34]">{row.label}</td>
                    <td className="py-2.5 px-4 text-[#69756F]">
                      {row.applicableService} ({row.basisOrReference})
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-num font-semibold text-[#203B34]">
                      {formatPHP(row.amount)}
                    </td>
                  </tr>
                ))}
                <tr className="bg-[#EAF2EC]">
                  <td colSpan={2} className="py-3 px-4 font-bold text-[#203B34]">
                    Total Amount Paid
                    {service.paymentMethodNote ? ` · ${service.paymentMethodNote}` : ''}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-num font-extrabold text-sm text-[#203B34]">
                    {formatPHP(totals.totalEstimatedAmount)}
                  </td>
                </tr>
              </tbody>
            </table>

            {!service.officialReceiptAuthorized && (
              <div className="px-4 py-2.5 bg-[#F7F5EF] border-t border-[#E8E4DC] text-[11px] text-[#69756F]">
                Itemized Payment Record only. AgriCycle does not process online payments and does not
                issue an official BIR/tax receipt unless issued separately by an authorized business.
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

