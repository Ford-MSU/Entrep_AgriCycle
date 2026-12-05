import { useState, type FormEvent } from 'react';
import { Landmark, Send, CheckCircle2, Info } from 'lucide-react';
import { StatusBadge } from '../StatusBadge';
import { api } from '../../lib/api';
import { formatDateShort, formatDateTime } from '../../lib/format';
import type { FeedbackStatus, InstitutionalFeedback, SafeUser } from '../../types/agricycle';

interface LguFeedbackReviewPanelProps {
  user: SafeUser;
  feedbacks: InstitutionalFeedback[];
  onFeedbackUpdated: (updated: InstitutionalFeedback) => void;
  onOpenRecord: (recordId: string) => void;
}

export function LguFeedbackReviewPanel({
  user,
  feedbacks,
  onFeedbackUpdated,
  onOpenRecord,
}: LguFeedbackReviewPanelProps) {
  const [selectedId, setSelectedId] = useState<string | null>(feedbacks[0]?.id ?? null);
  const [replyText, setReplyText] = useState('');
  const [status, setStatus] = useState<FeedbackStatus>('UNDER_REVIEW');
  const [busy, setBusy] = useState(false);

  const active = feedbacks.find((f) => f.id === selectedId) ?? feedbacks[0] ?? null;

  const handleUpdate = async (e: FormEvent, overrideStatus?: FeedbackStatus) => {
    e.preventDefault();
    if (!active) return;
    setBusy(true);
    try {
      const { feedback } = await api.updateFeedbackStatus(active.id, {
        actorId: user.id,
        status: overrideStatus ?? status,
        responseText: replyText.trim() || undefined,
      });
      onFeedbackUpdated(feedback);
      setReplyText('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-[#EFF5EF] border border-[#C5DBC8] rounded-xl px-4 py-3 flex items-start gap-2.5 text-xs text-[#202B25]">
        <Info className="w-4 h-4 text-[#245D43] shrink-0 mt-0.5" />
        <span>
          <strong>Institutional Coordination Queue:</strong> Observations submitted by Local Government Unit (LGU) partners appear here for cooperative review. Official biomass record edits and revalidation remain solely under Cooperative control.
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-5 bg-white border border-[#E1E8E2] rounded-2xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-[#E1E8E2] bg-[#F7F8F5] flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#202B25]">LGU Institutional Feedback</h2>
            <span className="text-xs font-mono-num text-[#647067]">{feedbacks.length}</span>
          </div>
          {feedbacks.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#647067]">
              No LGU institutional feedback entries submitted yet.
            </div>
          ) : (
            <div className="divide-y divide-[#E1E8E2] max-h-[600px] overflow-y-auto">
              {feedbacks.map((fb) => (
                <button
                  key={fb.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(fb.id);
                    setStatus(fb.status);
                  }}
                  className={`w-full text-left p-4 transition-colors cursor-pointer ${
                    active?.id === fb.id ? 'bg-[#EFF5EF]' : 'hover:bg-[#F7F8F5]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-mono-num text-xs font-bold text-[#245D43]">{fb.id}</span>
                    <StatusBadge status={fb.status} />
                  </div>
                  <p className="text-sm font-bold text-[#202B25] truncate">{fb.subject}</p>
                  <p className="text-xs text-[#647067] truncate mt-0.5">
                    {fb.category} · {fb.lguOrganization}
                  </p>
                  <p className="text-xs text-[#647067] mt-1">
                    {fb.relatedRecordId ? `Ref: ${fb.relatedRecordId} · ` : ''}
                    Updated {formatDateShort(fb.updatedAt)}
                  </p>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-7 bg-white border border-[#E1E8E2] rounded-2xl p-5 sm:p-6 space-y-4">
          {!active ? (
            <p className="text-sm text-[#647067] text-center py-8">
              Select an LGU observation to review and respond.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E1E8E2] pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num text-xs font-bold text-[#245D43] inline-flex items-center gap-1">
                      <Landmark className="w-3.5 h-3.5" />
                      {active.id}
                    </span>
                    <StatusBadge status={active.status} />
                  </div>
                  <h3 className="text-lg font-bold text-[#202B25] mt-1">{active.subject}</h3>
                  <p className="text-xs text-[#647067]">
                    From: {active.lguUserName} ({active.lguOrganization}) · {active.category}
                  </p>
                </div>

                {active.relatedRecordId && (
                  <button
                    type="button"
                    onClick={() => onOpenRecord(active.relatedRecordId!)}
                    className="h-9 px-3 rounded-xl border border-[#C5DBC8] bg-[#EFF5EF] text-xs font-semibold text-[#245D43] cursor-pointer"
                  >
                    Inspect {active.relatedRecordId} →
                  </button>
                )}
              </div>

              <div className="space-y-3 max-h-[280px] overflow-y-auto">
                {active.messages.map((m) => {
                  const isCoord = m.senderRole === 'COORDINATOR';
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isCoord ? 'items-end' : 'items-start'}`}
                    >
                      <span className="text-xs text-[#647067] mb-1">
                        {m.senderName} ({isCoord ? 'Coordinator' : 'LGU Partner'}) ·{' '}
                        {formatDateTime(m.createdAt)}
                      </span>
                      <div
                        className={`max-w-[85%] px-3.5 py-2.5 rounded-2xl text-sm ${
                          isCoord
                            ? 'bg-[#245D43] text-white'
                            : 'bg-[#F7F8F5] border border-[#E1E8E2] text-[#202B25]'
                        }`}
                      >
                        {m.body}
                      </div>
                    </div>
                  );
                })}
              </div>

              <form onSubmit={(e) => handleUpdate(e)} className="space-y-3 pt-3 border-t border-[#E1E8E2]">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#202B25] mb-1">
                      Review Status
                    </label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as FeedbackStatus)}
                      className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] bg-white text-sm"
                    >
                      <option value="SUBMITTED">Submitted</option>
                      <option value="UNDER_REVIEW">Under Review</option>
                      <option value="RESPONDED">Responded</option>
                      <option value="CLOSED">Closed</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#202B25] mb-1">
                      Cooperative Response / Action Note
                    </label>
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Reply to LGU office regarding record verification or follow-up..."
                      className="w-full h-10 px-3 rounded-xl border border-[#E1E8E2] text-sm"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={(e) => handleUpdate(e, 'CLOSED')}
                    className="h-9 px-3.5 rounded-xl border border-[#E1E8E2] text-xs font-semibold text-[#202B25] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Mark Closed</span>
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="h-9 px-4 rounded-xl bg-[#245D43] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Update &amp; Send</span>
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
