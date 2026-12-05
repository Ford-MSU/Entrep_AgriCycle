import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Info,
  MapPin,
  Printer,
  X,
} from 'lucide-react';
import { BrandLogo } from '../BrandLogo';
import { StatusBadge } from '../StatusBadge';
import {
  formatAvailabilityWindow,
  formatDateShort,
  formatQuantity,
  REPORT_PACKAGES,
} from '../../lib/format';
import { computeReportAssessment, type MapSourcePoint } from '../../lib/reportAnalytics';
import type { BiomassRecord, PreparedReportData, ReportRequest } from '../../types/agricycle';

interface AssessmentReportDocumentProps {
  report: ReportRequest;
  records: BiomassRecord[];
  overridePreparedReport?: PreparedReportData;
  overrideIncludedIds?: string[];
  modalTitle?: string;
  onClose: () => void;
}

const BARANGAY_ANCHORS: Array<{ name: string; lat: number; lng: number }> = [
  { name: 'Bancasi', lat: 8.948, lng: 125.479 },
  { name: 'Libertad', lat: 8.9432, lng: 125.4985 },
  { name: 'Bonbon', lat: 8.929, lng: 125.509 },
  { name: 'Lumbocan', lat: 8.989, lng: 125.5125 },
  { name: 'Bit-os', lat: 8.9185, lng: 125.534 },
  { name: 'Basag', lat: 8.971, lng: 125.548 },
  { name: 'Baan Km. 3', lat: 8.951, lng: 125.558 },
  { name: 'Taguibo', lat: 8.9675, lng: 125.595 },
  { name: 'Taligaman', lat: 8.949, lng: 125.591 },
  { name: 'Ampayon', lat: 8.9565, lng: 125.605 },
  { name: 'Sumilihon', lat: 8.999, lng: 125.598 },
  { name: 'Anticala', lat: 8.9845, lng: 125.631 },
];

