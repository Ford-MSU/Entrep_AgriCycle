import { useState, type FormEvent } from 'react';
import {
  FileBarChart2,
  Plus,
  CheckCircle2,
  XCircle,
  Printer,
  MessageSquare,
  Send,
  Clock,
} from 'lucide-react';
import { StatusBadge } from '../StatusBadge';
import { AssessmentReportDocument } from '../reports/AssessmentReportDocument';
import { api } from '../../lib/api';
import { formatDateShort, formatDateTime, formatPHP, REPORT_PACKAGES } from '../../lib/format';
import type { BiomassRecord, ReportRequest, SafeUser } from '../../types/agricycle';

interface MyReportsProps {
  user: SafeUser;
  reports: ReportRequest[];
  records?: BiomassRecord[];
  onRequestNew: () => void;
  onReportUpdated?: (updated: ReportRequest) => void;
}

function getPackageName(pkg?: ReportRequest['reportPackage']): string {
  if (!pkg) return 'Customized Biomass Assessment';
  if (pkg === 'INSTITUTIONAL_LGU') return 'Institutional LGU Planning Report';
  return REPORT_PACKAGES.find((p) => p.id === pkg)?.name ?? 'Customized Biomass Assessment';
}

function getBasePackagePrice(report: ReportRequest): number {
  if (typeof report.packageBasePrice === 'number') return report.packageBasePrice;
  if (report.reportPackage === 'INSTITUTIONAL_LGU') return 0;
  return REPORT_PACKAGES.find((p) => p.id === report.reportPackage)?.pricePhp ?? 2500;
}

