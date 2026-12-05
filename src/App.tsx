import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { AuthScreen } from './components/AuthScreen';
import type { BuyerNavPage } from './components/BuyerShell';
import { api } from './lib/api';

const BuyerShell = lazy(() =>
  import('./components/BuyerShell').then((m) => ({ default: m.BuyerShell }))
);
const BuyerDashboard = lazy(() =>
  import('./components/buyer/BuyerDashboard').then((m) => ({ default: m.BuyerDashboard }))
);
const ExploreBiomass = lazy(() =>
  import('./components/buyer/ExploreBiomass').then((m) => ({ default: m.ExploreBiomass }))
);
const BiomassDetails = lazy(() =>
  import('./components/buyer/BiomassDetails').then((m) => ({ default: m.BiomassDetails }))
);
const SubmitInquiryForm = lazy(() =>
  import('./components/buyer/SubmitInquiryForm').then((m) => ({ default: m.SubmitInquiryForm }))
);
const MyInquiries = lazy(() =>
  import('./components/buyer/MyInquiries').then((m) => ({ default: m.MyInquiries }))
);
const BuyerServiceOrders = lazy(() =>
  import('./components/buyer/BuyerServiceOrders').then((m) => ({ default: m.BuyerServiceOrders }))
);
const BiomassMap = lazy(() =>
  import('./components/buyer/BiomassMap').then((m) => ({ default: m.BiomassMap }))
);
const CustomizedReportRequest = lazy(() =>
  import('./components/buyer/CustomizedReportRequest').then((m) => ({
    default: m.CustomizedReportRequest,
  }))
);
const MyReports = lazy(() =>
  import('./components/buyer/MyReports').then((m) => ({ default: m.MyReports }))
);
const BuyerProfile = lazy(() =>
  import('./components/buyer/BuyerProfile').then((m) => ({ default: m.BuyerProfile }))
);
const CooperativePortal = lazy(() =>
  import('./components/cooperative/CooperativePortal').then((m) => ({
    default: m.CooperativePortal,
  }))
);
const LguPortal = lazy(() =>
  import('./components/lgu/LguPortal').then((m) => ({ default: m.LguPortal }))
);
const AdminPortal = lazy(() =>
  import('./components/admin/AdminPortal').then((m) => ({ default: m.AdminPortal }))
);
import { calculateSupplierSubtotal, getRecordPricePerKg, toKilograms, toMetricTons } from './lib/format';
import type { SupplyMatchResult } from './lib/supplyMatching';
import type {
  BiomassHub,
  BiomassRecord,
  Inquiry,
  ReportRequest,
  SafeUser,
  ServiceCoordinationRecord,
  ServiceQuotation,
} from './types/agricycle';

const SESSION_KEY = 'agricycle_session_user_v1';

const PAGE_HEADERS: Record<BuyerNavPage, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Buyer Dashboard',
    subtitle: 'Overview of verified biomass supply and your active coordination inquiries',
  },
  explore: {
    title: 'Explore Biomass',
    subtitle: 'Discover validated agricultural biomass listings available for buyer inquiry',
  },
  details: {
    title: 'Biomass Listing Details',
    subtitle: 'Verified supply quantities, storage condition, and general source location',
  },
  'submit-inquiry': {
    title: 'Submit Biomass Inquiry',
    subtitle: 'Coordinate biomass requirements and preferred pickup schedule with the cooperative',
  },
  map: {
    title: 'Biomass Map',
    subtitle: 'Geographic distribution of verified biomass sources across Butuan City',
  },
  inquiries: {
    title: 'My Inquiries',
    subtitle: 'Communicate with the cooperative coordinator and track your inquiry status',
  },
  'service-orders': {
    title: 'Biomass Service Orders',
    subtitle: 'Review requested services, collection schedules, and customer price breakdowns',
  },
  'request-report': {
    title: 'Request a Customized Report',
    subtitle: 'Commission a tailored biomass availability and supply assessment report',
  },
  'my-reports': {
    title: 'My Report Requests',
    subtitle: 'Track assessment reviews, cooperative notes, and service fee arrangements',
  },
  profile: {
    title: 'My Profile',
    subtitle: 'Manage your institutional buyer contact and organization information',
  },
};

