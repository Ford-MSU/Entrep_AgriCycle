import type {
  AccountStatus,
  AdditionalServiceCharge,
  AdminNotification,
  AdminOverviewData,
  AuditLogEntry,
  BiomassHub,
  BiomassRecord,
  ContributorSource,
  FeedbackCategory,
  FeedbackStatus,
  HistoricalBiomassObservation,
  HubAvailabilityStatus,
  HubOwnershipType,
  Inquiry,
  InquiryStatus,
  InstitutionalFeedback,
  PreparedReportData,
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
  ServiceTypeOption,
  SourceCategory,
  UserRole,
} from '../types/agricycle';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  login(payload: { email: string; password: string; expectedRole?: string }) {
    return request<{ user: SafeUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  logout(userId: string) {
    return request<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ userId }),
    });
  },

  registerBuyer(payload: {
    name: string;
    organization: string;
    email: string;
    password: string;
    sector?: string;
    phone?: string;
  }) {
    return request<{ user: SafeUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateProfile(
    userId: string,
    payload: {
      name: string;
      organization: string;
      department?: string;
      sector?: string;
      phone?: string;
    }
  ) {
    return request<{ user: SafeUser }>(`/api/profile/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  getSources() {
    return request<{ sources: ContributorSource[] }>('/api/sources');
  },

  createSource(payload: {
    actorId: string;
    name: string;
    sourceType: SourceCategory;
    barangay: string;
    contactPerson?: string;
    contactPhone?: string;
    accessNotes?: string;
  }) {
    return request<{ source: ContributorSource }>('/api/sources', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getBiomassRecords(role: 'BUYER' | 'COORDINATOR' | 'LGU' = 'BUYER') {
    return request<{ records: BiomassRecord[] }>(`/api/biomass?role=${role}`);
  },

  getHistoricalObservations() {
    return request<{ observations: HistoricalBiomassObservation[] }>('/api/historical-observations');
  },

  createBiomassRecord(payload: {
    actorId: string;
    sourceId: string;
    biomassType: string;
    reportedQuantity: number;
    unit: string;
    condition: string;
    conditionNotes?: string;
    storageSetup: string;
    internalUseQuantity: number;
    currentUse?: string;
    reservedQuantity: number;
    externalAvailability: 'Available to Others / Market' | 'Not Available to Others (Internal Only)';
    availabilityStart?: string;
    availabilityEnd?: string;
    accessNotes?: string;
    supplierPriceAmount?: number;
    supplierPriceUnit?: 'per kg' | 'per MT' | 'per 50kg bag';
    supplierPriceStatus?: 'CONFIRMED' | 'AWAITING_CONFIRMATION';
    supplierPriceNote?: string;
    asDraft?: boolean;
  }) {
    return request<{ record: BiomassRecord }>('/api/biomass', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateBiomassPricing(
    recordId: string,
    payload: {
      actorId: string;
      supplierPriceAmount?: number;
      supplierPriceUnit?: 'per kg' | 'per MT' | 'per 50kg bag';
      supplierPriceStatus: 'CONFIRMED' | 'AWAITING_CONFIRMATION';
      supplierPriceNote?: string;
    }
  ) {
    return request<{ record: BiomassRecord }>(
      `/api/biomass/${encodeURIComponent(recordId)}/pricing`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  validateBiomassRecord(
    recordId: string,
    payload: { actorId: string; decision: RecordStatus; basis: string; remarks?: string }
  ) {
    return request<{ record: BiomassRecord }>(
      `/api/biomass/${encodeURIComponent(recordId)}/validate`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  createAggregationGroup(payload: {
    actorId: string;
    groupName: string;
    hubName: string;
    biomassType: string;
    memberRecordIds: string[];
    coordinationNotes?: string;
  }) {
    return request<{ group: BiomassRecord }>('/api/aggregation-groups', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getHubs() {
    return request<{ hubs: BiomassHub[] }>('/api/hubs');
  },

  createHub(payload: {
    actorId: string;
    name: string;
    ownershipType: HubOwnershipType;
    partnerOrFacilityNote?: string;
    barangay: string;
    city?: string;
    address: string;
    availableServices: string[];
    storageRatePerMtPerDay: number;
    capacityMt?: number;
    availableCapacityMt?: number;
    availabilityStatus: HubAvailabilityStatus;
    pickupInstructions?: string;
    pickupScheduleWindow?: string;
  }) {
    return request<{ hub: BiomassHub }>('/api/hubs', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateHub(
    hubId: string,
    payload: {
      actorId: string;
      name?: string;
      ownershipType?: HubOwnershipType;
      partnerOrFacilityNote?: string;
      barangay?: string;
      city?: string;
      address?: string;
      availableServices?: string[];
      storageRatePerMtPerDay?: number;
      capacityMt?: number;
      availableCapacityMt?: number;
      availabilityStatus?: HubAvailabilityStatus;
      pickupInstructions?: string;
      pickupScheduleWindow?: string;
    }
  ) {
    return request<{ hub: BiomassHub }>(`/api/hubs/${encodeURIComponent(hubId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  getBuyerInquiries(buyerId: string) {
    return request<{ inquiries: Inquiry[] }>(
      `/api/inquiries?role=BUYER&buyerId=${encodeURIComponent(buyerId)}`
    );
  },

  getCoordinatorInquiries() {
    return request<{ inquiries: Inquiry[] }>('/api/inquiries?role=COORDINATOR');
  },

  submitInquiry(payload: {
    recordId?: string;
    buyerId: string;
    requestedQuantity: number;
    requestedUnit: string;
    intendedUse?: string;
    preferredCollectionDate?: string;
    preferredTimeWindow?: string;
    preferredTimelineNotes?: string;
    conditionRequirements?: string;
    additionalNotes?: string;
    isCombinedInquiry?: boolean;
    sourceAllocations?: Inquiry['sourceAllocations'];
    requestedServices?: Inquiry['requestedServices'];
    pricingEstimate?: Inquiry['pricingEstimate'];
  }) {
    return request<{ inquiry: Inquiry }>('/api/inquiries', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  confirmInquirySources(
    inquiryId: string,
    payload: {
      actorId: string;
      sourceUpdates: Array<{
        recordId: string;
        contributorConfirmed: boolean;
        confirmedQuantity?: number;
        confirmedSupplierPriceAmount?: number;
        confirmedSupplierPriceUnit?: 'per kg' | 'per MT' | 'per 50kg bag';
        contributorNote?: string;
      }>;
      applyReservation?: boolean;
    }
  ) {
    return request<{ inquiry: Inquiry; updatedRecords?: BiomassRecord[] }>(
      `/api/inquiries/${encodeURIComponent(inquiryId)}/sources`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  sendMessage(inquiryId: string, senderId: string, body: string) {
    return request<{ inquiry: Inquiry }>(`/api/inquiries/${encodeURIComponent(inquiryId)}/messages`, {
      method: 'POST',
      body: JSON.stringify({ senderId, body }),
    });
  },

  updateInquiryStatus(
    inquiryId: string,
    payload: { actorId: string; status: InquiryStatus; note?: string }
  ) {
    return request<{ inquiry: Inquiry }>(`/api/inquiries/${encodeURIComponent(inquiryId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  withdrawInquiry(inquiryId: string, buyerId: string, reason?: string) {
    return request<{ inquiry: Inquiry }>(`/api/inquiries/${encodeURIComponent(inquiryId)}/withdraw`, {
      method: 'POST',
      body: JSON.stringify({ buyerId, reason }),
    });
  },

  getBuyerQuotations(buyerId: string) {
    return request<{ quotations: ServiceQuotation[] }>(
      `/api/quotations?role=BUYER&buyerId=${encodeURIComponent(buyerId)}`
    );
  },

  getCoordinatorQuotations(actorId: string) {
    return request<{ quotations: ServiceQuotation[] }>(
      `/api/quotations?role=COORDINATOR&actorId=${encodeURIComponent(actorId)}`
    );
  },

  createServiceQuotation(payload: {
    actorId: string;
    inquiryId: string;
    agreedQuantity: number;
    unit: string;
    biomassSources?: string;
    selectedHubId?: string;
    selectedHubName?: string;
    selectedHubAddress?: string;
    receivingMethod?: ReceivingMethod;
    deliveryBarangayCity?: string;
    deliveryDestination?: string;
    preferredDeliveryDate?: string;
    pickupInstructions?: string;
    includeAggregationHandling: boolean;
    includeStorage: boolean;
    storageDays?: number;
    storageRatePerMtPerDay?: number;
    storageLocation?: string;
    storageServiceFee?: number;
    warehouseRentalPassThrough?: number;
    includeTransportation: boolean;
    transportationArrangement?: string;
    collectionTransportCost?: number;
    collectionTransportNote?: string;
    finalDeliveryCost?: number;
    finalDeliveryNote?: string;
    transportationCost?: number;
    additionalServices?: Array<{
      id?: string;
      serviceName: string;
      justification: string;
      quantity: number;
      calculationBasis: string;
      unitPrice: number;
    }>;
    quotationDate?: string;
    validUntil?: string;
    serviceSchedule?: string;
    termsAndNotes?: string;
  }) {
    return request<{ quotation: ServiceQuotation; inquiry: Inquiry }>('/api/quotations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateServiceQuotation(
    quotationId: string,
    payload: {
      actorId: string;
      agreedQuantity?: number;
      unit?: string;
      biomassSources?: string;
      selectedHubId?: string;
      selectedHubName?: string;
      selectedHubAddress?: string;
      receivingMethod?: ReceivingMethod;
      deliveryBarangayCity?: string;
      deliveryDestination?: string;
      preferredDeliveryDate?: string;
      pickupInstructions?: string;
      includeAggregationHandling?: boolean;
      includeStorage?: boolean;
      storageDays?: number;
      storageRatePerMtPerDay?: number;
      storageLocation?: string;
      storageServiceFee?: number;
      warehouseRentalPassThrough?: number;
      includeTransportation?: boolean;
      transportationArrangement?: string;
      collectionTransportCost?: number;
      collectionTransportNote?: string;
      finalDeliveryCost?: number;
      finalDeliveryNote?: string;
      transportationCost?: number;
      additionalServices?: Array<{
        id?: string;
        serviceName: string;
        justification: string;
        quantity: number;
        calculationBasis: string;
        unitPrice: number;
      }>;
      validUntil?: string;
      serviceSchedule?: string;
      termsAndNotes?: string;
    }
  ) {
    return request<{ quotation: ServiceQuotation; inquiry?: Inquiry }>(
      `/api/quotations/${encodeURIComponent(quotationId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  respondToQuotation(
    quotationId: string,
    payload: {
      buyerId: string;
      decision: Extract<QuotationStatus, 'ACCEPTED' | 'CHANGES_REQUESTED' | 'DECLINED'>;
      note?: string;
    }
  ) {
    return request<{ quotation: ServiceQuotation; inquiry?: Inquiry }>(
      `/api/quotations/${encodeURIComponent(quotationId)}/respond`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  getBuyerServices(buyerId: string) {
    return request<{ services: ServiceCoordinationRecord[] }>(
      `/api/services?role=BUYER&buyerId=${encodeURIComponent(buyerId)}`
    );
  },

  getCoordinatorServices(actorId: string) {
    return request<{ services: ServiceCoordinationRecord[] }>(
      `/api/services?role=COORDINATOR&actorId=${encodeURIComponent(actorId)}`
    );
  },

  respondToServiceOrder(
    serviceId: string,
    payload: {
      buyerId: string;
      decision: 'ACCEPTED' | 'CHANGES_REQUESTED' | 'DECLINED';
      note?: string;
    }
  ) {
    return request<{ service: ServiceCoordinationRecord }>(
      `/api/services/${encodeURIComponent(serviceId)}/respond`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  createServiceRecord(payload: {
    actorId: string;
    buyerOrganization: string;
    buyerName?: string;
    buyerId?: string;
    relatedInquiryId?: string;
    linkedQuotationId?: string;
    biomassType: string;
    biomassSources: string;
    quantity: number;
    unit: string;
    serviceTypes: ServiceTypeOption[];
    preferredServiceDate?: string;
    serviceLocation: string;
    additionalRequirements?: string;
    hubUsed: string;
    selectedHubId?: string;
    selectedHubName?: string;
    selectedHubAddress?: string;
    hubOwnershipType?: HubOwnershipType;
    hubStorageRatePerMtPerDay?: number;
    receivingMethod?: ReceivingMethod;
    deliveryBarangayCity?: string;
    preferredDeliveryDate?: string;
    pickupInstructions?: string;
    warehouseProvider?: string;
    rentedStorageSpace?: string;
    storageDays?: number;
    equipmentProvider?: string;
    equipmentRequired?: string;
    personnelAssigned?: string;
    pickupLocations?: string;
    deliveryDestination?: string;
    pickupPointCount?: number;
    vehicleTypeCapacity?: string;
    requiredTrips?: number;
    collectionScheduleDetails?: string;
    actualQuantityCollected?: number;
    collectionTransportCost?: number;
    collectionVehicle?: string;
    collectionTrips?: number;
    collectionSequence?: string;
    collectionProvider?: string;
    finalDeliveryCost?: number;
    deliveryVehicle?: string;
    deliveryTrips?: number;
    sourceCollectionBreakdown?: ServiceCoordinationRecord['sourceCollectionBreakdown'];
    coordinationNotes?: string;
    biomassPurchasePrice?: number;
    agreedServiceFee: number;
    aggregationHandlingFee?: number;
    storageServiceFee?: number;
    transportationQuotation?: number;
    additionalServices?: Array<Partial<AdditionalServiceCharge> & {
      serviceName: string;
      justification: string;
      quantity: number;
      calculationBasis: string;
      unitPrice: number;
    }>;
    warehouseRentalExpense: number;
    storageCoordinationExpense?: number;
    equipmentRentalExpense: number;
    transportationExpense: number;
    laborHandlingExpense: number;
    otherExpenses: number;
    paymentArrangementNote?: string;
    status?: ServiceCoordinationStatus;
  }) {
    return request<{ service: ServiceCoordinationRecord }>('/api/services', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateServiceRecord(
    serviceId: string,
    payload: {
      actorId: string;
      status?: ServiceCoordinationStatus;
      preferredServiceDate?: string;
      serviceLocation?: string;
      serviceTypes?: ServiceTypeOption[];
      hubUsed?: string;
      selectedHubId?: string;
      selectedHubName?: string;
      selectedHubAddress?: string;
      hubOwnershipType?: HubOwnershipType;
      hubStorageRatePerMtPerDay?: number;
      receivingMethod?: ReceivingMethod;
      deliveryBarangayCity?: string;
      preferredDeliveryDate?: string;
      pickupInstructions?: string;
      warehouseProvider?: string;
      rentedStorageSpace?: string;
      storageDays?: number;
      equipmentProvider?: string;
      equipmentRequired?: string;
      personnelAssigned?: string;
      pickupLocations?: string;
      deliveryDestination?: string;
      pickupPointCount?: number;
      vehicleTypeCapacity?: string;
      requiredTrips?: number;
      collectionScheduleDetails?: string;
      actualQuantityCollected?: number;
      collectionTransportCost?: number;
      collectionVehicle?: string;
      collectionTrips?: number;
      collectionSequence?: string;
      collectionProvider?: string;
      finalDeliveryCost?: number;
      deliveryVehicle?: string;
      deliveryTrips?: number;
      sourceCollectionBreakdown?: ServiceCoordinationRecord['sourceCollectionBreakdown'];
      coordinationNotes?: string;
      biomassPurchasePrice?: number;
      agreedServiceFee?: number;
      aggregationHandlingFee?: number;
      storageServiceFee?: number;
      transportationQuotation?: number;
      additionalServices?: Array<Partial<AdditionalServiceCharge> & {
        serviceName: string;
        justification: string;
        quantity: number;
        calculationBasis: string;
        unitPrice: number;
      }>;
      warehouseRentalExpense?: number;
      storageCoordinationExpense?: number;
      equipmentRentalExpense?: number;
      transportationExpense?: number;
      laborHandlingExpense?: number;
      otherExpenses?: number;
      paymentArrangementNote?: string;
    }
  ) {
    return request<{ service: ServiceCoordinationRecord }>(
      `/api/services/${encodeURIComponent(serviceId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  recordServicePayment(
    serviceId: string,
    payload: {
      actorId: string;
      paymentDate: string;
      paymentReference: string;
      paymentMethodNote?: string;
      officialReceiptAuthorized?: boolean;
    }
  ) {
    return request<{ service: ServiceCoordinationRecord }>(
      `/api/services/${encodeURIComponent(serviceId)}/payment`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  getBuyerReports(buyerId: string) {
    return request<{ reports: ReportRequest[] }>(
      `/api/reports?role=BUYER&buyerId=${encodeURIComponent(buyerId)}`
    );
  },

  getLguReports(lguUserId: string) {
    return request<{ reports: ReportRequest[] }>(
      `/api/reports?role=LGU&buyerId=${encodeURIComponent(lguUserId)}`
    );
  },

  getCoordinatorReports() {
    return request<{ reports: ReportRequest[] }>('/api/reports?role=COORDINATOR');
  },

  submitReportRequest(payload: {
    buyerId: string;
    organizationName: string;
    contactPerson: string;
    contactEmail: string;
    customerProfile: string;
    purpose: string;
    preferredLocation: string;
    biomassTypes: string[];
    requiredQuantity?: number;
    requiredUnit?: string;
    reportingPeriod: string;
    requestedContents: string[];
    additionalInstructions?: string;
    reportPackage?: ReportRequest['reportPackage'];
    packageBasePrice?: number;
    hasOutOfScopeRequest?: boolean;
  }) {
    return request<{ report: ReportRequest }>('/api/reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateReportRequest(
    reportId: string,
    payload: {
      actorId: string;
      status: ReportRequestStatus;
      cooperativeNotes?: string;
      pricingBasis?: string;
      proposedFeeNote?: string;
      agreedFeeAmount?: number;
      extraScopeFee?: number;
      reportPreparationExpense?: number;
      preparedReport?: PreparedReportData;
    }
  ) {
    return request<{ report: ReportRequest }>(`/api/reports/${encodeURIComponent(reportId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  respondToReportQuote(
    reportId: string,
    payload: {
      buyerId: string;
      decision: 'ACCEPTED' | 'CHANGES_REQUESTED' | 'DECLINED';
      note?: string;
    }
  ) {
    return request<{ report: ReportRequest }>(`/api/reports/${encodeURIComponent(reportId)}/respond`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  sendReportMessage(
    reportId: string,
    payload: {
      senderId: string;
      note: string;
    }
  ) {
    return request<{ report: ReportRequest }>(
      `/api/reports/${encodeURIComponent(reportId)}/messages`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  getFeedbacks(actorId: string) {
    return request<{ feedbacks: InstitutionalFeedback[] }>(
      `/api/feedback?actorId=${encodeURIComponent(actorId)}`
    );
  },

  submitFeedback(payload: {
    actorId: string;
    relatedRecordId?: string;
    category: FeedbackCategory;
    subject: string;
    observation: string;
  }) {
    return request<{ feedback: InstitutionalFeedback }>('/api/feedback', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateFeedbackStatus(
    feedbackId: string,
    payload: { actorId: string; status?: FeedbackStatus; responseText?: string }
  ) {
    return request<{ feedback: InstitutionalFeedback }>(
      `/api/feedback/${encodeURIComponent(feedbackId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  sendFeedbackMessage(feedbackId: string, senderId: string, body: string) {
    return request<{ feedback: InstitutionalFeedback }>(
      `/api/feedback/${encodeURIComponent(feedbackId)}/messages`,
      {
        method: 'POST',
        body: JSON.stringify({ senderId, body }),
      }
    );
  },

  getReferenceData(includeInactive = false) {
    return request<{ items: ReferenceDataItem[] }>(
      `/api/reference-data${includeInactive ? '?includeInactive=true' : ''}`
    );
  },

  createReferenceData(payload: {
    actorId: string;
    category: ReferenceCategory;
    label: string;
    description?: string;
  }) {
    return request<{ item: ReferenceDataItem }>('/api/reference-data', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateReferenceData(
    id: string,
    payload: { actorId: string; label?: string; description?: string; isActive?: boolean }
  ) {
    return request<{ item: ReferenceDataItem }>(
      `/api/reference-data/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  getAdminOverview(actorId: string) {
    return request<{ overview: AdminOverviewData }>(
      `/api/admin/overview?actorId=${encodeURIComponent(actorId)}`
    );
  },

  getAdminUsers(actorId: string) {
    return request<{ users: SafeUser[] }>(
      `/api/admin/users?actorId=${encodeURIComponent(actorId)}`
    );
  },

  createAdminUser(payload: {
    actorId: string;
    name: string;
    email: string;
    password: string;
    phone?: string;
    organization: string;
    department?: string;
    role: UserRole;
    status?: AccountStatus;
  }) {
    return request<{ user: SafeUser }>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateAdminUser(
    userId: string,
    payload: {
      actorId: string;
      name?: string;
      organization?: string;
      department?: string;
      phone?: string;
      role?: UserRole;
    }
  ) {
    return request<{ user: SafeUser }>(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  updateAdminUserStatus(
    userId: string,
    payload: { actorId: string; status: AccountStatus; reason?: string }
  ) {
    return request<{ user: SafeUser }>(
      `/api/admin/users/${encodeURIComponent(userId)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
  },

  getAuditLogs(actorId: string) {
    return request<{ logs: AuditLogEntry[] }>(
      `/api/admin/audit-logs?actorId=${encodeURIComponent(actorId)}`
    );
  },

  getAdminNotifications(actorId: string) {
    return request<{ notifications: AdminNotification[] }>(
      `/api/admin/notifications?actorId=${encodeURIComponent(actorId)}`
    );
  },

  markAdminNotificationRead(notificationId: string, actorId: string) {
    return request<{ notification?: AdminNotification; notifications?: AdminNotification[] }>(
      `/api/admin/notifications/${encodeURIComponent(notificationId)}/read`,
      {
        method: 'PATCH',
        body: JSON.stringify({ actorId }),
      }
    );
  },

  resetDemoData() {
    return request<{ ok: boolean }>('/api/demo/reset', { method: 'POST' });
  },
};
