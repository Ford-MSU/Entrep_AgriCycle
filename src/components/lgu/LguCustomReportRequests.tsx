import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileBarChart2,
  Info,
  MessageSquare,
  Printer,
  Send,
  Plus,
  XCircle,
} from 'lucide-react';
import { StatusBadge } from '../StatusBadge';
import { AssessmentReportDocument } from '../reports/AssessmentReportDocument';
import { api } from '../../lib/api';
import { formatDateShort, formatDateTime, formatPHP, REPORT_PACKAGES } from '../../lib/format';
import type { BiomassRecord, ReportRequest, SafeUser } from '../../types/agricycle';

interface LguCustomReportRequestsProps {
  user: SafeUser;
  reports: ReportRequest[];
  records: BiomassRecord[];
  onReportSubmitted: (report: ReportRequest) => void;
  onReportUpdated?: (report: ReportRequest) => void;
}

const BIOMASS_OPTIONS = [
  'Rice Husk',
  'Rice Straw',
  'Corn Cob',
  'Corn Stalk/Residue',
  'Coconut Husk',
  'Coconut Shell',
  'Wood Chips',
  'Sawdust',
];

const REPORT_CONTENT_OPTIONS = [
  'Biomass availability by type and barangay',
  'Reported, internal use, reserved, and remaining quantities',
  'Project supply matching and gap analysis',
  'Source distribution and supply concentration',
  'GIS distribution summary across Butuan City',
  'Seasonal availability windows (based on verified records)',
  'Data validation coverage and freshness summary',
  'Data limitations and planning notes',
];

const UNIT_OPTIONS = ['Metric Tons (MT)', 'Kilograms (kg)', '50kg Bags'];