export function AssessmentReportDocument({
  report,
  records,
  overridePreparedReport,
  overrideIncludedIds,
  modalTitle,
  onClose,
}: AssessmentReportDocumentProps) {
  const effectivePrepared = overridePreparedReport ?? report.preparedReport;
  const effectiveReport: ReportRequest = useMemo(
    () => ({
      ...report,
      preparedReport: effectivePrepared,
    }),
    [report, effectivePrepared]
  );

  const analytics = useMemo(
    () =>
      computeReportAssessment(
        effectiveReport,
        records,
        overrideIncludedIds ?? effectivePrepared?.includedRecordIds
      ),
    [effectiveReport, records, overrideIncludedIds, effectivePrepared?.includedRecordIds]
  );

  const [selectedMapPoint, setSelectedMapPoint] = useState<MapSourcePoint | null>(
    analytics.mapPoints[0] ?? null
  );

  const showGisMap = effectivePrepared?.includeGisMap ?? true;
  const showSeasonal = effectivePrepared?.includeSeasonalAnalysis ?? true;
  const showSupplyMatching = effectivePrepared?.includeSupplyMatching ?? true;

  const mapBounds = useMemo(() => {
    const lats = [8.908, 8.998, ...analytics.mapPoints.map((p) => p.lat)];
    const lngs = [125.482, 125.642, ...analytics.mapPoints.map((p) => p.lng)];
    const minLat = Math.min(...lats) - 0.006;
    const maxLat = Math.max(...lats) + 0.006;
    const minLng = Math.min(...lngs) - 0.008;
    const maxLng = Math.max(...lngs) + 0.008;
    return { minLat, maxLat, minLng, maxLng };
  }, [analytics.mapPoints]);

  const projectPoint = (lat: number, lng: number) => {
    const width = 680;
    const height = 300;
    const padX = 44;
    const padY = 28;
    const x =
      padX +
      ((lng - mapBounds.minLng) / Math.max(0.001, mapBounds.maxLng - mapBounds.minLng)) *
        (width - padX * 2);
    const y =
      height -
      padY -
      ((lat - mapBounds.minLat) / Math.max(0.001, mapBounds.maxLat - mapBounds.minLat)) *
        (height - padY * 2);
    return { x, y };
  };

  const riverPolyline = useMemo(() => {
    const riverCoords: Array<[number, number]> = [
      [8.91, 125.553],
      [8.928, 125.548],
      [8.947, 125.544],
      [8.965, 125.535],
      [8.983, 125.524],
      [9.0, 125.518],
    ];
    return riverCoords
      .map(([lat, lng]) => {
        const pt = projectPoint(lat, lng);
        return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
      })
      .join(' ');
  }, [mapBounds]);

  const maxMonthlyMT = Math.max(1, ...analytics.seasonalBuckets.map((b) => b.availableMT));
  const totalReported = Math.max(0.001, analytics.reportedMT);
  const availPct = (analytics.availableMT / totalReported) * 100;
  const internalPct = (analytics.internalUseMT / totalReported) * 100;
  const reservedPct = (analytics.reservedMT / totalReported) * 100;

  const activePoint =
    analytics.mapPoints.find((p) => p.id === selectedMapPoint?.id) ??
    analytics.mapPoints[0] ??
    null;

  const packageLabel =
    report.reportPackage === 'INSTITUTIONAL_LGU'
      ? 'Institutional LGU Planning Report'
      : REPORT_PACKAGES.find((p) => p.id === report.reportPackage)?.name ??
        'Customized Biomass Assessment Report';

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-start justify-center p-3 sm:p-5 overflow-y-auto print:static print:bg-white print:p-0">
      <div className="bg-white rounded-2xl max-w-5xl w-full border border-[#E8E4DC] overflow-hidden print-only-sheet my-2 print:my-0 shadow-2xl">
        {/* Screen-only Action Bar */}
        <div className="px-6 py-4 border-b border-[#E8E4DC] bg-[#F7F5EF] flex flex-wrap items-center justify-between gap-3 no-print sticky top-0 z-20">
          <div>
            <h3 className="text-base font-bold text-[#203B34]">
              {modalTitle || `Customized Biomass Assessment Report — ${report.id}`}
            </h3>
            <p className="text-xs text-[#69756F]">
              Clean customer-ready report · Ready for PDF export or printing
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="h-9 px-4 rounded-xl bg-[#3F805B] hover:bg-[#33694A] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print / Save as PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close assessment report"
              className="p-2 rounded-lg text-[#69756F] hover:bg-white hover:text-[#203B34] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div className="p-6 sm:p-10 space-y-8 text-[#26352F] bg-white">
          {/* Document Masthead */}
          <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#203B34] pb-6">
            <div className="space-y-2">
              <BrandLogo variant="compact" />
              <p className="text-xs font-bold uppercase tracking-wider text-[#3F805B]">
                {packageLabel}
              </p>
            </div>
            <div className="text-left sm:text-right text-xs space-y-1">
              <p className="font-mono-num text-sm font-bold text-[#203B34]">{report.id}</p>
              <p className="text-[#69756F]">
                Generated:{' '}
                <span className="font-medium text-[#26352F]">
                  {formatDateShort(effectivePrepared?.generatedAt || new Date().toISOString())}
                </span>
              </p>
              <p className="text-[#69756F]">
                Prepared by:{' '}
                <span className="font-medium text-[#26352F]">
                  {effectivePrepared?.preparedBy || 'Butuan Central Biomass Hub'}
                </span>
              </p>
              <div className="pt-0.5 flex sm:justify-end">
                <StatusBadge status={report.status} />
              </div>
            </div>
          </header>

          {/* 1. Report Overview */}
          <section className="space-y-4">
            <h2 className="text-sm font-bold uppercase tracking-wide text-[#203B34] border-b border-[#E8E4DC] pb-1.5">
              1. Report Overview
            </h2>

            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#203B34]">
                {effectivePrepared?.title ||
                  `Biomass Availability & Supply Assessment — ${report.organizationName}`}
              </h1>
              <p className="text-sm text-[#69756F] mt-1">
                Project Purpose: <span className="text-[#26352F] font-medium">{report.purpose}</span>
              </p>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-4 rounded-xl bg-[#F7F5EF] border border-[#E8E4DC] text-xs">
              <div>
                <dt className="text-[#69756F]">Customer / Organization</dt>
                <dd className="font-bold text-[#203B34] mt-0.5">{report.organizationName}</dd>
                <dd className="text-[#69756F]">{report.customerProfile}</dd>
              </div>
              <div>
                <dt className="text-[#69756F]">Prepared For</dt>
                <dd className="font-semibold text-[#26352F] mt-0.5">{report.contactPerson}</dd>
                <dd className="text-[#69756F]">{report.contactEmail}</dd>
              </div>
              <div>
                <dt className="text-[#69756F]">Requested Area &amp; Period</dt>
                <dd className="font-semibold text-[#26352F] mt-0.5">{report.preferredLocation}</dd>
                <dd className="text-[#69756F]">{report.reportingPeriod}</dd>
              </div>
              <div>
                <dt className="text-[#69756F]">Biomass &amp; Target Quantity</dt>
                <dd className="font-semibold text-[#26352F] mt-0.5">
                  {report.biomassTypes.join(', ')}
                </dd>
                <dd className="font-mono-num font-bold text-[#3F805B]">
                  {analytics.hasTargetQuantity
                    ? `Target: ${analytics.requiredQuantityDisplay}`
                    : 'Exploratory Area Assessment'}
                </dd>
              </div>
            </dl>

            <div className="p-4 rounded-xl bg-[#EAF2EC] border border-[#C6DDD0] space-y-2 text-sm text-[#203B34]">
              <p className="leading-relaxed font-medium">
                {effectivePrepared?.assessmentSummary?.trim() || analytics.autoAssessmentSummary}
              </p>
              {effectivePrepared?.executiveSummary?.trim() && (
                <p className="text-xs sm:text-sm text-[#26352F] leading-relaxed pt-2 border-t border-[#C6DDD0]">
                  <strong>Coordinator Note:</strong> {effectivePrepared.executiveSummary}
                </p>
              )}
            </div>
          </section>

          {/* 2. Biomass Availability Summary */}
          <section className="space-y-4">
            <h2 className="text-sm font-bold uppercase tracking-wide text-[#203B34] border-b border-[#E8E4DC] pb-1.5">
              2. Biomass Availability Summary
            </h2>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3.5 rounded-xl border border-[#E8E4DC] bg-white">
                <span className="text-[#69756F] block">Reported Supply Volume</span>
                <span className="text-lg font-extrabold font-mono-num text-[#203B34] mt-0.5 block">
                  {analytics.reportedMT.toFixed(2)} MT
                </span>
                <span className="text-[11px] text-[#69756F]">Total in scope</span>
              </div>
              <div className="p-3.5 rounded-xl border border-[#D4E2D9] bg-[#EAF2EC]/45">
                <span className="text-[#203B34] font-semibold block">Internal Use</span>
                <span className="text-lg font-extrabold font-mono-num text-[#203B34] mt-0.5 block">
                  {analytics.internalUseMT.toFixed(2)} MT
                </span>
                <span className="text-[11px] text-[#69756F] font-mono-num">
                  {internalPct.toFixed(1)}% of reported
                </span>
              </div>
              <div className="p-3.5 rounded-xl border border-[#F6CCBD] bg-[#FFF3EE]">
                <span className="text-[#C84C22] font-semibold block">Reserved / Committed</span>
                <span className="text-lg font-extrabold font-mono-num text-[#F36B3F] mt-0.5 block">
                  {analytics.reservedMT.toFixed(2)} MT
                </span>
                <span className="text-[11px] text-[#69756F] font-mono-num">
                  {reservedPct.toFixed(1)}% of reported
                </span>
              </div>
              <div className="p-3.5 rounded-xl border border-[#C6DDD0] bg-[#EAF2EC]">
                <span className="text-[#3F805B] font-bold block">Available for Inquiries</span>
                <span className="text-lg font-extrabold font-mono-num text-[#3F805B] mt-0.5 block">
                  {analytics.availableMT.toFixed(2)} MT
                </span>
                <span className="text-[11px] text-[#203B34] font-mono-num">
                  {availPct.toFixed(1)}% of reported
                </span>
              </div>
            </div>

            {analytics.reportedMT > 0 && (
              <div className="p-4 rounded-xl border border-[#E8E4DC] bg-[#F7F5EF]/70 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#203B34]">Biomass Utilization Breakdown</span>
                  <div className="flex flex-wrap items-center gap-4 text-[11px]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#3F805B] inline-block" />
                      Available for Inquiries ({availPct.toFixed(1)}%)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#203B34] inline-block" />
                      Internal Use ({internalPct.toFixed(1)}%)
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#F36B3F] inline-block" />
                      Reserved / Committed ({reservedPct.toFixed(1)}%)
                    </span>
                  </div>
                </div>
                <div className="w-full h-3.5 rounded-full overflow-hidden flex bg-[#E8E4DC]">
                  <div
                    style={{ width: `${Math.max(0, availPct)}%` }}
                    className="bg-[#3F805B] h-full"
                  />
                  <div
                    style={{ width: `${Math.max(0, internalPct)}%` }}
                    className="bg-[#203B34] h-full"
                  />
                  <div
                    style={{ width: `${Math.max(0, reservedPct)}%` }}
                    className="bg-[#F36B3F] h-full"
                  />
                </div>
              </div>
            )}

            {analytics.biomassBreakdown.length > 0 && (
              <div className="overflow-x-auto border border-[#E8E4DC] rounded-xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F7F5EF] border-b border-[#E8E4DC] text-[#69756F]">
                      <th className="py-2.5 px-3 font-semibold">Biomass Type</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Verified Sources</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Reported (MT)</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Internal Use (MT)</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Reserved (MT)</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Available (MT)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8E4DC]">
                    {analytics.biomassBreakdown.map((row) => (
                      <tr key={row.biomassType}>
                        <td className="py-2.5 px-3 font-bold text-[#203B34]">{row.biomassType}</td>
                        <td className="py-2.5 px-3 text-right font-mono-num">
                          {row.verifiedCount}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num">
                          {row.reportedMT.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num">
                          {row.internalUseMT.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num text-[#F36B3F]">
                          {row.reservedMT.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num font-bold text-[#3F805B]">
                          {row.availableMT.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Clean Verified Source Table — No Internal IDs or Validation Tags */}
            <div className="overflow-x-auto border border-[#E8E4DC] rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F7F5EF] border-b border-[#E8E4DC] text-[#69756F]">
                    <th className="py-2.5 px-3 font-semibold">Biomass Source</th>
                    <th className="py-2.5 px-3 font-semibold">Location</th>
                    <th className="py-2.5 px-3 font-semibold">Biomass Type &amp; Condition</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Reported</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Reserved</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Available Supply</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8E4DC]">
                  {analytics.verifiedIncludedRecords.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 px-4 text-center text-[#69756F]">
                        No verified biomass sources match the selected assessment scope.
                      </td>
                    </tr>
                  ) : (
                    analytics.verifiedIncludedRecords.map((r) => (
                      <tr key={r.id}>
                        <td className="py-2.5 px-3 font-semibold text-[#203B34]">
                          {r.sourceName}
                        </td>
                        <td className="py-2.5 px-3 text-[#69756F]">
                          {r.barangay}, {r.city}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="font-semibold text-[#26352F] block">
                            {r.biomassType}
                          </span>
                          <span className="text-[11px] text-[#69756F]">{r.condition}</span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num">
                          {formatQuantity(r.reportedQuantity, r.unit)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num text-[#F36B3F]">
                          {formatQuantity(r.reservedQuantity, r.unit)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num font-bold text-[#3F805B]">
                          {formatQuantity(r.availableQuantity, r.unit)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* 3. Source Locations and GIS Map */}
          {showGisMap && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8E4DC] pb-1.5">
                <h2 className="text-sm font-bold uppercase tracking-wide text-[#203B34] flex items-center gap-2">
                  <Compass className="w-4 h-4 text-[#3F805B]" />
                  <span>3. Source Locations and GIS Map</span>
                </h2>
                <span className="text-[11px] text-[#69756F]">
                  Butuan City verified biomass source locations
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                <div className="lg:col-span-8 border border-[#E8E4DC] rounded-xl overflow-hidden bg-[#F7F5EF]">
                  <svg
                    viewBox="0 0 680 300"
                    className="w-full h-auto block"
                    role="img"
                    aria-label="Geographic distribution map of verified biomass sources in Butuan City"
                  >
                    <rect x="0" y="0" width="680" height="300" fill="#F7F5EF" />
                    {[0.25, 0.5, 0.75].map((t) => (
                      <g key={t}>
                        <line
                          x1={44}
                          y1={28 + t * 244}
                          x2={636}
                          y2={28 + t * 244}
                          stroke="#E8E4DC"
                          strokeDasharray="3 3"
                          strokeWidth="1"
                        />
                        <line
                          x1={44 + t * 592}
                          y1={28}
                          x2={44 + t * 592}
                          y2={272}
                          stroke="#E8E4DC"
                          strokeDasharray="3 3"
                          strokeWidth="1"
                        />
                      </g>
                    ))}

                    <polyline
                      points={riverPolyline}
                      fill="none"
                      stroke="#CBDAD2"
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <text
                      x={projectPoint(8.947, 125.544).x + 8}
                      y={projectPoint(8.947, 125.544).y + 4}
                      fontSize="9"
                      fill="#69756F"
                      fontStyle="italic"
                    >
                      Agusan River
                    </text>

                    {BARANGAY_ANCHORS.map((b) => {
                      const pt = projectPoint(b.lat, b.lng);
                      return (
                        <g key={b.name}>
                          <circle cx={pt.x} cy={pt.y} r="2" fill="#87918B" />
                          <text
                            x={pt.x}
                            y={pt.y + 12}
                            textAnchor="middle"
                            fontSize="9"
                            fontWeight="600"
                            fill="#69756F"
                          >
                            {b.name}
                          </text>
                        </g>
                      );
                    })}

                    {analytics.mapPoints.map((ptData) => {
                      const pos = projectPoint(ptData.lat, ptData.lng);
                      const radius = Math.max(
                        6,
                        Math.min(16, 6 + Math.sqrt(ptData.availableMT) * 1.4)
                      );
                      const isSelected = activePoint?.id === ptData.id;
                      return (
                        <g
                          key={ptData.id}
                          className="cursor-pointer"
                          onClick={() => setSelectedMapPoint(ptData)}
                        >
                          {isSelected && (
                            <circle
                              cx={pos.x}
                              cy={pos.y}
                              r={radius + 5}
                              fill="none"
                              stroke="#203B34"
                              strokeWidth="2"
                            />
                          )}
                          <circle
                            cx={pos.x}
                            cy={pos.y}
                            r={radius}
                            fill="#3F805B"
                            fillOpacity="0.9"
                            stroke="#FFFFFF"
                            strokeWidth="2"
                          />
                          <text
                            x={pos.x}
                            y={pos.y - radius - 4}
                            textAnchor="middle"
                            fontSize="9"
                            fontWeight="700"
                            fill="#203B34"
                          >
                            {ptData.barangay} ({ptData.availableMT.toFixed(1)} MT)
                          </text>
                        </g>
                      );
                    })}

                    <rect
                      x="12"
                      y="10"
                      width="656"
                      height="280"
                      rx="8"
                      fill="none"
                      stroke="#D4E2D9"
                      strokeWidth="1"
                    />
                    <text x="24" y="282" fontSize="9" fill="#69756F">
                      Butuan City service area · Coordinates reflect general source barangays
                    </text>
                  </svg>
                </div>

                <div className="lg:col-span-4 flex flex-col gap-3">
                  {activePoint ? (
                    <div className="p-4 rounded-xl border border-[#C6DDD0] bg-[#EAF2EC]/60 text-xs space-y-2">
                      <p className="font-bold text-sm text-[#203B34]">{activePoint.sourceName}</p>
                      <p className="text-[#69756F]">
                        {activePoint.biomassType} · Brgy. {activePoint.barangay}
                      </p>
                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#C6DDD0]">
                        <div>
                          <span className="text-[#69756F] block">Available Volume</span>
                          <span className="font-mono-num font-bold text-[#3F805B]">
                            {formatQuantity(activePoint.availableQuantity, activePoint.unit)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#69756F] block">Coordinates</span>
                          <span className="font-mono-num text-[#203B34]">
                            {activePoint.lat.toFixed(3)}, {activePoint.lng.toFixed(3)}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-xl border border-[#E8E4DC] text-xs text-[#69756F]">
                      No mapped source locations in this scope.
                    </div>
                  )}

                  <div className="p-4 rounded-xl border border-[#E8E4DC] bg-white flex-1 space-y-2.5 text-xs">
                    <h3 className="font-bold text-[#203B34] flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#3F805B]" />
                      <span>Supply by Barangay</span>
                    </h3>
                    {analytics.barangayBreakdown.length === 0 ? (
                      <p className="text-[#69756F]">No barangay supply recorded.</p>
                    ) : (
                      <div className="space-y-2">
                        {analytics.barangayBreakdown.map((b) => (
                          <div key={b.barangay} className="space-y-1">
                            <div className="flex justify-between font-medium">
                              <span className="text-[#26352F]">{b.barangay}</span>
                              <span className="font-mono-num font-bold text-[#203B34]">
                                {b.availableMT.toFixed(2)} MT ({b.sharePct.toFixed(0)}%)
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-[#F7F5EF] overflow-hidden">
                              <div
                                className="h-full bg-[#3F805B] rounded-full"
                                style={{ width: `${Math.max(4, b.sharePct)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* 4. Project Supply Matching and Gap Analysis */}
          {showSupplyMatching && (
            <section className="space-y-4">
              <h2 className="text-sm font-bold uppercase tracking-wide text-[#203B34] border-b border-[#E8E4DC] pb-1.5">
                4. Project Supply Matching and Gap Analysis
              </h2>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3.5 rounded-xl border border-[#E8E4DC] bg-[#F7F5EF]">
                  <span className="text-[#69756F] block">Project Requirement</span>
                  <span className="text-base font-extrabold font-mono-num text-[#203B34] mt-0.5 block">
                    {analytics.hasTargetQuantity ? `${analytics.requiredMT.toFixed(2)} MT` : 'Not Specified'}
                  </span>
                  <span className="text-[11px] text-[#69756F]">
                    {analytics.hasTargetQuantity ? analytics.requiredQuantityDisplay : 'Area overview'}
                  </span>
                </div>

                <div className="p-3.5 rounded-xl border border-[#C6DDD0] bg-[#EAF2EC]">
                  <span className="text-[#3F805B] font-semibold block">Verified Supply</span>
                  <span className="text-base font-extrabold font-mono-num text-[#3F805B] mt-0.5 block">
                    {analytics.verifiedAvailableMT.toFixed(2)} MT
                  </span>
                  <span className="text-[11px] text-[#203B34]">
                    {analytics.verifiedIncludedRecords.length} source(s)
                  </span>
                </div>

                <div className="p-3.5 rounded-xl border border-[#E8E4DC] bg-white">
                  <span className="text-[#69756F] block">Matched Supply</span>
                  <span className="text-base font-extrabold font-mono-num text-[#203B34] mt-0.5 block">
                    {analytics.matchedQuantityMT.toFixed(2)} MT
                  </span>
                  <span className="text-[11px] text-[#69756F] font-mono-num">
                    {analytics.hasTargetQuantity
                      ? `${analytics.coveragePct.toFixed(1)}% coverage`
                      : 'Available for inquiry'}
                  </span>
                </div>

                <div
                  className={`p-3.5 rounded-xl border ${
                    analytics.supplyGapMT > 0
                      ? 'border-[#F6CCBD] bg-[#FFF3EE]'
                      : 'border-[#C6DDD0] bg-[#EAF2EC]/70'
                  }`}
                >
                  <span
                    className={`font-semibold block ${
                      analytics.supplyGapMT > 0 ? 'text-[#C84C22]' : 'text-[#3F805B]'
                    }`}
                  >
                    {analytics.supplyGapMT > 0 ? 'Supply Gap' : 'Supply Surplus'}
                  </span>
                  <span
                    className={`text-base font-extrabold font-mono-num mt-0.5 block ${
                      analytics.supplyGapMT > 0 ? 'text-[#F36B3F]' : 'text-[#3F805B]'
                    }`}
                  >
                    {analytics.hasTargetQuantity
                      ? analytics.supplyGapMT > 0
                        ? `-${analytics.supplyGapMT.toFixed(2)} MT`
                        : `+${analytics.supplySurplusMT.toFixed(2)} MT`
                      : 'N/A'}
                  </span>
                  <span className="text-[11px] text-[#69756F]">
                    {analytics.supplyGapMT > 0
                      ? 'Shortfall vs. target'
                      : analytics.hasTargetQuantity
                      ? 'Meets target on record'
                      : 'No target set'}
                  </span>
                </div>
              </div>

              <div className="border border-[#C6DDD0] rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 bg-[#EAF2EC] border-b border-[#C6DDD0] flex items-center justify-between text-xs">
                  <span className="font-bold text-[#203B34] inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#3F805B]" />
                    Matching Verified Sources ({analytics.verifiedIncludedRecords.length})
                  </span>
                  <span className="font-mono-num font-bold text-[#3F805B]">
                    {analytics.verifiedAvailableMT.toFixed(2)} MT
                  </span>
                </div>
                <div className="divide-y divide-[#E8E4DC] text-xs">
                  {analytics.verifiedIncludedRecords.length === 0 ? (
                    <p className="p-4 text-[#69756F]">
                      No verified biomass sources match this scope yet.
                    </p>
                  ) : (
                    analytics.verifiedIncludedRecords.map((r) => (
                      <div key={r.id} className="p-3 flex items-center justify-between gap-2">
                        <div>
                          <p className="font-bold text-[#203B34]">
                            {r.sourceName} · {r.biomassType}
                          </p>
                          <p className="text-[#69756F]">
                            Brgy. {r.barangay} ·{' '}
                            {formatAvailabilityWindow(r.availabilityStart, r.availabilityEnd)}
                          </p>
                        </div>
                        <span className="font-mono-num font-bold text-[#3F805B] shrink-0">
                          {formatQuantity(r.availableQuantity, r.unit)}
                        </span>
                      </div>
                    ))
                  )}
                  {analytics.adjacentVerifiedSources.length > 0 && (
                    <div className="p-3 bg-[#F7F5EF] text-[11px] text-[#69756F]">
                      <strong>Nearby Barangay Sources:</strong>{' '}
                      {analytics.adjacentVerifiedSources
                        .map(
                          (r) =>
                            `${r.sourceName} (${r.biomassType}, ${r.barangay}: ${formatQuantity(
                              r.availableQuantity,
                              r.unit
                            )})`
                        )
                        .join('; ')}
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* 5. Seasonal and Historical Information */}
          {showSeasonal && (
            <section className="space-y-4">
              <h2 className="text-sm font-bold uppercase tracking-wide text-[#203B34] border-b border-[#E8E4DC] pb-1.5">
                5. Seasonal and Historical Information
              </h2>

              {analytics.seasonalBuckets.length > 0 && (
                <div className="p-4 rounded-xl border border-[#E8E4DC] bg-white space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-[#203B34]">
                      Recorded Monthly Availability Windows
                    </span>
                    <span className="font-mono-num text-[#69756F]">
                      {analytics.seasonalBuckets.length} month(s) on record
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {analytics.seasonalBuckets.map((bucket) => {
                      const pct = Math.max(4, (bucket.availableMT / maxMonthlyMT) * 100);
                      return (
                        <div
                          key={bucket.monthKey}
                          className="grid grid-cols-12 items-center gap-3 text-xs"
                        >
                          <div className="col-span-3 sm:col-span-2 font-semibold text-[#203B34] font-mono-num">
                            {bucket.label}
                          </div>
                          <div className="col-span-6 sm:col-span-7">
                            <div className="w-full h-4 rounded-md bg-[#F7F5EF] overflow-hidden border border-[#E8E4DC]">
                              <div
                                className="h-full bg-[#3F805B] rounded-r-md"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                          <div className="col-span-3 text-right font-mono-num font-bold text-[#203B34]">
                            {bucket.availableMT.toFixed(1)} MT
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="p-4 rounded-xl border border-[#E8E4DC] bg-[#F7F5EF] text-xs space-y-1.5 text-[#26352F]">
                <p className="leading-relaxed">{analytics.seasonalCoverageSummary}</p>
                {effectivePrepared?.seasonalNote?.trim() && (
                  <p className="leading-relaxed pt-1 border-t border-[#E8E4DC]">
                    <strong>Seasonal Notes:</strong> {effectivePrepared.seasonalNote}
                  </p>
                )}
              </div>
            </section>
          )}

          {/* 6. Report Limitations */}
          <section className="space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wide text-[#203B34] border-b border-[#E8E4DC] pb-1.5">
              6. Report Limitations
            </h2>

            <div className="p-4 rounded-xl bg-[#F7F5EF] border border-[#E8E4DC] text-xs space-y-2.5 text-[#26352F]">
              <div className="flex items-start gap-2">
                <Info className="w-4 h-4 text-[#3F805B] shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  {effectivePrepared?.limitationsNote ||
                    'This report summarizes verified agricultural biomass supply recorded in AgriCycle at the time of preparation. It supports preliminary project planning and does not replace a full technical or financial feasibility study, nor does it guarantee future supply availability.'}
                </p>
              </div>

              {analytics.recordsRequiringConfirmation.length > 0 && (
                <p className="text-[#69756F] pl-6">
                  Some biomass records were excluded because they require verification or updated information.
                </p>
              )}

              {effectivePrepared?.assumptionsNote?.trim() && (
                <p className="text-[#69756F] pl-6">
                  <strong className="text-[#203B34]">Measurement Basis:</strong>{' '}
                  {effectivePrepared.assumptionsNote}
                </p>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
