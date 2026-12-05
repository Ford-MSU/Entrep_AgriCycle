import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Edit3,
  FileCheck2,
  Lock,
  Plus,
  Trash2,
  Truck,
} from 'lucide-react';
import { StatusBadge } from '../StatusBadge';
import { getOrderCustomerTotals, ServiceOrderDetails } from '../shared/ServiceOrderDetails';
import { api } from '../../lib/api';
import { DEFAULT_BIOMASS_HUBS } from '../../data/seedData';
import {
  STORAGE_COORDINATION_RATE_PER_MT_PER_DAY,
  calculateAggregationHandlingFee,
  calculateStorageCoordinationFee,
  computeCombinedTransportationTotal,
  formatDateShort,
  formatPHP,
  formatQuantity,
} from '../../lib/format';
import type {
  BiomassHub,
  HubOwnershipType,
  Inquiry,
  ReceivingMethod,
  SafeUser,
  ServiceCoordinationRecord,
  ServiceCoordinationStatus,
  ServiceQuotation,
  ServiceTypeOption,
} from '../../types/agricycle';

interface ServiceCoordinationProps {
  user: SafeUser;
  services: ServiceCoordinationRecord[];
  inquiries: Inquiry[];
  hubs?: BiomassHub[];
  prefillInquiry?: Inquiry | null;
  prefillQuotation?: ServiceQuotation | null;
  onClearPrefill?: () => void;
  onServiceCreated: (service: ServiceCoordinationRecord) => void;
  onServiceUpdated: (service: ServiceCoordinationRecord) => void;
}

const SERVICE_TYPES: Array<{ value: ServiceTypeOption; label: string }> = [
  { value: 'Physical Biomass Aggregation', label: 'Physical Biomass Aggregation' },
  { value: 'Biomass Handling', label: 'Biomass Handling' },
  { value: 'Temporary Biomass Storage', label: 'Temporary Storage' },
  { value: 'Transportation Coordination', label: 'Transportation' },
];

const STATUS_TABS: Array<{ key: string; label: string }> = [
  { key: 'ALL', label: 'All Orders' },
  { key: 'AWAITING_BUYER_APPROVAL', label: 'Awaiting Buyer Approval' },
  { key: 'CONFIRMED', label: 'Confirmed' },
  { key: 'SCHEDULED', label: 'Scheduled' },
  { key: 'IN_PROGRESS', label: 'In Progress' },
  { key: 'READY_FOR_PICKUP_OR_DELIVERY', label: 'Ready for Pickup or Delivery' },
  { key: 'COMPLETED', label: 'Completed' },
  { key: 'CANCELLED', label: 'Cancelled' },
];

function totalExpenses(s: ServiceCoordinationRecord): number {
  return (
    (s.warehouseRentalExpense ?? 0) +
    (s.storageCoordinationExpense ?? 0) +
    (s.equipmentRentalExpense ?? 0) +
    (s.transportationExpense ?? 0) +
    (s.laborHandlingExpense ?? 0) +
    (s.otherExpenses ?? 0)
  );
}

