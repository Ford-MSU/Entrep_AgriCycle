import { useCallback, useEffect, useState } from 'react';
import { CooperativeShell, type CoopNavPage } from './CooperativeShell';
import { CooperativeDashboard } from './CooperativeDashboard';
import { SourcesAndRecordsList, CoopRecordDetails } from './SourcesAndRecords';
import { AddBiomassRecordWizard } from './AddBiomassRecordWizard';
import { AggregationHubs } from './AggregationHubs';
import { CoopBiomassMap } from './CoopBiomassMap';
import { ManageInquiries } from './ManageInquiries';
import { ServiceCoordination } from './ServiceCoordination';
import { CustomReportRequests } from './CustomReportRequests';
import { ReportsAndMonitoring } from './ReportsAndMonitoring';
import { CooperativeProfile } from './CooperativeProfile';
import { LguFeedbackReviewPanel } from './LguFeedbackReviewPanel';
import { api } from '../../lib/api';
import type {
  BiomassHub,
  BiomassRecord,
  ContributorSource,
  HistoricalBiomassObservation,
  Inquiry,
  InstitutionalFeedback,
  ReportRequest,
  SafeUser,
  ServiceCoordinationRecord,
  ServiceQuotation,
} from '../../types/agricycle';

interface CooperativePortalProps {
  user: SafeUser;
  onUserUpdated: (updated: SafeUser) => void;
  onSignOut: () => void;
}

const COOP_PAGE_HEADERS: Record<CoopNavPage, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Cooperative Hub Dashboard',
    subtitle: 'Central operations overview of biomass supply, validation queue, and buyer coordination',
  },
  records: {
    title: 'Sources & Biomass Records',
    subtitle: 'Manage contributor profiles, track available vs internal volumes, and validate supply records',
  },
  'add-record': {
    title: 'Add New Biomass Record',
    subtitle: 'Guided 4-step workflow to record biomass availability and contributor details',
  },
  'record-details': {
    title: 'Biomass Record Inspection & Validation',
    subtitle: 'Review quantities, storage setup, validation workflow decision, and audit history',
  },
  hubs: {
    title: 'Aggregation Hubs',
    subtitle: 'Digital information-level consolidation of compatible verified contributor records',
  },
  map: {
    title: 'Cooperative Biomass Map',
    subtitle: 'GIS view of verified, pending, and aggregation biomass locations across Butuan City',
  },
  inquiries: {
    title: 'Manage Buyer Inquiries',
    subtitle: 'Verify matching stock, coordinate directly with institutional buyers, and schedule services',
  },
  services: {
    title: 'Biomass Service Orders',
    subtitle: 'Manage buyer service orders, schedules, customer pricing, and private hub expenses',
  },
  'custom-reports': {
    title: 'Custom Report Requests',
    subtitle: 'Prepare customized biomass availability & supply assessment reports from live records',
  },
  'lgu-feedback': {
    title: 'LGU Institutional Feedback',
    subtitle: 'Review observations and coordination messages from Local Government Unit partners',
  },
  monitoring: {
    title: 'Reports & Operational Monitoring',
    subtitle: 'Live operational breakdown across biomass supply, validation, inquiries, geography, and revenue',
  },
  profile: {
    title: 'Coordinator & Hub Profile',
    subtitle: 'Manage cooperative coordinator account and hub operational details',
  },
};

