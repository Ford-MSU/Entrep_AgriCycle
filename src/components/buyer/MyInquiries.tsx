import { useState, useEffect, type FormEvent } from 'react';
import {
  ArrowLeft,
  Clock,
  MessageSquare,
  Send,
  AlertTriangle,
  Info,
  CheckCircle2,
  ClipboardList,
  FileText,
  Truck,
  XCircle,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { StatusBadge } from '../StatusBadge';
import { api } from '../../lib/api';
import {
  calculateSupplierSubtotal,
  computeCombinedTransportationTotal,
  formatDateShort,
  formatDateTime,
  formatPHP,
  formatQuantity,
  getCatalogPricePerKg,
  getReceivingMethodLabel,
  normalizePriceToPerKg,
  toKilograms,
  toMetricTons,
} from '../../lib/format';
import type {
  Inquiry,
  InquiryStatus,
  QuotationStatus,
  SafeUser,
  ServiceCoordinationRecord,
  ServiceQuotation,
} from '../../types/agricycle';

interface MyInquiriesProps {
  user: SafeUser;
  inquiries: Inquiry[];
  quotations?: ServiceQuotation[];
  services?: ServiceCoordinationRecord[];
  selectedInquiryId: string | null;
  onSelectInquiry: (id: string | null) => void;
  onInquiryUpdated: (updated: Inquiry) => void;
  onQuotationResponded?: (quotation: ServiceQuotation, inquiry?: Inquiry) => void;
  onViewServiceOrder?: (serviceId: string) => void;
  onExploreBiomass: () => void;
}

const WITHDRAWABLE_STATUSES: InquiryStatus[] = ['SUBMITTED', 'ACCEPTED', 'RESPONDED'];

export function MyInquiries({
  user,
  inquiries,
  quotations = [],
  services = [],
  selectedInquiryId,
  onSelectInquiry,
  onInquiryUpdated,
  onQuotationResponded,
  onViewServiceOrder,
  onExploreBiomass,
}: MyInquiriesProps) {
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'CLOSED_GROUP'>('ALL');
  const [activeTab, setActiveTab] = useState<'conversation' | 'details' | 'quotation'>(
    'conversation'
  );
  const [messageInput, setMessageInput] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);
  const [messageError, setMessageError] = useState<string | null>(null);

  // Quotation response state
  const [quoteActionMode, setQuoteActionMode] = useState<'NONE' | 'CHANGES' | 'DECLINE'>('NONE');
  const [quoteResponseNote, setQuoteResponseNote] = useState('');
  const [quoteBusy, setQuoteBusy] = useState(false);
  const [quoteFeedback, setQuoteFeedback] = useState<string | null>(null);

  // Withdraw modal state
  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false);
  const [withdrawReason, setWithdrawReason] = useState('');
  const [withdrawing, setWithdrawing] = useState(false);
  const [showInquiryTransportLegs, setShowInquiryTransportLegs] = useState(false);

  // Mobile: track whether mobile detail screen is open
  const [mobileDetailOpen, setMobileDetailOpen] = useState(Boolean(selectedInquiryId));

  const filteredInquiries = inquiries.filter((inq) => {
    if (statusFilter === 'ACTIVE') {
      return inq.status === 'SUBMITTED' || inq.status === 'ACCEPTED' || inq.status === 'RESPONDED';
    }
    if (statusFilter === 'CLOSED_GROUP') {
      return inq.status === 'WITHDRAWN' || inq.status === 'DECLINED' || inq.status === 'CLOSED';
    }
    return true;
  });

  const activeInquiry =
    inquiries.find((i) => i.id === selectedInquiryId) ?? filteredInquiries[0] ?? null;

  const activeQuotation = activeInquiry
    ? quotations.find((q) => q.inquiryId === activeInquiry.id) ?? null
    : null;

  const activeServiceOrder = activeInquiry
    ? services.find((s) => s.relatedInquiryId === activeInquiry.id) ?? null
    : null;

  useEffect(() => {
    if (!selectedInquiryId && filteredInquiries.length > 0) {
      onSelectInquiry(filteredInquiries[0].id);
    }
  }, [selectedInquiryId, filteredInquiries, onSelectInquiry]);

  useEffect(() => {
    if (activeTab === 'quotation' && !activeQuotation) {
      setActiveTab('conversation');
    }
    setQuoteActionMode('NONE');
    setQuoteResponseNote('');
    setQuoteFeedback(null);
  }, [activeInquiry?.id, activeQuotation, activeTab]);

  const handleChooseInquiry = (id: string) => {
    onSelectInquiry(id);
    setMobileDetailOpen(true);
    setMessageError(null);
  };

  const canMessage =
    activeInquiry !== null &&
    (activeInquiry.status === 'ACCEPTED' || activeInquiry.status === 'RESPONDED');

  const canWithdraw =
    activeInquiry !== null && WITHDRAWABLE_STATUSES.includes(activeInquiry.status);

  const handleSendMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeInquiry || !messageInput.trim()) return;

    setMessageError(null);
    setSendingMessage(true);
    try {
      const { inquiry } = await api.sendMessage(activeInquiry.id, user.id, messageInput.trim());
      onInquiryUpdated(inquiry);
      setMessageInput('');
    } catch (err) {
      setMessageError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSendingMessage(false);
    }
  };

  const handleConfirmWithdraw = async () => {
    if (!activeInquiry) return;
    setWithdrawing(true);
    try {
      const { inquiry } = await api.withdrawInquiry(
        activeInquiry.id,
        user.id,
        withdrawReason.trim() || 'Buyer withdrew inquiry.'
      );
      onInquiryUpdated(inquiry);
      setWithdrawModalOpen(false);
      setWithdrawReason('');
    } catch (err) {
      setMessageError(err instanceof Error ? err.message : 'Failed to withdraw inquiry.');
      setWithdrawModalOpen(false);
    } finally {
      setWithdrawing(false);
    }
  };

  const handleQuotationDecision = async (
    decision: Extract<QuotationStatus, 'ACCEPTED' | 'CHANGES_REQUESTED' | 'DECLINED'>
  ) => {
    if (!activeQuotation) return;
    if (decision === 'CHANGES_REQUESTED' && !quoteResponseNote.trim()) {
      setQuoteFeedback('Please provide a brief note explaining the requested changes.');
      return;
    }
    setQuoteBusy(true);
    setQuoteFeedback(null);
    try {
      const res = await api.respondToQuotation(activeQuotation.id, {
        buyerId: user.id,
        decision,
        note: quoteResponseNote.trim() || undefined,
      });
      if (onQuotationResponded) {
        onQuotationResponded(res.quotation, res.inquiry);
      }
      setQuoteActionMode('NONE');
      setQuoteResponseNote('');
      setQuoteFeedback(
        decision === 'ACCEPTED'
          ? 'Service quotation accepted. The cooperative can now coordinate physical services.'
          : decision === 'CHANGES_REQUESTED'
          ? 'Change request sent to the cooperative coordinator.'
          : 'Service quotation declined.'
      );
    } catch (err) {
      setQuoteFeedback(
        err instanceof Error ? err.message : 'Unable to submit quotation response.'
      );
    } finally {
      setQuoteBusy(false);
    }
  };

  if (inquiries.length === 0) {
    return (
      <div className="bg-white border border-[#E1E8E2] rounded-2xl p-10 text-center space-y-4">
        <MessageSquare className="w-10 h-10 text-[#79A982] mx-auto" />
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-[#202B25]">You haven&apos;t submitted any inquiries yet</h2>
          <p className="text-sm text-[#647067]">
            Explore verified biomass listings to submit an inquiry to the cooperative hub.
          </p>
        </div>
        <button
          type="button"
          onClick={onExploreBiomass}
          className="h-11 px-5 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-sm font-semibold cursor-pointer"
        >
          Explore Available Biomass
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Inquiry List Panel (hidden on mobile when detail view is open) */}
        <section
          className={`lg:col-span-4 bg-white border border-[#E1E8E2] rounded-2xl overflow-hidden ${
            mobileDetailOpen ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className="p-4 border-b border-[#E1E8E2] space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-[#202B25]">
                My Inquiries (<span className="font-mono-num">{inquiries.length}</span>)
              </h2>
            </div>

            <div className="grid grid-cols-3 gap-1 p-1 bg-[#F7F8F5] rounded-xl border border-[#E1E8E2]">
              <button
                type="button"
                onClick={() => setStatusFilter('ALL')}
                className={`py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  statusFilter === 'ALL'
                    ? 'bg-white text-[#245D43] shadow-xs'
                    : 'text-[#647067] hover:text-[#202B25]'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('ACTIVE')}
                className={`py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  statusFilter === 'ACTIVE'
                    ? 'bg-white text-[#245D43] shadow-xs'
                    : 'text-[#647067] hover:text-[#202B25]'
                }`}
              >
                Active
              </button>
              <button
                type="button"
                onClick={() => setStatusFilter('CLOSED_GROUP')}
                className={`py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  statusFilter === 'CLOSED_GROUP'
                    ? 'bg-white text-[#245D43] shadow-xs'
                    : 'text-[#647067] hover:text-[#202B25]'
                }`}
              >
                Archived
              </button>
            </div>
          </div>

          <div className="divide-y divide-[#E1E8E2] max-h-[640px] overflow-y-auto">
            {filteredInquiries.length === 0 ? (
              <div className="p-6 text-center text-sm text-[#647067]">
                No inquiries match this filter.
              </div>
            ) : (
              filteredInquiries.map((inq) => {
                const isSelected = activeInquiry?.id === inq.id;
                const linkedQuote = quotations.find((q) => q.inquiryId === inq.id);
                return (
                  <button
                    key={inq.id}
                    type="button"
                    onClick={() => handleChooseInquiry(inq.id)}
                    className={`w-full text-left p-4 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#EFF5EF]' : 'bg-white hover:bg-[#F7F8F5]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="font-mono-num text-xs font-bold text-[#245D43]">
                        {inq.id}
                      </span>
                      <StatusBadge status={inq.status} rawLabel />
                    </div>
                    <p className="text-sm font-semibold text-[#202B25] truncate">
                      {inq.biomassType} — {inq.sourceName}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-[#647067]">
                      <span className="font-mono-num font-medium text-[#202B25]">
                        Req: {formatQuantity(inq.requestedQuantity, inq.requestedUnit)}
                      </span>
                      <span>{formatDateShort(inq.updatedAt)}</span>
                    </div>
                    {linkedQuote && (
                      <div className="mt-1.5 pt-1.5 border-t border-[#E1E8E2]/70 flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono-num font-semibold text-[#C84C22]">
                          {linkedQuote.id} · {formatPHP(linkedQuote.totalServiceCharges)}
                        </span>
                        <StatusBadge status={linkedQuote.status} />
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Inquiry Detail & Conversation Panel (separate full screen on mobile) */}
        <section
          className={`lg:col-span-8 bg-white border border-[#E1E8E2] rounded-2xl overflow-hidden flex flex-col min-h-[580px] ${
            mobileDetailOpen ? 'block' : 'hidden lg:flex'
          }`}
        >
          {activeInquiry ? (
            <>
              {/* Mobile Back Button */}
              <div className="lg:hidden px-4 py-3 border-b border-[#E1E8E2] bg-[#F7F8F5]">
                <button
                  type="button"
                  onClick={() => setMobileDetailOpen(false)}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#245D43]"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Back to Inquiry List</span>
                </button>
              </div>

              {/* Inquiry Header */}
              <div className="p-5 border-b border-[#E1E8E2] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#647067]">
                    <span className="font-mono-num font-bold text-[#245D43]">
                      {activeInquiry.id}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Listing {activeInquiry.recordId}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num font-semibold text-[#202B25]">
                      {formatQuantity(activeInquiry.requestedQuantity, activeInquiry.requestedUnit)}
                    </span>
                    {activeInquiry.isCombinedInquiry && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#245D43] font-semibold">Combined Supply</span>
                      </>
                    )}
                  </div>
                  <h2 className="text-lg sm:text-xl font-bold text-[#202B25] truncate">
                    {activeInquiry.biomassType} — {activeInquiry.sourceName}
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <StatusBadge status={activeInquiry.status} rawLabel />
                  {canWithdraw ? (
                    <button
                      type="button"
                      onClick={() => setWithdrawModalOpen(true)}
                      className="h-9 px-3.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Withdraw Inquiry
                    </button>
                  ) : (
                    <span
                      title="Withdrawal is only available while an inquiry is Submitted, Accepted, or Responded."
                      className="text-xs text-[#647067] bg-[#F7F8F5] border border-[#E1E8E2] px-2.5 py-1.5 rounded-lg"
                    >
                      Withdrawal unavailable ({activeInquiry.status.toLowerCase()})
                    </span>
                  )}
                </div>
              </div>

              {/* Sub-navigation Tabs */}
              <div className="px-5 border-b border-[#E1E8E2] flex flex-wrap items-center gap-6 bg-[#F7F8F5]/60">
                <button
                  type="button"
                  onClick={() => setActiveTab('conversation')}
                  className={`py-3 text-sm font-semibold border-b-2 inline-flex items-center gap-2 transition-colors cursor-pointer ${
                    activeTab === 'conversation'
                      ? 'border-[#245D43] text-[#245D43]'
                      : 'border-transparent text-[#647067] hover:text-[#202B25]'
                  }`}
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Conversation ({activeInquiry.messages.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('details')}
                  className={`py-3 text-sm font-semibold border-b-2 inline-flex items-center gap-2 transition-colors cursor-pointer ${
                    activeTab === 'details'
                      ? 'border-[#245D43] text-[#245D43]'
                      : 'border-transparent text-[#647067] hover:text-[#202B25]'
                  }`}
                >
                  <ClipboardList className="w-4 h-4" />
                  <span>Inquiry Details &amp; Status Timeline</span>
                </button>
                {activeQuotation && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('quotation')}
                    className={`py-3 text-sm font-semibold border-b-2 inline-flex items-center gap-2 transition-colors cursor-pointer ${
                      activeTab === 'quotation'
                        ? 'border-[#F36B3F] text-[#C84C22]'
                        : 'border-transparent text-[#C84C22] hover:text-[#202B25]'
                    }`}
                  >
                    <FileText className="w-4 h-4" />
                    <span>Service Quotation ({formatPHP(activeQuotation.totalServiceCharges)})</span>
                  </button>
                )}
              </div>

              {activeQuotation && activeQuotation.status === 'SENT' && activeTab !== 'quotation' && (
                <div className="px-5 py-3 bg-[#FFF3EE] border-b border-[#F6CCBD] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#C84C22]">
                    Service Quotation {activeQuotation.id} ({formatPHP(activeQuotation.totalServiceCharges)}) is awaiting your review.
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('quotation')}
                    className="px-3 py-1.5 rounded-lg bg-[#F36B3F] hover:bg-[#DF592D] text-white font-semibold cursor-pointer"
                  >
                    Review Quotation
                  </button>
                </div>
              )}

              {activeServiceOrder && onViewServiceOrder && (
                <div className="px-5 py-3 bg-[#EFF5EF] border-b border-[#C5DBC8] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <Truck className="w-4 h-4 text-[#245D43] shrink-0" />
                    <span className="font-semibold text-[#202B25]">
                      Service Order{' '}
                      <span className="font-mono-num text-[#245D43]">{activeServiceOrder.id}</span>
                    </span>
                    <StatusBadge status={activeServiceOrder.status} />
                  </div>
                  <button
                    type="button"
                    onClick={() => onViewServiceOrder(activeServiceOrder.id)}
                    className="px-3 py-1.5 rounded-lg bg-[#245D43] hover:bg-[#1D4C37] text-white font-semibold cursor-pointer"
                  >
                    View Service Order
                  </button>
                </div>
              )}

              {/* Tab Content */}
              {activeTab === 'quotation' && activeQuotation ? (
                <div className="p-5 sm:p-6 space-y-5 overflow-y-auto">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E1E8E2] pb-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num text-xs font-bold text-[#203B34]">
                          {activeQuotation.id}
                        </span>
                        <StatusBadge status={activeQuotation.status} />
                      </div>
                      <h3 className="text-lg font-bold text-[#202B25] mt-1">
                        Service Quotation — Physical Biomass Coordination
                      </h3>
                      <p className="text-xs text-[#647067]">
                        Prepared by {activeQuotation.preparedBy} · Quoted{' '}
                        {formatDateShort(activeQuotation.quotationDate)} · Valid until{' '}
                        {formatDateShort(activeQuotation.validUntil)} · Unpaid Quotation (Not a Payment Receipt)
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-xs text-[#647067] block">Total Quoted Service Charges</span>
                      <span className="text-2xl font-bold font-mono-num text-[#203B34]">
                        {formatPHP(activeQuotation.totalServiceCharges)}
                      </span>
                    </div>
                  </div>

                  {/* Biomass, Hub & Receiving Summary */}
                  <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 rounded-xl bg-[#F7F5EF] border border-[#E1E8E2] text-xs">
                    <div>
                      <dt className="text-[#647067]">Biomass Type &amp; Source</dt>
                      <dd className="font-semibold text-[#202B25] mt-0.5">
                        {activeQuotation.biomassType} · {activeQuotation.biomassSources}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#647067]">Agreed Quantity</dt>
                      <dd className="font-bold font-mono-num text-[#203B34] mt-0.5">
                        {formatQuantity(activeQuotation.agreedQuantity, activeQuotation.unit)} (
                        {activeQuotation.quantityKg.toLocaleString('en-US')} kg)
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#647067]">Selected Hub</dt>
                      <dd className="font-semibold text-[#202B25] mt-0.5">
                        {activeQuotation.selectedHubName ||
                          activeQuotation.storageLocation ||
                          activeInquiry.requestedServices?.selectedHubName ||
                          'Butuan Central Biomass Hub'}
                      </dd>
                      {(activeQuotation.selectedHubAddress ||
                        activeInquiry.requestedServices?.selectedHubAddress) && (
                        <dd className="text-[#647067] mt-0.5">
                          {activeQuotation.selectedHubAddress ||
                            activeInquiry.requestedServices?.selectedHubAddress}
                        </dd>
                      )}
                    </div>
                    <div>
                      <dt className="text-[#647067]">Receiving Method &amp; Schedule</dt>
                      <dd className="font-semibold text-[#203B34] mt-0.5">
                        {getReceivingMethodLabel(
                          activeQuotation.receivingMethod ||
                            activeInquiry.requestedServices?.receivingMethod
                        )}
                      </dd>
                      <dd className="text-[#647067] mt-0.5">
                        {(activeQuotation.receivingMethod ||
                          activeInquiry.requestedServices?.receivingMethod) === 'COOPERATIVE_DELIVERY'
                          ? activeQuotation.deliveryDestination ||
                            activeInquiry.requestedServices?.deliveryDestination ||
                            activeQuotation.serviceSchedule
                          : activeQuotation.serviceSchedule}
                      </dd>
                    </div>
                  </dl>

                  {/* Itemized Service Quotation Breakdown */}
                  <div className="border border-[#E1E8E2] rounded-xl overflow-hidden text-sm">
                    <div className="px-4 py-2.5 bg-[#F7F8F5] border-b border-[#E1E8E2] flex items-center justify-between text-xs font-bold text-[#203B34]">
                      <span>Service Quotation — Itemized Charges</span>
                      <span className="font-medium text-[#647067]">
                        Reference: {activeQuotation.id}
                      </span>
                    </div>
                    <div className="divide-y divide-[#E1E8E2]">
                      {typeof activeInquiry.pricingEstimate?.biomassSubtotalConfirmed === 'number' &&
                        activeInquiry.pricingEstimate.biomassSubtotalConfirmed > 0 && (
                          <div className="p-4 flex items-start justify-between gap-4 bg-[#F7F8F5]/60">
                            <div>
                              <p className="font-semibold text-[#202B25]">
                                Biomass Purchase Price (Paid Directly to Contributor)
                              </p>
                              <p className="text-xs text-[#647067]">
                                Applicable Service: Raw Biomass Feedstock · Basis:{' '}
                                {formatQuantity(activeQuotation.agreedQuantity, activeQuotation.unit)} confirmed supply (settled separately with supplier; excluded from cooperative service total below)
                              </p>
                            </div>
                            <span className="font-mono-num font-bold text-[#203B34] shrink-0">
                              {formatPHP(activeInquiry.pricingEstimate.biomassSubtotalConfirmed)}
                            </span>
                          </div>
                        )}

                      {activeQuotation.includeAggregationHandling &&
                        activeQuotation.aggregationHandlingFee > 0 && (
                          <div className="p-4 flex items-start justify-between gap-4">
                            <div>
                              <p className="font-semibold text-[#202B25]">
                                Aggregation and Handling Fee
                              </p>
                              <p className="text-xs text-[#647067] font-mono-num">
                                Applicable Service: Physical Aggregation &amp; Handling · Basis:{' '}
                                {activeQuotation.quantityKg.toLocaleString('en-US')} kg × ₱0.20/kg (₱1 per 5 kg) · Ref {activeQuotation.id}
                              </p>
                            </div>
                            <span className="font-mono-num font-bold text-[#203B34] shrink-0">
                              {formatPHP(activeQuotation.aggregationHandlingFee)}
                            </span>
                          </div>
                        )}

                      {activeQuotation.includeStorage && activeQuotation.storageServiceFee > 0 && (
                        <div className="p-4 flex items-start justify-between gap-4">
                          <div>
                            <p className="font-semibold text-[#202B25]">
                              Storage Fee ({activeQuotation.storageDays ?? 0} days)
                            </p>
                            <p className="text-xs text-[#647067]">
                              Applicable Service: Temporary Biomass Storage at{' '}
                              {activeQuotation.selectedHubName ||
                                activeQuotation.storageLocation ||
                                'Selected Hub'}{' '}
                              · Basis: {toMetricTons(activeQuotation.agreedQuantity, activeQuotation.unit)} MT ×{' '}
                              {activeQuotation.storageDays ?? 0} days × ₱
                              {activeQuotation.storageRatePerMtPerDay ?? 20}/MT/day · Ref {activeQuotation.id}
                            </p>
                          </div>
                          <span className="font-mono-num font-bold text-[#203B34] shrink-0">
                            {formatPHP(activeQuotation.storageServiceFee)}
                          </span>
                        </div>
                      )}

                      {(() => {
                        const qReceiving =
                          activeQuotation.receivingMethod ||
                          activeInquiry.requestedServices?.receivingMethod ||
                          'BUYER_PICKUP';
                        const isPickup = qReceiving === 'BUYER_PICKUP';
                        const combinedTransport = computeCombinedTransportationTotal({
                          receivingMethod: qReceiving,
                          collectionTransportCost: activeQuotation.collectionTransportCost,
                          finalDeliveryCost: activeQuotation.finalDeliveryCost,
                          fallbackTotal: activeQuotation.transportationCost,
                        });
                        const hasExplicitLegs =
                          activeQuotation.collectionTransportCost !== undefined ||
                          activeQuotation.finalDeliveryCost !== undefined;
                        const colCost = hasExplicitLegs
                          ? Math.max(0, activeQuotation.collectionTransportCost ?? 0)
                          : isPickup
                            ? combinedTransport
                            : 0;
                        const delCost = isPickup
                          ? 0
                          : hasExplicitLegs
                            ? Math.max(0, activeQuotation.finalDeliveryCost ?? 0)
                            : combinedTransport;

                        return (
                          <>
                            {colCost > 0 && (
                              <div className="p-4 flex items-start justify-between gap-4">
                                <div>
                                  <p className="font-semibold text-[#202B25]">
                                    Collection Transportation Cost
                                  </p>
                                  <p className="text-xs text-[#647067]">
                                    Applicable Service: Collection Transportation (Suppliers →{' '}
                                    {activeQuotation.selectedHubName || 'Selected Hub'}) · Basis:{' '}
                                    {activeQuotation.collectionTransportNote ||
                                      activeQuotation.transportationArrangement ||
                                      'Confirmed collection transport quote'}{' '}
                                    · Ref {activeQuotation.id}
                                  </p>
                                </div>
                                <span className="font-mono-num font-bold text-[#203B34] shrink-0">
                                  {formatPHP(colCost)}
                                </span>
                              </div>
                            )}

                            {!isPickup && delCost > 0 && (
                              <div className="p-4 flex items-start justify-between gap-4">
                                <div>
                                  <p className="font-semibold text-[#202B25]">
                                    Final Delivery Transportation Cost
                                  </p>
                                  <p className="text-xs text-[#647067]">
                                    Applicable Service: Cooperative-Arranged Final Delivery ({activeQuotation.selectedHubName || 'Selected Hub'} →{' '}
                                    {activeQuotation.deliveryDestination || 'Buyer Destination'}) · Basis:{' '}
                                    {activeQuotation.finalDeliveryNote ||
                                      activeQuotation.transportationArrangement ||
                                      'Confirmed delivery hauler quote'}{' '}
                                    · Ref {activeQuotation.id}
                                  </p>
                                </div>
                                <span className="font-mono-num font-bold text-[#203B34] shrink-0">
                                  {formatPHP(delCost)}
                                </span>
                              </div>
                            )}
                          </>
                        );
                      })()}

                      {Array.isArray(activeQuotation.additionalServices) &&
                        activeQuotation.additionalServices.map((extra) => (
                          <div key={extra.id} className="p-4 flex items-start justify-between gap-4">
                            <div className="space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-semibold text-[#202B25]">{extra.serviceName}</p>
                                <span
                                  className={`text-[11px] font-semibold ${
                                    extra.buyerApproved ? 'text-[#3F805B]' : 'text-[#C84C22]'
                                  }`}
                                >
                                  · {extra.buyerApproved ? 'Approved by Buyer' : 'Requires Buyer Approval'}
                                </span>
                              </div>
                              <p className="text-xs text-[#26352F]">
                                Reason: {extra.justification}
                              </p>
                              <p className="text-xs text-[#647067] font-mono-num">
                                Basis: {extra.quantity} {extra.calculationBasis} ×{' '}
                                {formatPHP(extra.unitPrice)} · Ref {activeQuotation.id}
                              </p>
                            </div>
                            <span className="font-mono-num font-bold text-[#203B34] shrink-0">
                              {formatPHP(extra.totalAmount)}
                            </span>
                          </div>
                        ))}

                      <div className="p-4 bg-[#EAF2EC] flex items-center justify-between">
                        <div>
                          <span className="font-bold text-[#203B34] block">
                            Total Quoted Cooperative Service Charges
                          </span>
                          <span className="text-[11px] text-[#647067]">
                            Service Quotation only (unpaid; not a receipt)
                          </span>
                        </div>
                        <span className="text-lg font-bold font-mono-num text-[#203B34]">
                          {formatPHP(activeQuotation.totalServiceCharges)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Terms & Separation Notice */}
                  <div className="p-3.5 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] text-xs text-[#647067] leading-relaxed">
                    <strong className="text-[#202B25]">Terms &amp; Notes:</strong>{' '}
                    {activeQuotation.termsAndNotes}
                  </div>

                  {quoteFeedback && (
                    <div className="p-3 rounded-xl bg-[#EFF5EF] border border-[#C5DBC8] text-xs font-medium text-[#245D43]">
                      {quoteFeedback}
                    </div>
                  )}

                  {activeQuotation.buyerResponseNote && (
                    <div className="p-3 rounded-xl bg-white border border-[#E1E8E2] text-xs text-[#202B25]">
                      <strong>Your Response Note:</strong> {activeQuotation.buyerResponseNote}
                    </div>
                  )}

                  {(activeQuotation.status === 'SENT' ||
                    (activeQuotation.status === 'CHANGES_REQUESTED' &&
                      !activeQuotation.linkedServiceId)) && (
                    <div className="p-4 rounded-xl border border-[#E1E8E2] bg-white space-y-3">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          disabled={quoteBusy}
                          onClick={() => handleQuotationDecision('ACCEPTED')}
                          className="h-10 px-4 rounded-xl bg-[#3F805B] hover:bg-[#2F6647] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Accept Quotation</span>
                        </button>
                        <button
                          type="button"
                          disabled={quoteBusy}
                          onClick={() =>
                            setQuoteActionMode((m) => (m === 'CHANGES' ? 'NONE' : 'CHANGES'))
                          }
                          className="h-10 px-4 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold cursor-pointer"
                        >
                          Request Changes
                        </button>
                        <button
                          type="button"
                          disabled={quoteBusy}
                          onClick={() =>
                            setQuoteActionMode((m) => (m === 'DECLINE' ? 'NONE' : 'DECLINE'))
                          }
                          className="h-10 px-4 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <XCircle className="w-4 h-4" />
                          <span>Decline Quotation</span>
                        </button>
                      </div>

                      {quoteActionMode !== 'NONE' && (
                        <div className="space-y-2 pt-2 border-t border-[#E1E8E2]">
                          <label className="block text-xs font-semibold text-[#202B25]">
                            {quoteActionMode === 'CHANGES'
                              ? 'Describe requested changes to schedule, services, or quantity (required)'
                              : 'Reason for declining quotation (optional)'}
                          </label>
                          <textarea
                            rows={2}
                            value={quoteResponseNote}
                            onChange={(e) => setQuoteResponseNote(e.target.value)}
                            placeholder={
                              quoteActionMode === 'CHANGES'
                                ? 'e.g. We prefer 2 days storage instead of 3 days, or direct mill pickup without storage.'
                                : 'e.g. Adjusted procurement timeline.'
                            }
                            className="w-full p-2.5 rounded-xl border border-[#E1E8E2] text-xs"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setQuoteActionMode('NONE')}
                              className="px-3 py-1.5 rounded-lg text-xs text-[#647067] cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={quoteBusy}
                              onClick={() =>
                                handleQuotationDecision(
                                  quoteActionMode === 'CHANGES' ? 'CHANGES_REQUESTED' : 'DECLINED'
                                )
                              }
                              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer ${
                                quoteActionMode === 'CHANGES'
                                  ? 'bg-[#F36B3F] hover:bg-[#DF592D]'
                                  : 'bg-red-600 hover:bg-red-700'
                              }`}
                            >
                              {quoteActionMode === 'CHANGES'
                                ? 'Submit Change Request'
                                : 'Confirm Decline'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : activeTab === 'conversation' ? (
                <div className="flex-1 flex flex-col justify-between">
                  <div className="p-5 space-y-4 flex-1 overflow-y-auto max-h-[430px]">
                    {activeInquiry.status === 'SUBMITTED' ? (
                      <div className="my-10 max-w-md mx-auto bg-[#F7F8F5] border border-[#E1E8E2] rounded-2xl p-6 text-center space-y-2.5">
                        <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center mx-auto">
                          <Clock className="w-5 h-5" />
                        </div>
                        <h3 className="text-base font-bold text-[#202B25]">
                          Awaiting Coordinator Acceptance
                        </h3>
                        <p className="text-sm text-[#647067]">
                          Direct conversation will be enabled as soon as the Cooperative Coordinator accepts this inquiry.
                        </p>
                        <p className="text-xs text-[#647067] pt-1">
                          Submitted {formatDateTime(activeInquiry.createdAt)}
                        </p>
                      </div>
                    ) : activeInquiry.messages.length === 0 ? (
                      <div className="my-10 max-w-md mx-auto bg-[#EFF5EF] border border-[#C5DBC8] rounded-2xl p-6 text-center space-y-2">
                        <CheckCircle2 className="w-8 h-8 text-[#245D43] mx-auto" />
                        <h3 className="text-base font-bold text-[#202B25]">
                          Inquiry Accepted — Conversation Ready
                        </h3>
                        <p className="text-sm text-[#647067]">
                          Send a message below to coordinate biomass inspection, handling arrangements, or pickup scheduling.
                        </p>
                      </div>
                    ) : (
                      activeInquiry.messages.map((msg) => {
                        const isBuyer = msg.senderRole === 'BUYER';
                        return (
                          <div
                            key={msg.id}
                            className={`flex flex-col ${isBuyer ? 'items-end' : 'items-start'}`}
                          >
                            <div className="flex items-center gap-2 text-xs text-[#647067] mb-1 px-1">
                              <span className="font-semibold text-[#202B25]">
                                {isBuyer ? `${msg.senderName} (You)` : msg.senderName}
                              </span>
                              <span>·</span>
                              <span
                                className={
                                  isBuyer
                                    ? 'font-semibold text-[#245D43]'
                                    : 'font-semibold text-blue-700'
                                }
                              >
                                {isBuyer ? 'BUYER' : 'COOPERATIVE COORDINATOR'}
                              </span>
                              <span>·</span>
                              <span>{formatDateTime(msg.createdAt)}</span>
                            </div>
                            <div
                              className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                                isBuyer
                                  ? 'bg-[#245D43] text-white rounded-br-sm'
                                  : 'bg-[#F7F8F5] border border-[#E1E8E2] text-[#202B25] rounded-bl-sm'
                              }`}
                            >
                              {msg.body}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Message Composer */}
                  <div className="p-4 border-t border-[#E1E8E2] bg-[#F7F8F5]/60">
                    {messageError && (
                      <p className="text-xs text-red-700 mb-2 font-medium">{messageError}</p>
                    )}

                    {canMessage ? (
                      <form onSubmit={handleSendMessage} className="flex items-center gap-2.5">
                        <label htmlFor="inquiry-msg-input" className="sr-only">
                          Type a message to coordinate availability or pickup
                        </label>
                        <input
                          id="inquiry-msg-input"
                          type="text"
                          value={messageInput}
                          onChange={(e) => setMessageInput(e.target.value)}
                          placeholder="Type a message to coordinate availability, handling, or pickup..."
                          className="flex-1 h-11 px-4 rounded-xl border border-[#E1E8E2] bg-white text-sm text-[#202B25] focus:outline-none focus:ring-2 focus:ring-[#245D43]/25 focus:border-[#245D43]"
                        />
                        <button
                          type="submit"
                          disabled={sendingMessage || !messageInput.trim()}
                          aria-label="Send message"
                          className="h-11 px-4 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                        >
                          <Send className="w-4 h-4" />
                          <span className="hidden sm:inline">Send</span>
                        </button>
                      </form>
                    ) : (
                      <div className="flex items-center gap-2 text-xs text-[#647067]">
                        <Info className="w-4 h-4 shrink-0" />
                        <span>
                          {activeInquiry.status === 'SUBMITTED'
                            ? 'Messaging unlocks once the Cooperative Coordinator accepts this inquiry.'
                            : `Messaging is closed because this inquiry is ${activeInquiry.status}.`}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-5 sm:p-6 space-y-6 overflow-y-auto">
                  {/* Inquiry Details Grid */}
                  <div>
                    <h3 className="text-sm font-bold text-[#202B25] mb-3">Submitted Inquiry Details</h3>
                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] text-sm">
                      <div>
                        <dt className="text-xs text-[#647067]">Requested Quantity</dt>
                        <dd className="mt-0.5 font-bold text-[#245D43] font-mono-num">
                          {formatQuantity(activeInquiry.requestedQuantity, activeInquiry.requestedUnit)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#647067]">Submitted Date</dt>
                        <dd className="mt-0.5 font-medium text-[#202B25]">
                          {formatDateTime(activeInquiry.createdAt)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#647067]">Intended Use</dt>
                        <dd className="mt-0.5 text-[#202B25]">
                          {activeInquiry.intendedUse || 'Not specified'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#647067]">Preferred Schedule</dt>
                        <dd className="mt-0.5 text-[#202B25]">
                          {activeInquiry.preferredCollectionDate
                            ? `${formatDateShort(activeInquiry.preferredCollectionDate)} ${
                                activeInquiry.preferredTimeWindow || ''
                              }`
                            : activeInquiry.preferredTimelineNotes || 'Flexible'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-[#647067]">Selected Hub</dt>
                        <dd className="mt-0.5 font-medium text-[#202B25]">
                          {activeInquiry.requestedServices?.selectedHubName || 'Butuan Central Biomass Hub'}
                        </dd>
                        {activeInquiry.requestedServices?.selectedHubAddress && (
                          <dd className="text-xs text-[#647067]">
                            {activeInquiry.requestedServices.selectedHubAddress}
                          </dd>
                        )}
                      </div>
                      <div>
                        <dt className="text-xs text-[#647067]">Receiving Method</dt>
                        <dd className="mt-0.5 font-medium text-[#202B25]">
                          {getReceivingMethodLabel(activeInquiry.requestedServices?.receivingMethod)}
                        </dd>
                        {activeInquiry.requestedServices?.receivingMethod === 'COOPERATIVE_DELIVERY' &&
                          activeInquiry.requestedServices?.deliveryDestination && (
                            <dd className="text-xs text-[#647067]">
                              {activeInquiry.requestedServices.deliveryBarangayCity
                                ? `${activeInquiry.requestedServices.deliveryBarangayCity} — `
                                : ''}
                              {activeInquiry.requestedServices.deliveryDestination}
                            </dd>
                          )}
                      </div>
                      {activeInquiry.conditionRequirements && (
                        <div className="sm:col-span-2">
                          <dt className="text-xs text-[#647067]">Condition &amp; Quality Requirements</dt>
                          <dd className="mt-0.5 text-[#202B25]">
                            {activeInquiry.conditionRequirements}
                          </dd>
                        </div>
                      )}
                      {activeInquiry.additionalNotes && (
                        <div className="sm:col-span-2">
                          <dt className="text-xs text-[#647067]">Additional Notes</dt>
                          <dd className="mt-0.5 text-[#202B25]">{activeInquiry.additionalNotes}</dd>
                        </div>
                      )}
                    </dl>
                  </div>

                  {activeInquiry.sourceAllocations && activeInquiry.sourceAllocations.length > 0 && (
                    <div>
                      <h3 className="text-sm font-bold text-[#202B25] mb-2.5">
                        Source Allocation &amp; Contributor Confirmation Status
                      </h3>
                      <div className="overflow-x-auto border border-[#E1E8E2] rounded-xl">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-[#F7F8F5] border-b border-[#E1E8E2] text-[#647067]">
                              <th className="py-2.5 px-3">Source &amp; Record</th>
                              <th className="py-2.5 px-3">Quantity</th>
                              <th className="py-2.5 px-3">Price per kg</th>
                              <th className="py-2.5 px-3">Biomass Subtotal</th>
                              <th className="py-2.5 px-3">Contributor Confirmation</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E1E8E2]">
                            {activeInquiry.sourceAllocations.map((alloc) => {
                              const effQty = alloc.confirmedQuantity ?? alloc.requestedQuantity;
                              const rawPrice =
                                alloc.confirmedSupplierPriceAmount && alloc.confirmedSupplierPriceAmount > 0
                                  ? alloc.confirmedSupplierPriceAmount
                                  : alloc.supplierPriceAmount;
                              const rawUnit =
                                alloc.confirmedSupplierPriceAmount && alloc.confirmedSupplierPriceAmount > 0
                                  ? alloc.confirmedSupplierPriceUnit || alloc.supplierPriceUnit
                                  : alloc.supplierPriceUnit;
                              const perKgPrice = normalizePriceToPerKg(
                                rawPrice,
                                rawUnit,
                                activeInquiry.biomassType
                              );
                              const rowSubtotal = calculateSupplierSubtotal(
                                effQty,
                                alloc.unit,
                                perKgPrice,
                                'per kg',
                                activeInquiry.biomassType
                              );
                              return (
                              <tr key={alloc.recordId}>
                                <td className="py-2.5 px-3">
                                  <span className="font-semibold text-[#202B25] block">{alloc.sourceName}</span>
                                  <span className="text-[#647067] font-mono-num">
                                    {alloc.recordId} · {alloc.barangay}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 font-mono-num font-semibold text-[#202B25]">
                                  {formatQuantity(alloc.requestedQuantity, alloc.unit)}
                                  {alloc.confirmedQuantity !== undefined && (
                                    <span className="block text-[#245D43]">
                                      Confirmed: {formatQuantity(alloc.confirmedQuantity, alloc.unit)}
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 font-mono-num font-semibold text-[#202B25]">
                                  {formatPHP(perKgPrice)}/kg
                                </td>
                                <td className="py-2.5 px-3 font-mono-num font-bold text-[#203B34]">
                                  {formatPHP(rowSubtotal)}
                                </td>
                                <td className="py-2.5 px-3">
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded font-semibold ${
                                      alloc.contributorConfirmed
                                        ? 'bg-[#EAF2EC] text-[#245D43]'
                                        : 'bg-amber-50 text-amber-800'
                                    }`}
                                  >
                                    {alloc.contributorConfirmed ? 'Confirmed' : 'Pending Confirmation'}
                                  </span>
                                </td>
                              </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {(() => {
                    const allocs = activeInquiry.sourceAllocations || [];
                    const totalKg =
                      allocs.length > 0
                        ? allocs.reduce(
                            (sum, a) => sum + toKilograms(a.confirmedQuantity ?? a.requestedQuantity, a.unit),
                            0
                          )
                        : toKilograms(activeInquiry.requestedQuantity, activeInquiry.requestedUnit);
                    const computedBiomassSubtotal =
                      allocs.length > 0
                        ? Number(
                            allocs
                              .reduce((sum, a) => {
                                const q = a.confirmedQuantity ?? a.requestedQuantity;
                                const pAmt =
                                  a.confirmedSupplierPriceAmount && a.confirmedSupplierPriceAmount > 0
                                    ? a.confirmedSupplierPriceAmount
                                    : a.supplierPriceAmount;
                                const pUnit =
                                  a.confirmedSupplierPriceAmount && a.confirmedSupplierPriceAmount > 0
                                    ? a.confirmedSupplierPriceUnit || a.supplierPriceUnit
                                    : a.supplierPriceUnit;
                                return (
                                  sum +
                                  calculateSupplierSubtotal(
                                    q,
                                    a.unit,
                                    pAmt,
                                    pUnit,
                                    activeInquiry.biomassType
                                  )
                                );
                              }, 0)
                              .toFixed(2)
                          )
                        : Number(
                            (
                              totalKg * getCatalogPricePerKg(activeInquiry.biomassType)
                            ).toFixed(2)
                          );
                    const biomassSubtotal =
                      activeInquiry.pricingEstimate?.biomassSubtotalConfirmed ??
                      computedBiomassSubtotal;
                    const handlingFee =
                      activeInquiry.pricingEstimate?.aggregationHandlingFee ??
                      (activeInquiry.requestedServices?.physicalAggregationHandling
                        ? Number((totalKg * 0.2).toFixed(2))
                        : 0);
                    const storageRate =
                      activeInquiry.pricingEstimate?.storageRatePerMtPerDay ??
                      activeInquiry.requestedServices?.hubStorageRatePerMtPerDay ??
                      20;
                    const storageFee =
                      activeInquiry.pricingEstimate?.storageCoordinationFee ??
                      (activeInquiry.requestedServices?.temporaryStorage
                        ? Number(
                            (
                              (totalKg / 1000) *
                              Math.max(0, activeInquiry.requestedServices?.storageDays ?? 0) *
                              storageRate
                            ).toFixed(2)
                          )
                        : 0);
                    const totalEst = Number((biomassSubtotal + handlingFee + storageFee).toFixed(2));
                    const isBuyerPickup =
                      (activeInquiry.requestedServices?.receivingMethod ?? 'BUYER_PICKUP') ===
                      'BUYER_PICKUP';
                    const transportNote =
                      activeInquiry.pricingEstimate?.transportationNote ||
                      (activeInquiry.requestedServices?.transportationCoordination
                        ? 'Quoted separately based on actual transport partner rate'
                        : isBuyerPickup
                          ? 'Buyer pickup at selected hub (₱0.00 final delivery charge)'
                          : 'Quoted separately based on actual transport partner rate');

                    return (
                      <div className="p-4 rounded-xl bg-[#F7F5EF] border border-[#E1E8E2] text-xs space-y-2">
                        <p className="font-bold text-[#203B34]">Customer Price Summary Breakdown</p>
                        <div className="flex justify-between">
                          <span className="text-[#647067]">Requested Quantity:</span>
                          <span className="font-mono-num font-semibold text-[#202B25]">
                            {formatQuantity(activeInquiry.requestedQuantity, activeInquiry.requestedUnit)} (
                            {totalKg.toLocaleString('en-US')} kg)
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#647067]">Biomass Purchase Price (paid to contributor):</span>
                          <span className="font-mono-num font-semibold text-[#202B25]">
                            {formatPHP(biomassSubtotal)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#647067]">
                            Physical Aggregation and Handling Fee{' '}
                            {activeInquiry.requestedServices?.physicalAggregationHandling
                              ? '(₱0.20/kg)'
                              : '(Not requested)'}
                            :
                          </span>
                          <span className="font-mono-num font-semibold text-[#203B34]">
                            {formatPHP(handlingFee)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-[#647067]">
                            Temporary Storage Fee{' '}
                            {activeInquiry.requestedServices?.temporaryStorage
                              ? `(${activeInquiry.requestedServices?.storageDays ?? 0}d × ₱${storageRate}/MT/day)`
                              : '(Not requested)'}
                            :
                          </span>
                          <span className="font-mono-num font-semibold text-[#203B34]">
                            {formatPHP(storageFee)}
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-[#647067]">Transportation Cost:</span>
                              <button
                                type="button"
                                onClick={() => setShowInquiryTransportLegs((v) => !v)}
                                className="inline-flex items-center gap-1 font-semibold text-[#245D43] hover:underline cursor-pointer"
                              >
                                <span>{showInquiryTransportLegs ? 'Hide legs' : 'View legs'}</span>
                                {showInquiryTransportLegs ? (
                                  <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                            <span className="text-[#202B25] text-right">{transportNote}</span>
                          </div>
                          {showInquiryTransportLegs && (
                            <div className="rounded-lg bg-white border border-[#E1E8E2] p-2.5 space-y-1">
                              <div className="flex justify-between gap-2">
                                <span className="text-[#647067]">
                                  Collection transport (suppliers →{' '}
                                  {activeInquiry.requestedServices?.selectedHubName || 'Selected Hub'})
                                </span>
                                <span className="font-medium text-[#202B25]">
                                  {(activeInquiry.sourceAllocations?.length ?? 0) > 1 ||
                                  activeInquiry.isCombinedInquiry
                                    ? 'Multi-source consolidation quoted by cooperative'
                                    : 'Included / coordinated if needed'}
                                </span>
                              </div>
                              <div className="flex justify-between gap-2">
                                <span className="text-[#647067]">
                                  Final delivery (
                                  {activeInquiry.requestedServices?.selectedHubName || 'Selected Hub'} → buyer
                                  destination)
                                </span>
                                <span className="font-mono-num font-medium text-[#202B25]">
                                  {isBuyerPickup
                                    ? '₱0.00 (Buyer Pickup)'
                                    : 'Quoted from actual delivery partner'}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                        <div className="flex justify-between pt-2 border-t border-[#E1E8E2] font-bold text-sm text-[#203B34]">
                          <span>Total Estimated Amount:</span>
                          <span className="font-mono-num">{formatPHP(totalEst)}</span>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Status Timeline */}
                  <div>
                    <h3 className="text-sm font-bold text-[#202B25] mb-3">Status Timeline &amp; Updates</h3>
                    <ol className="space-y-3">
                      {[...activeInquiry.timeline].reverse().map((ev) => (
                        <li
                          key={ev.id}
                          className="p-3.5 rounded-xl border border-[#E1E8E2] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <StatusBadge status={ev.status} rawLabel />
                              <span className="text-xs font-medium text-[#647067]">
                                by {ev.actorName}
                              </span>
                            </div>
                            <p className="text-sm text-[#202B25]">{ev.note}</p>
                          </div>
                          <span className="text-xs text-[#647067] whitespace-nowrap font-mono-num">
                            {formatDateTime(ev.createdAt)}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="p-8 text-center text-sm text-[#647067]">
              Select an inquiry from the list to view its details and conversation.
            </div>
          )}
        </section>
      </div>

      {/* Withdraw Confirmation Dialog */}
      {withdrawModalOpen && activeInquiry && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="withdraw-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
        >
          <div className="bg-white border border-[#E1E8E2] rounded-2xl max-w-md w-full p-6 space-y-4 shadow-lg">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-red-50 text-red-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 id="withdraw-dialog-title" className="text-lg font-bold text-[#202B25]">
                  Withdraw Inquiry {activeInquiry.id}?
                </h3>
                <p className="text-sm text-[#647067] mt-1">
                  Withdrawing will close this request and disable further messaging with the cooperative.
                </p>
              </div>
            </div>

            <div>
              <label htmlFor="withdraw-reason" className="block text-xs font-semibold text-[#202B25] mb-1">
                Reason for withdrawal (Optional)
              </label>
              <input
                id="withdraw-reason"
                type="text"
                value={withdrawReason}
                onChange={(e) => setWithdrawReason(e.target.value)}
                placeholder="e.g. Adjusted procurement schedule"
                className="w-full h-11 px-3 rounded-xl border border-[#E1E8E2] text-sm text-[#202B25] focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setWithdrawModalOpen(false)}
                className="h-10 px-4 rounded-xl border border-[#E1E8E2] bg-white hover:bg-[#F7F8F5] text-sm font-semibold text-[#202B25] cursor-pointer"
              >
                No, keep inquiry
              </button>
              <button
                type="button"
                disabled={withdrawing}
                onClick={handleConfirmWithdraw}
                className="h-10 px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
              >
                {withdrawing ? 'Withdrawing...' : 'Yes, withdraw'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
