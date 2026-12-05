export type UserRole = 'BUYER' | 'COORDINATOR' | 'LGU' | 'ADMIN';

export type AccountStatus = 'ACTIVE' | 'INACTIVE';

export interface UserAccount {
  id: string;
  email: string;
  password: string;
  name: string;
  organization: string;
  department?: string;
  sector?: string;
  phone?: string;
  role: UserRole;
  status?: AccountStatus;
  lastLoginAt?: string;
  createdAt: string;
  isSyntheticTestData?: boolean;
  datasetBatchId?: string;
}

export type SafeUser = Omit<UserAccount, 'password'>;

export type SourceCategory = 'Agricultural Coop' | 'Industrial' | 'Farm' | 'Hub Coordination';

export interface ContributorSource {
  id: string;
  name: string;
  sourceType: SourceCategory;
  barangay: string;
  city: string;
  coordinates: {
    lat: number;
    lng: number;
  };
  contactPerson?: string;
  contactPhone?: string;
  accessNotes: string;
  locationConfirmed?: boolean;
  geoDataSource?: string;
  coordinatesPrecision?: 'BARANGAY_CENTROID_APPROXIMATE';
  isSyntheticTestData?: boolean;
  datasetBatchId?: string;
  createdAt: string;
}

export type RecordStatus =
  | 'DRAFT'
  | 'VALIDATED'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'RETURNED'
  | 'REJECTED'
  | 'STALE'
  | 'UNAVAILABLE';

export interface ValidationEvent {
  id: string;
  decision: RecordStatus;
  basis: string;
  validatorName: string;
  remarks: string;
  createdAt: string;
}

export interface RecordUpdateEvent {
  id: string;
  actorName: string;
  summary: string;
  createdAt: string;
}

export interface BiomassRecord {
  id: string;
  sourceId?: string;
  biomassType: string;
  sourceName: string;
  sourceType: SourceCategory;
  barangay: string;
  city: string;
  coordinates: {
    lat: number;
    lng: number;
  };
  accessNotes: string;
  reportedQuantity: number;
  internalUseQuantity: number;
  reservedQuantity: number;
  availableQuantity: number;
  unit: string;
  availableMetricTons: number;
  reportedMetricTons: number;
  availabilityStart: string;
  availabilityEnd: string;
  condition: string;
  storageSetup: string;
  conditionNotes?: string;
  currentUse: string;
  status: RecordStatus;
  externalAvailability: 'Available to Others / Market' | 'Not Available to Others (Internal Only)';
  validationBasis: string;
  validatorLabel: string;
  lastValidatedAt: string;
  lastUpdatedAt: string;
  submittedBy?: string;
  validationHistory?: ValidationEvent[];
  updateHistory?: RecordUpdateEvent[];
  isAggregationGroup?: boolean;
  hubName?: string;
  coordinationNotes?: string;
  memberRecordIds?: string[];
  memberSources?: Array<{
    recordId?: string;
    sourceName: string;
    barangay: string;
    reportedQuantity?: number;
    availableQuantity: number;
    unit: string;
    availabilityWindow: string;
    status: RecordStatus;
  }>;
  supplierPriceAmount?: number;
  supplierPriceUnit?: 'per kg' | 'per MT' | 'per 50kg bag';
  supplierPriceStatus?: 'CONFIRMED' | 'AWAITING_CONFIRMATION';
  supplierPriceNote?: string;
  locationConfirmed?: boolean;
  geoDataSource?: string;
  coordinatesPrecision?: 'BARANGAY_CENTROID_APPROXIMATE';
  isSyntheticTestData?: boolean;
  datasetBatchId?: string;
  isDemo?: boolean;
}

export type InquiryStatus =
  | 'SUBMITTED'
  | 'ACCEPTED'
  | 'RESPONDED'
  | 'DECLINED'
  | 'WITHDRAWN'
  | 'CLOSED';

export interface InquiryMessage {
  id: string;
  inquiryId: string;
  senderId: string;
  senderName: string;
  senderRole: UserRole;
  body: string;
  createdAt: string;
}