export function CooperativePortal({
  user,
  onUserUpdated,
  onSignOut,
}: CooperativePortalProps) {
  const [activePage, setActivePage] = useState<CoopNavPage>('dashboard');
  const [sources, setSources] = useState<ContributorSource[]>([]);
  const [hubs, setHubs] = useState<BiomassHub[]>([]);
  const [records, setRecords] = useState<BiomassRecord[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [quotations, setQuotations] = useState<ServiceQuotation[]>([]);
  const [services, setServices] = useState<ServiceCoordinationRecord[]>([]);
  const [reports, setReports] = useState<ReportRequest[]>([]);
  const [feedbacks, setFeedbacks] = useState<InstitutionalFeedback[]>([]);
  const [historicalObservations, setHistoricalObservations] = useState<HistoricalBiomassObservation[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [selectedMapRecordId, setSelectedMapRecordId] = useState<string | null>(null);
  const [selectedInquiryId, setSelectedInquiryId] = useState<string | null>(null);
  const [prefillInquiryForService, setPrefillInquiryForService] = useState<Inquiry | null>(null);
  const [prefillQuotationForService, setPrefillQuotationForService] =
    useState<ServiceQuotation | null>(null);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const [srcRes, hubRes, recRes, inqRes, quoRes, srvRes, rptRes, fbRes, histRes] = await Promise.all([
        api.getSources(),
        api.getHubs().catch(() => ({ hubs: [] })),
        api.getBiomassRecords('COORDINATOR'),
        api.getCoordinatorInquiries(),
        api.getCoordinatorQuotations(user.id),
        api.getCoordinatorServices(user.id),
        api.getCoordinatorReports(),
        api.getFeedbacks(user.id),
        api.getHistoricalObservations().catch(() => ({ observations: [] })),
      ]);
      setSources(srcRes.sources);
      setHubs(hubRes.hubs);
      setRecords(recRes.records);
      setInquiries(inqRes.inquiries);
      setQuotations(quoRes.quotations);
      setServices(srvRes.services);
      setReports(rptRes.reports);
      setFeedbacks(fbRes.feedbacks);
      setHistoricalObservations(histRes.observations);
    } catch (err) {
      console.error('Failed to load cooperative workspace:', err);
    } finally {
      setLoading(false);
    }
  }, [user.id]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const pendingValidationCount = records.filter(
    (r) => r.status === 'SUBMITTED' || r.status === 'UNDER_REVIEW'
  ).length;
  const pendingInquiriesCount = inquiries.filter((i) => i.status === 'SUBMITTED').length;
  const activeServicesCount = services.filter(
    (s) =>
      s.status === 'AWAITING_BUYER_APPROVAL' ||
      s.status === 'FOR_COORDINATION' ||
      s.status === 'CONFIRMED' ||
      s.status === 'SCHEDULED' ||
      s.status === 'IN_PROGRESS' ||
      s.status === 'READY_FOR_PICKUP_OR_DELIVERY'
  ).length;
  const pendingReportsCount = reports.filter(
    (r) =>
      r.status === 'SUBMITTED' ||
      r.status === 'UNDER_REVIEW' ||
      r.status === 'IN_PREPARATION'
  ).length;
  const pendingFeedbackCount = feedbacks.filter(
    (f) => f.status === 'SUBMITTED' || f.status === 'UNDER_REVIEW'
  ).length;

  const selectedRecord =
    records.find((r) => r.id === selectedRecordId) ??
    records.find((r) => !r.isAggregationGroup) ??
    null;

  const headerInfo = COOP_PAGE_HEADERS[activePage];

  return (
    <CooperativeShell
      user={user}
      activePage={activePage}
      pendingValidationCount={pendingValidationCount}
      pendingInquiriesCount={pendingInquiriesCount}
      activeServicesCount={activeServicesCount}
      pendingReportsCount={pendingReportsCount}
      pendingFeedbackCount={pendingFeedbackCount}
      pageTitle={headerInfo.title}
      pageSubtitle={headerInfo.subtitle}
      onNavigate={(page) => {
        if (page !== 'services') {
          setPrefillInquiryForService(null);
          setPrefillQuotationForService(null);
        }
        setActivePage(page);
      }}
      onSignOut={onSignOut}
    >
      {loading && records.length === 0 ? (
        <div className="bg-white border border-[#E1E8E2] rounded-2xl p-8 text-sm text-[#647067]">
          Loading cooperative hub workspace...
        </div>
      ) : activePage === 'dashboard' ? (
        <CooperativeDashboard
          records={records}
          inquiries={inquiries}
          services={services}
          reports={reports}
          onNavigate={setActivePage}
          onOpenRecord={(recordId) => {
            setSelectedRecordId(recordId);
            setActivePage('record-details');
          }}
          onOpenInquiry={(inquiryId) => {
            setSelectedInquiryId(inquiryId);
            setActivePage('inquiries');
          }}
        />
      ) : activePage === 'records' ? (
        <SourcesAndRecordsList
          records={records}
          onAddNew={() => setActivePage('add-record')}
          onViewRecord={(recordId) => {
            setSelectedRecordId(recordId);
            setActivePage('record-details');
          }}
        />
      ) : activePage === 'add-record' ? (
        <AddBiomassRecordWizard
          user={user}
          sources={sources}
          onSourceAdded={(newSrc) => setSources((prev) => [newSrc, ...prev])}
          onRecordCreated={(newRec) => setRecords((prev) => [newRec, ...prev])}
          onCancel={() => setActivePage('records')}
          onViewCreatedRecord={(recId) => {
            setSelectedRecordId(recId);
            setActivePage('record-details');
          }}
        />
      ) : activePage === 'record-details' && selectedRecord ? (
        <CoopRecordDetails
          user={user}
          record={selectedRecord}
          onBack={() => setActivePage('records')}
          onRecordUpdated={(updated) => {
            setRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
          }}
        />
      ) : activePage === 'hubs' ? (
        <AggregationHubs
          user={user}
          records={records}
          hubs={hubs}
          onHubCreated={(hub) => setHubs((prev) => [...prev, hub])}
          onHubUpdated={(updated) =>
            setHubs((prev) => prev.map((h) => (h.id === updated.id ? updated : h)))
          }
          onGroupCreated={(group) => setRecords((prev) => [group, ...prev])}
          onViewOnMap={(recordId) => {
            setSelectedMapRecordId(recordId);
            setActivePage('map');
          }}
        />
      ) : activePage === 'map' ? (
        <CoopBiomassMap
          records={records}
          initialSelectedId={selectedMapRecordId}
          onViewRecord={(rec) => {
            if (rec.isAggregationGroup) {
              setActivePage('hubs');
            } else {
              setSelectedRecordId(rec.id);
              setActivePage('record-details');
            }
          }}
        />
      ) : activePage === 'inquiries' ? (
        <ManageInquiries
          user={user}
          inquiries={inquiries}
          quotations={quotations}
          records={records}
          hubs={hubs}
          initialSelectedId={selectedInquiryId}
          onInquiryUpdated={(updated) => {
            setInquiries((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
          }}
          onRecordsUpdated={(updatedList) => {
            setRecords((prev) =>
              prev.map((r) => updatedList.find((u) => u.id === r.id) ?? r)
            );
          }}
          onQuotationCreated={(quo) => {
            setQuotations((prev) => [quo, ...prev]);
          }}
          onQuotationUpdated={(updated) => {
            setQuotations((prev) => prev.map((q) => (q.id === updated.id ? updated : q)));
          }}
          onCreateServiceFromInquiry={(inq) => {
            setPrefillQuotationForService(null);
            setPrefillInquiryForService(inq);
            setActivePage('services');
          }}
          onCreateServiceFromQuotation={(quo) => {
            setPrefillInquiryForService(null);
            setPrefillQuotationForService(quo);
            setActivePage('services');
          }}
        />
      ) : activePage === 'services' ? (
        <ServiceCoordination
          user={user}
          services={services}
          inquiries={inquiries}
          hubs={hubs}
          prefillInquiry={prefillInquiryForService}
          prefillQuotation={prefillQuotationForService}
          onClearPrefill={() => {
            setPrefillInquiryForService(null);
            setPrefillQuotationForService(null);
          }}
          onServiceCreated={(srv) => {
            setServices((prev) => [srv, ...prev]);
            if (srv.linkedQuotationId) {
              setQuotations((prev) =>
                prev.map((q) =>
                  q.id === srv.linkedQuotationId ? { ...q, linkedServiceId: srv.id } : q
                )
              );
            }
          }}
          onServiceUpdated={(updated) => {
            setServices((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
          }}
        />
      ) : activePage === 'custom-reports' ? (
        <CustomReportRequests
          user={user}
          reports={reports}
          records={records}
          onReportUpdated={(updated) => {
            setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
          }}
        />
      ) : activePage === 'lgu-feedback' ? (
        <LguFeedbackReviewPanel
          user={user}
          feedbacks={feedbacks}
          onFeedbackUpdated={(updated) => {
            setFeedbacks((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
          }}
          onOpenRecord={(recId) => {
            setSelectedRecordId(recId);
            setActivePage('record-details');
          }}
        />
      ) : activePage === 'monitoring' ? (
        <ReportsAndMonitoring
          records={records}
          inquiries={inquiries}
          services={services}
          reports={reports}
          historicalObservations={historicalObservations}
        />
      ) : (
        <CooperativeProfile user={user} onUpdated={onUserUpdated} />
      )}
    </CooperativeShell>
  );
}