export function ServiceCoordination({
  user,
  services,
  inquiries,
  hubs,
  prefillInquiry,
  prefillQuotation,
  onClearPrefill,
  onServiceCreated,
  onServiceUpdated,
}: ServiceCoordinationProps) {
  const availableHubs = hubs && hubs.length > 0 ? hubs : DEFAULT_BIOMASS_HUBS;
  const defaultHub = availableHubs[0];
  const [mode, setMode] = useState<'list' | 'detail' | 'create'>(
    prefillInquiry || prefillQuotation ? 'create' : 'list'
  );
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(services[0]?.id ?? null);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [internalCostsOpen, setInternalCostsOpen] = useState(false);
  const [createInternalOpen, setCreateInternalOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Create form state (inquiry-linked by default)
  const [relatedInquiryId, setRelatedInquiryId] = useState(prefillInquiry?.id ?? '');
  const [linkedQuotationId, setLinkedQuotationId] = useState(prefillQuotation?.id ?? '');
  const [buyerOrganization, setBuyerOrganization] = useState(
    prefillInquiry?.buyerOrganization ?? ''
  );
  const [buyerName, setBuyerName] = useState(prefillInquiry?.buyerName ?? '');
  const [buyerId, setBuyerId] = useState(prefillInquiry?.buyerId ?? '');
  const [biomassType, setBiomassType] = useState(prefillInquiry?.biomassType ?? 'Rice Husk');
  const [biomassSources, setBiomassSources] = useState(prefillInquiry?.sourceName ?? '');
  const [quantity, setQuantity] = useState(
    prefillInquiry ? String(prefillInquiry.requestedQuantity) : '10'
  );
  const [unit, setUnit] = useState(prefillInquiry?.requestedUnit ?? 'Metric Tons (MT)');
  const [selectedServiceTypes, setSelectedServiceTypes] = useState<ServiceTypeOption[]>([
    'Physical Biomass Aggregation',
    'Biomass Handling',
  ]);
  const [preferredServiceDate, setPreferredServiceDate] = useState(
    prefillInquiry?.preferredCollectionDate ?? ''
  );
  const [serviceLocation, setServiceLocation] = useState(
    prefillInquiry?.sourceLocation ?? 'Butuan Central Biomass Hub, Brgy. Libertad, Butuan City'
  );
  const [pickupLocations, setPickupLocations] = useState('');
  const [deliveryDestination, setDeliveryDestination] = useState('');
  const [collectionScheduleDetails, setCollectionScheduleDetails] = useState('');
  const [additionalRequirements, setAdditionalRequirements] = useState('');
  const [sourceCollectionBreakdown, setSourceCollectionBreakdown] = useState<
    Array<{ sourceName: string; location: string; quantityCollected: string; unit: string }>
  >([]);

  // Hub, Receiving Method & Conditional Service Fields
  const [hubUsed, setHubUsed] = useState(defaultHub?.name || 'Butuan Central Biomass Hub');
  const [selectedHubId, setSelectedHubId] = useState(defaultHub?.id || 'HUB-01');
  const [selectedHubName, setSelectedHubName] = useState(
    defaultHub?.name || 'Butuan Central Biomass Hub'
  );
  const [selectedHubAddress, setSelectedHubAddress] = useState(
    defaultHub?.address || 'Purok 4, Brgy. Libertad, Butuan City'
  );
  const [hubOwnershipType, setHubOwnershipType] = useState<HubOwnershipType>(
    defaultHub?.ownershipType || 'COOPERATIVE_OWNED'
  );
  const [hubStorageRatePerMtPerDay, setHubStorageRatePerMtPerDay] = useState(
    String(defaultHub?.storageRatePerMtPerDay ?? STORAGE_COORDINATION_RATE_PER_MT_PER_DAY)
  );
  const [receivingMethod, setReceivingMethod] = useState<ReceivingMethod>('BUYER_PICKUP');
  const [deliveryBarangayCity, setDeliveryBarangayCity] = useState('');
  const [preferredDeliveryDate, setPreferredDeliveryDate] = useState('');
  const [pickupInstructions, setPickupInstructions] = useState(
    defaultHub?.pickupInstructions || ''
  );

  const [warehouseProvider, setWarehouseProvider] = useState('');
  const [rentedStorageSpace, setRentedStorageSpace] = useState('');
  const [storageDays, setStorageDays] = useState('0');
  const [equipmentProvider, setEquipmentProvider] = useState('');
  const [vehicleTypeCapacity, setVehicleTypeCapacity] = useState('');

  // Collection & Delivery Transport Leg Fields
  const [collectionTransportCost, setCollectionTransportCost] = useState('0');
  const [collectionVehicle, setCollectionVehicle] = useState('');
  const [collectionTrips, setCollectionTrips] = useState('1');
  const [collectionSequence, setCollectionSequence] = useState('');
  const [collectionProvider, setCollectionProvider] = useState('');
  const [finalDeliveryCost, setFinalDeliveryCost] = useState('0');
  const [deliveryVehicle, setDeliveryVehicle] = useState('');
  const [deliveryTrips, setDeliveryTrips] = useState('1');

  // Customer pricing fields
  const [biomassPurchasePrice, setBiomassPurchasePrice] = useState('0');
  const [aggregationHandlingFee, setAggregationHandlingFee] = useState('0');
  const [storageServiceFee, setStorageServiceFee] = useState('0');
  const [additionalServicesDraft, setAdditionalServicesDraft] = useState<
    Array<{
      id: string;
      serviceName: string;
      justification: string;
      quantity: string;
      calculationBasis: string;
      unitPrice: string;
      buyerApproved?: boolean;
    }>
  >([]);

  // Internal cooperative expenses (collapsed by default)
  const [warehouseRentalExpense, setWarehouseRentalExpense] = useState('0');
  const [equipmentRentalExpense, setEquipmentRentalExpense] = useState('0');
  const [transportationExpense, setTransportationExpense] = useState('0');
  const [laborHandlingExpense, setLaborHandlingExpense] = useState('0');
  const [otherExpenses, setOtherExpenses] = useState('0');
  const [paymentArrangementNote, setPaymentArrangementNote] = useState(
    'Direct cooperative billing upon dispatch completion'
  );

  // Edit existing order state
  const [editStatus, setEditStatus] = useState<ServiceCoordinationStatus>('AWAITING_BUYER_APPROVAL');
  const [editDate, setEditDate] = useState('');
  const [editDestination, setEditDestination] = useState('');
  const [editDeliveryBarangayCity, setEditDeliveryBarangayCity] = useState('');
  const [editPreferredDeliveryDate, setEditPreferredDeliveryDate] = useState('');
  const [editSchedule, setEditSchedule] = useState('');
  const [editSelectedHubId, setEditSelectedHubId] = useState('');
  const [editReceivingMethod, setEditReceivingMethod] = useState<ReceivingMethod>('BUYER_PICKUP');
  const [editPickupInstructions, setEditPickupInstructions] = useState('');
  const [editWarehouseProvider, setEditWarehouseProvider] = useState('');
  const [editStorageDays, setEditStorageDays] = useState('0');
  const [editStorageFee, setEditStorageFee] = useState('0');
  const [editCollectionTransportCost, setEditCollectionTransportCost] = useState('0');
  const [editFinalDeliveryCost, setEditFinalDeliveryCost] = useState('0');
  const [editVehicleCapacity, setEditVehicleCapacity] = useState('');
  const [editAdditionalServices, setEditAdditionalServices] = useState<
    Array<{
      id: string;
      serviceName: string;
      justification: string;
      quantity: string;
      calculationBasis: string;
      unitPrice: string;
      buyerApproved?: boolean;
    }>
  >([]);
  const [editError, setEditError] = useState<string | null>(null);
  const [editWarehouseExpense, setEditWarehouseExpense] = useState('0');
  const [editEquipmentExpense, setEditEquipmentExpense] = useState('0');
  const [editTransportExpense, setEditTransportExpense] = useState('0');
  const [editLaborExpense, setEditLaborExpense] = useState('0');
  const [editOtherExpense, setEditOtherExpense] = useState('0');

  // Offline Payment Recording state (Cooperative only records after actual offline settlement)
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentDate, setPaymentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentMethodNote, setPaymentMethodNote] = useState('');
  const [officialReceiptAuthorized, setOfficialReceiptAuthorized] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paymentSaving, setPaymentSaving] = useState(false);

  const hasStorageSelected = selectedServiceTypes.includes('Temporary Biomass Storage');
  const hasTransportSelected =
    selectedServiceTypes.includes('Transportation Coordination') ||
    receivingMethod === 'COOPERATIVE_DELIVERY' ||
    (Number(collectionTransportCost) || 0) > 0;

  const handleSelectHubForCreate = (hubId: string) => {
    const hub = availableHubs.find((h) => h.id === hubId) ?? availableHubs[0];
    if (!hub) return;
    setSelectedHubId(hub.id);
    setSelectedHubName(hub.name);
    setSelectedHubAddress(hub.address);
    setHubOwnershipType(hub.ownershipType);
    setHubStorageRatePerMtPerDay(String(hub.storageRatePerMtPerDay));
    setHubUsed(hub.name);
    setPickupInstructions(hub.pickupInstructions || '');
    if (receivingMethod === 'BUYER_PICKUP') {
      setServiceLocation(hub.address);
      setDeliveryDestination(`${hub.name} (Buyer Pickup)`);
    }
    if (hasStorageSelected) {
      const calc = calculateStorageCoordinationFee(
        Number(quantity) || 0,
        unit,
        Number(storageDays) || 0,
        hub.storageRatePerMtPerDay
      );
      setStorageServiceFee(String(calc.fee));
      setWarehouseProvider(hub.name);
    }
  };

  const resetCreateForm = () => {
    const firstHub = availableHubs[0];
    setRelatedInquiryId('');
    setLinkedQuotationId('');
    setBuyerOrganization('');
    setBuyerName('');
    setBuyerId('');
    setBiomassType('Rice Husk');
    setBiomassSources('');
    setQuantity('10');
    setUnit('Metric Tons (MT)');
    setSelectedServiceTypes(['Physical Biomass Aggregation', 'Biomass Handling']);
    setPreferredServiceDate('');
    setServiceLocation(firstHub?.address || 'Butuan Central Biomass Hub, Brgy. Libertad, Butuan City');
    setPickupLocations('');
    setDeliveryDestination(firstHub ? `${firstHub.name} (Buyer Pickup)` : '');
    setCollectionScheduleDetails('');
    setAdditionalRequirements('');
    setSourceCollectionBreakdown([]);
    setHubUsed(firstHub?.name || 'Butuan Central Biomass Hub');
    setSelectedHubId(firstHub?.id || 'HUB-01');
    setSelectedHubName(firstHub?.name || 'Butuan Central Biomass Hub');
    setSelectedHubAddress(firstHub?.address || 'Purok 4, Brgy. Libertad, Butuan City');
    setHubOwnershipType(firstHub?.ownershipType || 'COOPERATIVE_OWNED');
    setHubStorageRatePerMtPerDay(
      String(firstHub?.storageRatePerMtPerDay ?? STORAGE_COORDINATION_RATE_PER_MT_PER_DAY)
    );
    setReceivingMethod('BUYER_PICKUP');
    setDeliveryBarangayCity('');
    setPreferredDeliveryDate('');
    setPickupInstructions(firstHub?.pickupInstructions || '');
    setWarehouseProvider('');
    setRentedStorageSpace('');
    setStorageDays('0');
    setEquipmentProvider('');
    setVehicleTypeCapacity('');
    setCollectionTransportCost('0');
    setCollectionVehicle('');
    setCollectionTrips('1');
    setCollectionSequence('');
    setCollectionProvider('');
    setFinalDeliveryCost('0');
    setDeliveryVehicle('');
    setDeliveryTrips('1');
    setBiomassPurchasePrice('0');
    setAggregationHandlingFee('0');
    setStorageServiceFee('0');
    setAdditionalServicesDraft([]);
    setWarehouseRentalExpense('0');
    setEquipmentRentalExpense('0');
    setTransportationExpense('0');
    setLaborHandlingExpense('0');
    setOtherExpenses('0');
    setCreateInternalOpen(false);
    setError(null);
  };

  useEffect(() => {
    if (prefillQuotation) {
      const matchedInq = inquiries.find((i) => i.id === prefillQuotation.inquiryId);
      const matchedHub =
        availableHubs.find(
          (h) =>
            h.id === (prefillQuotation.selectedHubId || matchedInq?.requestedServices?.selectedHubId) ||
            h.name ===
              (prefillQuotation.selectedHubName || matchedInq?.requestedServices?.selectedHubName)
        ) ?? availableHubs[0];
      const recMethod: ReceivingMethod =
        prefillQuotation.receivingMethod ||
        matchedInq?.requestedServices?.receivingMethod ||
        (prefillQuotation.includeTransportation ? 'COOPERATIVE_DELIVERY' : 'BUYER_PICKUP');
      const hubRate =
        prefillQuotation.storageRatePerMtPerDay ??
        matchedHub?.storageRatePerMtPerDay ??
        STORAGE_COORDINATION_RATE_PER_MT_PER_DAY;
      const collectionLeg =
        prefillQuotation.collectionTransportCost ??
        (recMethod === 'BUYER_PICKUP' ? prefillQuotation.transportationCost : 0);
      const deliveryLeg =
        recMethod === 'BUYER_PICKUP'
          ? 0
          : (prefillQuotation.finalDeliveryCost ?? prefillQuotation.transportationCost ?? 0);

      const types: ServiceTypeOption[] = [];
      if (prefillQuotation.includeAggregationHandling) {
        types.push('Physical Biomass Aggregation', 'Biomass Handling');
      }
      if (prefillQuotation.includeStorage) types.push('Temporary Biomass Storage');
      if (
        prefillQuotation.includeTransportation ||
        recMethod === 'COOPERATIVE_DELIVERY' ||
        collectionLeg > 0
      ) {
        types.push('Transportation Coordination');
      }
      if (types.length === 0) types.push('Physical Biomass Aggregation');

      setMode('create');
      setLinkedQuotationId(prefillQuotation.id);
      setRelatedInquiryId(prefillQuotation.inquiryId);
      setBuyerOrganization(prefillQuotation.buyerOrganization);
      setBuyerName(prefillQuotation.buyerName);
      setBuyerId(prefillQuotation.buyerId);
      setBiomassType(prefillQuotation.biomassType);
      setBiomassSources(prefillQuotation.biomassSources);
      setQuantity(String(prefillQuotation.agreedQuantity));
      setUnit(prefillQuotation.unit);
      setSelectedServiceTypes(types);
      setPreferredServiceDate(matchedInq?.preferredCollectionDate || '');

      const hubName =
        prefillQuotation.selectedHubName ||
        matchedHub?.name ||
        prefillQuotation.storageLocation ||
        'Butuan Central Biomass Hub';
      const hubAddr =
        prefillQuotation.selectedHubAddress ||
        matchedHub?.address ||
        matchedInq?.sourceLocation ||
        'Purok 4, Brgy. Libertad, Butuan City';

      setSelectedHubId(prefillQuotation.selectedHubId || matchedHub?.id || 'HUB-01');
      setSelectedHubName(hubName);
      setSelectedHubAddress(hubAddr);
      setHubOwnershipType(matchedHub?.ownershipType || 'COOPERATIVE_OWNED');
      setHubStorageRatePerMtPerDay(String(hubRate));
      setHubUsed(hubName);
      setReceivingMethod(recMethod);
      setDeliveryBarangayCity(
        prefillQuotation.deliveryBarangayCity ||
          matchedInq?.requestedServices?.deliveryBarangayCity ||
          ''
      );
      setPreferredDeliveryDate(
        prefillQuotation.preferredDeliveryDate ||
          matchedInq?.requestedServices?.preferredDeliveryDate ||
          ''
      );
      setPickupInstructions(
        prefillQuotation.pickupInstructions || matchedHub?.pickupInstructions || ''
      );

      const destText =
        recMethod === 'COOPERATIVE_DELIVERY'
          ? prefillQuotation.deliveryDestination ||
            matchedInq?.requestedServices?.deliveryDestination ||
            hubAddr
          : `${hubName} (Buyer Pickup)`;

      setServiceLocation(recMethod === 'COOPERATIVE_DELIVERY' ? destText : hubAddr);
      setDeliveryDestination(destText);
      setCollectionScheduleDetails(prefillQuotation.serviceSchedule || '');
      setWarehouseProvider(prefillQuotation.includeStorage ? hubName : '');
      setRentedStorageSpace(prefillQuotation.storageLocation || hubName);
      setStorageDays(String(prefillQuotation.storageDays ?? 0));
      setBiomassPurchasePrice(
        String(matchedInq?.pricingEstimate?.biomassSubtotalConfirmed ?? 0)
      );
      setAggregationHandlingFee(String(prefillQuotation.aggregationHandlingFee));
      setStorageServiceFee(
        String(
          Number(
            (
              prefillQuotation.storageServiceFee +
              prefillQuotation.warehouseRentalPassThrough
            ).toFixed(2)
          )
        )
      );
      setCollectionTransportCost(String(collectionLeg));
      setFinalDeliveryCost(String(deliveryLeg));
      setAdditionalServicesDraft(
        Array.isArray(prefillQuotation.additionalServices)
          ? prefillQuotation.additionalServices.map((item) => ({
              id: item.id,
              serviceName: item.serviceName,
              justification: item.justification,
              quantity: String(item.quantity),
              calculationBasis: item.calculationBasis,
              unitPrice: String(item.unitPrice),
              buyerApproved: Boolean(item.buyerApproved),
            }))
          : []
      );
      setTransportationExpense(String(Number((collectionLeg + deliveryLeg).toFixed(2))));
      setWarehouseRentalExpense(String(prefillQuotation.warehouseRentalPassThrough));

      if (matchedInq?.sourceAllocations && matchedInq.sourceAllocations.length > 0) {
        setPickupLocations(
          matchedInq.sourceAllocations.map((s) => `${s.sourceName} (${s.barangay})`).join('; ')
        );
        setCollectionSequence(
          matchedInq.sourceAllocations.map((s) => s.barangay).join(' -> ') + ` -> ${hubName}`
        );
        setSourceCollectionBreakdown(
          matchedInq.sourceAllocations.map((s) => ({
            sourceName: s.sourceName,
            location: s.barangay,
            quantityCollected: String(s.confirmedQuantity ?? s.requestedQuantity),
            unit: s.unit,
          }))
        );
      } else if (matchedInq) {
        setPickupLocations(`${matchedInq.sourceName} (${matchedInq.sourceLocation})`);
        setCollectionSequence(`${matchedInq.sourceLocation} -> ${hubName}`);
        setSourceCollectionBreakdown([]);
      }
      return;
    }

    if (prefillInquiry) {
      applyInquirySelect(prefillInquiry.id);
      setMode('create');
    }
  }, [prefillInquiry, prefillQuotation, inquiries, availableHubs]);

  const applyInquirySelect = (inqId: string) => {
    setRelatedInquiryId(inqId);
    const inq = inquiries.find((i) => i.id === inqId);
    if (!inq) return;

    const matchedHub =
      availableHubs.find(
        (h) =>
          h.id === inq.requestedServices?.selectedHubId ||
          h.name === inq.requestedServices?.selectedHubName
      ) ?? availableHubs[0];
    const hubName = inq.requestedServices?.selectedHubName || matchedHub?.name || 'Butuan Central Biomass Hub';
    const hubAddr =
      inq.requestedServices?.selectedHubAddress ||
      matchedHub?.address ||
      inq.sourceLocation ||
      'Purok 4, Brgy. Libertad, Butuan City';
    const hubRate =
      inq.pricingEstimate?.storageRatePerMtPerDay ??
      inq.requestedServices?.hubStorageRatePerMtPerDay ??
      matchedHub?.storageRatePerMtPerDay ??
      STORAGE_COORDINATION_RATE_PER_MT_PER_DAY;
    const recMethod: ReceivingMethod =
      inq.requestedServices?.receivingMethod ??
      (inq.requestedServices?.transportationCoordination ? 'COOPERATIVE_DELIVERY' : 'BUYER_PICKUP');

    setBuyerOrganization(inq.buyerOrganization);
    setBuyerName(inq.buyerName);
    setBuyerId(inq.buyerId);
    setBiomassType(inq.biomassType);
    setBiomassSources(inq.sourceName);
    setQuantity(String(inq.requestedQuantity));
    setUnit(inq.requestedUnit);
    setPreferredServiceDate(inq.preferredCollectionDate || '');

    setSelectedHubId(inq.requestedServices?.selectedHubId || matchedHub?.id || 'HUB-01');
    setSelectedHubName(hubName);
    setSelectedHubAddress(hubAddr);
    setHubOwnershipType(matchedHub?.ownershipType || 'COOPERATIVE_OWNED');
    setHubStorageRatePerMtPerDay(String(hubRate));
    setHubUsed(hubName);
    setReceivingMethod(recMethod);
    setDeliveryBarangayCity(inq.requestedServices?.deliveryBarangayCity || '');
    setPreferredDeliveryDate(inq.requestedServices?.preferredDeliveryDate || '');
    setPickupInstructions(matchedHub?.pickupInstructions || '');

    const destText =
      recMethod === 'COOPERATIVE_DELIVERY'
        ? inq.requestedServices?.deliveryDestination || hubAddr
        : `${hubName} (Buyer Pickup)`;
    setServiceLocation(recMethod === 'COOPERATIVE_DELIVERY' ? destText : hubAddr);
    setDeliveryDestination(destText);

    const nextTypes: ServiceTypeOption[] = ['Biomass Handling'];
    if (inq.isCombinedInquiry || inq.requestedServices?.physicalAggregationHandling) {
      nextTypes.unshift('Physical Biomass Aggregation');
    }
    if (inq.requestedServices?.temporaryStorage) nextTypes.push('Temporary Biomass Storage');
    if (
      recMethod === 'COOPERATIVE_DELIVERY' ||
      inq.requestedServices?.transportationCoordination ||
      (inq.sourceAllocations?.length ?? 0) > 1
    ) {
      nextTypes.push('Transportation Coordination');
    }
    setSelectedServiceTypes(nextTypes);

    const calcHandling = calculateAggregationHandlingFee(
      inq.requestedQuantity,
      inq.requestedUnit
    );
    setAggregationHandlingFee(String(calcHandling.fee));

    if (inq.requestedServices?.temporaryStorage) {
      const days = inq.requestedServices.storageDays ?? 3;
      setStorageDays(String(days));
      setWarehouseProvider(hubName);
      const calcStorage = calculateStorageCoordinationFee(
        inq.requestedQuantity,
        inq.requestedUnit,
        days,
        hubRate
      );
      setStorageServiceFee(String(calcStorage.fee));
    } else {
      setStorageDays('0');
      setStorageServiceFee('0');
      setWarehouseProvider('');
    }

    setCollectionTransportCost('0');
    setFinalDeliveryCost('0');
    setBiomassPurchasePrice(String(inq.pricingEstimate?.biomassSubtotalConfirmed ?? 0));

    if (inq.sourceAllocations && inq.sourceAllocations.length > 0) {
      setPickupLocations(
        inq.sourceAllocations.map((s) => `${s.sourceName} (${s.barangay})`).join('; ')
      );
      setCollectionSequence(
        inq.sourceAllocations.map((s) => s.barangay).join(' -> ') + ` -> ${hubName}`
      );
      setSourceCollectionBreakdown(
        inq.sourceAllocations.map((s) => ({
          sourceName: s.sourceName,
          location: s.barangay,
          quantityCollected: String(s.confirmedQuantity ?? s.requestedQuantity),
          unit: s.unit,
        }))
      );
    } else {
      setPickupLocations(`${inq.sourceName} (${inq.sourceLocation})`);
      setCollectionSequence(`${inq.sourceLocation} -> ${hubName}`);
      setSourceCollectionBreakdown([]);
    }
  };

  const toggleServiceType = (st: ServiceTypeOption) => {
    setSelectedServiceTypes((prev) =>
      prev.includes(st) ? prev.filter((item) => item !== st) : [...prev, st]
    );
  };

  const computedCombinedTransport = computeCombinedTransportationTotal({
    receivingMethod,
    collectionTransportCost: Number(collectionTransportCost) || 0,
    finalDeliveryCost: Number(finalDeliveryCost) || 0,
  });

  const computedAdditionalTotal = Number(
    additionalServicesDraft
      .reduce(
        (sum, item) =>
          sum + Math.max(0, Number(item.quantity) || 0) * Math.max(0, Number(item.unitPrice) || 0),
        0
      )
      .toFixed(2)
  );

  const computedServiceCharges = Number(
    (
      (Number(aggregationHandlingFee) || 0) +
      (hasStorageSelected ? Number(storageServiceFee) || 0 : 0) +
      computedCombinedTransport +
      computedAdditionalTotal
    ).toFixed(2)
  );
  const computedCustomerTotal = Number(
    ((Number(biomassPurchasePrice) || 0) + computedServiceCharges).toFixed(2)
  );
  const formExpensesSum =
    (hasStorageSelected ? Number(warehouseRentalExpense) || 0 : 0) +
    (Number(equipmentRentalExpense) || 0) +
    (hasTransportSelected ? Number(transportationExpense) || 0 : 0) +
    (Number(laborHandlingExpense) || 0) +
    (Number(otherExpenses) || 0);
  const formMargin = computedServiceCharges - formExpensesSum;

  const filteredServices = useMemo(() => {
    if (statusFilter === 'ALL') return services;
    if (statusFilter === 'AWAITING_BUYER_APPROVAL') {
      return services.filter(
        (s) => s.status === 'AWAITING_BUYER_APPROVAL' || s.status === 'FOR_COORDINATION'
      );
    }
    return services.filter((s) => s.status === statusFilter);
  }, [services, statusFilter]);

  const activeService = useMemo(
    () => services.find((s) => s.id === selectedServiceId) ?? filteredServices[0] ?? null,
    [services, filteredServices, selectedServiceId]
  );

  const metrics = useMemo(() => {
    const activeCount = services.filter(
      (s) =>
        s.status === 'AWAITING_BUYER_APPROVAL' ||
        s.status === 'FOR_COORDINATION' ||
        s.status === 'CONFIRMED' ||
        s.status === 'SCHEDULED' ||
        s.status === 'IN_PROGRESS' ||
        s.status === 'READY_FOR_PICKUP_OR_DELIVERY'
    ).length;
    const completedCount = services.filter((s) => s.status === 'COMPLETED').length;
    const nonCancelled = services.filter((s) => s.status !== 'CANCELLED');
    const totalFees = nonCancelled.reduce((sum, s) => sum + s.agreedServiceFee, 0);
    const totalCost = nonCancelled.reduce((sum, s) => sum + totalExpenses(s), 0);
    return {
      activeCount,
      completedCount,
      totalFees,
      netMargin: totalFees - totalCost,
    };
  }, [services]);

  const handleOpenDetail = (srv: ServiceCoordinationRecord) => {
    setSelectedServiceId(srv.id);
    setInternalCostsOpen(false);
    setIsEditing(false);
    setEditError(null);
    setPaymentOpen(false);
    setPaymentError(null);
    const today = new Date().toISOString().slice(0, 10);
    setPaymentDate(today);
    setPaymentReference(`PAY-${srv.id}-${today.replace(/-/g, '')}`);
    setPaymentMethodNote('');
    setOfficialReceiptAuthorized(false);
    setMode('detail');
  };

  const handleStartEdit = (srv: ServiceCoordinationRecord) => {
    const recMethod: ReceivingMethod = srv.receivingMethod || 'BUYER_PICKUP';
    setEditError(null);
    setEditStatus(
      srv.status === 'FOR_COORDINATION' ? 'AWAITING_BUYER_APPROVAL' : srv.status
    );
    setEditDate(srv.preferredServiceDate || '');
    setEditDestination(srv.deliveryDestination || srv.serviceLocation);
    setEditDeliveryBarangayCity(srv.deliveryBarangayCity || '');
    setEditPreferredDeliveryDate(srv.preferredDeliveryDate || '');
    setEditSchedule(srv.collectionScheduleDetails || '');
    setEditSelectedHubId(
      srv.selectedHubId ||
        availableHubs.find((h) => h.name === (srv.selectedHubName || srv.hubUsed))?.id ||
        availableHubs[0]?.id ||
        ''
    );
    setEditReceivingMethod(recMethod);
    setEditPickupInstructions(srv.pickupInstructions || '');
    setEditWarehouseProvider(srv.warehouseProvider || srv.selectedHubName || '');
    setEditStorageDays(String(srv.storageDays ?? 0));
    setEditStorageFee(String(srv.storageServiceFee ?? 0));
    setEditCollectionTransportCost(String(srv.collectionTransportCost ?? 0));
    setEditFinalDeliveryCost(
      String(recMethod === 'BUYER_PICKUP' ? 0 : (srv.finalDeliveryCost ?? srv.transportationQuotation ?? 0))
    );
    setEditVehicleCapacity(srv.vehicleTypeCapacity || srv.deliveryVehicle || '');
    setEditAdditionalServices(
      Array.isArray(srv.additionalServices)
        ? srv.additionalServices.map((item) => ({
            id: item.id,
            serviceName: item.serviceName,
            justification: item.justification,
            quantity: String(item.quantity),
            calculationBasis: item.calculationBasis,
            unitPrice: String(item.unitPrice),
            buyerApproved: Boolean(item.buyerApproved),
          }))
        : []
    );
    setEditWarehouseExpense(String(srv.warehouseRentalExpense ?? 0));
    setEditEquipmentExpense(String(srv.equipmentRentalExpense ?? 0));
    setEditTransportExpense(String(srv.transportationExpense ?? 0));
    setEditLaborExpense(String(srv.laborHandlingExpense ?? 0));
    setEditOtherExpense(String(srv.otherExpenses ?? 0));
    setIsEditing(true);
  };

  const validateDraftAdditionalServices = (
    drafts: typeof additionalServicesDraft
  ):
    | {
        ok: true;
        items: Array<{
          id: string;
          serviceName: string;
          justification: string;
          quantity: number;
          calculationBasis: string;
          unitPrice: number;
        }>;
      }
    | { ok: false; error: string } => {
    const items: Array<{
      id: string;
      serviceName: string;
      justification: string;
      quantity: number;
      calculationBasis: string;
      unitPrice: number;
    }> = [];
    for (let i = 0; i < drafts.length; i++) {
      const row = drafts[i];
      const serviceName = row.serviceName.trim();
      const justification = row.justification.trim();
      const calculationBasis = row.calculationBasis.trim();
      const qtyVal = Number(row.quantity);
      const priceVal = Number(row.unitPrice);

      if (!serviceName) {
        return { ok: false, error: `Additional Service #${i + 1} requires a specific service name.` };
      }
      if (!justification) {
        return {
          ok: false,
          error: `Explain why "${serviceName}" is necessary before adding this additional charge.`,
        };
      }
      if (!calculationBasis) {
        return {
          ok: false,
          error: `Enter a calculation basis or unit for "${serviceName}" (e.g. sacks, tests, trips).`,
        };
      }
      if (!Number.isFinite(qtyVal) || qtyVal <= 0) {
        return { ok: false, error: `Enter a quantity greater than zero for "${serviceName}".` };
      }
      if (!Number.isFinite(priceVal) || priceVal <= 0) {
        return { ok: false, error: `Enter a unit price greater than zero for "${serviceName}".` };
      }
      items.push({
        id: row.id,
        serviceName,
        justification,
        quantity: qtyVal,
        calculationBasis,
        unitPrice: Number(priceVal.toFixed(2)),
      });
    }
    return { ok: true, items };
  };

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const resolvedLocation =
      receivingMethod === 'COOPERATIVE_DELIVERY'
        ? deliveryDestination.trim() || serviceLocation.trim()
        : selectedHubAddress.trim() || serviceLocation.trim();
    if (!buyerOrganization.trim() || !biomassType.trim() || !resolvedLocation) {
      setError('Buyer organization, biomass type, and hub or delivery location are required.');
      return;
    }
    if (selectedServiceTypes.length === 0) {
      setError('Select at least one requested service.');
      return;
    }

    const additionalCheck = validateDraftAdditionalServices(additionalServicesDraft);
    if (additionalCheck.ok === false) {
      setError(additionalCheck.error);
      return;
    }

    const colCost = Math.max(0, Number(collectionTransportCost) || 0);
    const delCost =
      receivingMethod === 'BUYER_PICKUP' ? 0 : Math.max(0, Number(finalDeliveryCost) || 0);
    const totalTrCost = Number((colCost + delCost).toFixed(2));
    const effectiveServiceTypes = [...selectedServiceTypes];
    if (
      (receivingMethod === 'COOPERATIVE_DELIVERY' || totalTrCost > 0) &&
      !effectiveServiceTypes.includes('Transportation Coordination')
    ) {
      effectiveServiceTypes.push('Transportation Coordination');
    }

    setSaving(true);
    try {
      const { service } = await api.createServiceRecord({
        actorId: user.id,
        buyerOrganization: buyerOrganization.trim(),
        buyerName: buyerName.trim() || undefined,
        buyerId: buyerId || undefined,
        relatedInquiryId: relatedInquiryId || undefined,
        linkedQuotationId: linkedQuotationId || undefined,
        biomassType: biomassType.trim(),
        biomassSources: biomassSources.trim() || 'Assigned Cooperative Contributor',
        quantity: Number(quantity) || 0,
        unit,
        serviceTypes: effectiveServiceTypes,
        preferredServiceDate: preferredServiceDate || undefined,
        serviceLocation: resolvedLocation,
        additionalRequirements: additionalRequirements.trim() || undefined,
        hubUsed: selectedHubName.trim() || hubUsed.trim() || 'Butuan Central Biomass Hub',
        selectedHubId: selectedHubId || undefined,
        selectedHubName: selectedHubName.trim() || undefined,
        selectedHubAddress: selectedHubAddress.trim() || undefined,
        hubOwnershipType,
        hubStorageRatePerMtPerDay:
          Number(hubStorageRatePerMtPerDay) || STORAGE_COORDINATION_RATE_PER_MT_PER_DAY,
        receivingMethod,
        deliveryBarangayCity:
          receivingMethod === 'COOPERATIVE_DELIVERY'
            ? deliveryBarangayCity.trim() || undefined
            : undefined,
        preferredDeliveryDate:
          receivingMethod === 'COOPERATIVE_DELIVERY'
            ? preferredDeliveryDate || undefined
            : undefined,
        pickupInstructions:
          receivingMethod === 'BUYER_PICKUP' ? pickupInstructions.trim() || undefined : undefined,
        warehouseProvider: hasStorageSelected
          ? warehouseProvider.trim() || selectedHubName.trim() || undefined
          : undefined,
        rentedStorageSpace: hasStorageSelected ? rentedStorageSpace.trim() || undefined : undefined,
        storageDays: hasStorageSelected ? Math.max(0, Number(storageDays) || 0) : undefined,
        equipmentProvider: hasTransportSelected ? equipmentProvider.trim() || undefined : undefined,
        vehicleTypeCapacity: hasTransportSelected ? vehicleTypeCapacity.trim() || undefined : undefined,
        pickupLocations: pickupLocations.trim() || undefined,
        deliveryDestination:
          receivingMethod === 'COOPERATIVE_DELIVERY'
            ? deliveryDestination.trim() || resolvedLocation
            : `${selectedHubName.trim()} (Buyer Pickup)`,
        pickupPointCount: Math.max(1, sourceCollectionBreakdown.length || 1),
        collectionScheduleDetails: collectionScheduleDetails.trim() || undefined,
        collectionTransportCost: colCost,
        collectionVehicle: collectionVehicle.trim() || undefined,
        collectionTrips: Math.max(1, Number(collectionTrips) || 1),
        collectionSequence: collectionSequence.trim() || undefined,
        collectionProvider: collectionProvider.trim() || undefined,
        finalDeliveryCost: delCost,
        deliveryVehicle:
          receivingMethod === 'COOPERATIVE_DELIVERY'
            ? deliveryVehicle.trim() || vehicleTypeCapacity.trim() || undefined
            : undefined,
        deliveryTrips:
          receivingMethod === 'COOPERATIVE_DELIVERY'
            ? Math.max(1, Number(deliveryTrips) || 1)
            : undefined,
        sourceCollectionBreakdown:
          sourceCollectionBreakdown.length > 0
            ? sourceCollectionBreakdown.map((item) => ({
                sourceName: item.sourceName,
                location: item.location,
                quantityCollected: Math.max(0, Number(item.quantityCollected) || 0),
                unit: item.unit,
              }))
            : undefined,
        biomassPurchasePrice: Math.max(0, Number(biomassPurchasePrice) || 0),
        agreedServiceFee: computedServiceCharges,
        aggregationHandlingFee: Math.max(0, Number(aggregationHandlingFee) || 0),
        storageServiceFee: hasStorageSelected ? Math.max(0, Number(storageServiceFee) || 0) : 0,
        transportationQuotation: totalTrCost,
        additionalServices: additionalCheck.items,
        warehouseRentalExpense: hasStorageSelected
          ? Math.max(0, Number(warehouseRentalExpense) || 0)
          : 0,
        storageCoordinationExpense: 0,
        equipmentRentalExpense: Math.max(0, Number(equipmentRentalExpense) || 0),
        transportationExpense: hasTransportSelected
          ? Math.max(0, Number(transportationExpense) || 0)
          : 0,
        laborHandlingExpense: Math.max(0, Number(laborHandlingExpense) || 0),
        otherExpenses: Math.max(0, Number(otherExpenses) || 0),
        paymentArrangementNote: paymentArrangementNote.trim() || undefined,
      });
      onServiceCreated(service);
      setSelectedServiceId(service.id);
      if (onClearPrefill) onClearPrefill();
      resetCreateForm();
      setMode('detail');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create service order.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateSubmit = async (e: FormEvent, srv: ServiceCoordinationRecord) => {
    e.preventDefault();
    setEditError(null);
    const additionalCheck = validateDraftAdditionalServices(editAdditionalServices);
    if (additionalCheck.ok === false) {
      setEditError(additionalCheck.error);
      return;
    }

    setSaving(true);
    try {
      const hasStorage = srv.serviceTypes.includes('Temporary Biomass Storage');
      const hasTransport =
        srv.serviceTypes.includes('Transportation Coordination') ||
        editReceivingMethod === 'COOPERATIVE_DELIVERY';
      const chosenHub = availableHubs.find((h) => h.id === editSelectedHubId);
      const colCost = Math.max(0, Number(editCollectionTransportCost) || 0);
      const delCost =
        editReceivingMethod === 'BUYER_PICKUP'
          ? 0
          : Math.max(0, Number(editFinalDeliveryCost) || 0);
      const stFee = hasStorage ? Math.max(0, Number(editStorageFee) || 0) : 0;
      const trFee = Number((colCost + delCost).toFixed(2));
      const additionalTotal = Number(
        additionalCheck.items
          .reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
          .toFixed(2)
      );
      const newServiceFee = Number(
        (
          Math.max(0, Number(srv.aggregationHandlingFee ?? 0)) +
          stFee +
          trFee +
          additionalTotal
        ).toFixed(2)
      );

      const { service } = await api.updateServiceRecord(srv.id, {
        actorId: user.id,
        status: editStatus,
        preferredServiceDate: editDate || undefined,
        selectedHubId: chosenHub?.id || srv.selectedHubId,
        selectedHubName: chosenHub?.name || srv.selectedHubName,
        selectedHubAddress: chosenHub?.address || srv.selectedHubAddress,
        hubOwnershipType: chosenHub?.ownershipType || srv.hubOwnershipType,
        hubStorageRatePerMtPerDay:
          chosenHub?.storageRatePerMtPerDay ?? srv.hubStorageRatePerMtPerDay,
        receivingMethod: editReceivingMethod,
        deliveryBarangayCity:
          editReceivingMethod === 'COOPERATIVE_DELIVERY'
            ? editDeliveryBarangayCity.trim() || undefined
            : undefined,
        deliveryDestination:
          editReceivingMethod === 'COOPERATIVE_DELIVERY'
            ? editDestination.trim() || undefined
            : `${chosenHub?.name || srv.selectedHubName || srv.hubUsed} (Buyer Pickup)`,
        preferredDeliveryDate:
          editReceivingMethod === 'COOPERATIVE_DELIVERY'
            ? editPreferredDeliveryDate || undefined
            : undefined,
        pickupInstructions:
          editReceivingMethod === 'BUYER_PICKUP'
            ? editPickupInstructions.trim() || undefined
            : undefined,
        collectionScheduleDetails: editSchedule.trim() || undefined,
        warehouseProvider: hasStorage ? editWarehouseProvider.trim() || undefined : undefined,
        storageDays: hasStorage ? Math.max(0, Number(editStorageDays) || 0) : undefined,
        storageServiceFee: stFee,
        collectionTransportCost: colCost,
        finalDeliveryCost: delCost,
        transportationQuotation: trFee,
        additionalServices: additionalCheck.items,
        agreedServiceFee: newServiceFee > 0 ? newServiceFee : srv.agreedServiceFee,
        vehicleTypeCapacity: hasTransport ? editVehicleCapacity.trim() || undefined : undefined,
        deliveryVehicle:
          editReceivingMethod === 'COOPERATIVE_DELIVERY'
            ? editVehicleCapacity.trim() || undefined
            : undefined,
        warehouseRentalExpense: Math.max(0, Number(editWarehouseExpense) || 0),
        equipmentRentalExpense: Math.max(0, Number(editEquipmentExpense) || 0),
        transportationExpense: Math.max(0, Number(editTransportExpense) || 0),
        laborHandlingExpense: Math.max(0, Number(editLaborExpense) || 0),
        otherExpenses: Math.max(0, Number(editOtherExpense) || 0),
      });
      onServiceUpdated(service);
      setIsEditing(false);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to update service order.');
    } finally {
      setSaving(false);
    }
  };

  const handleRecordPayment = async (e: FormEvent, srv: ServiceCoordinationRecord) => {
    e.preventDefault();
    setPaymentError(null);
    if (!paymentReference.trim()) {
      setPaymentError('Transaction or receipt reference is required.');
      return;
    }
    if (!paymentDate.trim()) {
      setPaymentError('Date of payment is required.');
      return;
    }
    setPaymentSaving(true);
    try {
      const res = await api.recordServicePayment(srv.id, {
        actorId: user.id,
        paymentDate: paymentDate.trim(),
        paymentReference: paymentReference.trim(),
        paymentMethodNote: paymentMethodNote.trim() || undefined,
        officialReceiptAuthorized,
      });
      onServiceUpdated(res.service);
      setPaymentOpen(false);
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : 'Unable to record offline payment.');
    } finally {
      setPaymentSaving(false);
    }
  };

  if (mode === 'create') {
    return (
      <div className="max-w-4xl mx-auto space-y-5">
        <div>
          <button
            type="button"
            onClick={() => {
              setMode('list');
              if (onClearPrefill) onClearPrefill();
            }}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#245D43] hover:underline mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Biomass Service Orders</span>
          </button>
          <h2 className="text-2xl font-bold text-[#203B34]">Create Service Order</h2>
          <p className="text-sm text-[#69756F] mt-1">
            Link an approved buyer inquiry, select the requested services, and confirm the customer price breakdown.
          </p>
        </div>

        <form onSubmit={handleCreateSubmit} className="space-y-5">
          {error && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* 1. Buyer and Biomass Details */}
          <section className="bg-white border border-[#E8E4DC] rounded-2xl p-5 sm:p-6 space-y-4">
            <h3 className="text-base font-bold text-[#203B34] border-b border-[#E8E4DC] pb-2.5">
              1. Buyer and Biomass Details
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="srv-inq" className="block text-sm font-semibold text-[#203B34] mb-1.5">
                  Linked Buyer Inquiry
                </label>
                <select
                  id="srv-inq"
                  value={relatedInquiryId}
                  onChange={(e) => applyInquirySelect(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E8E4DC] bg-white text-sm"
                >
                  <option value="">Select a buyer inquiry...</option>
                  {inquiries.map((inq) => (
                    <option key={inq.id} value={inq.id}>
                      {inq.id} — {inq.buyerOrganization} ({inq.biomassType})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="srv-org" className="block text-sm font-semibold text-[#203B34] mb-1.5">
                  Buyer Organization <span className="text-red-600">*</span>
                </label>
                <input
                  id="srv-org"
                  type="text"
                  value={buyerOrganization}
                  onChange={(e) => setBuyerOrganization(e.target.value)}
                  placeholder="e.g. Caraga BioEnergy Ventures Inc."
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E8E4DC] text-sm"
                />
              </div>
              <div>
                <label htmlFor="srv-bio" className="block text-sm font-semibold text-[#203B34] mb-1.5">
                  Biomass Type <span className="text-red-600">*</span>
                </label>
                <input
                  id="srv-bio"
                  type="text"
                  value={biomassType}
                  onChange={(e) => setBiomassType(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E8E4DC] text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="srv-qty" className="block text-sm font-semibold text-[#203B34] mb-1.5">
                    Total Quantity
                  </label>
                  <input
                    id="srv-qty"
                    type="number"
                    min="0"
                    step="any"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E8E4DC] text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label htmlFor="srv-unit" className="block text-sm font-semibold text-[#203B34] mb-1.5">
                    Unit
                  </label>
                  <select
                    id="srv-unit"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl border border-[#E8E4DC] bg-white text-sm"
                  >
                    <option>Metric Tons (MT)</option>
                    <option>Kilograms (kg)</option>
                    <option>50kg Bags</option>
                  </select>
                </div>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="srv-src" className="block text-sm font-semibold text-[#203B34] mb-1.5">
                  Selected Biomass Sources
                </label>
                <input
                  id="srv-src"
                  type="text"
                  value={biomassSources}
                  onChange={(e) => setBiomassSources(e.target.value)}
                  placeholder="Contributor mill, farm, or cooperative source"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E8E4DC] text-sm"
                />
              </div>
            </div>
          </section>

          {/* 2. Hub Preparation and Storage */}
          <section className="bg-white border border-[#E8E4DC] rounded-2xl p-5 sm:p-6 space-y-4">
            <h3 className="text-base font-bold text-[#203B34] border-b border-[#E8E4DC] pb-2.5">
              2. Hub Preparation and Storage
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="srv-hub-select" className="block text-sm font-semibold text-[#203B34] mb-1.5">
                  Selected Biomass Hub <span className="text-red-600">*</span>
                </label>
                <select
                  id="srv-hub-select"
                  value={selectedHubId}
                  onChange={(e) => handleSelectHubForCreate(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E8E4DC] bg-white text-sm"
                >
                  {availableHubs.map((hub) => (
                    <option key={hub.id} value={hub.id}>
                      {hub.name} — ₱{hub.storageRatePerMtPerDay}/MT/day ({hub.availabilityStatus})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="srv-hub-addr" className="block text-sm font-semibold text-[#203B34] mb-1.5">
                  Selected Hub Address
                </label>
                <input
                  id="srv-hub-addr"
                  type="text"
                  value={selectedHubAddress}
                  onChange={(e) => setSelectedHubAddress(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-[#E8E4DC] text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {SERVICE_TYPES.map((st) => {
                const checked = selectedServiceTypes.includes(st.value);
                return (
                  <label
                    key={st.value}
                    className={`flex items-center gap-2.5 p-3 rounded-xl border text-sm cursor-pointer ${
                      checked
                        ? 'bg-[#EAF2EC] border-[#3F805B] font-semibold text-[#203B34]'
                        : 'bg-white border-[#E8E4DC] text-[#26352F]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleServiceType(st.value)}
                      className="accent-[#3F805B] w-4 h-4"
                    />
                    <span>{st.label}</span>
                  </label>
                );
              })}
            </div>

            {hasStorageSelected && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-[#E8E4DC]">
                <div>
                  <label htmlFor="srv-wh" className="block text-xs font-semibold text-[#203B34] mb-1">
                    Storage Facility / Partner
                  </label>
                  <input
                    id="srv-wh"
                    type="text"
                    value={warehouseProvider}
                    onChange={(e) => setWarehouseProvider(e.target.value)}
                    placeholder="e.g. Butuan Central Biomass Hub"
                    className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="srv-rate" className="block text-xs font-semibold text-[#203B34] mb-1">
                    Hub Storage Rate (₱/MT/day)
                  </label>
                  <input
                    id="srv-rate"
                    type="number"
                    min="0"
                    step="any"
                    value={hubStorageRatePerMtPerDay}
                    onChange={(e) => {
                      const nextRate = e.target.value;
                      setHubStorageRatePerMtPerDay(nextRate);
                      const calc = calculateStorageCoordinationFee(
                        Number(quantity) || 0,
                        unit,
                        Number(storageDays) || 0,
                        Number(nextRate) || 0
                      );
                      setStorageServiceFee(String(calc.fee));
                    }}
                    className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label htmlFor="srv-days" className="block text-xs font-semibold text-[#203B34] mb-1">
                    Storage Duration (Days)
                  </label>
                  <input
                    id="srv-days"
                    type="number"
                    min="0"
                    value={storageDays}
                    onChange={(e) => {
                      const nextDays = e.target.value;
                      setStorageDays(nextDays);
                      const calc = calculateStorageCoordinationFee(
                        Number(quantity) || 0,
                        unit,
                        Number(nextDays) || 0,
                        Number(hubStorageRatePerMtPerDay) || STORAGE_COORDINATION_RATE_PER_MT_PER_DAY
                      );
                      setStorageServiceFee(String(calc.fee));
                    }}
                    className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] text-sm font-mono-num"
                  />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="srv-req" className="block text-xs font-semibold text-[#203B34] mb-1">
                Additional Requirements (Optional)
              </label>
              <input
                id="srv-req"
                type="text"
                value={additionalRequirements}
                onChange={(e) => setAdditionalRequirements(e.target.value)}
                placeholder="e.g. Dry sacks and weighing slip upon pickup"
                className="w-full h-10 px-3.5 rounded-xl border border-[#E8E4DC] text-sm"
              />
            </div>
          </section>

          {/* 3. Collection Transportation & Receiving Method */}
          <section className="bg-white border border-[#E8E4DC] rounded-2xl p-5 sm:p-6 space-y-4">
            <h3 className="text-base font-bold text-[#203B34] border-b border-[#E8E4DC] pb-2.5">
              3. Collection Transportation &amp; Receiving Method
            </h3>

            {/* Receiving Method Option A vs Option B */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setReceivingMethod('BUYER_PICKUP');
                  setFinalDeliveryCost('0');
                  setServiceLocation(selectedHubAddress);
                  setDeliveryDestination(`${selectedHubName} (Buyer Pickup)`);
                }}
                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  receivingMethod === 'BUYER_PICKUP'
                    ? 'bg-[#EAF2EC] border-[#3F805B] text-[#203B34]'
                    : 'bg-white border-[#E8E4DC] text-[#69756F]'
                }`}
              >
                <span className="text-sm font-bold block">Option A — Buyer Pickup</span>
                <span className="text-xs">
                  Buyer picks up prepared biomass at {selectedHubName} (₱0.00 final delivery charge)
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setReceivingMethod('COOPERATIVE_DELIVERY');
                  if (!selectedServiceTypes.includes('Transportation Coordination')) {
                    setSelectedServiceTypes((prev) => [...prev, 'Transportation Coordination']);
                  }
                }}
                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  receivingMethod === 'COOPERATIVE_DELIVERY'
                    ? 'bg-[#EAF2EC] border-[#3F805B] text-[#203B34]'
                    : 'bg-white border-[#E8E4DC] text-[#69756F]'
                }`}
              >
                <span className="text-sm font-bold block">
                  Option B — Cooperative-Arranged Delivery
                </span>
                <span className="text-xs">
                  Cooperative arranges delivery from selected hub to buyer destination
                </span>
              </button>
            </div>

            {receivingMethod === 'BUYER_PICKUP' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-[#F7F5EF] border border-[#E8E4DC]">
                <div>
                  <label htmlFor="srv-date" className="block text-xs font-semibold text-[#203B34] mb-1">
                    Pickup Date
                  </label>
                  <input
                    id="srv-date"
                    type="date"
                    value={preferredServiceDate}
                    onChange={(e) => setPreferredServiceDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] bg-white text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="srv-csched" className="block text-xs font-semibold text-[#203B34] mb-1">
                    Pickup Schedule Window
                  </label>
                  <input
                    id="srv-csched"
                    type="text"
                    value={collectionScheduleDetails}
                    onChange={(e) => setCollectionScheduleDetails(e.target.value)}
                    placeholder="e.g. Mon–Sat, 08:00 AM – 04:00 PM"
                    className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] bg-white text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="srv-pinst" className="block text-xs font-semibold text-[#203B34] mb-1">
                    Hub Pickup Instructions
                  </label>
                  <input
                    id="srv-pinst"
                    type="text"
                    value={pickupInstructions}
                    onChange={(e) => setPickupInstructions(e.target.value)}
                    placeholder="e.g. Present order reference at Gate 2 weighing bay"
                    className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] bg-white text-sm"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-[#F7F5EF] border border-[#E8E4DC]">
                <div>
                  <label htmlFor="srv-del-brgy" className="block text-xs font-semibold text-[#203B34] mb-1">
                    Delivery Barangay / City
                  </label>
                  <input
                    id="srv-del-brgy"
                    type="text"
                    value={deliveryBarangayCity}
                    onChange={(e) => setDeliveryBarangayCity(e.target.value)}
                    placeholder="e.g. Brgy. Ampayon, Butuan City"
                    className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] bg-white text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="srv-loc" className="block text-xs font-semibold text-[#203B34] mb-1">
                    Delivery Destination Address <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="srv-loc"
                    type="text"
                    value={deliveryDestination}
                    onChange={(e) => {
                      setDeliveryDestination(e.target.value);
                      setServiceLocation(e.target.value);
                    }}
                    placeholder="e.g. Buyer Boiler Facility Gate"
                    className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] bg-white text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="srv-del-date" className="block text-xs font-semibold text-[#203B34] mb-1">
                    Preferred Delivery Date
                  </label>
                  <input
                    id="srv-del-date"
                    type="date"
                    value={preferredDeliveryDate || preferredServiceDate}
                    onChange={(e) => {
                      setPreferredDeliveryDate(e.target.value);
                      setPreferredServiceDate(e.target.value);
                    }}
                    className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] bg-white text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="srv-del-veh" className="block text-xs font-semibold text-[#203B34] mb-1">
                    Delivery Vehicle &amp; Capacity
                  </label>
                  <input
                    id="srv-del-veh"
                    type="text"
                    value={deliveryVehicle || vehicleTypeCapacity}
                    onChange={(e) => {
                      setDeliveryVehicle(e.target.value);
                      setVehicleTypeCapacity(e.target.value);
                    }}
                    placeholder="e.g. 6-Wheeler Dropside Truck (6 MT cap.)"
                    className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] bg-white text-sm"
                  />
                </div>
              </div>
            )}

            {/* Collection Transportation Leg (Suppliers -> Selected Hub) */}
            <div className="pt-2 border-t border-[#E8E4DC] space-y-3">
              <p className="text-xs font-bold uppercase tracking-wide text-[#69756F]">
                Collection Transportation Planning (Suppliers → {selectedHubName})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="srv-pickups" className="block text-xs font-semibold text-[#203B34] mb-1">
                    Source Pickup Locations
                  </label>
                  <input
                    id="srv-pickups"
                    type="text"
                    value={pickupLocations}
                    onChange={(e) => setPickupLocations(e.target.value)}
                    placeholder="e.g. Brgy. Libertad; Brgy. Bancasi"
                    className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="srv-seq" className="block text-xs font-semibold text-[#203B34] mb-1">
                    Collection Route / Sequence
                  </label>
                  <input
                    id="srv-seq"
                    type="text"
                    value={collectionSequence}
                    onChange={(e) => setCollectionSequence(e.target.value)}
                    placeholder={`e.g. Brgy. Libertad → Brgy. Bancasi → ${selectedHubName}`}
                    className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="srv-col-veh" className="block text-xs font-semibold text-[#203B34] mb-1">
                    Collection Vehicle
                  </label>
                  <input
                    id="srv-col-veh"
                    type="text"
                    value={collectionVehicle}
                    onChange={(e) => setCollectionVehicle(e.target.value)}
                    placeholder="e.g. 4-Wheeler Light Hauler"
                    className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="srv-eqp" className="block text-xs font-semibold text-[#203B34] mb-1">
                    Collection / Hauling Partner
                  </label>
                  <input
                    id="srv-eqp"
                    type="text"
                    value={collectionProvider || equipmentProvider}
                    onChange={(e) => {
                      setCollectionProvider(e.target.value);
                      setEquipmentProvider(e.target.value);
                    }}
                    placeholder="e.g. Caraga Light Equipment Rentals"
                    className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] text-sm"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* 4. Customer Price Breakdown */}
          <section className="bg-white border border-[#E8E4DC] rounded-2xl p-5 sm:p-6 space-y-4">
            <h3 className="text-base font-bold text-[#203B34] border-b border-[#E8E4DC] pb-2.5">
              4. Customer Price Breakdown
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label htmlFor="srv-bio-price" className="block text-xs font-semibold text-[#203B34] mb-1">
                  Biomass Purchase Price (₱)
                </label>
                <input
                  id="srv-bio-price"
                  type="number"
                  min="0"
                  step="any"
                  value={biomassPurchasePrice}
                  onChange={(e) => setBiomassPurchasePrice(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] text-sm font-mono-num"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="srv-agg-fee" className="text-xs font-semibold text-[#203B34]">
                    Physical Aggregation &amp; Handling Fee (₱)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setAggregationHandlingFee(
                        String(calculateAggregationHandlingFee(Number(quantity) || 0, unit).fee)
                      )
                    }
                    className="text-[11px] font-semibold text-[#3F805B] hover:underline cursor-pointer"
                  >
                    Use ₱0.20/kg
                  </button>
                </div>
                <input
                  id="srv-agg-fee"
                  type="number"
                  min="0"
                  step="any"
                  value={aggregationHandlingFee}
                  onChange={(e) => setAggregationHandlingFee(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] text-sm font-mono-num"
                />
              </div>
              {hasStorageSelected && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="srv-st-fee" className="text-xs font-semibold text-[#203B34]">
                      Temporary Storage Fee (₱)
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setStorageServiceFee(
                          String(
                            calculateStorageCoordinationFee(
                              Number(quantity) || 0,
                              unit,
                              Number(storageDays) || 0,
                              Number(hubStorageRatePerMtPerDay) ||
                                STORAGE_COORDINATION_RATE_PER_MT_PER_DAY
                            ).fee
                          )
                        )
                      }
                      className="text-[11px] font-semibold text-[#3F805B] hover:underline cursor-pointer"
                    >
                      Use ₱{Number(hubStorageRatePerMtPerDay) || 20}/MT/day
                    </button>
                  </div>
                  <input
                    id="srv-st-fee"
                    type="number"
                    min="0"
                    step="any"
                    value={storageServiceFee}
                    onChange={(e) => setStorageServiceFee(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] text-sm font-mono-num"
                  />
                </div>
              )}
              <div>
                <label htmlFor="srv-col-fee" className="block text-xs font-semibold text-[#203B34] mb-1">
                  Collection Transport (Suppliers → Hub, ₱)
                </label>
                <input
                  id="srv-col-fee"
                  type="number"
                  min="0"
                  step="any"
                  value={collectionTransportCost}
                  onChange={(e) => setCollectionTransportCost(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] text-sm font-mono-num"
                />
              </div>
              <div>
                <label htmlFor="srv-del-fee" className="block text-xs font-semibold text-[#203B34] mb-1">
                  Final Delivery (Hub → Buyer, ₱)
                </label>
                <input
                  id="srv-del-fee"
                  type="number"
                  min="0"
                  step="any"
                  disabled={receivingMethod === 'BUYER_PICKUP'}
                  value={receivingMethod === 'BUYER_PICKUP' ? '0' : finalDeliveryCost}
                  onChange={(e) => setFinalDeliveryCost(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] text-sm font-mono-num disabled:bg-[#F7F5EF]"
                />
              </div>
            </div>

            {/* Structured Additional Service Exception Flow (Requires Buyer Approval) */}
            <div className="p-4 rounded-xl border border-[#E8E4DC] bg-[#F7F5EF]/60 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-[#203B34] block">
                    Additional Required Services (Optional)
                  </span>
                  <span className="text-xs text-[#69756F]">
                    Only add an itemized charge when genuinely needed outside the standard fee categories. Buyer approval is required before confirmation.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setAdditionalServicesDraft((prev) => [
                      ...prev,
                      {
                        id: `add-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                        serviceName: '',
                        justification: '',
                        quantity: '1',
                        calculationBasis: '',
                        unitPrice: '',
                      },
                    ])
                  }
                  className="h-9 px-3 rounded-xl border border-[#3F805B] bg-white hover:bg-[#EAF2EC] text-[#203B34] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Additional Service</span>
                </button>
              </div>

              {additionalServicesDraft.length > 0 && (
                <div className="space-y-3">
                  {additionalServicesDraft.map((item, idx) => {
                    const rowTotal = Number(
                      (
                        Math.max(0, Number(item.quantity) || 0) *
                        Math.max(0, Number(item.unitPrice) || 0)
                      ).toFixed(2)
                    );
                    return (
                      <div
                        key={item.id}
                        className="p-3.5 rounded-xl border border-[#E8E4DC] bg-white space-y-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#203B34]">
                            Additional Service #{idx + 1} · Requires Buyer Approval
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setAdditionalServicesDraft((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="inline-flex items-center gap-1 text-red-700 hover:underline cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remove</span>
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block font-semibold text-[#203B34] mb-1">
                              Specific Service Name <span className="text-red-600">*</span>
                            </label>
                            <input
                              type="text"
                              value={item.serviceName}
                              onChange={(e) =>
                                setAdditionalServicesDraft((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, serviceName: e.target.value } : row
                                  )
                                )
                              }
                              placeholder="e.g. Heavy-duty jute sack re-bagging"
                              className="w-full h-9 px-3 rounded-lg border border-[#E8E4DC]"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-[#203B34] mb-1">
                              Why It Is Necessary <span className="text-red-600">*</span>
                            </label>
                            <input
                              type="text"
                              value={item.justification}
                              onChange={(e) =>
                                setAdditionalServicesDraft((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, justification: e.target.value } : row
                                  )
                                )
                              }
                              placeholder="e.g. Required for moisture-safe loading at buyer plant"
                              className="w-full h-9 px-3 rounded-lg border border-[#E8E4DC]"
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                          <div>
                            <label className="block font-semibold text-[#203B34] mb-1">
                              Quantity <span className="text-red-600">*</span>
                            </label>
                            <input
                              type="number"
                              min="0.01"
                              step="any"
                              value={item.quantity}
                              onChange={(e) =>
                                setAdditionalServicesDraft((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, quantity: e.target.value } : row
                                  )
                                )
                              }
                              className="w-full h-9 px-3 rounded-lg border border-[#E8E4DC] font-mono-num"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-[#203B34] mb-1">
                              Calculation Basis <span className="text-red-600">*</span>
                            </label>
                            <input
                              type="text"
                              value={item.calculationBasis}
                              onChange={(e) =>
                                setAdditionalServicesDraft((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, calculationBasis: e.target.value } : row
                                  )
                                )
                              }
                              placeholder="e.g. sacks, tests, trips"
                              className="w-full h-9 px-3 rounded-lg border border-[#E8E4DC]"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-[#203B34] mb-1">
                              Unit Price (₱) <span className="text-red-600">*</span>
                            </label>
                            <input
                              type="number"
                              min="0.01"
                              step="any"
                              value={item.unitPrice}
                              onChange={(e) =>
                                setAdditionalServicesDraft((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, unitPrice: e.target.value } : row
                                  )
                                )
                              }
                              placeholder="0.00"
                              className="w-full h-9 px-3 rounded-lg border border-[#E8E4DC] font-mono-num"
                            />
                          </div>
                          <div>
                            <label className="block font-semibold text-[#203B34] mb-1">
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

            <div className="p-4 rounded-xl bg-[#EAF2EC] border border-[#C6DDD0] flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs font-semibold text-[#3F805B] block">
                  Total Quoted Amount (Service Quotation · Unpaid)
                </span>
                <span className="text-xs text-[#203B34] font-mono-num">
                  Cooperative Service Charges: {formatPHP(computedServiceCharges)} (Transportation
                  Cost: {formatPHP(computedCombinedTransport)}
                  {computedAdditionalTotal > 0
                    ? ` · Additional Services: ${formatPHP(computedAdditionalTotal)}`
                    : ''}
                  )
                </span>
              </div>
              <span className="text-xl font-extrabold font-mono-num text-[#203B34]">
                {formatPHP(computedCustomerTotal)}
              </span>
            </div>
          </section>

          {/* Collapsed-by-default Internal Cost Details – Cooperative Only */}
          <section className="bg-white border border-[#E8E4DC] rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setCreateInternalOpen((v) => !v)}
              className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[#F7F5EF] transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 text-sm font-bold text-[#203B34]">
                <Lock className="w-4 h-4 text-[#3F805B]" />
                <span>Internal Cost Details – Cooperative Only</span>
              </span>
              <span className="inline-flex items-center gap-2 text-xs text-[#69756F]">
                <span className="font-mono-num">
                  Margin: {formatPHP(formMargin)}
                </span>
                {createInternalOpen ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronRight className="w-4 h-4" />
                )}
              </span>
            </button>

            {createInternalOpen && (
              <div className="p-5 pt-2 border-t border-[#E8E4DC] space-y-4">
                <p className="text-xs text-[#69756F]">
                  Private cooperative expense tracking. Buyers never see these internal costs or margins.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#203B34] mb-1">
                      Warehouse rental expense (₱)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={warehouseRentalExpense}
                      onChange={(e) => setWarehouseRentalExpense(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#203B34] mb-1">
                      Equipment rental expense (₱)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={equipmentRentalExpense}
                      onChange={(e) => setEquipmentRentalExpense(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#203B34] mb-1">
                      Transportation expense (₱)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={transportationExpense}
                      onChange={(e) => setTransportationExpense(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#203B34] mb-1">
                      Personnel and labor expense (₱)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={laborHandlingExpense}
                      onChange={(e) => setLaborHandlingExpense(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#203B34] mb-1">
                      Other actual service-related costs (₱)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={otherExpenses}
                      onChange={(e) => setOtherExpenses(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] text-sm font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#203B34] mb-1">
                      Cooperative Hub Used
                    </label>
                    <input
                      type="text"
                      value={hubUsed}
                      onChange={(e) => setHubUsed(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] text-sm"
                    />
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F7F5EF] border border-[#E8E4DC] flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span>
                    Total recorded expenses:{' '}
                    <strong className="font-mono-num text-[#203B34]">
                      {formatPHP(formExpensesSum)}
                    </strong>
                  </span>
                  <span>
                    Estimated service margin:{' '}
                    <strong
                      className={`font-mono-num ${
                        formMargin >= 0 ? 'text-[#3F805B]' : 'text-red-700'
                      }`}
                    >
                      {formatPHP(formMargin)}
                    </strong>
                  </span>
                </div>
              </div>
            )}
          </section>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                setMode('list');
                if (onClearPrefill) onClearPrefill();
              }}
              className="h-11 px-5 rounded-xl border border-[#E8E4DC] bg-white text-sm font-semibold text-[#203B34] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-11 px-6 rounded-xl bg-[#3F805B] hover:bg-[#33694A] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
            >
              {saving ? 'Creating...' : 'Create Service Order'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  if (mode === 'detail' && activeService) {
    const srvExp = totalExpenses(activeService);
    const srvMargin = activeService.agreedServiceFee - srvExp;
    const hasStorage = activeService.serviceTypes.includes('Temporary Biomass Storage');
    const hasTransport = activeService.serviceTypes.includes('Transportation Coordination');

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setIsEditing(false);
              setMode('list');
            }}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#245D43] hover:underline cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Service Order List</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {activeService.paymentStatus !== 'PAID' &&
              activeService.status !== 'AWAITING_BUYER_APPROVAL' &&
              activeService.status !== 'FOR_COORDINATION' &&
              activeService.status !== 'CANCELLED' && (
                <button
                  type="button"
                  onClick={() => {
                    setPaymentError(null);
                    setPaymentOpen((v) => !v);
                  }}
                  className="h-10 px-4 rounded-xl bg-[#3F805B] hover:bg-[#33694A] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileCheck2 className="w-3.5 h-3.5" />
                  <span>{paymentOpen ? 'Close Payment Form' : 'Record Offline Payment'}</span>
                </button>
              )}
            <button
              type="button"
              onClick={() => (isEditing ? setIsEditing(false) : handleStartEdit(activeService))}
              className="h-10 px-4 rounded-xl border border-[#E8E4DC] bg-white hover:bg-[#F7F5EF] text-xs font-semibold text-[#203B34] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{isEditing ? 'Close Editor' : 'Update Status & Costs'}</span>
            </button>
          </div>
        </div>

        <article className="bg-white border border-[#E8E4DC] rounded-2xl p-5 sm:p-6 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E8E4DC] pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono-num text-xs font-bold text-[#3F805B]">
                  {activeService.id}
                </span>
                <StatusBadge status={activeService.status} />
                <span className="text-xs font-semibold text-[#69756F]">
                  {activeService.paymentStatus === 'PAID'
                    ? `· Payment Recorded (${activeService.paymentReference || 'Offline'})`
                    : '· Service Quotation (Unpaid)'}
                </span>
              </div>
              <h2 className="text-xl font-bold text-[#203B34] mt-1">
                {activeService.buyerOrganization} — {activeService.biomassType}
              </h2>
              <p className="text-xs text-[#69756F] mt-0.5">
                {formatQuantity(activeService.quantity, activeService.unit)} · Created{' '}
                {formatDateShort(activeService.createdAt)}
              </p>
            </div>
            <div className="text-left sm:text-right">
              <span className="text-xs text-[#69756F] block">
                {activeService.paymentStatus === 'PAID'
                  ? 'Total Paid (Itemized)'
                  : 'Total Quoted Amount'}
              </span>
              <span className="text-xl font-extrabold font-mono-num text-[#203B34]">
                {formatPHP(getOrderCustomerTotals(activeService).totalEstimatedAmount)}
              </span>
            </div>
          </div>

          {paymentOpen && activeService.paymentStatus !== 'PAID' && (
            <form
              onSubmit={(e) => handleRecordPayment(e, activeService)}
              className="p-4 sm:p-5 rounded-xl bg-[#EAF2EC]/70 border border-[#C6DDD0] space-y-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#203B34] inline-flex items-center gap-1.5">
                    <FileCheck2 className="w-4 h-4 text-[#3F805B]" />
                    <span>Record Offline Payment Received</span>
                  </h3>
                  <p className="text-xs text-[#26352F] mt-0.5">
                    AgriCycle does not process online payments. Record settlement only after offline payment has actually been received.
                  </p>
                </div>
                <span className="font-mono-num text-sm font-bold text-[#203B34]">
                  Amount Due: {formatPHP(getOrderCustomerTotals(activeService).totalEstimatedAmount)}
                </span>
              </div>

              {paymentError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{paymentError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label htmlFor="pay-ref" className="block font-semibold text-[#203B34] mb-1">
                    Transaction / Receipt Reference <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="pay-ref"
                    type="text"
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                    placeholder="e.g. PAY-SRV-301-001"
                    className="w-full h-10 px-3 rounded-xl border border-[#C6DDD0] bg-white font-mono-num text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="pay-date" className="block font-semibold text-[#203B34] mb-1">
                    Date of Payment <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="pay-date"
                    type="date"
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#C6DDD0] bg-white text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="pay-note" className="block font-semibold text-[#203B34] mb-1">
                    Offline Settlement Method / Note
                  </label>
                  <input
                    id="pay-note"
                    type="text"
                    value={paymentMethodNote}
                    onChange={(e) => setPaymentMethodNote(e.target.value)}
                    placeholder="e.g. Cash or bank transfer settled at hub"
                    className="w-full h-10 px-3 rounded-xl border border-[#C6DDD0] bg-white text-sm"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[#26352F] cursor-pointer">
                <input
                  type="checkbox"
                  checked={officialReceiptAuthorized}
                  onChange={(e) => setOfficialReceiptAuthorized(e.target.checked)}
                  className="accent-[#3F805B] w-4 h-4"
                />
                <span>
                  Official tax receipt issued separately by an authorized business (uncheck to show standard itemized payment record notice)
                </span>
              </label>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentOpen(false)}
                  className="px-3.5 py-2 rounded-xl border border-[#E8E4DC] bg-white text-xs font-semibold text-[#69756F] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={paymentSaving}
                  className="px-4 py-2 rounded-xl bg-[#3F805B] hover:bg-[#33694A] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{paymentSaving ? 'Recording...' : 'Save Itemized Payment Record'}</span>
                </button>
              </div>
            </form>
          )}

          {isEditing && (
            <form
              onSubmit={(e) => handleUpdateSubmit(e, activeService)}
              className="p-4 rounded-xl bg-[#F7F5EF] border border-[#E8E4DC] space-y-4"
            >
              <h3 className="text-sm font-bold text-[#203B34]">
                Update Service Order Status, Hub, Receiving &amp; Costs
              </h3>
              {editError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{editError}</span>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="font-semibold text-[#203B34] block mb-1">Order Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as ServiceCoordinationStatus)}
                    className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] bg-white text-sm"
                  >
                    <option value="AWAITING_BUYER_APPROVAL">Awaiting Buyer Approval</option>
                    <option value="CONFIRMED">Confirmed</option>
                    <option value="SCHEDULED">Scheduled</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="READY_FOR_PICKUP_OR_DELIVERY">
                      Ready for Pickup or Delivery
                    </option>
                    <option value="COMPLETED">Completed</option>
                    <option value="CANCELLED">Cancelled</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-[#203B34] block mb-1">Selected Hub</label>
                  <select
                    value={editSelectedHubId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setEditSelectedHubId(nextId);
                      const matched = availableHubs.find((h) => h.id === nextId);
                      if (matched && hasStorage) {
                        const calc = calculateStorageCoordinationFee(
                          activeService.quantity,
                          activeService.unit,
                          Number(editStorageDays) || 0,
                          matched.storageRatePerMtPerDay
                        );
                        setEditStorageFee(String(calc.fee));
                      }
                    }}
                    className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] bg-white text-sm"
                  >
                    {availableHubs.map((hub) => (
                      <option key={hub.id} value={hub.id}>
                        {hub.name} (₱{hub.storageRatePerMtPerDay}/MT/day)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-[#203B34] block mb-1">
                    Receiving Method
                  </label>
                  <select
                    value={editReceivingMethod}
                    onChange={(e) => {
                      const nextMethod = e.target.value as ReceivingMethod;
                      setEditReceivingMethod(nextMethod);
                      if (nextMethod === 'BUYER_PICKUP') {
                        setEditFinalDeliveryCost('0');
                      }
                    }}
                    className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] bg-white text-sm"
                  >
                    <option value="BUYER_PICKUP">Buyer Pickup</option>
                    <option value="COOPERATIVE_DELIVERY">Cooperative-Arranged Delivery</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-[#203B34] block mb-1">Service Date</label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] bg-white text-sm"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#203B34] block mb-1">
                    Collection Transport (₱)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={editCollectionTransportCost}
                    onChange={(e) => setEditCollectionTransportCost(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] bg-white text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#203B34] block mb-1">
                    Final Delivery (₱)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    disabled={editReceivingMethod === 'BUYER_PICKUP'}
                    value={editReceivingMethod === 'BUYER_PICKUP' ? '0' : editFinalDeliveryCost}
                    onChange={(e) => setEditFinalDeliveryCost(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] bg-white text-sm font-mono-num disabled:bg-[#F7F5EF]"
                  />
                </div>
                {editReceivingMethod === 'COOPERATIVE_DELIVERY' ? (
                  <>
                    <div>
                      <label className="font-semibold text-[#203B34] block mb-1">
                        Delivery Barangay / City
                      </label>
                      <input
                        type="text"
                        value={editDeliveryBarangayCity}
                        onChange={(e) => setEditDeliveryBarangayCity(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] bg-white text-sm"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-[#203B34] block mb-1">
                        Delivery Destination
                      </label>
                      <input
                        type="text"
                        value={editDestination}
                        onChange={(e) => setEditDestination(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] bg-white text-sm"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-[#203B34] block mb-1">
                        Preferred Delivery Date
                      </label>
                      <input
                        type="date"
                        value={editPreferredDeliveryDate}
                        onChange={(e) => setEditPreferredDeliveryDate(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] bg-white text-sm"
                      />
                    </div>
                  </>
                ) : (
                  <div className="sm:col-span-3">
                    <label className="font-semibold text-[#203B34] block mb-1">
                      Pickup Instructions
                    </label>
                    <input
                      type="text"
                      value={editPickupInstructions}
                      onChange={(e) => setEditPickupInstructions(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] bg-white text-sm"
                    />
                  </div>
                )}
                <div className="sm:col-span-3">
                  <label className="font-semibold text-[#203B34] block mb-1">
                    Collection &amp; Hub Schedule
                  </label>
                  <input
                    type="text"
                    value={editSchedule}
                    onChange={(e) => setEditSchedule(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] bg-white text-sm"
                  />
                </div>
                {hasStorage && (
                  <>
                    <div>
                      <label className="font-semibold text-[#203B34] block mb-1">
                        Storage Days
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={editStorageDays}
                        onChange={(e) => {
                          const nextDays = e.target.value;
                          setEditStorageDays(nextDays);
                          const matched = availableHubs.find((h) => h.id === editSelectedHubId);
                          const rate =
                            matched?.storageRatePerMtPerDay ??
                            activeService.hubStorageRatePerMtPerDay ??
                            STORAGE_COORDINATION_RATE_PER_MT_PER_DAY;
                          const calc = calculateStorageCoordinationFee(
                            activeService.quantity,
                            activeService.unit,
                            Number(nextDays) || 0,
                            rate
                          );
                          setEditStorageFee(String(calc.fee));
                        }}
                        className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] bg-white text-sm font-mono-num"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-[#203B34] block mb-1">
                        Temporary Storage Fee (₱)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={editStorageFee}
                        onChange={(e) => setEditStorageFee(e.target.value)}
                        className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] bg-white text-sm font-mono-num"
                      />
                    </div>
                  </>
                )}
                {hasTransport && (
                  <div>
                    <label className="font-semibold text-[#203B34] block mb-1">
                      Transport Vehicle
                    </label>
                    <input
                      type="text"
                      value={editVehicleCapacity}
                      onChange={(e) => setEditVehicleCapacity(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-[#E8E4DC] bg-white text-sm"
                    />
                  </div>
                )}
              </div>

              {/* Structured Additional Services Editor in Update Form */}
              <div className="pt-3 border-t border-[#E8E4DC] space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-[#203B34] block">
                      Additional Required Services (Buyer Approval Required)
                    </span>
                    <span className="text-[#69756F]">
                      Adding or changing an additional service sends this order back to Awaiting Buyer Approval until the buyer consents.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setEditAdditionalServices((prev) => [
                        ...prev,
                        {
                          id: `add-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                          serviceName: '',
                          justification: '',
                          quantity: '1',
                          calculationBasis: '',
                          unitPrice: '',
                          buyerApproved: false,
                        },
                      ])
                    }
                    className="h-8 px-3 rounded-lg border border-[#3F805B] bg-white hover:bg-[#EAF2EC] text-[#203B34] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Additional Service</span>
                  </button>
                </div>

                {editAdditionalServices.map((item, idx) => {
                  const rowTotal = Number(
                    (
                      Math.max(0, Number(item.quantity) || 0) *
                      Math.max(0, Number(item.unitPrice) || 0)
                    ).toFixed(2)
                  );
                  return (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl border border-[#E8E4DC] bg-white space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#203B34]">
                          Additional Service #{idx + 1} ·{' '}
                          {item.buyerApproved ? 'Approved by Buyer' : 'Requires Buyer Approval'}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setEditAdditionalServices((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="inline-flex items-center gap-1 text-red-700 hover:underline cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={item.serviceName}
                          onChange={(e) =>
                            setEditAdditionalServices((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, serviceName: e.target.value, buyerApproved: false }
                                  : row
                              )
                            )
                          }
                          placeholder="Specific service name *"
                          className="h-9 px-2.5 rounded-lg border border-[#E8E4DC]"
                        />
                        <input
                          type="text"
                          value={item.justification}
                          onChange={(e) =>
                            setEditAdditionalServices((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, justification: e.target.value, buyerApproved: false }
                                  : row
                              )
                            )
                          }
                          placeholder="Why it is necessary *"
                          className="h-9 px-2.5 rounded-lg border border-[#E8E4DC]"
                        />
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <input
                          type="number"
                          min="0.01"
                          step="any"
                          value={item.quantity}
                          onChange={(e) =>
                            setEditAdditionalServices((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, quantity: e.target.value, buyerApproved: false }
                                  : row
                              )
                            )
                          }
                          placeholder="Qty *"
                          className="h-9 px-2.5 rounded-lg border border-[#E8E4DC] font-mono-num"
                        />
                        <input
                          type="text"
                          value={item.calculationBasis}
                          onChange={(e) =>
                            setEditAdditionalServices((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? {
                                      ...row,
                                      calculationBasis: e.target.value,
                                      buyerApproved: false,
                                    }
                                  : row
                              )
                            )
                          }
                          placeholder="Basis (sacks, trips) *"
                          className="h-9 px-2.5 rounded-lg border border-[#E8E4DC]"
                        />
                        <input
                          type="number"
                          min="0.01"
                          step="any"
                          value={item.unitPrice}
                          onChange={(e) =>
                            setEditAdditionalServices((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, unitPrice: e.target.value, buyerApproved: false }
                                  : row
                              )
                            )
                          }
                          placeholder="Unit price ₱ *"
                          className="h-9 px-2.5 rounded-lg border border-[#E8E4DC] font-mono-num"
                        />
                        <div className="h-9 px-2.5 rounded-lg bg-[#EAF2EC] border border-[#C6DDD0] flex items-center justify-end font-mono-num font-bold text-[#203B34]">
                          {formatPHP(rowTotal)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-[#E8E4DC] grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                <div>
                  <label className="font-semibold text-[#203B34] block mb-1">
                    Warehouse rental (₱)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={editWarehouseExpense}
                    onChange={(e) => setEditWarehouseExpense(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#E8E4DC] bg-white font-mono-num"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#203B34] block mb-1">
                    Equipment rental (₱)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={editEquipmentExpense}
                    onChange={(e) => setEditEquipmentExpense(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#E8E4DC] bg-white font-mono-num"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#203B34] block mb-1">
                    Transportation (₱)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={editTransportExpense}
                    onChange={(e) => setEditTransportExpense(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#E8E4DC] bg-white font-mono-num"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#203B34] block mb-1">
                    Personnel &amp; labor (₱)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={editLaborExpense}
                    onChange={(e) => setEditLaborExpense(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#E8E4DC] bg-white font-mono-num"
                  />
                </div>
                <div>
                  <label className="font-semibold text-[#203B34] block mb-1">
                    Other costs (₱)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={editOtherExpense}
                    onChange={(e) => setEditOtherExpense(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#E8E4DC] bg-white font-mono-num"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  className="px-3.5 py-2 rounded-xl border border-[#E8E4DC] bg-white text-xs font-semibold text-[#69756F] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-[#3F805B] hover:bg-[#33694A] text-white text-xs font-semibold cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          )}

          {/* Shared 5-Part Customer-Facing Service Order Layout */}
          <ServiceOrderDetails service={activeService} />

          {/* Collapsed-by-default Internal Cooperative Expense Section */}
          <div className="border border-[#E8E4DC] rounded-xl overflow-hidden bg-[#F7F5EF]/60">
            <button
              type="button"
              onClick={() => setInternalCostsOpen((v) => !v)}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#F7F5EF] transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-[#203B34]">
                <Lock className="w-4 h-4 text-[#3F805B]" />
                <span>Internal Cost Details – Cooperative Only</span>
              </span>
              <span className="inline-flex items-center gap-2 text-xs text-[#69756F]">
                <span>{internalCostsOpen ? 'Hide' : 'Show'}</span>
                {internalCostsOpen ? (
                  <ChevronDown className="w-4 h-4" />
                ) : (
                  <ChevronRight className="w-4 h-4" />
                )}
              </span>
            </button>

            {internalCostsOpen && (
              <div className="p-4 bg-white border-t border-[#E8E4DC] space-y-3 text-xs sm:text-sm">
                <dl className="divide-y divide-[#E8E4DC]">
                  <div className="py-2 flex justify-between gap-4">
                    <dt className="text-[#69756F]">Warehouse rental expense</dt>
                    <dd className="font-mono-num font-medium text-[#203B34]">
                      {formatPHP(activeService.warehouseRentalExpense ?? 0)}
                    </dd>
                  </div>
                  <div className="py-2 flex justify-between gap-4">
                    <dt className="text-[#69756F]">Equipment rental expense</dt>
                    <dd className="font-mono-num font-medium text-[#203B34]">
                      {formatPHP(activeService.equipmentRentalExpense ?? 0)}
                    </dd>
                  </div>
                  <div className="py-2 flex justify-between gap-4">
                    <dt className="text-[#69756F]">Transportation expense</dt>
                    <dd className="font-mono-num font-medium text-[#203B34]">
                      {formatPHP(activeService.transportationExpense ?? 0)}
                    </dd>
                  </div>
                  <div className="py-2 flex justify-between gap-4">
                    <dt className="text-[#69756F]">Personnel and labor expense</dt>
                    <dd className="font-mono-num font-medium text-[#203B34]">
                      {formatPHP(activeService.laborHandlingExpense ?? 0)}
                    </dd>
                  </div>
                  <div className="py-2 flex justify-between gap-4">
                    <dt className="text-[#69756F]">Other actual service-related costs</dt>
                    <dd className="font-mono-num font-medium text-[#203B34]">
                      {formatPHP((activeService.otherExpenses ?? 0) + (activeService.storageCoordinationExpense ?? 0))}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-4 font-semibold text-[#203B34]">
                    <dt>Total recorded expenses</dt>
                    <dd className="font-mono-num">{formatPHP(srvExp)}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between gap-4 font-bold">
                    <dt className="text-[#203B34]">Estimated service margin</dt>
                    <dd
                      className={`font-mono-num ${
                        srvMargin >= 0 ? 'text-[#3F805B]' : 'text-red-700'
                      }`}
                    >
                      {formatPHP(srvMargin)}
                    </dd>
                  </div>
                </dl>
              </div>
            )}
          </div>
        </article>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Summary Strip + Single Primary CTA */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E8E4DC] rounded-2xl p-4 sm:p-5">
          <span className="text-xs font-semibold text-[#69756F] block">Active Service Orders</span>
          <span className="text-2xl font-bold font-mono-num text-[#203B34] mt-1 block">
            {metrics.activeCount}
          </span>
        </div>
        <div className="bg-white border border-[#E8E4DC] rounded-2xl p-4 sm:p-5">
          <span className="text-xs font-semibold text-[#69756F] block">Completed Orders</span>
          <span className="text-2xl font-bold font-mono-num text-[#3F805B] mt-1 block">
            {metrics.completedCount}
          </span>
        </div>
        <div className="bg-white border border-[#E8E4DC] rounded-2xl p-4 sm:p-5">
          <span className="text-xs font-semibold text-[#69756F] block">Agreed Service Charges</span>
          <span className="text-2xl font-bold font-mono-num text-[#203B34] mt-1 block">
            {formatPHP(metrics.totalFees)}
          </span>
        </div>
        <div className="bg-[#EAF2EC] border border-[#C6DDD0] rounded-2xl p-4 sm:p-5">
          <span className="text-xs font-semibold text-[#3F805B] inline-flex items-center gap-1">
            <Lock className="w-3 h-3" />
            <span>Net Hub Margin (Private)</span>
          </span>
          <span className="text-2xl font-bold font-mono-num text-[#203B34] mt-1 block">
            {formatPHP(metrics.netMargin)}
          </span>
        </div>
      </div>

      {/* Filter Bar + Create Service Order Button */}
      <div className="bg-white border border-[#E8E4DC] rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                statusFilter === tab.key
                  ? 'bg-[#203B34] text-white'
                  : 'bg-[#F7F5EF] text-[#69756F] hover:text-[#203B34]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            resetCreateForm();
            setMode('create');
          }}
          className="h-10 px-4 rounded-xl bg-[#3F805B] hover:bg-[#33694A] text-white text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Create Service Order</span>
        </button>
      </div>

      {/* Clean Service Order Table */}
      <section className="bg-white border border-[#E8E4DC] rounded-2xl overflow-hidden">
        {filteredServices.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Truck className="w-9 h-9 text-[#3F805B] mx-auto" />
            <p className="text-sm font-semibold text-[#203B34]">
              No service orders match this status filter
            </p>
            <p className="text-xs text-[#69756F]">
              Create a service order from an accepted buyer inquiry or switch filter tabs above.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F7F5EF] border-b border-[#E8E4DC] text-xs text-[#69756F]">
                  <th className="py-3 px-4 font-semibold">Order</th>
                  <th className="py-3 px-4 font-semibold">Buyer / Organization</th>
                  <th className="py-3 px-4 font-semibold">Biomass &amp; Quantity</th>
                  <th className="py-3 px-4 font-semibold">Service Date</th>
                  <th className="py-3 px-4 font-semibold text-right">Total Amount</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E4DC]">
                {filteredServices.map((srv) => (
                  <tr
                    key={srv.id}
                    onClick={() => handleOpenDetail(srv)}
                    className="hover:bg-[#F7F5EF]/70 transition-colors cursor-pointer"
                  >
                    <td className="py-3.5 px-4 font-mono-num font-bold text-[#3F805B] whitespace-nowrap">
                      {srv.id}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-semibold text-[#203B34] block">
                        {srv.buyerOrganization}
                      </span>
                      {srv.relatedInquiryId && (
                        <span className="text-xs text-[#69756F] font-mono-num">
                          Inquiry {srv.relatedInquiryId}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-medium text-[#26352F] block">{srv.biomassType}</span>
                      <span className="text-xs text-[#69756F] font-mono-num">
                        {formatQuantity(srv.quantity, srv.unit)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono-num text-xs text-[#26352F] whitespace-nowrap">
                      {srv.preferredServiceDate
                        ? formatDateShort(srv.preferredServiceDate)
                        : 'To be confirmed'}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num whitespace-nowrap">
                      <span className="font-bold text-[#203B34] block">
                        {formatPHP(getOrderCustomerTotals(srv).totalEstimatedAmount)}
                      </span>
                      <span
                        className={`text-[11px] font-semibold ${
                          srv.paymentStatus === 'PAID' ? 'text-[#3F805B]' : 'text-[#69756F]'
                        }`}
                      >
                        {srv.paymentStatus === 'PAID'
                          ? `Paid · ${srv.paymentReference || 'Recorded'}`
                          : 'Unpaid Quotation'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusBadge status={srv.status} />
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleOpenDetail(srv);
                        }}
                        className="px-3 py-1.5 rounded-lg border border-[#E8E4DC] bg-white hover:border-[#3F805B] text-xs font-semibold text-[#203B34] cursor-pointer"
                      >
                        Open
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