export interface InquiryTimelineEvent {
  id: string;
  status: InquiryStatus;
  actorName: string;
  actorRole: UserRole;
  note: string;
  createdAt: string;
}

export interface Inquiry {
  id: string;
  recordId: string;
  biomassType: string;
  sourceName: string;
  sourceLocation: string;
  buyerId: string;
  buyerName: string;
  buyerOrganization: string;
  requestedQuantity: number;
  requestedUnit: string;
  intendedUse?: string;
  preferredCollectionDate?: string;
  preferredTimeWindow?: string;
  preferredTimelineNotes?: string;
  conditionRequirements?: string;
  additionalNotes?: string;
  isCombinedInquiry?: boolean;
  sourceAllocations?: Array<{
    recordId: string;
    sourceName: string;
    barangay: string;
    availableQuantity: number;
    requestedQuantity: number;
    unit: string;
    availabilityWindow: string;
    supplierPriceAmount?: number;
    supplierPriceUnit?: 'per kg' | 'per MT' | 'per 50kg bag';
    supplierPriceStatus?: 'CONFIRMED' | 'AWAITING_CONFIRMATION';
    contributorConfirmed?: boolean;
    confirmedQuantity?: number;
    confirmedSupplierPriceAmount?: number;
    confirmedSupplierPriceUnit?: 'per kg' | 'per MT' | 'per 50kg bag';
    contributorNote?: string;
  }>;
    requestedServices?: {
      selectedHubId?: string;
      selectedHubName?: string;
      selectedHubAddress?: string;
      hubStorageRatePerMtPerDay?: number;
      physicalAggregationHandling: boolean;
      temporaryStorage: boolean;
      storageDays?: number;
      receivingMethod?: ReceivingMethod;
      transportationCoordination: boolean;
      deliveryBarangayCity?: string;
      deliveryDestination?: string;
      preferredDeliveryDate?: string;
    };
    pricingEstimate?: {
      biomassSubtotalConfirmed: number | null;
      awaitingSupplierPriceCount: number;
      aggregationHandlingFee: number;
      storageCoordinationFee: number;
      storageRatePerMtPerDay?: number;
      collectionTransportEstimate?: number | null;
      finalDeliveryEstimate?: number | null;
      transportationNote: string;
      estimatedConfirmedTotal: number;
    };
  status: InquiryStatus;
  isDemo?: boolean;
  isSyntheticTestData?: boolean;
  datasetBatchId?: string;
  createdAt: string;
  updatedAt: string;
  messages: InquiryMessage[];
  timeline: InquiryTimelineEvent[];
}

export type ReceivingMethod = 'BUYER_PICKUP' | 'COOPERATIVE_DELIVERY';

export type HubOwnershipType = 'COOPERATIVE_OWNED' | 'PARTNER_RENTED';

export type HubAvailabilityStatus = 'AVAILABLE' | 'LIMITED' | 'UNAVAILABLE';

export interface BiomassHub {
  id: string;
  name: string;
  ownershipType: HubOwnershipType;
  partnerOrFacilityNote?: string;
  barangay: string;
  city: string;
  address: string;
  availableServices: string[];
  storageRatePerMtPerDay: number;
  capacityMt?: number;
  availableCapacityMt?: number;
  availabilityStatus: HubAvailabilityStatus;
  pickupInstructions?: string;
  pickupScheduleWindow?: string;
  createdAt: string;
  updatedAt: string;
}

export type ServiceTypeOption =
  | 'Physical Biomass Aggregation'
  | 'Biomass Handling'
  | 'Transportation Coordination'
  | 'Temporary Biomass Storage';

export type ServiceCoordinationStatus =
  | 'AWAITING_BUYER_APPROVAL'
  | 'CONFIRMED'
  | 'FOR_COORDINATION'
  | 'SCHEDULED'
  | 'IN_PROGRESS'
  | 'READY_FOR_PICKUP_OR_DELIVERY'
  | 'COMPLETED'
  | 'CANCELLED';