export function LguCustomReportRequests({
  user,
  reports,
  records,
  onReportSubmitted,
  onReportUpdated,
}: LguCustomReportRequestsProps) {
  const [activeTab, setActiveTab] = useState<'LIST' | 'NEW'>(
    reports.length === 0 ? 'NEW' : 'LIST'
  );
  const [previewReport, setPreviewReport] = useState<ReportRequest | null>(null);
  const [quoteActionId, setQuoteActionId] = useState<string | null>(null);
  const [quoteActionMode, setQuoteActionMode] = useState<'NONE' | 'CHANGES' | 'DECLINE'>('NONE');
  const [quoteNote, setQuoteNote] = useState('');
  const [quoteBusy, setQuoteBusy] = useState(false);
  const [quoteFeedback, setQuoteFeedback] = useState<{ reportId: string; message: string } | null>(
    null
  );
  const [messageDrafts, setMessageDrafts] = useState<Record<string, string>>({});
  const [sendingId, setSendingId] = useState<string | null>(null);

  // Request Form State
  const [organizationName, setOrganizationName] = useState(user.organization);
  const [contactPerson, setContactPerson] = useState(user.name);
  const [contactEmail, setContactEmail] = useState(user.email);
  const [purpose, setPurpose] = useState('');
  const [preferredLocation, setPreferredLocation] = useState(
    'Butuan City (All Agricultural Barangays)'
  );
  const [requiredQuantity, setRequiredQuantity] = useState('');
  const [requiredUnit, setRequiredUnit] = useState('Metric Tons (MT)');
  const [reportingPeriod, setReportingPeriod] = useState('');
  const [selectedBiomass, setSelectedBiomass] = useState<string[]>(['Rice Husk', 'Rice Straw']);
  const [selectedContents, setSelectedContents] = useState<string[]>([
    'Biomass availability by type and barangay',
    'Reported, internal use, reserved, and remaining quantities',
    'Project supply matching and gap analysis',
    'Source distribution and supply concentration',
    'Data validation coverage and freshness summary',
    'Data limitations and planning notes',
  ]);
  const [additionalInstructions, setAdditionalInstructions] = useState('');
  const [selectedPackageId, setSelectedPackageId] = useState<
    | 'INSTITUTIONAL_LGU'
    | 'BIOMASS_AVAILABILITY_PROFILE'
    | 'SEASONAL_SUPPLY_ANALYSIS'
    | 'PROJECT_AREA_ASSESSMENT'
  >('INSTITUTIONAL_LGU');
  const [hasOutOfScopeRequest, setHasOutOfScopeRequest] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedConfirmation, setSubmittedConfirmation] = useState<ReportRequest | null>(null);

  const selectedPackagePrice =
    selectedPackageId === 'INSTITUTIONAL_LGU'
      ? 0
      : REPORT_PACKAGES.find((p) => p.id === selectedPackageId)?.pricePhp ?? 0;

  const toggleBiomass = (type: string) => {
    setSelectedBiomass((prev) =>
      prev.includes(type) ? prev.filter((item) => item !== type) : [...prev, type]
    );
  };

  const toggleContent = (item: string) => {
    setSelectedContents((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmittedConfirmation(null);

    if (
      !organizationName.trim() ||
      !contactPerson.trim() ||
      !purpose.trim() ||
      !preferredLocation.trim() ||
      !reportingPeriod.trim()
    ) {
      setError(
        'Please complete the office name, contact person, purpose, target area, and reporting period.'
      );
      return;
    }

    if (selectedBiomass.length === 0) {
      setError('Please select at least one biomass type of interest.');
      return;
    }

    const parsedQty = requiredQuantity.trim() ? Number(requiredQuantity) : undefined;
    if (parsedQty !== undefined && (!Number.isFinite(parsedQty) || parsedQty <= 0)) {
      setError('Target biomass quantity must be a positive number (or leave blank).');
      return;
    }

    setSubmitting(true);
    try {
      const { report } = await api.submitReportRequest({
        buyerId: user.id,
        organizationName: organizationName.trim(),
        contactPerson: contactPerson.trim(),
        contactEmail: contactEmail.trim() || user.email,
        customerProfile: 'LGU / Institutional Planning Office',
        purpose: purpose.trim(),
        preferredLocation: preferredLocation.trim(),
        biomassTypes: selectedBiomass,
        requiredQuantity: parsedQty,
        requiredUnit: parsedQty !== undefined ? requiredUnit : undefined,
        reportingPeriod: reportingPeriod.trim(),
        requestedContents: selectedContents,
        additionalInstructions: additionalInstructions.trim() || undefined,
        reportPackage: selectedPackageId,
        packageBasePrice: selectedPackagePrice,
        hasOutOfScopeRequest,
      });
      onReportSubmitted(report);
      setSubmittedConfirmation(report);
      setPurpose('');
      setRequiredQuantity('');
      setAdditionalInstructions('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit customized report request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuoteResponse = async (
    report: ReportRequest,
    decision: 'ACCEPTED' | 'CHANGES_REQUESTED' | 'DECLINED'
  ) => {
    if (decision === 'CHANGES_REQUESTED' && !quoteNote.trim()) {
      setQuoteFeedback({
        reportId: report.id,
        message: 'Please provide a brief note explaining requested changes.',
      });
      return;
    }
    setQuoteBusy(true);
    setQuoteFeedback(null);
    try {
      const res = await api.respondToReportQuote(report.id, {
        buyerId: user.id,
        decision,
        note: quoteNote.trim() || undefined,
      });
      if (onReportUpdated) onReportUpdated(res.report);
      setQuoteActionId(null);
      setQuoteActionMode('NONE');
      setQuoteNote('');
      setQuoteFeedback({
        reportId: report.id,
        message:
          decision === 'ACCEPTED'
            ? 'Quote accepted. The cooperative can now prepare your assessment.'
            : decision === 'CHANGES_REQUESTED'
            ? 'Change request sent to the cooperative.'
            : 'Quote declined.',
      });
    } catch (err) {
      setQuoteFeedback({
        reportId: report.id,
        message: err instanceof Error ? err.message : 'Unable to submit response.',
      });
    } finally {
      setQuoteBusy(false);
    }
  };

  const handleSendMessage = async (e: FormEvent, report: ReportRequest) => {
    e.preventDefault();
    const note = (messageDrafts[report.id] || '').trim();
    if (!note) return;
    setSendingId(report.id);
    try {
      const res = await api.sendReportMessage(report.id, {
        senderId: user.id,
        note,
      });
      if (onReportUpdated) onReportUpdated(res.report);
      setMessageDrafts((prev) => ({ ...prev, [report.id]: '' }));
    } catch (err) {
      setQuoteFeedback({
        reportId: report.id,
        message: err instanceof Error ? err.message : 'Unable to send message.',
      });
    } finally {
      setSendingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Banner */}
      <div className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="text-xl font-bold text-[#202B25]">
            Request a Customized Biomass Report
          </h2>
          <p className="text-sm text-[#647067] mt-0.5">
            Request tailored agricultural planning assessments or multi-barangay supply studies prepared by the Cooperative Biomass Hub.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveTab('LIST');
              setSubmittedConfirmation(null);
            }}
            className={`h-10 px-4 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer ${
              activeTab === 'LIST'
                ? 'bg-[#245D43] text-white'
                : 'bg-[#F7F8F5] text-[#647067] border border-[#E1E8E2] hover:text-[#202B25]'
            }`}
          >
            Submitted Requests ({reports.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('NEW');
              setSubmittedConfirmation(null);
            }}
            className={`h-10 px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'NEW'
                ? 'bg-[#245D43] text-white'
                : 'bg-[#F7F8F5] text-[#647067] border border-[#E1E8E2] hover:text-[#202B25]'
            }`}
          >
            <Plus className="w-4 h-4" />
            <span>New Report Request</span>
          </button>
        </div>
      </div>

      {activeTab === 'NEW' && (
        <div className="max-w-4xl space-y-5 no-print">
          {submittedConfirmation ? (
            <div className="bg-white border border-[#E1E8E2] rounded-2xl p-6 sm:p-8 space-y-5">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-2xl bg-[#EFF5EF] border border-[#C5DBC8] text-[#245D43] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#245D43]">
                    Institutional Report Request Logged
                  </p>
                  <h3 className="text-2xl font-bold text-[#202B25]">
                    Reference:{' '}
                    <span className="font-mono-num text-[#245D43]">
                      {submittedConfirmation.id}
                    </span>
                  </h3>
                  <p className="text-sm text-[#647067] mt-1">
                    Your customized report request has been sent to the Cooperative Biomass Hub assessment queue.
                  </p>
                </div>
              </div>

              <div className="bg-[#EFF5EF] border border-[#C5DBC8] rounded-xl p-4 text-sm text-[#202B25]">
                <strong>Review &amp; Arrangement Process:</strong> The cooperative will review available records, confirm data coverage, and communicate any applicable preparation arrangement or service fee in <strong>Submitted Requests</strong> before compiling the final report.
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setSubmittedConfirmation(null);
                    setActiveTab('LIST');
                  }}
                  className="h-11 px-5 rounded-xl bg-[#245D43] text-white text-sm font-semibold cursor-pointer"
                >
                  View Submitted Requests
                </button>
                <button
                  type="button"
                  onClick={() => setSubmittedConfirmation(null)}
                  className="h-11 px-5 rounded-xl border border-[#E1E8E2] bg-white text-sm font-semibold text-[#202B25] cursor-pointer"
                >
                  Submit Another Request
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <span>{error}</span>
                </div>
              )}

              <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
                <h3 className="text-base font-bold text-[#202B25] border-b border-[#E1E8E2] pb-3">
                  1. Requesting LGU / Office Information
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label
                      htmlFor="lgu-rpt-org"
                      className="block text-xs font-semibold text-[#202B25] mb-1.5"
                    >
                      Requesting Office / Agency <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="lgu-rpt-org"
                      type="text"
                      value={organizationName}
                      onChange={(e) => setOrganizationName(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="lgu-rpt-contact"
                      className="block text-xs font-semibold text-[#202B25] mb-1.5"
                    >
                      Contact Officer <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="lgu-rpt-contact"
                      type="text"
                      value={contactPerson}
                      onChange={(e) => setContactPerson(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="lgu-rpt-email"
                      className="block text-xs font-semibold text-[#202B25] mb-1.5"
                    >
                      Official Email
                    </label>
                    <input
                      id="lgu-rpt-email"
                      type="email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
                    />
                  </div>
                </div>
              </section>

              <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
                <h3 className="text-base font-bold text-[#202B25] border-b border-[#E1E8E2] pb-3">
                  2. Planning Purpose &amp; Geographic Coverage
                </h3>

                <div>
                  <label
                    htmlFor="lgu-rpt-purpose"
                    className="block text-xs font-semibold text-[#202B25] mb-1.5"
                  >
                    Purpose / Planning Objective <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="lgu-rpt-purpose"
                    type="text"
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    placeholder="e.g. Municipal Agricultural Waste Diversion & Clean Energy Planning Study"
                    className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="lgu-rpt-area"
                      className="block text-xs font-semibold text-[#202B25] mb-1.5"
                    >
                      Preferred Location / Barangays <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="lgu-rpt-area"
                      type="text"
                      value={preferredLocation}
                      onChange={(e) => setPreferredLocation(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="lgu-rpt-period"
                      className="block text-xs font-semibold text-[#202B25] mb-1.5"
                    >
                      Preferred Supply / Reporting Period <span className="text-red-600">*</span>
                    </label>
                    <input
                      id="lgu-rpt-period"
                      type="text"
                      value={reportingPeriod}
                      onChange={(e) => setReportingPeriod(e.target.value)}
                      placeholder="e.g. Q4 2026 – Q1 2027"
                      className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="lgu-rpt-qty"
                      className="block text-xs font-semibold text-[#202B25] mb-1.5"
                    >
                      Target Biomass Quantity <span className="font-normal text-[#647067]">(Optional, for Gap Analysis)</span>
                    </label>
                    <input
                      id="lgu-rpt-qty"
                      type="number"
                      min="0"
                      step="any"
                      value={requiredQuantity}
                      onChange={(e) => setRequiredQuantity(e.target.value)}
                      placeholder="e.g. 50"
                      className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] text-sm font-mono-num text-[#202B25]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="lgu-rpt-unit"
                      className="block text-xs font-semibold text-[#202B25] mb-1.5"
                    >
                      Quantity Unit
                    </label>
                    <select
                      id="lgu-rpt-unit"
                      value={requiredUnit}
                      onChange={(e) => setRequiredUnit(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25]"
                    >
                      {UNIT_OPTIONS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-[#202B25] mb-2">
                    Biomass Types of Interest <span className="text-red-600">*</span>
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {BIOMASS_OPTIONS.map((type) => {
                      const checked = selectedBiomass.includes(type);
                      return (
                        <label
                          key={type}
                          className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs sm:text-sm cursor-pointer ${
                            checked
                              ? 'bg-[#EFF5EF] border-[#245D43] text-[#245D43] font-semibold'
                              : 'bg-white border-[#E1E8E2] text-[#202B25] hover:bg-[#F7F8F5]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleBiomass(type)}
                            className="accent-[#245D43] w-4 h-4"
                          />
                          <span>{type}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </section>

              <section className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
                <h3 className="text-base font-bold text-[#202B25] border-b border-[#E1E8E2] pb-3">
                  3. Assessment Arrangement, Package &amp; Required Information
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <label
                    className={`p-3.5 rounded-xl border cursor-pointer ${
                      selectedPackageId === 'INSTITUTIONAL_LGU'
                        ? 'bg-[#EFF5EF] border-[#245D43] ring-1 ring-[#245D43]'
                        : 'bg-white border-[#E1E8E2] hover:bg-[#F7F8F5]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-sm font-bold text-[#202B25]">
                        <input
                          type="radio"
                          name="lgu-package"
                          checked={selectedPackageId === 'INSTITUTIONAL_LGU'}
                          onChange={() => setSelectedPackageId('INSTITUTIONAL_LGU')}
                          className="accent-[#245D43] w-4 h-4"
                        />
                        Institutional LGU Partnership Arrangement
                      </span>
                      <span className="font-mono-num text-sm font-bold text-[#245D43]">₱0</span>
                    </div>
                    <p className="text-xs text-[#647067] mt-1 pl-6">
                      Standard municipal planning briefing compiled under LGU–Cooperative institutional partnership.
                    </p>
                  </label>

                  {REPORT_PACKAGES.map((pkg) => (
                    <label
                      key={pkg.id}
                      className={`p-3.5 rounded-xl border cursor-pointer ${
                        selectedPackageId === pkg.id
                          ? 'bg-[#EFF5EF] border-[#245D43] ring-1 ring-[#245D43]'
                          : 'bg-white border-[#E1E8E2] hover:bg-[#F7F8F5]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 text-sm font-bold text-[#202B25]">
                          <input
                            type="radio"
                            name="lgu-package"
                            checked={selectedPackageId === pkg.id}
                            onChange={() =>
                              setSelectedPackageId(
                                pkg.id as
                                  | 'BIOMASS_AVAILABILITY_PROFILE'
                                  | 'SEASONAL_SUPPLY_ANALYSIS'
                                  | 'PROJECT_AREA_ASSESSMENT'
                              )
                            }
                            className="accent-[#245D43] w-4 h-4"
                          />
                          {pkg.name}
                        </span>
                        <span className="font-mono-num text-sm font-bold text-[#245D43]">
                          {pkg.priceLabel}
                        </span>
                      </div>
                      <p className="text-xs text-[#647067] mt-1 pl-6">{pkg.summary}</p>
                    </label>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {REPORT_CONTENT_OPTIONS.map((item) => {
                    const checked = selectedContents.includes(item);
                    return (
                      <label
                        key={item}
                        className={`flex items-start gap-2.5 p-3 rounded-xl border text-xs sm:text-sm cursor-pointer ${
                          checked
                            ? 'bg-[#EFF5EF] border-[#C5DBC8] text-[#202B25] font-medium'
                            : 'bg-white border-[#E1E8E2] text-[#647067] hover:bg-[#F7F8F5]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleContent(item)}
                          className="accent-[#245D43] w-4 h-4 mt-0.5 shrink-0"
                        />
                        <span>{item}</span>
                      </label>
                    );
                  })}
                </div>

                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-[#E1E8E2] bg-[#F7F8F5] text-xs text-[#202B25] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasOutOfScopeRequest}
                    onChange={(e) => setHasOutOfScopeRequest(e.target.checked)}
                    className="accent-[#245D43] w-4 h-4 mt-0.5 shrink-0"
                  />
                  <span>
                    Includes special council mapping or extra custom data breakdown beyond standard scope (cooperative will confirm whether an extra-scope fee applies).
                  </span>
                </label>

                <div>
                  <label
                    htmlFor="lgu-rpt-notes"
                    className="block text-xs font-semibold text-[#202B25] mb-1.5"
                  >
                    Additional Institutional Instructions{' '}
                    <span className="font-normal text-[#647067]">(Optional)</span>
                  </label>
                  <textarea
                    id="lgu-rpt-notes"
                    rows={3}
                    value={additionalInstructions}
                    onChange={(e) => setAdditionalInstructions(e.target.value)}
                    placeholder="Specify barangay council briefing requirements or target submission deadline..."
                    className="w-full p-3.5 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25]"
                  />
                </div>
              </section>

              <div className="bg-[#EFF5EF] border border-[#C5DBC8] rounded-xl p-4 flex items-start gap-3">
                <Info className="w-4 h-4 text-[#245D43] shrink-0 mt-0.5" />
                <p className="text-xs sm:text-sm text-[#202B25] leading-relaxed">
                  <strong>Service Arrangement &amp; Data Review Notice:</strong> Standard LGU planning analytics remain permanently free. For customized report requests, the Cooperative Biomass Hub verifies available record coverage and confirms institutional partnership terms ({formatPHP(selectedPackagePrice)} base) before compiling the final report.
                </p>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-11 px-6 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>
                    {submitting ? 'Submitting Request...' : 'Submit Customized Report Request'}
                  </span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {activeTab === 'LIST' && (
        <div className="space-y-4 no-print">
          {reports.length === 0 ? (
            <div className="bg-white border border-[#E1E8E2] rounded-2xl p-10 text-center space-y-3">
              <FileBarChart2 className="w-10 h-10 text-[#79A982] mx-auto" />
              <h3 className="text-base font-bold text-[#202B25]">
                No customized report requests submitted yet
              </h3>
              <p className="text-sm text-[#647067] max-w-md mx-auto">
                Request a tailored multi-barangay biomass availability assessment for municipal planning or environmental programs.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('NEW')}
                className="h-11 px-5 rounded-xl bg-[#245D43] text-white text-sm font-semibold cursor-pointer"
              >
                Create Custom Report Request
              </button>
            </div>
          ) : (
            reports.map((report) => {
              const isReleased =
                Boolean(report.preparedReport) &&
                (report.status === 'RELEASED' || report.status === 'CLOSED');
              const pkgName =
                report.reportPackage === 'INSTITUTIONAL_LGU'
                  ? 'Institutional LGU Planning Report'
                  : REPORT_PACKAGES.find((p) => p.id === report.reportPackage)?.name ??
                    'Customized Biomass Assessment';
              const basePrice =
                typeof report.packageBasePrice === 'number'
                  ? report.packageBasePrice
                  : report.reportPackage === 'INSTITUTIONAL_LGU'
                  ? 0
                  : REPORT_PACKAGES.find((p) => p.id === report.reportPackage)?.pricePhp ?? 0;
              const extraFee = Math.max(0, Number(report.extraScopeFee ?? 0));
              const totalFee =
                typeof report.agreedFeeAmount === 'number'
                  ? report.agreedFeeAmount
                  : basePrice + extraFee;

              return (
              <article
                key={report.id}
                className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-[#E1E8E2] pb-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#647067]">
                      <span className="font-mono-num font-bold text-[#245D43]">{report.id}</span>
                      <span>·</span>
                      <span>Requested {formatDateShort(report.createdAt)}</span>
                    </div>
                    <h3 className="text-lg font-bold text-[#202B25]">{report.purpose}</h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={report.status} />
                    {isReleased ? (
                      <button
                        type="button"
                        onClick={() => setPreviewReport(report)}
                        className="h-9 px-3.5 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>View / Print Report</span>
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-[#647067] bg-[#F7F8F5] border border-[#E1E8E2] px-2.5 py-1.5 rounded-lg">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Available once released</span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
                  <div className="p-4 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] space-y-1.5">
                    <p className="font-bold uppercase tracking-wide text-[#647067]">
                      Customer Information
                    </p>
                    <p className="font-bold text-[#202B25] text-sm">{report.organizationName}</p>
                    <p className="text-[#202B25]">Officer: {report.contactPerson}</p>
                    <p className="text-[#647067]">{report.contactEmail}</p>
                  </div>

                  <div className="p-4 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] space-y-1.5">
                    <p className="font-bold uppercase tracking-wide text-[#647067]">
                      Report Requirements
                    </p>
                    <p className="font-semibold text-[#202B25]">{report.biomassTypes.join(', ')}</p>
                    <p className="text-[#202B25]">{report.preferredLocation}</p>
                    <p className="text-[#647067] font-mono-num">
                      {report.reportingPeriod}
                      {report.requiredQuantity
                        ? ` · Target: ${report.requiredQuantity} ${report.requiredUnit || 'MT'}`
                        : ' · Area overview'}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-[#EFF5EF] border border-[#C5DBC8] space-y-1.5">
                    <p className="font-bold uppercase tracking-wide text-[#245D43]">Pricing</p>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#647067]">Selected package</span>
                      <span className="font-semibold text-[#203B34] text-right">{pkgName}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#647067]">Price</span>
                      <span className="font-mono-num font-semibold text-[#203B34]">
                        {formatPHP(basePrice)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#647067]">Additional charges</span>
                      <span className="font-mono-num font-semibold text-[#203B34]">
                        {formatPHP(extraFee)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2 pt-1.5 border-t border-[#C5DBC8] text-sm font-bold text-[#203B34]">
                      <span>Total report fee</span>
                      <span className="font-mono-num text-[#245D43]">{formatPHP(totalFee)}</span>
                    </div>
                  </div>
                </div>

                {quoteFeedback?.reportId === report.id && (
                  <div className="p-3 rounded-xl bg-[#EAF2EC] border border-[#C6DDD0] text-xs font-medium text-[#203B34]">
                    {quoteFeedback.message}
                  </div>
                )}

                {report.status === 'QUOTED' && (
                  <div className="p-4 rounded-xl bg-[#FFF3EE] border border-[#F6CCBD] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#C84C22]">
                        Report arrangement ({formatPHP(totalFee)}) is awaiting institutional approval.
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={quoteBusy}
                          onClick={() => handleQuoteResponse(report, 'ACCEPTED')}
                          className="h-9 px-3.5 rounded-xl bg-[#3F805B] hover:bg-[#2F6647] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          disabled={quoteBusy}
                          onClick={() => {
                            setQuoteActionId(report.id);
                            setQuoteActionMode(
                              quoteActionId === report.id && quoteActionMode === 'CHANGES'
                                ? 'NONE'
                                : 'CHANGES'
                            );
                          }}
                          className="h-9 px-3.5 rounded-xl border border-amber-300 bg-white hover:bg-amber-50 text-amber-900 text-xs font-semibold cursor-pointer"
                        >
                          Request Changes
                        </button>
                        <button
                          type="button"
                          disabled={quoteBusy}
                          onClick={() => {
                            setQuoteActionId(report.id);
                            setQuoteActionMode(
                              quoteActionId === report.id && quoteActionMode === 'DECLINE'
                                ? 'NONE'
                                : 'DECLINE'
                            );
                          }}
                          className="h-9 px-3.5 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Decline</span>
                        </button>
                      </div>
                    </div>

                    {quoteActionId === report.id && quoteActionMode !== 'NONE' && (
                      <div className="space-y-2 pt-2 border-t border-[#F6CCBD]">
                        <textarea
                          rows={2}
                          value={quoteNote}
                          onChange={(e) => setQuoteNote(e.target.value)}
                          placeholder={
                            quoteActionMode === 'CHANGES'
                              ? 'Specify requested scope or fee changes (required)...'
                              : 'Optional note...'
                          }
                          className="w-full p-2.5 rounded-xl border border-[#E1E8E2] bg-white text-xs"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setQuoteActionId(null);
                              setQuoteActionMode('NONE');
                            }}
                            className="px-3 py-1.5 rounded-lg text-xs text-[#647067] cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={quoteBusy}
                            onClick={() =>
                              handleQuoteResponse(
                                report,
                                quoteActionMode === 'CHANGES' ? 'CHANGES_REQUESTED' : 'DECLINED'
                              )
                            }
                            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer ${
                              quoteActionMode === 'CHANGES'
                                ? 'bg-[#F36B3F] hover:bg-[#DF592D]'
                                : 'bg-red-600 hover:bg-red-700'
                            }`}
                          >
                            {quoteActionMode === 'CHANGES' ? 'Send Change Request' : 'Confirm Decline'}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="bg-[#F7F8F5] border border-[#E1E8E2] rounded-xl p-4 space-y-3 text-xs">
                  <p className="font-bold text-[#202B25] inline-flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-[#245D43]" />
                    <span>Conversation</span>
                  </p>

                  {report.communicationLog && report.communicationLog.length > 0 ? (
                    <div className="space-y-2 max-h-40 overflow-y-auto">
                      {report.communicationLog.map((entry) => (
                        <div
                          key={entry.id}
                          className="p-2.5 rounded-lg bg-white border border-[#E1E8E2] flex flex-wrap items-baseline justify-between gap-2"
                        >
                          <span className="text-[#202B25]">
                            <strong>{entry.actorName}</strong>{' '}
                            <span className="text-[#647067]">
                              ({entry.actorRole === 'COORDINATOR' ? 'Cooperative' : 'LGU'}):
                            </span>{' '}
                            {entry.note}
                          </span>
                          <span className="font-mono-num text-[11px] text-[#647067] shrink-0">
                            {formatDateTime(entry.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[#647067]">No messages yet.</p>
                  )}

                  <form onSubmit={(e) => handleSendMessage(e, report)} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={messageDrafts[report.id] || ''}
                      onChange={(e) =>
                        setMessageDrafts((prev) => ({ ...prev, [report.id]: e.target.value }))
                      }
                      placeholder="Send a message to the cooperative..."
                      className="flex-1 h-9 px-3 rounded-lg border border-[#E1E8E2] bg-white text-xs text-[#202B25]"
                    />
                    <button
                      type="submit"
                      disabled={sendingId === report.id || !(messageDrafts[report.id] || '').trim()}
                      className="h-9 px-3.5 rounded-lg bg-[#245D43] hover:bg-[#1D4C37] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send</span>
                    </button>
                  </form>
                </div>
              </article>
              );
            })
          )}
        </div>
      )}

      {/* Released Prepared Report Modal */}
      {previewReport && previewReport.preparedReport && (
        <AssessmentReportDocument
          report={previewReport}
          records={
            previewReport.preparedReport.snapshotRecords &&
            previewReport.preparedReport.snapshotRecords.length > 0
              ? previewReport.preparedReport.snapshotRecords
              : records
          }
          modalTitle={`Released Customized Report — ${previewReport.id}`}
          onClose={() => setPreviewReport(null)}
        />
      )}
    </div>
  );
}
