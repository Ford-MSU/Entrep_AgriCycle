import { useCallback, useEffect, useMemo, useState } from 'react';
import { LguShell, type LguNavPage } from './LguShell';
import { LguDashboard } from './LguDashboard';
import { LguBiomassRecordsList, LguRecordDetails } from './LguBiomassRecords';
import { LguAggregationHubs } from './LguAggregationHubs';
import { LguBiomassMap } from './LguBiomassMap';
import { LguReportsAnalytics } from './LguReportsAnalytics';
import { LguFeedbackPage } from './LguFeedbackPage';
import { LguCustomReportRequests } from './LguCustomReportRequests';
import { LguProfile } from './LguProfile';
import { api } from '../../lib/api';
import type {
  BiomassRecord,
  HistoricalBiomassObservation,
  InstitutionalFeedback,
  ReportRequest,
  SafeUser,
} from '../../types/agricycle';

interface LguPortalProps {
  user: SafeUser;
  onUserUpdated: (user: SafeUser) => void;
  onSignOut: () => void;
}

const LGU_HEADERS: Record<LguNavPage, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'LGU Institutional Dashboard',
    subtitle: 'Agricultural biomass availability, distribution, and validation readiness across Butuan City',
  },
  records: {
    title: 'Biomass Records',
    subtitle: 'Read-only view of authorized agricultural biomass records maintained by the Cooperative Hub',
  },
  'record-details': {
    title: 'Biomass Record Details & Institutional Feedback',
    subtitle: 'Inspect verified supply figures and submit institutional observations to the Cooperative',
  },
  hubs: {
    title: 'Aggregation Hubs',
    subtitle: 'Read-only visibility into Cooperative information-level hub consolidations',
  },
  map: {
    title: 'GIS Biomass Map',
    subtitle: 'Spatial distribution of reported biomass sources and hubs across Butuan City',
  },
  analytics: {
    title: 'Reports & Analytics',
    subtitle: 'Biomass supply summary, barangay concentration, data freshness, and institutional PDF export',
  },
  feedback: {
    title: 'Institutional Feedback & Coordination',
    subtitle: 'Submit data quality observations and coordinate planning updates with the Cooperative Hub',
  },
  'custom-reports': {
    title: 'Custom Report Requests',
    subtitle: 'Commission tailored multi-barangay biomass availability studies from the Cooperative Hub',
  },
  profile: {
    title: 'My Profile',
    subtitle: 'Manage your LGU office and institutional planner contact details',
  },
};