export type QuotationStatus =
  | 'SENT'
  | 'ACCEPTED'
  | 'CHANGES_REQUESTED'
  | 'DECLINED';

export interface AdditionalServiceCharge {
  id: string;
  serviceName: string;
  justification: string;
  quantity: number;
  calculationBasis: string;
  unitPrice: number;
  totalAmount: number;
  buyerApproved?: boolean;
  approvedAt?: string;
}

export type ServicePaymentStatus = 'UNPAID' | 'PAID';

export interface ServiceQuotation {
  id: string;
  inquiryId: string;
  recordId: string;
  buyerId: string;
  buyerName: string;
  buyerOrganization: string;
  biomassType: string;
  biomassSources: string;
  agreedQuantity: number;
  unit: string;
  quantityKg: number;
  // Revenue Stream #1: Physical Biomass Aggregation, Handling, and Storage
  includeAggregationHandling: boolean;
  aggregationHandlingRatePerKg: number; // ₱0.20 / kg (₱1 per 5 kg)
  aggregationHandlingFee: number;
  includeStorage: boolean;
  storageDays?: number;
  storageRatePerMtPerDay?: number; // ₱20 / MT / day default or selected hub rate
  storageLocation?: string;
  storageServiceFee: number;
  warehouseRentalPassThrough: number;
  selectedHubId?: string;
  selectedHubName?: string;
  selectedHubAddress?: string;
  receivingMethod?: ReceivingMethod;
  deliveryBarangayCity?: string;
  deliveryDestination?: string;
  preferredDeliveryDate?: string;
  pickupInstructions?: string;
  // Key Activity / Pass-Through Transportation Quote (never fixed/invented rate)
  includeTransportation: boolean;
  transportationArrangement?: string;
  collectionTransportCost?: number;
  collectionTransportNote?: string;
  finalDeliveryCost?: number;
  finalDeliveryNote?: string;
  transportationCost: number;
  // Structured buyer-approved additional services (never vague default charges)
  additionalServices?: AdditionalServiceCharge[];
  otherServiceCosts: number;
  otherServiceDescription?: string;
  totalServiceCharges: number;
  quotationDate: string;
  validUntil: string;
  serviceSchedule: string;
  termsAndNotes: string;
  status: QuotationStatus;
  buyerResponseNote?: string;
  respondedAt?: string;
  linkedServiceId?: string;
  preparedBy: string;
  isSyntheticTestData?: boolean;
  datasetBatchId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceCoordinationRecord {
  id: string;
  buyerId?: string;
  buyerOrganization: string;
  buyerName?: string;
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
  // Resource & Partner Coordination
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
  // Collection Transportation leg (multiple suppliers -> selected hub)
  collectionTransportCost?: number;
  collectionVehicle?: string;
  collectionTrips?: number;
  collectionSequence?: string;
  collectionProvider?: string;
  // Final Delivery leg (selected hub -> buyer destination, Option B only)
  finalDeliveryCost?: number;
  deliveryVehicle?: string;
  deliveryTrips?: number;
  sourceCollectionBreakdown?: Array<{
    sourceName: string;
    location: string;
    quantityCollected: number;
    unit: string;
  }>;
  coordinationNotes?: string;
  // Customer-facing Price Breakdown (synced between Cooperative and Buyer)
  biomassPurchasePrice?: number;
  agreedServiceFee: number;
  aggregationHandlingFee?: number;
  storageServiceFee?: number;
  transportationQuotation?: number;
  additionalServices?: AdditionalServiceCharge[];
  otherAgreedCharges?: number;
  // Offline Payment Recording (no online payment processing)
  paymentStatus?: ServicePaymentStatus;
  paymentReference?: string;
  paymentDate?: string;
  paymentMethodNote?: string;
  paymentRecordedBy?: string;
  officialReceiptAuthorized?: boolean;
  // Buyer approval response tracking
  buyerResponseNote?: string;
  buyerRespondedAt?: string;
  // Internal Expense Recording (Strictly Private to Cooperative; stripped for Buyer)
  warehouseRentalExpense: number;
  storageCoordinationExpense?: number;
  equipmentRentalExpense: number;
  transportationExpense: number;
  laborHandlingExpense: number;
  otherExpenses: number;
  paymentArrangementNote?: string;
  status: ServiceCoordinationStatus;
  createdAt: string;
  updatedAt: string;
  isSyntheticTestData?: boolean;
  datasetBatchId?: string;
  isDemo?: boolean;
}

export type ReportRequestStatus =
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'NEEDS_CLARIFICATION'
  | 'QUOTED'
  | 'IN_PREPARATION'
  | 'READY_FOR_RELEASE'
  | 'READY'
  | 'RELEASED'
  | 'CLOSED';

export interface PreparedReportData {
  title: string;
  executiveSummary: string;
  assessmentSummary?: string;
  seasonalNote?: string;
  assumptionsNote?: string;
  includeGisMap?: boolean;
  includeSeasonalAnalysis?: boolean;
  includeSupplyMatching?: boolean;
  includeConcentrationAnalysis?: boolean;
  includedSections: string[];
  includedRecordIds: string[];
  snapshotRecords?: BiomassRecord[];
  limitationsNote: string;
  generatedAt: string;
  preparedBy: string;
}

export interface ReportCommunicationEntry {
  id: string;
  actorName: string;
  actorRole: 'BUYER' | 'LGU' | 'COORDINATOR';
  note: string;
  statusAtTime: ReportRequestStatus;
  createdAt: string;
}

export interface ReportRequest {
  id: string;
  buyerId: string;
  buyerName: string;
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
  reportPackage?:
    | 'BIOMASS_AVAILABILITY_PROFILE'
    | 'SEASONAL_SUPPLY_ANALYSIS'
    | 'PROJECT_AREA_ASSESSMENT'
    | 'INSTITUTIONAL_LGU';
  packageBasePrice?: number;
  hasOutOfScopeRequest?: boolean;
  extraScopeFee?: number;
  status: ReportRequestStatus;
  cooperativeNotes?: string;
  pricingBasis?: string;
  proposedFeeNote?: string;
  agreedFeeAmount?: number;
  buyerQuotationResponse?: 'ACCEPTED' | 'CHANGES_REQUESTED' | 'DECLINED';
  buyerQuotationNote?: string;
  buyerRespondedAt?: string;
  communicationLog?: ReportCommunicationEntry[];
  // Strictly Coordinator-internal preparation expense (never returned to Buyer/LGU)
  reportPreparationExpense?: number;
  preparedReport?: PreparedReportData;
  isDemo?: boolean;
  isSyntheticTestData?: boolean;
  datasetBatchId?: string;
  createdAt: string;
  updatedAt: string;
}

export type FeedbackCategory =
  | 'Possible Incorrect Information'
  | 'Outdated Biomass Availability'
  | 'Missing Biomass Source'
  | 'Location Information Concern'
  | 'Other Institutional Observation';

export type FeedbackStatus = 'SUBMITTED' | 'UNDER_REVIEW' | 'RESPONDED' | 'CLOSED';

export interface InstitutionalFeedbackMessage {
  id: string;
  feedbackId: string;
  senderId: string;
  senderName: string;
  senderRole: 'LGU' | 'COORDINATOR';
  body: string;
  createdAt: string;
}

export interface InstitutionalFeedback {
  id: string;
  lguUserId: string;
  lguUserName: string;
  lguOrganization: string;
  relatedRecordId?: string;
  relatedBiomassType?: string;
  relatedLocation?: string;
  category: FeedbackCategory;
  subject: string;
  observation: string;
  status: FeedbackStatus;
  cooperativeResponse?: string;
  messages: InstitutionalFeedbackMessage[];
  createdAt: string;
  updatedAt: string;
  isSyntheticTestData?: boolean;
  datasetBatchId?: string;
  isDemo?: boolean;
}

export type ReferenceCategory =
  | 'BIOMASS_TYPE'
  | 'SOURCE_TYPE'
  | 'UNIT'
  | 'BARANGAY'
  | 'CONDITION'
  | 'STORAGE_SETUP'
  | 'AVAILABILITY_CLASS';

export interface ReferenceDataItem {
  id: string;
  category: ReferenceCategory;
  label: string;
  description?: string;
  isActive: boolean;
  systemLocked?: boolean;
  usageCount?: number;
  isSyntheticTestData?: boolean;
  datasetBatchId?: string;
  createdAt: string;
  updatedAt: string;
}

export type AuditActionType =
  | 'LOGIN'
  | 'LOGIN_FAILED'
  | 'LOGOUT'
  | 'USER_CREATED'
  | 'USER_UPDATED'
  | 'ROLE_ASSIGNED'
  | 'ACCOUNT_ACTIVATED'
  | 'ACCOUNT_DEACTIVATED'
  | 'REFERENCE_DATA_ADDED'
  | 'REFERENCE_DATA_UPDATED'
  | 'REFERENCE_DATA_ACTIVATED'
  | 'REFERENCE_DATA_DEACTIVATED'
  | 'UNAUTHORIZED_ACTION';

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole | 'SYSTEM';
  action: AuditActionType;
  entityType: string;
  entityRef: string;
  details: string;
  isSyntheticTestData?: boolean;
  datasetBatchId?: string;
  createdAt: string;
}