export default function App() {
  const [user, setUser] = useState<SafeUser | null>(() => {
    try {
      const saved = sessionStorage.getItem(SESSION_KEY);
      return saved ? (JSON.parse(saved) as SafeUser) : null;
    } catch {
      return null;
    }
  });

  const [activePage, setActivePage] = useState<BuyerNavPage>('dashboard');
  const [records, setRecords] = useState<BiomassRecord[]>([]);
  const [hubs, setHubs] = useState<BiomassHub[]>([]);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [quotations, setQuotations] = useState<ServiceQuotation[]>([]);
  const [services, setServices] = useState<ServiceCoordinationRecord[]>([]);
  const [reports, setReports] = useState<ReportRequest[]>([]);
  const [loadingBuyerData, setLoadingBuyerData] = useState(false);

  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [selectedInitialQty, setSelectedInitialQty] = useState<string | null>(null);
  const [selectedMapRecordId, setSelectedMapRecordId] = useState<string | null>(null);
  const [selectedInquiryId, setSelectedInquiryId] = useState<string | null>(null);
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null);
  const [combinedDraft, setCombinedDraft] = useState<SupplyMatchResult | null>(null);

  const loadBuyerWorkspace = useCallback(async (buyerUser: SafeUser) => {
    setLoadingBuyerData(true);
    try {
      const [bioRes, hubRes, inqRes, quoRes, srvRes, rptRes] = await Promise.all([
        api.getBiomassRecords('BUYER'),
        api.getHubs().catch(() => ({ hubs: [] })),
        api.getBuyerInquiries(buyerUser.id),
        api.getBuyerQuotations(buyerUser.id),
        api.getBuyerServices(buyerUser.id),
        api.getBuyerReports(buyerUser.id),
      ]);
      setRecords(bioRes.records);
      setHubs(hubRes.hubs);
      setInquiries(inqRes.inquiries);
      setQuotations(quoRes.quotations);
      setServices(srvRes.services);
      setReports(rptRes.reports);
    } catch (err) {
      console.error('Failed to load buyer data:', err);
    } finally {
      setLoadingBuyerData(false);
    }
  }, []);

  useEffect(() => {
    if (user && user.role === 'BUYER') {
      loadBuyerWorkspace(user);
    }
  }, [user, loadBuyerWorkspace]);

  const handleAuthenticated = (loggedInUser: SafeUser) => {
    setUser(loggedInUser);
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(loggedInUser));
    } catch {
      // ignore storage failure
    }
    setActivePage('dashboard');
    setSelectedRecordId(null);
    setSelectedInquiryId(null);
    setSelectedServiceId(null);
  };

  const handleSignOut = () => {
    const activeUserId = user?.id;
    if (activeUserId) {
      api.logout(activeUserId).catch(() => {
        // ignore logout tracking failure
      });
    }
    setUser(null);
    setRecords([]);
    setInquiries([]);
    setQuotations([]);
    setServices([]);
    setReports([]);
    setSelectedServiceId(null);
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
  };

  const handleResetDemo = async () => {
    await api.resetDemoData();
    if (user && user.role === 'BUYER') {
      await loadBuyerWorkspace(user);
      setSelectedInquiryId(null);
      setSelectedServiceId(null);
      setActivePage('dashboard');
    }
  };

  if (!user) {
    return <AuthScreen onAuthenticated={handleAuthenticated} />;
  }

  const portalFallback = (
    <div className="min-h-screen bg-[#F7F5EF] flex items-center justify-center p-6">
      <div className="bg-white border border-[#E8E4DC] rounded-2xl px-6 py-4 text-sm text-[#69756F]">
        Loading portal workspace...
      </div>
    </div>
  );

  if (user.role === 'COORDINATOR') {
    return (
      <Suspense fallback={portalFallback}>
        <CooperativePortal
          user={user}
          onUserUpdated={(updatedUser) => {
            setUser(updatedUser);
            try {
              sessionStorage.setItem(SESSION_KEY, JSON.stringify(updatedUser));
            } catch {
              // ignore
            }
          }}
          onSignOut={handleSignOut}
        />
      </Suspense>
    );
  }

  if (user.role === 'LGU') {
    return (
      <Suspense fallback={portalFallback}>
        <LguPortal
          user={user}
          onUserUpdated={(updatedUser) => {
            setUser(updatedUser);
            try {
              sessionStorage.setItem(SESSION_KEY, JSON.stringify(updatedUser));
            } catch {
              // ignore
            }
          }}
          onSignOut={handleSignOut}
        />
      </Suspense>
    );
  }

  if (user.role === 'ADMIN') {
    return (
      <Suspense fallback={portalFallback}>
        <AdminPortal
          user={user}
          onUserUpdated={(updatedUser) => {
            setUser(updatedUser);
            try {
              sessionStorage.setItem(SESSION_KEY, JSON.stringify(updatedUser));
            } catch {
              // ignore
            }
          }}
          onSignOut={handleSignOut}
        />
      </Suspense>
    );
  }

  const selectedRecord =
    records.find((r) => r.id === selectedRecordId) ?? records[0] ?? null;

  const activeInquiriesCount = inquiries.filter(
    (inq) => inq.status === 'SUBMITTED' || inq.status === 'ACCEPTED' || inq.status === 'RESPONDED'
  ).length;

  const activeServiceOrdersCount = services.filter(
    (srv) =>
      srv.status === 'AWAITING_BUYER_APPROVAL' ||
      srv.status === 'FOR_COORDINATION' ||
      srv.status === 'CONFIRMED' ||
      srv.status === 'SCHEDULED' ||
      srv.status === 'IN_PROGRESS' ||
      srv.status === 'READY_FOR_PICKUP_OR_DELIVERY'
  ).length;

  const headerInfo = PAGE_HEADERS[activePage];

  return (
    <Suspense fallback={portalFallback}>
      <BuyerShell
        user={user}
        activePage={activePage}
        activeInquiriesCount={activeInquiriesCount}
        serviceOrdersCount={activeServiceOrdersCount}
        reportsCount={reports.length}
        pageTitle={headerInfo.title}
        pageSubtitle={headerInfo.subtitle}
        onNavigate={(page) => setActivePage(page)}
        onSignOut={handleSignOut}
        onResetDemo={handleResetDemo}
      >
        <Suspense
          fallback={
            <div className="bg-white border border-[#E1E8E2] rounded-2xl p-8 text-sm text-[#647067]">
              Loading view...
            </div>
          }
        >
          {loadingBuyerData && records.length === 0 ? (
            <div className="bg-white border border-[#E1E8E2] rounded-2xl p-8 text-sm text-[#647067]">
              Loading buyer workspace...
            </div>
          ) : activePage === 'dashboard' ? (
        <BuyerDashboard
          user={user}
          records={records}
          inquiries={inquiries}
          reports={reports}
          onNavigate={setActivePage}
          onSelectInquiry={(inqId) => {
            setSelectedInquiryId(inqId);
            setActivePage('inquiries');
          }}
        />
      ) : activePage === 'explore' ? (
        <ExploreBiomass
          records={records}
          onViewDetails={(record) => {
            setCombinedDraft(null);
            setSelectedInitialQty(null);
            setSelectedRecordId(record.id);
            setActivePage('details');
          }}
          onStartCombinedInquiry={(matchResult) => {
            setCombinedDraft(matchResult);
            setSelectedInitialQty(null);
            setSelectedRecordId(matchResult.allocations[0]?.record.id ?? null);
            setActivePage('submit-inquiry');
          }}
          onSendSourcingAssistance={(criteria, fallback) => {
            const allocKg = fallback
              ? toKilograms(criteria.requiredQuantity, criteria.requiredUnit)
              : 0;
            const allocMt = fallback
              ? toMetricTons(criteria.requiredQuantity, criteria.requiredUnit)
              : 0;
            const pricePerKg = fallback ? getRecordPricePerKg(fallback) : 0;
            const subtotal = fallback
              ? calculateSupplierSubtotal(
                  criteria.requiredQuantity,
                  criteria.requiredUnit,
                  fallback.supplierPriceAmount,
                  fallback.supplierPriceUnit,
                  fallback.biomassType
                )
              : 0;
            setCombinedDraft({
              criteria,
              requestedKg: allocKg,
              requestedMt: allocMt,
              totalCompatibleAvailableKg: 0,
              totalCompatibleAvailableMt: 0,
              gapKg: 0,
              gapMt: 0,
              isSufficient: false,
              allocations: fallback
                ? [
                    {
                      record: fallback,
                      allocatedQuantityInRecordUnit: criteria.requiredQuantity,
                      allocatedKg: allocKg,
                      allocatedMt: allocMt,
                      pricePerKg,
                      supplierSubtotal: subtotal,
                      availabilityWindow: 'Flexible',
                      matchesPreferredArea: true,
                    },
                  ]
                : [],
              excludedRecords: [],
              confirmedPriceSubtotal: subtotal,
              awaitingPriceCount: 0,
              estimatedHandlingFee: 0,
            });
            setSelectedInitialQty(null);
            if (fallback) setSelectedRecordId(fallback.id);
            setActivePage('submit-inquiry');
          }}
        />
      ) : activePage === 'details' && selectedRecord ? (
        <BiomassDetails
          record={selectedRecord}
          onBack={() => setActivePage('explore')}
          onSendInquiry={(record, initialQty) => {
            setCombinedDraft(null);
            setSelectedRecordId(record.id);
            setSelectedInitialQty(initialQty ? String(initialQty) : null);
            setActivePage('submit-inquiry');
          }}
          onViewOnMap={(record) => {
            setSelectedMapRecordId(record.id);
            setActivePage('map');
          }}
        />
      ) : activePage === 'submit-inquiry' && (selectedRecord || combinedDraft) ? (
        <SubmitInquiryForm
          user={user}
          record={selectedRecord ?? records[0]}
          hubs={hubs}
          initialQuantity={selectedInitialQty}
          combinedDraft={combinedDraft}
          onCancel={() => {
            setCombinedDraft(null);
            setSelectedInitialQty(null);
            setActivePage(combinedDraft ? 'explore' : 'details');
          }}
          onSubmitted={(newInquiry) => {
            setInquiries((prev) => [newInquiry, ...prev]);
            setSelectedInquiryId(newInquiry.id);
            setCombinedDraft(null);
            setSelectedInitialQty(null);
          }}
          onGoToInquiries={(inqId) => {
            setSelectedInquiryId(inqId);
            setActivePage('inquiries');
          }}
          onExploreMore={() => {
            setCombinedDraft(null);
            setSelectedInitialQty(null);
            setActivePage('explore');
          }}
        />
      ) : activePage === 'map' ? (
        <BiomassMap
          records={records}
          initialSelectedId={selectedMapRecordId}
          onViewDetails={(record) => {
            setCombinedDraft(null);
            setSelectedInitialQty(null);
            setSelectedRecordId(record.id);
            setActivePage('details');
          }}
          onSendInquiry={(record) => {
            setCombinedDraft(null);
            setSelectedInitialQty(null);
            setSelectedRecordId(record.id);
            setActivePage('submit-inquiry');
          }}
        />
      ) : activePage === 'inquiries' ? (
        <MyInquiries
          user={user}
          inquiries={inquiries}
          quotations={quotations}
          services={services}
          selectedInquiryId={selectedInquiryId}
          onSelectInquiry={setSelectedInquiryId}
          onInquiryUpdated={(updated) => {
            setInquiries((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
          }}
          onQuotationResponded={(updatedQuo, updatedInq) => {
            setQuotations((prev) => prev.map((q) => (q.id === updatedQuo.id ? updatedQuo : q)));
            if (updatedInq) {
              setInquiries((prev) => prev.map((i) => (i.id === updatedInq.id ? updatedInq : i)));
            }
            api
              .getBuyerServices(user.id)
              .then((res) => setServices(res.services))
              .catch(() => {});
          }}
          onViewServiceOrder={(serviceId) => {
            setSelectedServiceId(serviceId);
            setActivePage('service-orders');
          }}
          onExploreBiomass={() => setActivePage('explore')}
        />
      ) : activePage === 'service-orders' ? (
        <BuyerServiceOrders
          user={user}
          services={services}
          selectedServiceId={selectedServiceId}
          onSelectService={setSelectedServiceId}
          onServiceUpdated={(updated) => {
            setServices((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
            Promise.all([
              api.getBuyerQuotations(user.id),
              api.getBuyerInquiries(user.id),
            ])
              .then(([qRes, iRes]) => {
                setQuotations(qRes.quotations);
                setInquiries(iRes.inquiries);
              })
              .catch(() => {});
          }}
          onExploreBiomass={() => setActivePage('explore')}
        />
      ) : activePage === 'request-report' ? (
        <CustomizedReportRequest
          user={user}
          onSubmitted={(newReport) => {
            setReports((prev) => [newReport, ...prev]);
          }}
          onViewMyReports={() => setActivePage('my-reports')}
        />
      ) : activePage === 'my-reports' ? (
        <MyReports
          user={user}
          reports={reports}
          records={records}
          onRequestNew={() => setActivePage('request-report')}
          onReportUpdated={(updated) => {
            setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
          }}
        />
      ) : activePage === 'profile' ? (
        <BuyerProfile
          user={user}
          onUpdated={(updatedUser) => {
            setUser(updatedUser);
            try {
              sessionStorage.setItem(SESSION_KEY, JSON.stringify(updatedUser));
            } catch {
              // ignore
            }
          }}
        />
          ) : (
            <ExploreBiomass
              records={records}
              onViewDetails={(record) => {
                setSelectedRecordId(record.id);
                setActivePage('details');
              }}
            />
          )}
        </Suspense>
      </BuyerShell>
    </Suspense>
  );
}
