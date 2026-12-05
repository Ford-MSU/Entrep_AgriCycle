import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, FileBarChart2, Info, Send } from 'lucide-react';
import { api } from '../../lib/api';
import { REPORT_PACKAGES, formatPHP } from '../../lib/format';
import type { ReportRequest, SafeUser } from '../../types/agricycle';

interface CustomizedReportRequestProps {
  user: SafeUser;
  onSubmitted: (report: ReportRequest) => void;
  onViewMyReports: () => void;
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
  'Biomass availability by type and location',
  'Reported, reserved, and remaining quantities',
  'Project supply matching and gap analysis',
  'Source distribution and supply concentration',
  'Seasonal availability patterns (if sufficient data exists)',
  'GIS maps of biomass source distribution',
  'Data collection dates and validation status',
  'Data limitations and assessment notes',
];

const UNIT_OPTIONS = ['Metric Tons (MT)', 'Kilograms (kg)', '50kg Bags'];

const CUSTOMER_PROFILES = [
  'Prospective Biomass Project Developer',
  'Renewable Energy Project Developer',
  'Biomass Processing Company',
  'Investor',
  'Feasibility Study Consultant',
  'Institutional Researcher / Supply Analyst',
];

export function CustomizedReportRequest({
  user,
  onSubmitted,
  onViewMyReports,
}: CustomizedReportRequestProps) {
  const [organizationName, setOrganizationName] = useState(user.organization);
  const [contactPerson, setContactPerson] = useState(user.name);
  const [contactEmail, setContactEmail] = useState(user.email);
  const [customerProfile, setCustomerProfile] = useState(
    user.sector || 'Renewable Energy Project Developer'
  );
  const [purpose, setPurpose] = useState('');
  const [preferredLocation, setPreferredLocation] = useState('Butuan City (All Verified Barangays)');
  const [requiredQuantity, setRequiredQuantity] = useState('');
  const [requiredUnit, setRequiredUnit] = useState('Metric Tons (MT)');
  const [reportingPeriod, setReportingPeriod] = useState('');
  const [selectedBiomass, setSelectedBiomass] = useState<string[]>(['Rice Husk']);
  const defaultPackage = REPORT_PACKAGES[2]; // Project-Area Biomass Assessment
  const [selectedPackageId, setSelectedPackageId] = useState<
    'BIOMASS_AVAILABILITY_PROFILE' | 'SEASONAL_SUPPLY_ANALYSIS' | 'PROJECT_AREA_ASSESSMENT'
  >('PROJECT_AREA_ASSESSMENT');
  const [hasOutOfScopeRequest, setHasOutOfScopeRequest] = useState(false);
  const [selectedContents, setSelectedContents] = useState<string[]>(defaultPackage.includedContents);
  const [additionalInstructions, setAdditionalInstructions] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedReport, setSubmittedReport] = useState<ReportRequest | null>(null);

  const selectedPackage =
    REPORT_PACKAGES.find((p) => p.id === selectedPackageId) ?? defaultPackage;

  const handleSelectPackage = (
    pkgId: 'BIOMASS_AVAILABILITY_PROFILE' | 'SEASONAL_SUPPLY_ANALYSIS' | 'PROJECT_AREA_ASSESSMENT'
  ) => {
    setSelectedPackageId(pkgId);
    const pkg = REPORT_PACKAGES.find((p) => p.id === pkgId);
    if (pkg) {
      setSelectedContents(pkg.includedContents);
    }
  };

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

    if (
      !organizationName.trim() ||
      !contactPerson.trim() ||
      !purpose.trim() ||
      !preferredLocation.trim() ||
      !reportingPeriod.trim()
    ) {
      setError('Please fill in all required organization, purpose, location, and supply period fields.');
      return;
    }

    if (selectedBiomass.length === 0) {
      setError('Please select at least one biomass type of interest.');
      return;
    }

    const parsedQty = requiredQuantity.trim() ? Number(requiredQuantity) : undefined;
    if (parsedQty !== undefined && (!Number.isFinite(parsedQty) || parsedQty <= 0)) {
      setError('Required biomass quantity must be a positive number (or leave blank for an open area overview).');
      return;
    }

    setSubmitting(true);
    try {
      const { report } = await api.submitReportRequest({
        buyerId: user.id,
        organizationName: organizationName.trim(),
        contactPerson: contactPerson.trim(),
        contactEmail: contactEmail.trim() || user.email,
        customerProfile,
        purpose: purpose.trim(),
        preferredLocation: preferredLocation.trim(),
        biomassTypes: selectedBiomass,
        requiredQuantity: parsedQty,
        requiredUnit: parsedQty !== undefined ? requiredUnit : undefined,
        reportingPeriod: reportingPeriod.trim(),
        requestedContents: selectedContents,
        additionalInstructions: additionalInstructions.trim() || undefined,
        reportPackage: selectedPackage.id,
        packageBasePrice: selectedPackage.pricePhp ?? 0,
        hasOutOfScopeRequest,
      });
      setSubmittedReport(report);
      onSubmitted(report);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit report request.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedReport) {
    return (
      <div className="max-w-3xl mx-auto bg-white border border-[#E8E4DC] rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#EAF2EC] border border-[#C6DDD0] text-[#3F805B] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold text-[#3F805B]">Free Report Request Submitted</p>
            <h2 className="text-2xl font-bold text-[#203B34]">
              Request Reference:{' '}
              <span className="font-mono-num text-[#3F805B]">{submittedReport.id}</span>
            </h2>
            <p className="text-sm text-[#69756F] mt-1">
              Your request for a Customized Biomass Availability and Supply Assessment Report has been logged with no charge.
            </p>
          </div>
        </div>

        <div className="bg-[#F7F5EF] border border-[#E8E4DC] rounded-xl p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-xs text-[#69756F] block">Organization</span>
            <span className="font-semibold text-[#203B34]">{submittedReport.organizationName}</span>
          </div>
          <div>
            <span className="text-xs text-[#69756F] block">Preferred Area</span>
            <span className="font-semibold text-[#203B34]">{submittedReport.preferredLocation}</span>
          </div>
          <div>
            <span className="text-xs text-[#69756F] block">Biomass Types &amp; Target Quantity</span>
            <span className="font-medium text-[#203B34]">
              {submittedReport.biomassTypes.join(', ')}
              {submittedReport.requiredQuantity
                ? ` · ${submittedReport.requiredQuantity} ${submittedReport.requiredUnit || 'MT'}`
                : ''}
            </span>
          </div>
          <div>
            <span className="text-xs text-[#69756F] block">Preferred Supply Period</span>
            <span className="font-medium text-[#203B34]">{submittedReport.reportingPeriod}</span>
          </div>
          <div className="sm:col-span-2 pt-2 border-t border-[#E8E4DC] flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-xs text-[#69756F] block">Selected Standard Package</span>
              <span className="font-semibold text-[#203B34]">
                {REPORT_PACKAGES.find((p) => p.id === submittedReport.reportPackage)?.name ??
                  'Customized Assessment'}
                {submittedReport.hasOutOfScopeRequest ? ' + Custom Analysis Scope' : ''}
              </span>
            </div>
            <div className="text-right">
              <span className="text-xs text-[#69756F] block">Standard Base Rate</span>
              <span className="font-mono-num font-bold text-[#3F805B]">
                {formatPHP(submittedReport.packageBasePrice ?? 0)} (Quoted prior to preparation)
              </span>
            </div>
          </div>
        </div>

        <div className="bg-[#EAF2EC] border border-[#C6DDD0] rounded-xl p-4 space-y-1.5">
          <h3 className="text-sm font-bold text-[#203B34]">What Happens Next</h3>
          <p className="text-sm text-[#26352F] leading-relaxed">
            The Cooperative Hub will review your project scope, verify available records and seasonal coverage in the database, and send a customized fee quotation in <strong>My Report Requests</strong>. Report preparation starts only after you accept the quotation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onViewMyReports}
            className="h-11 px-5 rounded-xl bg-[#3F805B] hover:bg-[#33694A] text-white text-sm font-semibold cursor-pointer"
          >
            View My Report Requests
          </button>
          <button
            type="button"
            onClick={() => setSubmittedReport(null)}
            className="h-11 px-5 rounded-xl border border-[#E8E4DC] bg-white hover:bg-[#F7F5EF] text-[#203B34] text-sm font-semibold cursor-pointer"
          >
            Submit Another Request
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Service Overview Header */}
      <section className="bg-white border border-[#E8E4DC] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-start gap-4">
        <div className="w-11 h-11 rounded-xl bg-[#EAF2EC] border border-[#C6DDD0] text-[#3F805B] flex items-center justify-center shrink-0">
          <FileBarChart2 className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl sm:text-2xl font-bold text-[#203B34]">
              Request a Customized Biomass Report
            </h2>
            <span className="text-xs font-bold text-[#3F805B]">Free Scope Request</span>
          </div>
          <p className="text-sm text-[#69756F] leading-relaxed">
            Assess recorded biomass supply, source distribution, and project supply gaps in a target area before planning a biomass project. Submitting this request is <strong>free</strong>—the cooperative reviews your scope and sends a custom quotation before any preparation begins.
          </p>
        </div>
      </section>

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

        {/* Section 1: Organization & Contact */}
        <section className="bg-white border border-[#E8E4DC] rounded-2xl p-5 sm:p-6 space-y-4">
          <h3 className="text-base font-bold text-[#203B34] border-b border-[#E8E4DC] pb-3">
            1. Organization &amp; Contact Information
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="rpt-org" className="block text-sm font-semibold text-[#203B34] mb-1.5">
                Organization or Company Name <span className="text-red-600">*</span>
              </label>
              <input
                id="rpt-org"
                type="text"
                value={organizationName}
                onChange={(e) => setOrganizationName(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#E8E4DC] text-sm text-[#26352F] focus:outline-none focus:ring-2 focus:ring-[#3F805B]/25 focus:border-[#3F805B]"
              />
            </div>

            <div>
              <label htmlFor="rpt-contact" className="block text-sm font-semibold text-[#203B34] mb-1.5">
                Contact Person <span className="text-red-600">*</span>
              </label>
              <input
                id="rpt-contact"
                type="text"
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#E8E4DC] text-sm text-[#26352F] focus:outline-none focus:ring-2 focus:ring-[#3F805B]/25 focus:border-[#3F805B]"
              />
            </div>

            <div>
              <label htmlFor="rpt-profile" className="block text-sm font-semibold text-[#203B34] mb-1.5">
                Customer Profile
              </label>
              <select
                id="rpt-profile"
                value={customerProfile}
                onChange={(e) => setCustomerProfile(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#E8E4DC] bg-white text-sm text-[#26352F] focus:outline-none focus:ring-2 focus:ring-[#3F805B]/25 focus:border-[#3F805B]"
              >
                {CUSTOMER_PROFILES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="rpt-email" className="block text-sm font-semibold text-[#203B34] mb-1.5">
                Contact Email
              </label>
              <input
                id="rpt-email"
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#E8E4DC] text-sm text-[#26352F] focus:outline-none focus:ring-2 focus:ring-[#3F805B]/25 focus:border-[#3F805B]"
              />
            </div>
          </div>
        </section>

        {/* Section 2: Project Scope & Supply Requirements */}
        <section className="bg-white border border-[#E8E4DC] rounded-2xl p-5 sm:p-6 space-y-4">
          <h3 className="text-base font-bold text-[#203B34] border-b border-[#E8E4DC] pb-3">
            2. Project Purpose, Target Location &amp; Supply Requirement
          </h3>

          <div>
            <label htmlFor="rpt-purpose" className="block text-sm font-semibold text-[#203B34] mb-1.5">
              Project Purpose <span className="text-red-600">*</span>
            </label>
            <input
              id="rpt-purpose"
              type="text"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="e.g. Pre-feasibility feedstock screening for a 1.5 MW biomass boiler or briquette plant"
              className="w-full h-11 px-3.5 rounded-xl border border-[#E8E4DC] text-sm text-[#26352F] focus:outline-none focus:ring-2 focus:ring-[#3F805B]/25 focus:border-[#3F805B]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="rpt-location" className="block text-sm font-semibold text-[#203B34] mb-1.5">
                Preferred Location or Area <span className="text-red-600">*</span>
              </label>
              <input
                id="rpt-location"
                type="text"
                value={preferredLocation}
                onChange={(e) => setPreferredLocation(e.target.value)}
                placeholder="e.g. Libertad, Bit-os, Ampayon (Butuan City)"
                className="w-full h-11 px-3.5 rounded-xl border border-[#E8E4DC] text-sm text-[#26352F] focus:outline-none focus:ring-2 focus:ring-[#3F805B]/25 focus:border-[#3F805B]"
              />
            </div>

            <div>
              <label htmlFor="rpt-period" className="block text-sm font-semibold text-[#203B34] mb-1.5">
                Preferred Supply Period <span className="text-red-600">*</span>
              </label>
              <input
                id="rpt-period"
                type="text"
                value={reportingPeriod}
                onChange={(e) => setReportingPeriod(e.target.value)}
                placeholder="e.g. Q1–Q2 2027 or Dec 2026 – Mar 2027"
                className="w-full h-11 px-3.5 rounded-xl border border-[#E8E4DC] text-sm text-[#26352F] focus:outline-none focus:ring-2 focus:ring-[#3F805B]/25 focus:border-[#3F805B]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="rpt-qty" className="block text-sm font-semibold text-[#203B34] mb-1.5">
                Required Biomass Quantity{' '}
                <span className="text-xs font-normal text-[#69756F]">(For Supply Gap Analysis)</span>
              </label>
              <input
                id="rpt-qty"
                type="number"
                min="0"
                step="any"
                value={requiredQuantity}
                onChange={(e) => setRequiredQuantity(e.target.value)}
                placeholder="e.g. 80"
                className="w-full h-11 px-3.5 rounded-xl border border-[#E8E4DC] text-sm font-mono-num text-[#26352F] focus:outline-none focus:ring-2 focus:ring-[#3F805B]/25 focus:border-[#3F805B]"
              />
            </div>

            <div>
              <label htmlFor="rpt-unit" className="block text-sm font-semibold text-[#203B34] mb-1.5">
                Quantity Unit
              </label>
              <select
                id="rpt-unit"
                value={requiredUnit}
                onChange={(e) => setRequiredUnit(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#E8E4DC] bg-white text-sm text-[#26352F] focus:outline-none focus:ring-2 focus:ring-[#3F805B]/25 focus:border-[#3F805B]"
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
            <span className="block text-sm font-semibold text-[#203B34] mb-2">
              Biomass Type(s) <span className="text-red-600">*</span>
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {BIOMASS_OPTIONS.map((type) => {
                const checked = selectedBiomass.includes(type);
                return (
                  <label
                    key={type}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs sm:text-sm cursor-pointer transition-colors ${
                      checked
                        ? 'bg-[#EAF2EC] border-[#3F805B] text-[#203B34] font-semibold'
                        : 'bg-white border-[#E8E4DC] text-[#26352F] hover:bg-[#F7F5EF]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleBiomass(type)}
                      className="accent-[#3F805B] w-4 h-4 rounded"
                    />
                    <span>{type}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </section>

        {/* Section 3: Standard Report Package & Transparent Pricing */}
        <section className="bg-white border border-[#E8E4DC] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8E4DC] pb-3">
            <div>
              <h3 className="text-base font-bold text-[#203B34]">
                3. Select Standard Report Package (Transparent Pricing Shown Before Submitting)
              </h3>
              <p className="text-xs text-[#69756F] mt-0.5">
                Submitting a request is free (₱0 charged now). Standard package rates apply only after you review and approve the cooperative&apos;s quotation.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {REPORT_PACKAGES.map((pkg) => {
              const active = selectedPackageId === pkg.id;
              return (
                <label
                  key={pkg.id}
                  className={`flex flex-col justify-between p-4 rounded-xl border cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#EAF2EC] border-[#3F805B] ring-1 ring-[#3F805B]'
                      : 'bg-white border-[#E8E4DC] hover:bg-[#F7F5EF]'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="report-package"
                          checked={active}
                          onChange={() =>
                            handleSelectPackage(
                              pkg.id as
                                | 'BIOMASS_AVAILABILITY_PROFILE'
                                | 'SEASONAL_SUPPLY_ANALYSIS'
                                | 'PROJECT_AREA_ASSESSMENT'
                            )
                          }
                          className="accent-[#3F805B] w-4 h-4 shrink-0"
                        />
                        <span className="text-sm font-bold text-[#203B34]">{pkg.name}</span>
                      </div>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-mono-num text-lg font-bold text-[#3F805B]">
                        {pkg.priceLabel}
                      </span>
                      <span className="text-[11px] text-[#69756F]">{pkg.turnaround}</span>
                    </div>
                    <p className="text-xs text-[#26352F] leading-relaxed">{pkg.summary}</p>
                  </div>
                </label>
              );
            })}
          </div>

          <div className="space-y-2 pt-2">
            <span className="block text-sm font-semibold text-[#203B34]">
              Assessment Components Included / Requested
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {REPORT_CONTENT_OPTIONS.map((item) => {
                const checked = selectedContents.includes(item);
                return (
                  <label
                    key={item}
                    className={`flex items-start gap-2.5 p-3 rounded-xl border text-xs sm:text-sm cursor-pointer transition-colors ${
                      checked
                        ? 'bg-[#EAF2EC] border-[#C6DDD0] text-[#203B34] font-medium'
                        : 'bg-white border-[#E8E4DC] text-[#69756F] hover:bg-[#F7F5EF]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleContent(item)}
                      className="accent-[#3F805B] w-4 h-4 mt-0.5 rounded shrink-0"
                    />
                    <span>{item}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <label className="flex items-start gap-2.5 p-3.5 rounded-xl border border-[#F6CCBD] bg-[#FFF3EE]/60 text-xs sm:text-sm text-[#203B34] cursor-pointer">
            <input
              type="checkbox"
              checked={hasOutOfScopeRequest}
              onChange={(e) => setHasOutOfScopeRequest(e.target.checked)}
              className="accent-[#F36B3F] w-4 h-4 mt-0.5 shrink-0"
            />
            <span>
              <strong>Request extra custom analysis beyond the selected package scope</strong>{' '}
              <span className="text-[#69756F]">
                (Optional — cooperative will quote an itemized custom scope fee separately if additional area verification or special breakdowns are requested.)
              </span>
            </span>
          </label>

          <div>
            <label htmlFor="rpt-notes" className="block text-sm font-semibold text-[#203B34] mb-1.5">
              Additional Requirements <span className="text-xs font-normal text-[#69756F]">(Optional)</span>
            </label>
            <textarea
              id="rpt-notes"
              rows={3}
              value={additionalInstructions}
              onChange={(e) => setAdditionalInstructions(e.target.value)}
              placeholder="Specify moisture constraints, contributor concentration questions, or custom map coverage..."
              className="w-full p-3.5 rounded-xl border border-[#E8E4DC] text-sm text-[#26352F] focus:outline-none focus:ring-2 focus:ring-[#3F805B]/25 focus:border-[#3F805B]"
            />
          </div>
        </section>

        {/* Free Request & Quotation Workflow Notice */}
        <div className="bg-[#EAF2EC] border border-[#C6DDD0] rounded-xl p-4 flex items-start gap-3">
          <Info className="w-4 h-4 text-[#3F805B] shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-[#203B34] leading-relaxed space-y-1">
            <p>
              <strong>No Automatic Charge Upon Submission (₱0 Due Now):</strong> Selected package:{' '}
              <strong>{selectedPackage.name}</strong> ({selectedPackage.priceLabel}
              {hasOutOfScopeRequest ? ' + custom scope quote if needed' : ''}). The cooperative verifies live records and sends a quotation for your approval before preparation starts.
            </p>
            <p className="text-xs text-[#69756F]">
              Note: Customized reports help evaluate preliminary biomass supply based on recorded cooperative data and are not a complete technical or financial feasibility study.
            </p>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="h-12 px-6 rounded-xl bg-[#3F805B] hover:bg-[#33694A] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>{submitting ? 'Submitting Free Request...' : 'Submit Free Report Request'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
