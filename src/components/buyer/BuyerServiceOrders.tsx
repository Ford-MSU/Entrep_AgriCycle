import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Truck,
  XCircle,
} from 'lucide-react';
import { StatusBadge } from '../StatusBadge';
import { getOrderCustomerTotals, ServiceOrderDetails } from '../shared/ServiceOrderDetails';
import { api } from '../../lib/api';
import {
  formatDateShort,
  formatPHP,
  formatQuantity,
  getReceivingMethodLabel,
} from '../../lib/format';
import type { SafeUser, ServiceCoordinationRecord } from '../../types/agricycle';

interface BuyerServiceOrdersProps {
  user: SafeUser;
  services: ServiceCoordinationRecord[];
  selectedServiceId: string | null;
  onSelectService: (id: string | null) => void;
  onServiceUpdated: (updated: ServiceCoordinationRecord) => void;
  onExploreBiomass: () => void;
}

type OrderFilter = 'ALL' | 'APPROVAL' | 'ACTIVE' | 'COMPLETED';

function getOrderTotalAmount(s: ServiceCoordinationRecord): number {
  return getOrderCustomerTotals(s).totalEstimatedAmount;
}

export function BuyerServiceOrders({
  user,
  services,
  selectedServiceId,
  onSelectService,
  onServiceUpdated,
  onExploreBiomass,
}: BuyerServiceOrdersProps) {
  const [filter, setFilter] = useState<OrderFilter>('ALL');
  const [actionMode, setActionMode] = useState<'NONE' | 'CHANGES' | 'DECLINE'>('NONE');
  const [noteInput, setNoteInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const filteredServices = services.filter((s) => {
    if (filter === 'APPROVAL') {
      return s.status === 'AWAITING_BUYER_APPROVAL' || s.status === 'FOR_COORDINATION';
    }
    if (filter === 'ACTIVE') {
      return (
        s.status === 'CONFIRMED' ||
        s.status === 'SCHEDULED' ||
        s.status === 'IN_PROGRESS' ||
        s.status === 'READY_FOR_PICKUP_OR_DELIVERY'
      );
    }
    if (filter === 'COMPLETED') {
      return s.status === 'COMPLETED' || s.status === 'CANCELLED';
    }
    return true;
  });

  const activeService = selectedServiceId
    ? services.find((s) => s.id === selectedServiceId) ?? null
    : null;

  useEffect(() => {
    setActionMode('NONE');
    setNoteInput('');
    setFeedback(null);
  }, [activeService?.id]);

  const awaitingApprovalCount = services.filter(
    (s) => s.status === 'AWAITING_BUYER_APPROVAL' || s.status === 'FOR_COORDINATION'
  ).length;
  const scheduledInProgressCount = services.filter(
    (s) =>
      s.status === 'CONFIRMED' ||
      s.status === 'SCHEDULED' ||
      s.status === 'IN_PROGRESS' ||
      s.status === 'READY_FOR_PICKUP_OR_DELIVERY'
  ).length;
  const completedCount = services.filter((s) => s.status === 'COMPLETED').length;

  const handleDecision = async (decision: 'ACCEPTED' | 'CHANGES_REQUESTED' | 'DECLINED') => {
    if (!activeService) return;
    if (decision === 'CHANGES_REQUESTED' && !noteInput.trim()) {
      setFeedback('Please enter a short note describing the changes you need.');
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.respondToServiceOrder(activeService.id, {
        buyerId: user.id,
        decision,
        note: noteInput.trim() || undefined,
      });
      onServiceUpdated(res.service);
      setActionMode('NONE');
      setNoteInput('');
      setFeedback(
        decision === 'ACCEPTED'
          ? 'Service order approved. The cooperative hub can now finalize scheduling.'
          : decision === 'CHANGES_REQUESTED'
          ? 'Your change request was sent to the cooperative coordinator.'
          : 'Service order declined.'
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to submit your response.');
    } finally {
      setBusy(false);
    }
  };

  if (services.length === 0) {
    return (
      <div className="bg-white border border-[#E1E8E2] rounded-2xl p-10 text-center space-y-4">
        <Truck className="w-10 h-10 text-[#79A982] mx-auto" />
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-[#202B25]">No biomass service orders yet</h2>
          <p className="text-sm text-[#647067] max-w-md mx-auto">
            Once the cooperative coordinator creates a service order for your biomass inquiry, the
            schedule, requested services, and price breakdown will appear here.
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
    <div className="space-y-5">
      {/* Clean Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-[#E1E8E2] rounded-2xl p-4">
          <p className="text-xs font-medium text-[#647067]">Total Service Orders</p>
          <p className="text-2xl font-bold font-mono-num text-[#202B25] mt-1">{services.length}</p>
        </div>
        <div className="bg-white border border-[#F6CCBD] rounded-2xl p-4">
          <p className="text-xs font-semibold text-[#C84C22]">Awaiting Your Approval</p>
          <p className="text-2xl font-bold font-mono-num text-[#F36B3F] mt-1">
            {awaitingApprovalCount}
          </p>
        </div>
        <div className="bg-white border border-[#E1E8E2] rounded-2xl p-4">
          <p className="text-xs font-medium text-[#647067]">Confirmed &amp; In Progress</p>
          <p className="text-2xl font-bold font-mono-num text-[#245D43] mt-1">
            {scheduledInProgressCount}
          </p>
        </div>
        <div className="bg-white border border-[#E1E8E2] rounded-2xl p-4">
          <p className="text-xs font-medium text-[#647067]">Completed Orders</p>
          <p className="text-2xl font-bold font-mono-num text-[#3F805B] mt-1">{completedCount}</p>
        </div>
      </div>

      {activeService ? (
        <div className="space-y-4">
          <div className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E1E8E2] pb-4">
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => onSelectService(null)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#245D43] hover:underline cursor-pointer mb-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Service Orders</span>
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-num text-xs font-bold text-[#245D43]">
                    {activeService.id}
                  </span>
                  <StatusBadge status={activeService.status} />
                  <span className="text-xs font-semibold text-[#647067]">
                    {activeService.paymentStatus === 'PAID'
                      ? `· Payment Recorded (${activeService.paymentReference || 'Offline'})`
                      : '· Service Quotation (Unpaid)'}
                  </span>
                </div>
                <h2 className="text-lg sm:text-xl font-bold text-[#202B25]">
                  {activeService.biomassType} — {formatQuantity(activeService.quantity, activeService.unit)}
                </h2>
              </div>

              <div className="text-left sm:text-right">
                <span className="text-xs text-[#647067] block">
                  {activeService.paymentStatus === 'PAID'
                    ? 'Total Paid (Itemized)'
                    : 'Total Quoted Amount'}
                </span>
                <span className="text-xl sm:text-2xl font-extrabold font-mono-num text-[#203B34]">
                  {formatPHP(getOrderTotalAmount(activeService))}
                </span>
              </div>
            </div>

            {feedback && (
              <div className="p-3.5 rounded-xl bg-[#EAF2EC] border border-[#C6DDD0] text-xs font-medium text-[#203B34]">
                {feedback}
              </div>
            )}

            {/* Identical 5-Part Customer-Facing Layout */}
            <ServiceOrderDetails service={activeService} />

            {/* Buyer Review Actions */}
            {(activeService.status === 'AWAITING_BUYER_APPROVAL' ||
              activeService.status === 'FOR_COORDINATION') && (
              <div className="p-4 sm:p-5 rounded-xl bg-[#FFF3EE] border border-[#F6CCBD] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-sm font-bold text-[#C84C22] inline-flex items-center gap-1.5">
                      <ClipboardCheck className="w-4 h-4" />
                      <span>Service Order Review</span>
                    </p>
                    <p className="text-xs text-[#26352F]">
                      {getOrderCustomerTotals(activeService).hasUnapprovedAdditional
                        ? 'This Service Quotation includes itemized additional service charges above. Approving confirms this service order including those additional charges.'
                        : 'Review the requested services, schedule, and itemized Service Quotation above before approving.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDecision('ACCEPTED')}
                      className="h-10 px-4 rounded-xl bg-[#3F805B] hover:bg-[#2F6647] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Approve Service Order</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        setActionMode((m) => (m === 'CHANGES' ? 'NONE' : 'CHANGES'))
                      }
                      className="h-10 px-4 rounded-xl border border-amber-300 bg-white hover:bg-amber-50 text-amber-900 text-xs font-semibold cursor-pointer"
                    >
                      Request Changes
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        setActionMode((m) => (m === 'DECLINE' ? 'NONE' : 'DECLINE'))
                      }
                      className="h-10 px-4 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>Decline</span>
                    </button>
                  </div>
                </div>

                {actionMode !== 'NONE' && (
                  <div className="space-y-2 pt-3 border-t border-[#F6CCBD]">
                    <label className="block text-xs font-semibold text-[#202B25]">
                      {actionMode === 'CHANGES'
                        ? 'Describe requested changes to schedule, services, or quantity (required)'
                        : 'Reason for declining this service order (optional)'}
                    </label>
                    <textarea
                      rows={2}
                      value={noteInput}
                      onChange={(e) => setNoteInput(e.target.value)}
                      placeholder={
                        actionMode === 'CHANGES'
                          ? 'e.g. Prefer direct pickup without temporary storage, or adjust service date.'
                          : 'e.g. Procurement schedule postponed.'
                      }
                      className="w-full p-3 rounded-xl border border-[#E1E8E2] bg-white text-xs text-[#202B25]"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setActionMode('NONE');
                          setNoteInput('');
                        }}
                        className="px-3 py-1.5 rounded-lg text-xs text-[#647067] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          handleDecision(
                            actionMode === 'CHANGES' ? 'CHANGES_REQUESTED' : 'DECLINED'
                          )
                        }
                        className={`px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer ${
                          actionMode === 'CHANGES'
                            ? 'bg-[#F36B3F] hover:bg-[#DF592D]'
                            : 'bg-red-600 hover:bg-red-700'
                        }`}
                      >
                        {actionMode === 'CHANGES' ? 'Send Change Request' : 'Confirm Decline'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#E1E8E2] rounded-2xl overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-[#E1E8E2] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#202B25]">Your Biomass Service Orders</h2>
              <p className="text-xs text-[#647067]">
                Select any service order to review source breakdown, requested services, schedule, and pricing.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 p-1 bg-[#F7F8F5] rounded-xl border border-[#E1E8E2]">
              {(
                [
                  { id: 'ALL', label: `All (${services.length})` },
                  { id: 'APPROVAL', label: `Awaiting Approval (${awaitingApprovalCount})` },
                  { id: 'ACTIVE', label: `Active (${scheduledInProgressCount})` },
                  { id: 'COMPLETED', label: 'Completed / Closed' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    filter === tab.id
                      ? 'bg-white text-[#245D43] shadow-xs'
                      : 'text-[#647067] hover:text-[#202B25]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filteredServices.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#647067]">
              No service orders match this status filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#F7F8F5] border-b border-[#E1E8E2] text-xs text-[#647067]">
                    <th className="py-3 px-4 font-semibold">Order ID</th>
                    <th className="py-3 px-4 font-semibold">Biomass &amp; Quantity</th>
                    <th className="py-3 px-4 font-semibold">Selected Hub &amp; Receiving</th>
                    <th className="py-3 px-4 font-semibold">Service Date</th>
                    <th className="py-3 px-4 font-semibold text-right">Total Amount</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E1E8E2]">
                  {filteredServices.map((s) => (
                    <tr
                      key={s.id}
                      onClick={() => onSelectService(s.id)}
                      className="hover:bg-[#F7F8F5] transition-colors cursor-pointer"
                    >
                      <td className="py-3.5 px-4 font-mono-num text-xs font-bold text-[#245D43] whitespace-nowrap">
                        {s.id}
                        {s.relatedInquiryId && (
                          <span className="block text-[11px] font-normal text-[#647067]">
                            {s.relatedInquiryId}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-semibold text-[#202B25] block">{s.biomassType}</span>
                        <span className="text-xs font-mono-num text-[#647067]">
                          {formatQuantity(s.quantity, s.unit)} · {s.biomassSources}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#202B25] max-w-[260px]">
                        <span className="font-semibold text-[#203B34] block">
                          {s.selectedHubName || s.hubUsed}
                        </span>
                        <span className="text-[#647067]">
                          {getReceivingMethodLabel(s.receivingMethod)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-mono-num text-[#202B25] whitespace-nowrap">
                        {s.preferredServiceDate
                          ? formatDateShort(s.preferredServiceDate)
                          : 'To be scheduled'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num whitespace-nowrap">
                        <span className="font-bold text-[#203B34] block">
                          {formatPHP(getOrderTotalAmount(s))}
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            s.paymentStatus === 'PAID' ? 'text-[#3F805B]' : 'text-[#647067]'
                          }`}
                        >
                          {s.paymentStatus === 'PAID'
                            ? `Paid · ${s.paymentReference || 'Recorded'}`
                            : 'Unpaid Quotation'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <StatusBadge status={s.status} />
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectService(s.id);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#EFF5EF] hover:bg-[#245D43] text-[#245D43] hover:text-white text-xs font-semibold transition-colors cursor-pointer"
                        >
                          {s.status === 'AWAITING_BUYER_APPROVAL' || s.status === 'FOR_COORDINATION'
                            ? 'Review'
                            : 'Open'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