export function MyReports({
  user,
  reports,
  records = [],
  onRequestNew,
  onReportUpdated,
}: MyReportsProps) {
  const [actionReportId, setActionReportId] = useState<string | null>(null);
  const [actionMode, setActionMode] = useState<'NONE' | 'CHANGES' | 'DECLINE'>('NONE');
  const [noteInput, setNoteInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ reportId: string; message: string } | null>(null);
  const [previewReport, setPreviewReport] = useState<ReportRequest | null>(null);
  const [messageDrafts, setMessageDrafts] = useState<Record<string, string>>({});
  const [sendingId, setSendingId] = useState<string | null>(null);

  const handleQuoteResponse = async (
    report: ReportRequest,
    decision: 'ACCEPTED' | 'CHANGES_REQUESTED' | 'DECLINED'
  ) => {
    if (decision === 'CHANGES_REQUESTED' && !noteInput.trim()) {
      setFeedback({
        reportId: report.id,
        message: 'Please provide a brief note explaining the requested report scope or price adjustments.',
      });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.respondToReportQuote(report.id, {
        buyerId: user.id,
        decision,
        note: noteInput.trim() || undefined,
      });
      if (onReportUpdated) onReportUpdated(res.report);
      setActionReportId(null);
      setActionMode('NONE');
      setNoteInput('');
      setFeedback({
        reportId: report.id,
        message:
          decision === 'ACCEPTED'
            ? 'Report fee approved. The cooperative is now preparing your report.'
            : decision === 'CHANGES_REQUESTED'
            ? 'Change request sent to the cooperative.'
            : 'Report request fee declined.',
      });
    } catch (err) {
      setFeedback({
        reportId: report.id,
        message: err instanceof Error ? err.message : 'Unable to submit response.',
      });
    } finally {
      setBusy(false);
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
      setFeedback({
        reportId: report.id,
        message: err instanceof Error ? err.message : 'Unable to send message.',
      });
    } finally {
      setSendingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="text-xl font-bold text-[#202B25]">My Customized Report Requests</h2>
          <p className="text-sm text-[#647067] mt-0.5">
            Track report status, review pricing, message the coordinator, and open released reports.
          </p>
        </div>
        <button
          type="button"
          onClick={onRequestNew}
          className="h-11 px-4 rounded-xl bg-[#245D43] hover:bg-[#1D4C37] text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Report Request</span>
        </button>
      </div>

      {reports.length === 0 ? (
        <div className="bg-white border border-[#E1E8E2] rounded-2xl p-10 text-center space-y-3 no-print">
          <FileBarChart2 className="w-10 h-10 text-[#79A982] mx-auto" />
          <h3 className="text-base font-bold text-[#202B25]">No customized report requests yet</h3>
          <p className="text-sm text-[#647067] max-w-md mx-auto">
            Need a customized biomass availability summary, GIS map, or gap analysis for a project? Submit a request to get started.
          </p>
          <button
            type="button"
            onClick={onRequestNew}
            className="h-11 px-5 rounded-xl bg-[#245D43] text-white text-sm font-semibold cursor-pointer"
          >
            Request a Customized Report
          </button>
        </div>
      ) : (
        <div className="space-y-5 no-print">
          {reports.map((report) => {
            const isReleased =
              Boolean(report.preparedReport) &&
              (report.status === 'RELEASED' || report.status === 'CLOSED');
            const isEditingQuote = actionReportId === report.id;
            const basePrice = getBasePackagePrice(report);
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

                {/* 3 Clean Detail Blocks matching Cooperative View */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
                  <div className="p-4 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] space-y-1.5">
                    <p className="font-bold uppercase tracking-wide text-[#647067]">
                      Customer Information
                    </p>
                    <p className="font-bold text-[#202B25] text-sm">{report.organizationName}</p>
                    <p className="text-[#202B25]">Contact: {report.contactPerson}</p>
                    <p className="text-[#647067]">{report.contactEmail}</p>
                  </div>

                  <div className="p-4 rounded-xl bg-[#F7F8F5] border border-[#E1E8E2] space-y-1.5">
                    <p className="font-bold uppercase tracking-wide text-[#647067]">
                      Report Requirements
                    </p>
                    <p className="font-semibold text-[#202B25]">
                      {report.biomassTypes.join(', ')}
                    </p>
                    <p className="text-[#202B25]">{report.preferredLocation}</p>
                    <p className="text-[#647067] font-mono-num">
                      {report.reportingPeriod}
                      {report.requiredQuantity
                        ? ` · Target: ${report.requiredQuantity.toLocaleString('en-US')} ${
                            report.requiredUnit || 'MT'
                          }`
                        : ' · Area overview'}
                    </p>
                  </div>

                  <div className="p-4 rounded-xl bg-[#EAF2EC]/70 border border-[#C6DDD0] space-y-1.5">
                    <p className="font-bold uppercase tracking-wide text-[#203B34]">Pricing</p>
                    <div className="flex justify-between gap-2">
                      <span className="text-[#647067]">Selected package</span>
                      <span className="font-semibold text-[#203B34] text-right">
                        {getPackageName(report.reportPackage)}
                      </span>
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
                    <div className="flex justify-between gap-2 pt-1.5 border-t border-[#C6DDD0] text-sm font-bold text-[#203B34]">
                      <span>Total report fee</span>
                      <span className="font-mono-num text-[#3F805B]">{formatPHP(totalFee)}</span>
                    </div>
                  </div>
                </div>

                {feedback?.reportId === report.id && (
                  <div className="p-3 rounded-xl bg-[#EAF2EC] border border-[#C6DDD0] text-xs font-medium text-[#203B34]">
                    {feedback.message}
                  </div>
                )}

                {report.status === 'QUOTED' && (
                  <div className="p-4 rounded-xl bg-[#FFF3EE] border border-[#F6CCBD] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#C84C22]">
                        Report fee ({formatPHP(totalFee)}) is awaiting your approval before preparation starts.
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleQuoteResponse(report, 'ACCEPTED')}
                          className="h-9 px-3.5 rounded-xl bg-[#3F805B] hover:bg-[#2F6647] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve Fee</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setActionReportId(report.id);
                            setActionMode(
                              isEditingQuote && actionMode === 'CHANGES' ? 'NONE' : 'CHANGES'
                            );
                          }}
                          className="h-9 px-3.5 rounded-xl border border-amber-300 bg-white hover:bg-amber-50 text-amber-900 text-xs font-semibold cursor-pointer"
                        >
                          Request Changes
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setActionReportId(report.id);
                            setActionMode(
                              isEditingQuote && actionMode === 'DECLINE' ? 'NONE' : 'DECLINE'
                            );
                          }}
                          className="h-9 px-3.5 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Decline</span>
                        </button>
                      </div>
                    </div>

                    {isEditingQuote && actionMode !== 'NONE' && (
                      <div className="space-y-2 pt-2 border-t border-[#F6CCBD]">
                        <textarea
                          rows={2}
                          value={noteInput}
                          onChange={(e) => setNoteInput(e.target.value)}
                          placeholder={
                            actionMode === 'CHANGES'
                              ? 'Specify requested scope or fee adjustments (required)...'
                              : 'Optional note for declining...'
                          }
                          className="w-full p-2.5 rounded-xl border border-[#E1E8E2] bg-white text-xs"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setActionReportId(null);
                              setActionMode('NONE');
                            }}
                            className="px-3 py-1.5 rounded-lg text-xs text-[#647067] cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              handleQuoteResponse(
                                report,
                                actionMode === 'CHANGES' ? 'CHANGES_REQUESTED' : 'DECLINED'
                              )
                            }
                            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer ${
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

                {/* Separate Compact Conversation Section */}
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
                              ({entry.actorRole === 'COORDINATOR' ? 'Cooperative' : 'You'}):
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
                      placeholder="Send a question or update to the cooperative..."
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
          })}
        </div>
      )}

      {/* Printable Released Report Modal */}
      {previewReport && previewReport.preparedReport && (
        <AssessmentReportDocument
          report={previewReport}
          records={
            previewReport.preparedReport.snapshotRecords &&
            previewReport.preparedReport.snapshotRecords.length > 0
              ? previewReport.preparedReport.snapshotRecords
              : records
          }
          modalTitle={`Customized Assessment Report — ${previewReport.id}`}
          onClose={() => setPreviewReport(null)}
        />
      )}
    </div>
  );
}