export function LguPortal({ user, onUserUpdated, onSignOut }: LguPortalProps) {
  const [activePage, setActivePage] = useState<LguNavPage>('dashboard');
  const [records, setRecords] = useState<BiomassRecord[]>([]);
  const [historicalObservations, setHistoricalObservations] = useState<HistoricalBiomassObservation[]>([]);
  const [feedbacks, setFeedbacks] = useState<InstitutionalFeedback[]>([]);
  const [reports, setReports] = useState<ReportRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [selectedMapRecordId, setSelectedMapRecordId] = useState<string | null>(null);

  const loadLguWorkspace = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [bioRes, fbRes, rptRes, histRes] = await Promise.all([
        api.getBiomassRecords('LGU'),
        api.getFeedbacks(user.id),
        api.getLguReports(user.id),
        api.getHistoricalObservations().catch(() => ({ observations: [] })),
      ]);
      setRecords(bioRes.records);
      setFeedbacks(fbRes.feedbacks);
      setReports(rptRes.reports);
      setHistoricalObservations(histRes.observations);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load LGU institutional workspace.'
      );
    } finally {
      setLoading(false);
    }
  }, [user.id]);

  useEffect(() => {
    loadLguWorkspace();
  }, [loadLguWorkspace]);

  const selectedRecord = useMemo(() => {
    const nonGroup = records.filter((r) => !r.isAggregationGroup && r.status !== 'DRAFT');
    return (
      records.find((r) => r.id === selectedRecordId) ??
      nonGroup[0] ??
      records[0] ??
      null
    );
  }, [records, selectedRecordId]);

  const activeFeedbackCount = useMemo(
    () => feedbacks.filter((f) => f.status !== 'CLOSED').length,
    [feedbacks]
  );

  const openRecordDetails = (recordId: string) => {
    const target = records.find((r) => r.id === recordId);
    if (target?.isAggregationGroup) {
      setActivePage('hubs');
      return;
    }
    setSelectedRecordId(recordId);
    setActivePage('record-details');
  };

  const headerInfo = LGU_HEADERS[activePage];

  return (
    <LguShell
      user={user}
      activePage={activePage}
      activeFeedbackCount={activeFeedbackCount}
      reportsCount={reports.length}
      pageTitle={headerInfo.title}
      pageSubtitle={headerInfo.subtitle}
      onNavigate={(page) => setActivePage(page)}
      onSignOut={onSignOut}
    >
      {loading && records.length === 0 ? (
        <div className="bg-white border border-[#E1E8E2] rounded-2xl p-8 text-sm text-[#647067]">
          Loading LGU institutional workspace...
        </div>
      ) : loadError ? (
        <div className="bg-white border border-red-200 rounded-2xl p-6 text-sm text-red-700 space-y-3">
          <p>{loadError}</p>
          <button
            type="button"
            onClick={loadLguWorkspace}
            className="h-10 px-4 rounded-xl bg-[#245D43] text-white text-xs font-semibold cursor-pointer"
          >
            Retry Loading
          </button>
        </div>
      ) : activePage === 'dashboard' ? (
        <LguDashboard
          records={records}
          onNavigate={setActivePage}
          onOpenRecord={openRecordDetails}
        />
      ) : activePage === 'records' ? (
        <LguBiomassRecordsList
          records={records}
          onViewRecord={openRecordDetails}
        />
      ) : activePage === 'record-details' && selectedRecord ? (
        <LguRecordDetails
          user={user}
          record={selectedRecord}
          relatedFeedbacks={feedbacks.filter((f) => f.relatedRecordId === selectedRecord.id)}
          onBack={() => setActivePage('records')}
          onFeedbackSubmitted={(newFb) => {
            setFeedbacks((prev) => [newFb, ...prev]);
          }}
        />
      ) : activePage === 'hubs' ? (
        <LguAggregationHubs
          records={records}
          onViewOnMap={(recordId) => {
            setSelectedMapRecordId(recordId);
            setActivePage('map');
          }}
        />
      ) : activePage === 'map' ? (
        <LguBiomassMap
          records={records}
          initialSelectedId={selectedMapRecordId}
          onViewRecord={(record) => openRecordDetails(record.id)}
        />
      ) : activePage === 'analytics' ? (
        <LguReportsAnalytics
          user={user}
          records={records}
          historicalObservations={historicalObservations}
          onOpenRecord={openRecordDetails}
        />
      ) : activePage === 'feedback' ? (
        <LguFeedbackPage
          user={user}
          records={records}
          feedbacks={feedbacks}
          onFeedbackCreated={(newFb) => setFeedbacks((prev) => [newFb, ...prev])}
          onFeedbackUpdated={(updatedFb) =>
            setFeedbacks((prev) => prev.map((f) => (f.id === updatedFb.id ? updatedFb : f)))
          }
          onOpenRecord={openRecordDetails}
        />
      ) : activePage === 'custom-reports' ? (
        <LguCustomReportRequests
          user={user}
          reports={reports}
          records={records}
          onReportSubmitted={(newReport) => setReports((prev) => [newReport, ...prev])}
          onReportUpdated={(updated) =>
            setReports((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
          }
        />
      ) : activePage === 'profile' ? (
        <LguProfile user={user} onUpdated={onUserUpdated} />
      ) : (
        <LguDashboard
          records={records}
          onNavigate={setActivePage}
          onOpenRecord={openRecordDetails}
        />
      )}
    </LguShell>
  );
}