export interface AdminNotification {
  id: string;
  type: 'REGISTRATION' | 'STATUS_CHANGE' | 'ROLE_CHANGE' | 'SECURITY_ALERT';
  title: string;
  message: string;
  relatedRef?: string;
  isRead: boolean;
  isSyntheticTestData?: boolean;
  datasetBatchId?: string;
  createdAt: string;
}

export type SeasonClassification = 'Dry Season' | 'Wet Season';

export interface HistoricalBiomassObservation {
  id: string;
  observationMonth: string; // YYYY-MM
  monthLabel: string; // e.g. Dec 2025
  season: SeasonClassification;
  sourceId: string;
  sourceName: string;
  sourceType: SourceCategory;
  barangay: string;
  biomassType: string;
  observedReportedMT: number;
  observedAvailableMT: number;
  observedInternalUseMT: number;
  observationNotes?: string;
  isHistoricalObservation: true;
  isSyntheticTestData?: boolean;
  datasetBatchId?: string;
  createdAt: string;
}

export interface AdminOverviewData {
  metrics: {
    totalUsers: number;
    activeUsers: number;
    inactiveUsers: number;
    totalBiomassRecords: number;
    totalInquiries: number;
    totalCustomReports: number;
    totalInstitutionalFeedbacks: number;
    validatedBiomassRecords: number;
  };
  usersByRole: Array<{
    role: UserRole;
    label: string;
    total: number;
    active: number;
    inactive: number;
  }>;
  recentRegistrations: SafeUser[];
  recentAuditLogs: AuditLogEntry[];
  notifications: AdminNotification[];
  lastDataUpdateAt: string;
}

export interface StoreState {
  users: UserAccount[];
  sources: ContributorSource[];
  hubs?: BiomassHub[];
  records: BiomassRecord[];
  inquiries: Inquiry[];
  quotations: ServiceQuotation[];
  services: ServiceCoordinationRecord[];
  reportRequests: ReportRequest[];
  feedbacks: InstitutionalFeedback[];
  referenceData: ReferenceDataItem[];
  auditLogs: AuditLogEntry[];
  adminNotifications: AdminNotification[];
  historicalObservations?: HistoricalBiomassObservation[];
  nextRecordNumber: number;
  nextGroupNumber: number;
  nextHubNumber?: number;
  nextInquiryNumber: number;
  nextQuotationNumber: number;
  nextServiceNumber: number;
  nextReportNumber: number;
  nextFeedbackNumber: number;
  nextRefNumber: number;
  nextAuditNumber: number;
  nextNotificationNumber: number;
}
